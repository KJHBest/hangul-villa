// Procedural geometry kit for furniture: rounded/puffy boxes, lathes, tubes, bends, leaves, drapes, art canvases.
// Conventions: meters, Y up, UVs in meters (1 UV unit = 1 m). Every generator returns an indexed BufferGeometry with
// position / normal / uv (some add `color`). Geometry is consumed (transformed in place) by the builder.
import * as THREE from '../../lib/three/build/three.module.js';

// ------------------------------------------------------------------ seeded random + noise
export function rng(seed) {
  let a = (seed >>> 0) || 1;
  const f = () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  f.range = (lo, hi) => lo + (hi - lo) * f();
  f.int = (lo, hi) => Math.floor(lo + (hi - lo + 1) * f());
  f.pick = (arr) => arr[Math.floor(f() * arr.length) % arr.length];
  return f;
}
export function hashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }

// cheap smooth 3D "noise": sum of a few random-direction sines (enough for fabric wrinkles + colour mottling)
export function makeWaves(seed, n = 4, f0 = 6, f1 = 22) {
  const r = rng(seed), w = [];
  for (let i = 0; i < n; i++) {
    const d = new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).normalize();
    const fr = f0 + (f1 - f0) * (i / Math.max(1, n - 1));
    w.push([d.x * fr, d.y * fr, d.z * fr, r() * 6.283, 1 / (1 + i * 0.7)]);
  }
  let norm = 0; for (const q of w) norm += q[4];
  return (x, y, z) => { let s = 0; for (const q of w) s += Math.sin(x * q[0] + y * q[1] + z * q[2] + q[3]) * q[4]; return s / norm; };
}

// ------------------------------------------------------------------ global detail (set per build from Q.decorDetail)
let SEGF = 1, MAXRS = 3;
/** scale radial segment counts + bevel segments for the current quality tier */
export function setShapeDetail(q) { SEGF = q >= 0.9 ? 1 : q >= 0.6 ? 0.7 : 0.5; MAXRS = q >= 0.9 ? 3 : 1; }
const sg = (n, min = 4) => Math.max(min, Math.round(n * SEGF));

// ------------------------------------------------------------------ helpers
function finish(g) { if (!g.getAttribute('uv')) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.getAttribute('position').count * 2), 2)); return g; }

/** Smooth normals across vertices that share a position (keeps separate UVs). */
export function smoothNormals(g) {
  g.computeVertexNormals();
  const p = g.getAttribute('position'), n = g.getAttribute('normal');
  const map = new Map(), keyOf = (i) => `${Math.round(p.getX(i) * 2e4)},${Math.round(p.getY(i) * 2e4)},${Math.round(p.getZ(i) * 2e4)}`;
  for (let i = 0; i < p.count; i++) { const k = keyOf(i); let a = map.get(k); if (!a) map.set(k, a = []); a.push(i); }
  const v = new THREE.Vector3();
  for (const a of map.values()) {
    if (a.length < 2) continue;
    v.set(0, 0, 0); for (const i of a) v.x += n.getX(i), v.y += n.getY(i), v.z += n.getZ(i);
    v.normalize(); for (const i of a) n.setXYZ(i, v.x, v.y, v.z);
  }
  n.needsUpdate = true; return g;
}

function knots(H, r, rs, mi) {
  const k = [];
  if (r > 1e-6 && rs > 0) {
    for (let i = 0; i < rs; i++) k.push(-H + r * (i / rs));
    const a = -H + r, b = H - r;
    for (let i = 0; i < mi; i++) k.push(a + (b - a) * (i / mi));
    for (let i = 0; i <= rs; i++) k.push(H - r + r * (i / rs));
  } else { for (let i = 0; i <= mi; i++) k.push(-H + 2 * H * (i / mi)); }
  return k;
}

/**
 * Rounded box centred at the origin. o: { rs (segments per rounded quarter-band), mi (segments across flat part),
 * puff: [px,py,pz] bulge per axis (m), wrinkle (m), seed, skip: ['-y', ...] faces to drop, taper: top scale (x/z) }
 */
