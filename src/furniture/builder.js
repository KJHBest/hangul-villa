// Furniture builder: collects geometry into per-material buckets (merged into one mesh per material at the end),
// instanced prototypes for repeated pieces, plus colliders + mess surfaces in world space.
//
// Tinting: "tintable" material keys are always used with vertexColors; a piece asks for a colour T and the vertex colour is
// set to T / REF[key] (linear), so the final albedo ≈ T whatever procedural texture lookdev puts behind the key, and all
// tints of one key still share ONE material (= one draw call).
import * as THREE from '../../lib/three/build/three.module.js';
import { mergeGeometries } from '../../lib/three/addons/utils/BufferGeometryUtils.js';
import { mat } from '../look/materials.js';

// documented base colours of the tintable keys (from materials.js) — the "average albedo" the tint ratio is taken against
const REF = {
  fabric_linen: 0xd9cfc0, fabric_boucle: 0xece6da, fabric_velvet: 0x2f5446, fabric_cotton: 0xf4f2ee, fabric_wool: 0x8d8880,
  leather_cognac: 0x8a4f2a, rug_wool: 0xc9bca8, plastic: 0xffffff, plastic_glossy: 0xffffff, paper: 0xf0ece2,
  ceramic_white: 0xf5f5f3, ceramic_glaze: 0x6f8f8a, plant_leaf: 0x3f6b3a, plant_pot: 0xb59d84, wood_painted_white: 0xf2efe9,
  stone_travertine: 0xd8c7ad, cardboard: 0xb38b5c, rattan: 0xb08850,
  stucco: 0xf1ede6, cobble: 0xb5ab9c, roof_tile: 0xb65a3c,      // old town stage: one material each, tinted per house / street / roof
};
export const TINTABLE = new Set(Object.keys(REF));
const NO_SHADOW = new Set(['glass_clear', 'glass_frosted', 'bulb_warm', 'led_strip', 'mirror', 'screen_on', 'lamp_shade']);
const REF_LIN = {};
for (const k in REF) { const c = new THREE.Color(REF[k]); REF_LIN[k] = [Math.max(0.02, c.r), Math.max(0.02, c.g), Math.max(0.02, c.b)]; }

// draw-call savers on smaller tiers: rarely used keys fold into a similar one (tint keeps the original look where possible)
const REMAP_MED = { rubber: 'metal_black', soil: 'wood_black', bulb_warm: 'lamp_shade', led_strip: 'lamp_shade', screen_on: 'screen_off',
  metal_steel: 'metal_chrome', terrazzo: 'marble_white', marble_black: 'wood_black', wall_plaster_warm: 'stone_travertine',
  wall_concrete: 'stone_travertine', water_pool: 'glass_clear' };
const REMAP_LOW = { ...REMAP_MED, plastic_glossy: 'plastic', fabric_velvet: 'fabric_linen', fabric_wool: 'fabric_linen', fabric_boucle: 'fabric_linen',
  ceramic_white: 'ceramic_glaze', plant_pot: 'ceramic_glaze', quartz_counter: 'marble_white', metal_chrome: 'metal_steel', metal_steel: 'metal_steel' };
const DOC = { ceramic_white: 0xf5f5f3, plant_pot: 0xb59d84, wall_plaster_warm: 0xe8dccb, wall_concrete: 0xb9b5ae, fabric_velvet: 0x2f5446,
  fabric_wool: 0x8d8880, fabric_boucle: 0xece6da };
const KEEP = ['position', 'normal', 'uv', 'color'];
function prep(g, tintKey, tint) {
  for (const name of Object.keys(g.attributes)) if (!KEEP.includes(name)) g.deleteAttribute(name);
  g.morphAttributes = {}; g.clearGroups();
  if (!g.getAttribute('normal')) g.computeVertexNormals();
  const n = g.getAttribute('position').count;
  if (!g.getAttribute('uv')) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(n * 2), 2));
  if (!g.index) { const ix = new (n > 65535 ? Uint32Array : Uint16Array)(n); for (let i = 0; i < n; i++) ix[i] = i; g.setIndex(new THREE.BufferAttribute(ix, 1)); }
  if (tintKey) {
    const ref = REF_LIN[tintKey];
    let col = g.getAttribute('color');
    const T = tint == null ? null : (Array.isArray(tint) ? tint : (() => { const c = new THREE.Color(tint); return [c.r, c.g, c.b]; })());
    if (col) {   // geometry carries its own colours (art, rugs): convert to ratios, optionally multiplied by tint
      for (let i = 0; i < n; i++) col.setXYZ(i, col.getX(i) / ref[0] * (T ? T[0] : 1), col.getY(i) / ref[1] * (T ? T[1] : 1), col.getZ(i) / ref[2] * (T ? T[2] : 1));
    } else {
      const a = new Float32Array(n * 3), r = T ? [T[0] / ref[0], T[1] / ref[1], T[2] / ref[2]] : [1, 1, 1];
      for (let i = 0; i < n; i++) { a[i * 3] = r[0]; a[i * 3 + 1] = r[1]; a[i * 3 + 2] = r[2]; }
      g.setAttribute('color', new THREE.Float32BufferAttribute(a, 3));
    }
  } else if (g.getAttribute('color')) g.deleteAttribute('color');
  return g;
}

