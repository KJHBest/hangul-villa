// Geometry accumulator for the villa: everything static is emitted as raw quads / boxes into per-material buckets and
// turned into ONE merged mesh per material at the end. UVs are in meters (box projection on the face normal).
import * as THREE from '../../lib/three/build/three.module.js';
import { mat } from '../look/materials.js';

// Material keys that never cast sun shadows (transparent / emissive / tiny).
const NO_CAST = new Set(['glass_clear', 'glass_frosted', 'water_pool', 'led_strip', 'bulb_warm', 'lamp_shade']);
const GRAIN = new Set(['door_wood', 'wood_oak', 'wood_walnut', 'wood_black', 'wood_white_oak']);
const NO_RECEIVE = new Set(['led_strip', 'bulb_warm', 'glass_clear', 'glass_frosted']);
const FOLD = { plant_leaf: { color: 0x34532b, roughness: 0.75 }, led_strip: { emissiveIntensity: 1.5 } };

/** A material reference: 'key' or { key, ov } (ov = mat() overrides). */
export function M(key, ov) { return ov ? { key, ov } : key; }

const _v = new THREE.Vector3(), _n = new THREE.Vector3();

export class Builder {
  constructor() {
    this.buckets = new Map();
    this.colliders = [];
  }

  _bucket(m) {
    const key = typeof m === 'string' ? m : m.key;
    let ov = typeof m === 'string' ? null : (m.ov || null);
    // draw-call saver below the high tier: colour variants of foliage / LED strips share one material
    if (ov && this.foldVariants && FOLD[key] !== undefined) ov = FOLD[key];
    const id = ov ? key + '|' + JSON.stringify(ov) : key;
    let b = this.buckets.get(id);
    if (!b) { b = { id, key, ov, pos: [], nor: [], uv: [], idx: [], opts: {} }; this.buckets.set(id, b); }
    return b;
  }

  /** Bucket options, e.g. { castShadow:false, name:'pool_water', renderOrder: 2, keepSeparate: true } */
  setOpts(m, opts) { Object.assign(this._bucket(m).opts, opts); }