export function rbox(w, h, d, r = 0.01, o = {}) {
  const H = [w / 2, h / 2, d / 2];
  r = Math.max(0, Math.min(r, H[0] - 1e-4, H[1] - 1e-4, H[2] - 1e-4));
  const rs = r > 0 ? Math.min(MAXRS, r < 0.006 ? 1 : (o.rs ?? 2)) : 0;
  const mi = o.mi ?? 1;
  const puff = o.puff || null, wr = o.wrinkle || 0;
  const waves = wr ? makeWaves(o.seed ?? 7, 4, 9, 30) : null;
  const pos = [], uv = [], idx = [], nor = [];
  const P = [0, 0, 0], q = [0, 0, 0], out = [0, 0, 0], dir = [0, 0, 0];
  const skip = new Set(o.skip || []);
  for (let a = 0; a < 3; a++) for (const s of [1, -1]) {
    if (skip.has((s > 0 ? '+' : '-') + 'xyz'[a])) continue;
    let u = (a + 1) % 3, v = (a + 2) % 3; if (s < 0) [u, v] = [v, u];
    const ku = knots(H[u], r, rs, Math.max(1, Math.round(mi * (o.miScale ? H[u] / Math.max(H[0], H[1], H[2]) : 1)))), kv = knots(H[v], r, rs, mi);
    const base = pos.length / 3;
    for (let i = 0; i < ku.length; i++) for (let j = 0; j < kv.length; j++) {
      P[a] = s * H[a]; P[u] = ku[i]; P[v] = kv[j];
      let len = 0;
      for (let c = 0; c < 3; c++) { const lim = H[c] - r; q[c] = Math.max(-lim, Math.min(lim, P[c])); dir[c] = P[c] - q[c]; len += dir[c] * dir[c]; }
      len = Math.sqrt(len) || 1;
      for (let c = 0; c < 3; c++) { dir[c] /= len; out[c] = r > 0 ? q[c] + r * dir[c] : P[c]; }
      if (r <= 0) { dir[0] = dir[1] = dir[2] = 0; dir[a] = s; }
      if (puff) {
        const o0 = out[0], o1 = out[1], o2 = out[2], oo = [o0, o1, o2];
        for (let k = 0; k < 3; k++) {
          if (!puff[k]) continue;
          let f = 1; for (let jx = 0; jx < 3; jx++) if (jx !== k) { const t = oo[jx] / H[jx]; f *= Math.max(0, 1 - t * t); }
          out[k] += puff[k] * f * (oo[k] / H[k]);
        }
      }
      if (o.taper) { const t = (out[1] / H[1] + 1) / 2; const sc = 1 + (o.taper - 1) * t; out[0] *= sc; out[2] *= sc; }
      if (waves) { const n = waves(out[0], out[1], out[2]) * wr; out[0] += dir[0] * n; out[1] += dir[1] * n; out[2] += dir[2] * n; }
      pos.push(out[0], out[1], out[2]); nor.push(dir[0], dir[1], dir[2]);
      if (a === 1) uv.push(out[0], out[2] * s); else if (a === 0) uv.push(out[2] * -s, out[1]); else uv.push(out[0] * s, out[1]);
    }
    const nv = kv.length;
    for (let i = 0; i < ku.length - 1; i++) for (let j = 0; j < nv - 1; j++) {
      const p00 = base + i * nv + j, p10 = p00 + nv, p01 = p00 + 1, p11 = p10 + 1;
      idx.push(p00, p10, p11, p00, p11, p01);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  if (puff || wr || o.taper) smoothNormals(g);
  return g;
}

/** Soft cushion: rounded box with bulging faces + fabric wrinkles. q: detail 0..1 */
export function cushion(w, h, d, o = {}) {
  const q = o.q ?? 1;
  const r = o.r ?? Math.min(h * 0.45, 0.08);
  return rbox(w, h, d, r, {
    rs: q >= 0.6 ? 2 : 1, mi: q >= 0.9 ? 4 : q >= 0.6 ? 3 : 2,
    puff: o.puff || [0, h * 0.16, 0], wrinkle: q >= 0.6 ? (o.wrinkle ?? 0.0035) : 0, seed: o.seed ?? 11, skip: o.skip,
  });
}

/** Throw pillow standing upright (thin along z). */
export function pillow(w, h, t, o = {}) {
  const q = o.q ?? 1;
  return rbox(w, h, t * 0.45, t * 0.2, {
    rs: q >= 0.9 ? 2 : 1, mi: q >= 0.9 ? 5 : q >= 0.6 ? 4 : 2,
    puff: [w * 0.04, h * 0.04, t * 0.42], wrinkle: q >= 0.6 ? 0.004 : 0, seed: o.seed ?? 5,
  });
}

export function box(w, h, d) { return rbox(w, h, d, 0, { mi: 1 }); }

function scaleUV(g, su, sv) { const a = g.getAttribute('uv'); for (let i = 0; i < a.count; i++) a.setXY(i, a.getX(i) * su, a.getY(i) * sv); return g; }

/** Cylinder with base at y = 0. */
export function cyl(rTop, rBot, h, seg = 16, open = false) {
  const g = new THREE.CylinderGeometry(rTop, rBot, h, sg(seg, 5), 1, open);
  g.translate(0, h / 2, 0);
  return scaleUV(g, Math.PI * 2 * Math.max(rTop, rBot), h);
}

/** Lathe from [[r, y], ...] (bottom to top). */
export function lathe(pts, seg = 24, phiStart = 0, phiLen = Math.PI * 2) {
  const v = pts.map(([r, y]) => new THREE.Vector2(Math.max(0, r), y));
  const g = new THREE.LatheGeometry(v, sg(seg, 6), phiStart, phiLen);
  let L = 0, rm = 0; for (let i = 1; i < v.length; i++) L += v[i].distanceTo(v[i - 1]); for (const p of v) rm = Math.max(rm, p.x);
  return scaleUV(g, Math.PI * 2 * rm, L);
}

export function sphere(r, ws = 16, hs = 12) { const g = new THREE.SphereGeometry(r, sg(ws, 6), sg(hs, 4)); return scaleUV(g, Math.PI * 2 * r, Math.PI * r); }
export function torus(R, r, rs = 10, ts = 32, arc = Math.PI * 2) { const g = new THREE.TorusGeometry(R, r, sg(rs, 3), sg(ts, 8), arc); return scaleUV(g, Math.PI * 2 * R, Math.PI * 2 * r); }

/** Tube along points (array of Vector3 or [x,y,z]). */
export function tube(points, r, seg = 24, rs = 8, closed = false) {
  const pts = points.map((p) => (p.isVector3 ? p : new THREE.Vector3(p[0], p[1], p[2])));
  const curve = new THREE.CatmullRomCurve3(pts, closed, 'centripetal');
  const g = new THREE.TubeGeometry(curve, sg(seg, 1), r, sg(rs, 3), closed);
  return scaleUV(g, curve.getLength(), Math.PI * 2 * r);
}

/** Extrude a 2D shape (x, y in the XZ plane: shape y -> -z) upward by `h`. bevel: size in m. */
export function slab(shape, h, bevel = 0.004, curveSeg = 24, bevelSeg = 2) {
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(1e-4, h - 2 * bevel), bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel,
    bevelSegments: Math.max(1, Math.round(bevelSeg * SEGF)), curveSegments: sg(curveSeg, 3),
  });
  g.rotateX(-Math.PI / 2);
  g.translate(0, bevel, 0);
  return g;
}