function bucketId(key, ov) { return ov ? key + '|' + JSON.stringify(ov) : key; }

const _v = new THREE.Vector3(), _m = new THREE.Matrix4();

export class Frame {
  constructor(B, m, rotY, room, level) { this.B = B; this.m = m; this.rotY = rotY; this.room = room; this.level = level; }
  /** child frame: translate (x,y,z) then rotate ry (local) */
  at(x, y = 0, z = 0, ry = 0) {
    _m.makeRotationY(ry).setPosition(x, y, z);
    return new Frame(this.B, this.m.clone().multiply(_m), this.rotY + ry, this.room, this.level);
  }
  /** add geometry (local coords) with material key. opt: tint (hex/Color/[r,g,b] linear), ov (material overrides) */
  add(geom, key, tint, ov) {
    if (Array.isArray(geom)) { for (const g of geom) this.add(g, key, tint, ov); return this; }
    geom.applyMatrix4(this.m);
    this.B._push(geom, key, tint, ov);
    return this;
  }
  /** collider from local AABB */
  box(x0, y0, z0, x1, y1, z1, extra) { this.B._collider(this, x0, y0, z0, x1, y1, z1, extra); return this; }
  cyl(x, z, r, y0, h) {
    if (this.room === 'outside') return this;
    _v.set(x, y0, z).applyMatrix4(this.m);
    this.B.colliders.push({ kind: 'cyl', center: _v.clone(), radius: r, height: h });
    return this;
  }
  surf(kind, x0, z0, x1, z1, y) {
    if (this.room === 'outside') return this;
    const pts = [[x0, z0], [x1, z0], [x0, z1], [x1, z1]].map(([x, z]) => new THREE.Vector3(x, y, z).applyMatrix4(this.m));
    const min = new THREE.Vector3(Infinity, Infinity, Infinity), max = new THREE.Vector3(-Infinity, -Infinity, -Infinity);
    for (const p of pts) { min.min(p); max.max(p); }
    if (!this.axisAligned()) { const c = min.clone().add(max).multiplyScalar(0.5); min.lerp(c, 0.3); max.lerp(c, 0.3); }
    min.y = max.y - 0.001;
    this.B.surfaces.push({ room: this.room, kind, min, max, floorLevel: this.level });
    return this;
  }
  /** register a lamp (for lighting to optionally add point lights / glow) */
  lamp(x, y, z, color = 0xffc985, intensity = 1, kind = 'lamp') {
    this.B.lamps.push({ pos: new THREE.Vector3(x, y, z).applyMatrix4(this.m), color, intensity, kind, room: this.room, level: this.level });
    return this;
  }
  /** place an instanced prototype here (optional per-instance tint for protos built with instanceTint) */
  proto(P, tint) {
    P.place.push({ m: this.m.clone(), tint });
    for (const c of P.cols) this.box(...c);
    for (const s of P.surfs) this.surf(...s);
    return this;
  }
  protoScaled(P, sx, sy, sz, tint) {
    P.place.push({ m: this.m.clone().multiply(new THREE.Matrix4().makeScale(sx, sy, sz)), tint });
    return this;
  }
  axisAligned() { const k = this.rotY / (Math.PI / 2); return Math.abs(k - Math.round(k)) < 1e-3; }
  world(x, y, z) { return new THREE.Vector3(x, y, z).applyMatrix4(this.m); }
}