  /** Quad p, p+e1, p+e1+e2, p+e2 ; normal = normalize(e1 x e2). uvFn(x,y,z,n) -> [u,v] optional. matrix optional.
   *  Wood keys (GRAIN) get their u axis along the quad's longer side so the grain follows the piece. */
  quad(m, p, e1, e2, uvFn, matrix) {
    const b = this._bucket(m);
    let nx = e1[1] * e2[2] - e1[2] * e2[1], ny = e1[2] * e2[0] - e1[0] * e2[2], nz = e1[0] * e2[1] - e1[1] * e2[0];
    const len = Math.hypot(nx, ny, nz) || 1; nx /= len; ny /= len; nz /= len;
    const base = b.pos.length / 3;
    const ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz);
    const P = [], U = [];
    for (let k = 0; k < 4; k++) {
      const a1 = (k === 1 || k === 2) ? 1 : 0, a2 = (k >= 2) ? 1 : 0;
      const x = p[0] + e1[0] * a1 + e2[0] * a2, y = p[1] + e1[1] * a1 + e2[1] * a2, z = p[2] + e1[2] * a1 + e2[2] * a2;
      let u, v;
      if (uvFn) [u, v] = uvFn(x, y, z, nx, ny, nz);
      else if (ay >= ax && ay >= az) { u = x; v = z; }
      else if (ax >= az) { u = z; v = y; }
      else { u = x; v = y; }
      P.push(x, y, z); U.push(u, v);
    }
    if (!uvFn && GRAIN.has(b.key)) {
      const du = Math.abs(U[2] - U[0]) + Math.abs(U[6] - U[0]), dv = Math.abs(U[3] - U[1]) + Math.abs(U[7] - U[1]);
      if (dv > du) for (let k = 0; k < 4; k++) { const t = U[2 * k]; U[2 * k] = U[2 * k + 1]; U[2 * k + 1] = t; }
    }
    for (let k = 0; k < 4; k++) {
      if (matrix) {
        _v.set(P[3 * k], P[3 * k + 1], P[3 * k + 2]).applyMatrix4(matrix); _n.set(nx, ny, nz).transformDirection(matrix);
        b.pos.push(_v.x, _v.y, _v.z); b.nor.push(_n.x, _n.y, _n.z);
      } else { b.pos.push(P[3 * k], P[3 * k + 1], P[3 * k + 2]); b.nor.push(nx, ny, nz); }
      b.uv.push(U[2 * k], U[2 * k + 1]);
    }
    b.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }

  /** Axis-aligned box [min,max]. m: material ref, or fn(face, info) -> material ref | null (skip face).
   *  face in 'px','nx','py','ny','pz','nz'. opts.skip: { py:true, ... }. opts.matrix: local->world (for obb). */
  box(m, min, max, opts) {
    const [mx, my, mz] = min, [Mx, My, Mz] = max;
    const dx = Mx - mx, dy = My - my, dz = Mz - mz;
    if (dx <= 1e-6 || dy <= 1e-6 || dz <= 1e-6) return;
    const skip = (opts && opts.skip) || null, matrix = opts && opts.matrix, uvFn = opts && opts.uvFn;
    const faces = [
      ['px', [Mx, my, Mz], [0, 0, -dz], [0, dy, 0]],
      ['nx', [mx, my, mz], [0, 0, dz], [0, dy, 0]],
      ['py', [mx, My, mz], [0, 0, dz], [dx, 0, 0]],
      ['ny', [mx, my, mz], [dx, 0, 0], [0, 0, dz]],
      ['pz', [mx, my, Mz], [dx, 0, 0], [0, dy, 0]],
      ['nz', [mx, my, mz], [0, dy, 0], [dx, 0, 0]],
    ];
    for (const [f, p, e1, e2] of faces) {
      if (skip && skip[f]) continue;
      const mm = typeof m === 'function' ? m(f, { min, max }) : m;
      if (!mm) continue;
      this.quad(mm, p, e1, e2, uvFn, matrix);
    }
  }

  /** Yaw-rotated box: center, half extents, rotY (same convention as Object3D.rotation.y). Returns the matrix. */
  obb(m, center, half, rotY, opts) {
    const mtx = new THREE.Matrix4().makeRotationY(rotY).setPosition(center[0], center[1], center[2]);
    this.box(m, [-half[0], -half[1], -half[2]], [half[0], half[1], half[2]], { ...(opts || {}), matrix: mtx });
    return mtx;
  }

  /** Extrude a planar polygon (in a vertical plane): pts = [[u,y],...] convex, CCW; plane spanned by axis 'x' (u=x, depth z)
   *  or 'z' (u=z, depth x); depth range [d0,d1]. */
  prism(m, pts, axis, d0, d1) {
    const P = (u, y, d) => (axis === 'x' ? [u, y, d] : [d, y, u]);
    const b = this._bucket(m);
    const n = pts.length;
    // caps
    for (const [d, sgn] of [[d1, 1], [d0, -1]]) {
      const base = b.pos.length / 3;
      let nn = axis === 'x' ? [0, 0, sgn] : [sgn, 0, 0];
      for (const [u, y] of pts) {
        const q = P(u, y, d); b.pos.push(...q); b.nor.push(...nn);
        b.uv.push(u, y);
      }
      // fan; orientation: CCW in (u,y) gives +depth normal for axis x; for axis z (u=z, depth=x) the handedness flips
      const flip = (axis === 'x') ? (sgn < 0) : (sgn > 0);
      for (let i = 1; i < n - 1; i++) {
        if (!flip) b.idx.push(base, base + i, base + i + 1); else b.idx.push(base, base + i + 1, base + i);
      }
    }
    // sides
    for (let i = 0; i < n; i++) {
      const [u0, y0] = pts[i], [u1, y1] = pts[(i + 1) % n];
      const p = P(u0, y0, d0), q = P(u1, y1, d0);
      const e1 = [q[0] - p[0], q[1] - p[1], q[2] - p[2]];
      const e2 = axis === 'x' ? [0, 0, d1 - d0] : [d1 - d0, 0, 0];
      // outward normal must point away from polygon interior: for CCW (u,y) the outward 2D normal of edge is (dy, -du)
      const out2 = [y1 - y0, -(u1 - u0)];
      const nGuess = axis === 'x' ? [out2[0], out2[1], 0] : [0, out2[1], out2[0]];
      const c = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
      if (c[0] * nGuess[0] + c[1] * nGuess[1] + c[2] * nGuess[2] >= 0) this.quad(m, p, e1, e2);
      else this.quad(m, [p[0] + e2[0], p[1] + e2[1], p[2] + e2[2]], e1, [-e2[0], -e2[1], -e2[2]]);
    }
  }

  /** Append an arbitrary BufferGeometry (indexed or not) transformed by matrix. Missing uv -> box projection. */
  geometry(m, geo, matrix) {
    const b = this._bucket(m);
    const pa = geo.attributes.position, na = geo.attributes.normal, ua = geo.attributes.uv;
    const base = b.pos.length / 3;
    const nm = matrix ? new THREE.Matrix3().getNormalMatrix(matrix) : null;
    for (let i = 0; i < pa.count; i++) {
      _v.fromBufferAttribute(pa, i); if (matrix) _v.applyMatrix4(matrix);
      b.pos.push(_v.x, _v.y, _v.z);
      if (na) { _n.fromBufferAttribute(na, i); if (nm) _n.applyMatrix3(nm).normalize(); } else _n.set(0, 1, 0);
      b.nor.push(_n.x, _n.y, _n.z);
      if (ua) b.uv.push(ua.getX(i), ua.getY(i));
      else {
        const ax = Math.abs(_n.x), ay = Math.abs(_n.y), az = Math.abs(_n.z);
        if (ay >= ax && ay >= az) b.uv.push(_v.x, _v.z); else if (ax >= az) b.uv.push(_v.z, _v.y); else b.uv.push(_v.x, _v.y);
      }
    }
    if (geo.index) { const ia = geo.index; for (let i = 0; i < ia.count; i++) b.idx.push(base + ia.getX(i)); }
    else for (let i = 0; i < pa.count; i++) b.idx.push(base + i);
  }

  /** Raw triangles: positions [x,y,z,...] (multiple of 9), with flat normals; optional uvs (multiple of 6). */
  tris(m, positions, uvs) {
    const b = this._bucket(m);
    for (let t = 0; t < positions.length; t += 9) {
      const ax = positions[t], ay = positions[t + 1], az = positions[t + 2];
      const e1x = positions[t + 3] - ax, e1y = positions[t + 4] - ay, e1z = positions[t + 5] - az;
      const e2x = positions[t + 6] - ax, e2y = positions[t + 7] - ay, e2z = positions[t + 8] - az;
      let nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x;
      const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
      const base = b.pos.length / 3;
      for (let k = 0; k < 3; k++) {
        const x = positions[t + 3 * k], y = positions[t + 3 * k + 1], z = positions[t + 3 * k + 2];
        b.pos.push(x, y, z); b.nor.push(nx, ny, nz);
        if (uvs) b.uv.push(uvs[(t / 9) * 6 + 2 * k], uvs[(t / 9) * 6 + 2 * k + 1]);
        else if (Math.abs(ny) > 0.6) b.uv.push(x, z); else if (Math.abs(nx) > Math.abs(nz)) b.uv.push(z, y); else b.uv.push(x, y);
      }
      b.idx.push(base, base + 1, base + 2);
    }
  }

  /** Build merged meshes into `group`. Returns { meshes, byKey, tris, calls }. */
  build(group) {
    const meshes = [], byKey = {};
    let tris = 0;
    for (const b of this.buckets.values()) {
      if (!b.idx.length) continue;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(b.nor, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
      const nv = b.pos.length / 3;
      g.setIndex(nv > 65535 ? new THREE.Uint32BufferAttribute(b.idx, 1) : new THREE.Uint16BufferAttribute(b.idx, 1));
      g.computeBoundingSphere(); g.computeBoundingBox();
      const material = mat(b.key, b.ov || undefined);
      const mesh = new THREE.Mesh(g, material);
      mesh.name = 'house:' + (b.opts.name || b.id);
      mesh.castShadow = b.opts.castShadow !== undefined ? b.opts.castShadow : !NO_CAST.has(b.key);
      mesh.receiveShadow = b.opts.receiveShadow !== undefined ? b.opts.receiveShadow : !NO_RECEIVE.has(b.key);
      if (b.opts.renderOrder !== undefined) mesh.renderOrder = b.opts.renderOrder;
      mesh.matrixAutoUpdate = false; mesh.updateMatrix();
      mesh.userData.materialKey = b.key;
      group.add(mesh);
      meshes.push(mesh);
      (byKey[b.key] || (byKey[b.key] = [])).push(mesh);
      tris += b.idx.length / 3;
    }
    return { meshes, byKey, tris, calls: meshes.length };
  }
}