export function roundRectShape(w, d, r) {
  const s = new THREE.Shape(), x = -w / 2, y = -d / 2; r = Math.min(r, w / 2, d / 2);
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + d - r); s.quadraticCurveTo(x + w, y + d, x + w - r, y + d);
  s.lineTo(x + r, y + d); s.quadraticCurveTo(x, y + d, x, y + d - r);
  s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  return s;
}
export function stadiumShape(w, d) {
  const s = new THREE.Shape(), r = d / 2, a = w / 2 - r;
  s.moveTo(-a, -r); s.lineTo(a, -r); s.absarc(a, 0, r, -Math.PI / 2, Math.PI / 2, false);
  s.lineTo(-a, r); s.absarc(-a, 0, r, Math.PI / 2, Math.PI * 1.5, false);
  return s;
}
export function ellipseShape(w, d, n = 48) {
  const s = new THREE.Shape();
  for (let i = 0; i <= n; i++) { const t = (i / n) * Math.PI * 2; const x = Math.cos(t) * w / 2, y = Math.sin(t) * d / 2; i ? s.lineTo(x, y) : s.moveTo(x, y); }
  return s;
}
// organic pebble outline (for sculptural coffee tables)
export function pebbleShape(w, d, seed = 3, n = 64) {
  const r = rng(seed), k = [r() * 6, r() * 6, r() * 6];
  const s = new THREE.Shape();
  for (let i = 0; i <= n; i++) {
    const t = (i / n) * Math.PI * 2;
    const m = 1 + 0.06 * Math.sin(2 * t + k[0]) + 0.035 * Math.sin(3 * t + k[1]) + 0.02 * Math.sin(5 * t + k[2]);
    const x = Math.cos(t) * w / 2 * m, y = Math.sin(t) * d / 2 * m; i ? s.lineTo(x, y) : s.moveTo(x, y);
  }
  return s;
}