export function createBuilder(Q) {
  const buckets = new Map();
  const protos = [];
  const B = {
    Q, colliders: [], surfaces: [], lamps: [],
    detail: Q.decorDetail ?? 1,
    remap: Q.name === 'low' ? REMAP_LOW : Q.name === 'medium' ? REMAP_MED : {},
    instanceMin: Q.name === 'high' ? 2 : 16,   // fewer placements are baked into the merged buckets (saves draw calls)
    root(room = null, level = 0) { return new Frame(B, new THREE.Matrix4(), 0, room, level); },
    _push(geom, key, tint, ov, target = buckets) {
      const rk = B.remap[key];
      if (rk && rk !== key) { if (tint == null && TINTABLE.has(rk)) tint = DOC[key] ?? null; key = rk; }
      const tk = TINTABLE.has(key) ? key : null;
      const o = tk ? { ...(ov || {}), vertexColors: true } : ov;
      const id = bucketId(key, o);
      let b = target.get(id);
      if (!b) target.set(id, b = { key, ov: o, geoms: [] });
      b.geoms.push(prep(geom, tk, tint));
    },
    _collider(f, x0, y0, z0, x1, y1, z1, extra) {
      if (f.room === 'outside') return;
      if (f.axisAligned()) {
        const min = new THREE.Vector3(Infinity, Infinity, Infinity), max = new THREE.Vector3(-Infinity, -Infinity, -Infinity);
        for (const x of [x0, x1]) for (const y of [y0, y1]) for (const z of [z0, z1]) { _v.set(x, y, z).applyMatrix4(f.m); min.min(_v); max.max(_v); }
        B.colliders.push({ kind: 'box', min, max, ...(extra || {}) });
      } else {
        const center = new THREE.Vector3((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2).applyMatrix4(f.m);
        B.colliders.push({ kind: 'obb', center, half: new THREE.Vector3(Math.abs(x1 - x0) / 2, Math.abs(y1 - y0) / 2, Math.abs(z1 - z0) / 2), rotY: f.rotY, ...(extra || {}) });
      }
    },
    /** prototype for instancing: build(frame) adds geometry in local space; cols/surfs: local arrays added per placement */
    proto(name, build, { cols = [], surfs = [], instanceTint = false } = {}) {
      const parts = new Map();
      const pb = { ...B, _push: (g, k, t, ov) => B._push(g, k, t, ov, parts) };
      const f = new Frame(pb, new THREE.Matrix4(), 0, null, 0);
      build(f);
      const P = { name, parts, place: [], cols, surfs, instanceTint };
      protos.push(P);
      return P;
    },
    finalize(group) {
      const stats = { meshes: 0, tris: 0, instanced: 0 };
      const mk = (b, geom, count, place, instanceTint) => {
        const m = mat(b.key, b.ov);
        let mesh;
        if (count) {
          mesh = new THREE.InstancedMesh(geom, m, count);
          place.forEach((p, i) => { mesh.setMatrixAt(i, p.m); if (instanceTint === b.key) mesh.setColorAt(i, new THREE.Color(p.tint ?? 0xffffff)); });
          mesh.instanceMatrix.needsUpdate = true;
          mesh.computeBoundingSphere();
          stats.instanced++;
        } else mesh = new THREE.Mesh(geom, m);
        mesh.name = 'furn:' + b.key + (count ? ':inst' : '');
        mesh.castShadow = !NO_SHADOW.has(b.key) && !(b.ov && b.ov.transparent);
        mesh.receiveShadow = !NO_SHADOW.has(b.key);
        mesh.matrixAutoUpdate = false; mesh.updateMatrix();
        group.add(mesh);
        stats.meshes++;
        stats.tris += (geom.index ? geom.index.count : geom.getAttribute('position').count) / 3 * (count || 1);
      };
      // single-use prototypes are baked into the merged buckets
      for (const P of protos) {
        if (!P.place.length) continue;
        if (P.place.length < B.instanceMin && !P.instanceTint) {
          for (const pl of P.place) for (const b of P.parts.values()) for (const g of b.geoms) {
            const c = g.clone().applyMatrix4(pl.m); const id = bucketId(b.key, b.ov);
            let t = buckets.get(id); if (!t) buckets.set(id, t = { key: b.key, ov: b.ov, geoms: [] }); t.geoms.push(c);
          }
          continue;
        }
        for (const b of P.parts.values()) {
          const g = b.geoms.length === 1 ? b.geoms[0] : mergeGeometries(b.geoms, false);
          mk(b, g, P.place.length, P.place, P.instanceTint);
        }
      }
      for (const b of buckets.values()) {
        if (!b.geoms.length) continue;
        const g = b.geoms.length === 1 ? b.geoms[0] : mergeGeometries(b.geoms, false);
        if (!g) { console.warn('[furniture] merge failed for', b.key); continue; }
        g.computeBoundingSphere(); g.computeBoundingBox();
        mk(b, g, 0);
      }
      return stats;
    },
  };
  return B;
}