// ---------------------------------------------------------------- small helpers
export const V = (x, y, z) => new THREE.Vector3(x, y, z);
export function boxCollider(min, max) { return { kind: 'box', min: V(min[0], min[1], min[2]), max: V(max[0], max[1], max[2]) }; }

/** rect {x0,x1,z0,z1} minus hole -> array of rects (up to 4). */
export function rectSub(r, h) {
  if (h.x1 <= r.x0 || h.x0 >= r.x1 || h.z1 <= r.z0 || h.z0 >= r.z1) return [r];
  const out = [];
  const hx0 = Math.max(r.x0, h.x0), hx1 = Math.min(r.x1, h.x1), hz0 = Math.max(r.z0, h.z0), hz1 = Math.min(r.z1, h.z1);
  if (hz0 > r.z0) out.push({ x0: r.x0, x1: r.x1, z0: r.z0, z1: hz0 });
  if (hz1 < r.z1) out.push({ x0: r.x0, x1: r.x1, z0: hz1, z1: r.z1 });
  if (hx0 > r.x0) out.push({ x0: r.x0, x1: hx0, z0: hz0, z1: hz1 });
  if (hx1 < r.x1) out.push({ x0: hx1, x1: r.x1, z0: hz0, z1: hz1 });
  return out;
}
export function rectSubAll(rects, holes) {
  let cur = rects;
  for (const h of holes) { const nx = []; for (const r of cur) nx.push(...rectSub(r, h)); cur = nx; }
  return cur;
}
export function rectInset(r, d) { return { x0: r.x0 + d, x1: r.x1 - d, z0: r.z0 + d, z1: r.z1 - d }; }

/** 1D: subtract union of intervals from [a,b] -> list of [a,b]. */
export function intervalSub(a, b, holes, eps = 1e-6) {
  let segs = [[a, b]];
  for (const [h0, h1] of holes) {
    const nx = [];
    for (const [s0, s1] of segs) {
      if (h1 <= s0 + eps || h0 >= s1 - eps) { nx.push([s0, s1]); continue; }
      if (h0 > s0 + eps) nx.push([s0, h0]);
      if (h1 < s1 - eps) nx.push([h1, s1]);
    }
    segs = nx;
  }
  return segs.filter(([s0, s1]) => s1 - s0 > eps);
}

/** Seeded RNG (mulberry32). */
export function rng(seed) {
  let a = seed >>> 0;
  return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