/** Bend geometry along x around a vertical axis: x -> arc of radius R (centre at z = R, concave towards +z). */
export function bendX(g, R) {
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), th = x / R, rr = R - z;
    p.setXYZ(i, Math.sin(th) * rr, p.getY(i), R - Math.cos(th) * rr);
  }
  g.computeVertexNormals();
  return g;
}

/** Leaf: length L, max width W, midrib fold, droop curvature. Base at origin, growing along +z. */
export function leaf(L, W, o = {}) {
  const n = o.seg ?? 6, fold = o.fold ?? 0.25, droop = o.droop ?? 0.35, tipShape = o.shape ?? 0.85;
  const pos = [], uv = [], idx = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const wid = W * 0.5 * Math.pow(Math.sin(Math.PI * Math.min(1, t * 0.98 + 0.02)), tipShape) * (o.heart ? (1 + 0.25 * (1 - t)) : 1);
    const z = t * L, y = -droop * L * t * t;
    const zz = z * Math.cos(droop * t * 0.6);
    for (const side of [-1, 0, 1]) {
      const x = side * wid;
      const yy = y + (side !== 0 ? wid * Math.sin(fold) * 0.5 : 0) + (side !== 0 && o.wave ? Math.sin(t * 9 + side) * W * 0.04 : 0);
      pos.push(x, yy, zz); uv.push(x, z);
    }
  }
  for (let i = 0; i < n; i++) for (let s = 0; s < 2; s++) {
    const a = i * 3 + s, b = a + 1, c = a + 3, d = a + 4;
    idx.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

/** Grid plane in XZ (y = 0, facing +Y) with vertex colours from colorFn(u, v) -> [r,g,b] (linear-ish 0..1). */
export function colorGrid(w, d, nx, nz, colorFn, heightFn) {
  const pos = [], uv = [], col = [], idx = [];
  const us = Array.isArray(nx) ? nx : Array.from({ length: nx + 1 }, (_, i) => i / nx);
  const vs = Array.isArray(nz) ? nz : Array.from({ length: nz + 1 }, (_, i) => i / nz);
  nx = us.length - 1; nz = vs.length - 1;
  for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) {
    const u = us[i], v = vs[j], x = (u - 0.5) * w, z = (v - 0.5) * d;
    pos.push(x, heightFn ? heightFn(u, v) : 0, z); uv.push(x, -z);
    const c = colorFn(u, v); col.push(c[0], c[1], c[2]);
  }
  const m = nz + 1;
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { const a = i * m + j, b = a + m; idx.push(a, a + 1, b + 1, a, b + 1, b); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

/**
 * Draped bedspread / duvet: covers a mattress top (w x l at height top) and hangs `drop` m down the two sides and the
 * foot (+z end). Head end (-z) is tucked under pillows. Returns a closed-ish thick shell.
 */
export function drape(w, l, top, o = {}) {
  const drop = o.drop ?? 0.3, rr = o.edgeR ?? 0.07, th = o.thick ?? 0.035, q = o.q ?? 1;
  const nx = q >= 0.9 ? 30 : q >= 0.6 ? 20 : 12, nz = q >= 0.9 ? 36 : q >= 0.6 ? 24 : 14;
  const arc = rr * Math.PI / 2, ext = arc + drop;
  const W2 = w / 2, wv = makeWaves(o.seed ?? 3, 5, 5, 18), wv2 = makeWaves((o.seed ?? 3) + 9, 3, 2, 5);
  const amp = o.wrinkle ?? 0.012;
  // map 1D overhang distance s (beyond the edge) to (outward, down)
  const fold = (s) => {
    if (s <= 0) return [s, 0];
    if (s < arc) { const a = s / rr; return [rr * Math.sin(a), rr * (1 - Math.cos(a))]; }
    return [rr + (s - arc) * 0.06, rr + (s - arc)];
  };
  const build = (inset, flip) => {
    const pos = [], uv = [], idx = [];
    for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) {
      const u = -W2 - ext + (w + 2 * ext) * (i / nx);       // across
      const v = -l / 2 + (l + ext) * (j / nz);              // along, head -> foot
      const sx = Math.abs(u) - W2, sz = v - l / 2;
      const [ox, dx] = fold(sx), [oz, dz] = fold(sz);
      let x = Math.sign(u) * (Math.min(Math.abs(u), W2) + Math.max(0, ox));
      let z = Math.min(v, l / 2) + Math.max(0, oz);
      let y = top - Math.max(0, dx) - Math.max(0, dz) * (sx > 0 ? 0.6 : 1);
      // corner: let the two drops blend so the corner hangs in a soft cone
      if (sx > 0 && sz > 0) { y = top - Math.max(dx, dz) - 0.35 * Math.min(dx, dz); }
      const onTop = sx <= 0 && sz <= 0;
      const wrk = amp * (wv(x, 0, z) * (onTop ? 0.55 : 1) + 0.6 * wv2(x, y, z));
      // slight loft in the middle of the bed
      const loft = onTop ? (o.loft ?? 0.03) * Math.max(0, 1 - (u / W2) ** 2) * Math.max(0, 1 - ((v + l * 0.1) / (l / 2)) ** 2) : 0;
      // hanging parts wave in and out (folds)
      const hang = (sx > 0 ? Math.max(0, dx - rr) : 0) + (sz > 0 ? Math.max(0, dz - rr) : 0);
      const fx = sx > 0 ? Math.sign(u) * wv(0, y * 3, z) * 0.018 * Math.min(1, hang * 4) : 0;
      const fz = sz > 0 ? wv(x, y * 3, 0) * 0.018 * Math.min(1, hang * 4) : 0;
      x += fx; z += fz; y += wrk + loft - inset;
      if (inset) { if (sx > 0) x -= Math.sign(u) * inset; if (sz > 0) z -= inset; }
      pos.push(x, y, z); uv.push(u, v);
    }
    const m = nz + 1;
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
      const a = i * m + j, b = a + m;
      if (!flip) idx.push(a, a + 1, b + 1, a, b + 1, b); else idx.push(a, b + 1, a + 1, a, b, b + 1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals();
    return g;
  };
  const outer = build(0, false);
  if (q < 0.6) return outer;
  return [outer, build(th, true)];
}

// ------------------------------------------------------------------ art (vertex-coloured canvases)
const C = (h) => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };
const lerp3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const sstep = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export const ART_PALETTES = [
  ['#e9dfcf', '#c77a4a', '#7d3b25', '#2f3b45', '#d8b38a'],   // terracotta sunset
  ['#ece6dc', '#9aa79a', '#4f6155', '#d9c4a5', '#2e2a26'],   // sage + umber
  ['#f0e8dc', '#2c4a63', '#8fb0c4', '#e3b26b', '#1d2329'],   // ocean + ochre
  ['#efe9e1', '#d6a08a', '#b85f4a', '#f3d6b8', '#5a4038'],   // blush
  ['#e8e2d6', '#1f1f22', '#8c8478', '#c9bfae', '#b0503c'],   // ink + rust accent
];

/** constant-colour flat shape (XY plane facing +Z) */
function flatShape(shape, col, z = 0, segs = 24) {
  const g = new THREE.ShapeGeometry(shape, segs);
  const n = g.getAttribute('position').count, c = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { c[i * 3] = col[0]; c[i * 3 + 1] = col[1]; c[i * 3 + 2] = col[2]; }
  g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
  const uv = g.getAttribute('uv'), p = g.getAttribute('position'); for (let i = 0; i < n; i++) uv.setXY(i, p.getX(i), p.getY(i));
  g.translate(0, 0, z);
  return g;
}
function rectShape(x0, y0, x1, y1) { const s = new THREE.Shape(); s.moveTo(x0, y0); s.lineTo(x1, y0); s.lineTo(x1, y1); s.lineTo(x0, y1); s.lineTo(x0, y0); return s; }

/**
 * Abstract painting (w x h in the XY plane, facing +Z, centred). A soft low-res vertex-coloured ground (brush texture,
 * gradients) + crisp flat shapes layered a hair in front. style: 'field' | 'arcs' | 'horizon' | 'blobs'. Returns an array.
 */
export function artCanvas(w, h, style, palette, seed, q = 1) {
  const r = rng(seed), P = palette.map(C);
  const dens = q >= 0.9 ? 9 : q >= 0.6 ? 6 : 4;
  const n1 = makeWaves(seed + 1, 5, 6, 30), n2 = makeWaves(seed + 2, 3, 1.5, 5);
  const bands = [r.range(0.28, 0.42), r.range(0.58, 0.72)];
  // ground: knots aligned with the colour-field band edges so they stay soft-but-clean
  const vs = new Set(); const ny = Math.max(4, Math.round(h * dens)); for (let i = 0; i <= ny; i++) vs.add(i / ny);
  if (style === 'field') for (const b of bands) for (const d of [-0.025, -0.008, 0.008, 0.025]) vs.add(b + d);
  for (const d of [0.04, 0.07]) { vs.add(d); vs.add(1 - d); }
  const us = new Set(); const nx = Math.max(4, Math.round(w * dens)); for (let i = 0; i <= nx; i++) us.add(i / nx);
  for (const d of [0.04, 0.07]) { us.add(d * h / w); us.add(1 - d * h / w); }
  const sv = (a) => [...a].filter((t) => t >= 0 && t <= 1).sort((a2, b2) => a2 - b2);
  const ground = colorGrid(w, h, sv(us), sv(vs), (u, v) => {
    const x = u * w, y = v * h, tex = 1 + n1(x, y, 0) * 0.05 + n2(x, y, 0) * 0.03;
    let c;
    if (style === 'field') {
      const e1 = sstep(-0.02, 0.02, v - bands[0]), e2 = sstep(-0.02, 0.02, v - bands[1]);
      c = lerp3(lerp3(lerp3(P[1], P[2], v * 0.7), P[3], e1), P[4], e2);
      const border = Math.min(u * w / h, (1 - u) * w / h, v, 1 - v);
      c = lerp3(P[0], c, sstep(0.035, 0.065, border));
    } else if (style === 'horizon') c = lerp3(P[3], P[0], sstep(0.3, 1, v));
    else if (style === 'arcs') c = lerp3(P[0], lerp3(P[0], P[3], 0.25), 1 - v);
    else c = P[0];
    return [c[0] * tex, c[1] * tex, c[2] * tex];
  });
  ground.rotateX(Math.PI / 2);
  const p = ground.getAttribute('position'); for (let i = 0; i < p.count; i++) p.setY(i, -p.getY(i));
  const ix = ground.getIndex(); for (let i = 0; i < ix.count; i += 3) { const a = ix.getX(i + 1); ix.setX(i + 1, ix.getX(i + 2)); ix.setX(i + 2, a); }
  ground.computeVertexNormals();
  const out = [ground];
  const W2 = w / 2, H2 = h / 2, m = Math.min(w, h) * 0.06, seg = q >= 0.6 ? 32 : 16;
  let z = 0.0012;
  if (style === 'arcs') {
    const cx = r.range(-0.2, 0.2) * w, cy = r.range(-0.05, 0.2) * h, rad = Math.min(w, h) * r.range(0.18, 0.26), hy = -H2 + h * r.range(0.28, 0.36);
    const disc = new THREE.Shape(); disc.absarc(cx, cy, rad, 0, Math.PI * 2, false);
    out.push(flatShape(disc, P[1], z, seg)); z += 0.0012;
    const ring = new THREE.Shape(); ring.absarc(cx, cy, rad * 1.35, 0, Math.PI, false); ring.absarc(cx, cy, rad * 1.22, Math.PI, 0, true);
    out.push(flatShape(ring, P[4], z, seg));
    out.push(flatShape(rectShape(-W2 + m, -H2 + m, W2 - m, hy), P[2], z, 4)); z += 0.0012;
    out.push(flatShape(rectShape(-W2 + m, hy - 0.006, W2 - m, hy + 0.006), P[4], z, 2));
  } else if (style === 'horizon') {
    for (let k = 0; k < 3; k++) {
      const base = -H2 + m, top0 = -H2 + h * (0.55 - k * 0.14), amp = h * 0.06 * (1 + k * 0.3), ph = r() * 6, fr = 2 + k;
      const sh = new THREE.Shape(); sh.moveTo(-W2 + m, base);
      for (let i = 0; i <= 24; i++) { const t = i / 24, x = -W2 + m + (w - 2 * m) * t; sh.lineTo(x, top0 + amp * Math.sin(t * fr * Math.PI + ph) + amp * 0.4 * Math.sin(t * 7 + ph * 2)); }
      sh.lineTo(W2 - m, base); sh.lineTo(-W2 + m, base);
      out.push(flatShape(sh, k === 0 ? P[1] : k === 1 ? lerp3(P[2], P[1], 0.4) : P[2], z, 2)); z += 0.0012;
    }
    const sunR = Math.min(w, h) * 0.08; const disc = new THREE.Shape(); disc.absarc(r.range(-0.3, 0.3) * w, h * 0.22, sunR, 0, Math.PI * 2, false);
    out.push(flatShape(disc, P[4], 0.0006, seg));
  } else if (style === 'blobs') {
    for (let k = 0; k < 5; k++) {
      const bw = Math.min(w, h) * r.range(0.25, 0.5), bh = bw * r.range(0.6, 1.2);
      const sh = pebbleShape(bw, bh, seed + k * 7, seg + 8);
      const g = flatShape(sh, P[1 + (k % (P.length - 1))], z, seg);
      g.translate(r.range(-0.3, 0.3) * w, r.range(-0.3, 0.3) * h, 0); z += 0.0012;
      out.push(g);
    }
    out.push(flatShape(rectShape(-W2 + m, -H2 + m * 1.5, -W2 + m + w * 0.5, -H2 + m * 1.5 + 0.008), P[4], z, 2));
  }
  return out;
}

/** Rug top grid with a pattern. Returns geometry in XZ (top at y = 0) with colour attr. */
export function rugTop(w, d, pal, style, seed, q = 1) {
  const res = q >= 0.9 ? 0.09 : q >= 0.6 ? 0.13 : 0.22;
  // knots: coarse uniform + tight pairs at the pattern edges so bands stay crisp
  const knotsFor = (L) => {
    const k = new Set(); const n = Math.max(4, Math.round(L / res)); for (let i = 0; i <= n; i++) k.add(i / n);
    const edges = style === 'border' ? [0.06, 0.14, 0.17] : style === 'stripe' ? [0.05] : style === 'round' ? [] : [0.04];
    for (const e of edges) for (const ee of [e - 0.006, e + 0.006]) { k.add(ee / L); k.add(1 - ee / L); }
    if (style === 'stripe' && L === w) for (let x = 0.22; x < w; x += 0.22) { k.add((x - 0.006) / w); k.add((x + 0.006) / w); }
    k.add(0.004 / L); k.add(1 - 0.004 / L); k.add(0.03 / L); k.add(1 - 0.03 / L);
    return [...k].filter((t) => t >= 0 && t <= 1).sort((a, b) => a - b);
  };
  const nx = knotsFor(w), nz = knotsFor(d);
  const P = pal.map(C), n1 = makeWaves(seed, 5, 10, 60), n2 = makeWaves(seed + 3, 3, 1, 4);
  return colorGrid(w, d, nx, nz, (u, v) => {
    const x = u * w, z = v * d, e = Math.min(x, w - x, z, d - z);
    let c = P[0];
    if (style === 'border') {
      if (e < 0.06) c = P[1]; else if (e > 0.14 && e < 0.17) c = P[1];
    } else if (style === 'stripe') {
      const s = Math.floor(x / 0.22) % 3; c = s === 0 ? P[0] : s === 1 ? P[1] : lerp3(P[0], P[1], 0.5);
      if (e < 0.05) c = P[1];
    } else if (style === 'round') {
      const rr = Math.hypot(u - 0.5, v - 0.5) * 2;
      c = rr > 0.86 ? P[1] : rr > 0.62 ? P[2] : rr > 0.38 ? P[3] : P[0];
      const wob = n2(x, 0, z) * 0.03; if (Math.abs(rr - 0.62 - wob) < 0.02) c = P[4] || P[1];
    } else if (style === 'abstract') {
      const t = n2(x * 0.7, 0, z * 0.7);
      c = t > 0.35 ? P[1] : t < -0.4 ? P[2] : P[0];
      if (e < 0.04) c = P[1];
    }
    const k = 1 + n1(x, 0, z) * 0.07;
    return [c[0] * k, c[1] * k, c[2] * k];
  }, (u, v) => { const x = u * w, z = v * d, e = Math.min(x, w - x, z, d - z); return -0.006 * (1 - sstep(0, 0.03, e)); });
}

/** Round rug top (polar mesh so the rings stay crisp). Diameter w x d (ellipse), top at y = 0, colour attr. */
export function rugRoundTop(w, d, pal, seed, q = 1) {
  const P = pal.map(C), n1 = makeWaves(seed, 5, 10, 60), n2 = makeWaves(seed + 3, 3, 3, 8);
  const ks = new Set([0, 0.15, 0.3, 0.5, 0.7, 0.8, 0.93, 0.97, 1]);
  for (const e of [0.38, 0.6, 0.64, 0.86]) { ks.add(e - 0.008); ks.add(e + 0.008); }
  const R = [...ks].sort((a, b) => a - b), na = q >= 0.9 ? 72 : q >= 0.6 ? 48 : 28;
  const ring = (t) => (t > 0.86 ? P[1] : t > 0.64 ? P[2] : t > 0.6 ? (P[4] || P[1]) : t > 0.38 ? P[3] : P[0]);
  const pos = [], uv = [], col = [], idx = [];
  for (let i = 0; i < R.length; i++) for (let j = 0; j < na; j++) {
    const a = (j / na) * Math.PI * 2, t = R[i], x = Math.cos(a) * t * w / 2, z = Math.sin(a) * t * d / 2;
    const y = t > 0.97 ? -0.006 * (t - 0.97) / 0.03 : 0;
    pos.push(x, y, z); uv.push(x, -z);
    const c = ring(t), k = 1 + n1(x, 0, z) * 0.07 + n2(x, 0, z) * 0.03; col.push(c[0] * k, c[1] * k, c[2] * k);
  }
  for (let i = 0; i < R.length - 1; i++) for (let j = 0; j < na; j++) {
    const a = i * na + j, b = i * na + (j + 1) % na, c = a + na, e = b + na;
    idx.push(a, e, c, a, b, e);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

export const sstepF = sstep;
export const hexToLin = C;
