// Procedural geometry toolkit for the mess catalog: seeded RNG + value noise, part-based builder with per-vertex
// color / tint flag / roughness / metalness, deformers, normalisation to a target bounding diameter, UVs in meters.
import * as THREE from '../../lib/three/build/three.module.js';
import { mergeGeometries } from '../../lib/three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from '../../lib/three/addons/geometries/RoundedBoxGeometry.js';

// ------------------------------------------------------------------ randomness
export function makeRng(seed) {
  let a = (seed >>> 0) || 0x9e3779b9;
  const r = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  r.range = (lo, hi) => lo + (hi - lo) * r();
  r.int = (lo, hi) => lo + Math.floor(r() * (hi - lo + 1));
  r.pick = (arr) => arr[Math.floor(r() * arr.length)];
  r.sign = () => (r() < 0.5 ? -1 : 1);
  r.gauss = () => { let s = 0; for (let i = 0; i < 4; i++) s += r(); return (s - 2) / 0.577; };
  return r;
}
export function hashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }

function h3(x, y, z) {
  let h = (x * 374761393 + y * 668265263 + z * 1274126177) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
const fade = (t) => t * t * (3 - 2 * t);
export function vnoise(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const xf = fade(x - xi), yf = fade(y - yi), zf = fade(z - zi);
  const l = (a, b, t) => a + (b - a) * t;
  return l(
    l(l(h3(xi, yi, zi), h3(xi + 1, yi, zi), xf), l(h3(xi, yi + 1, zi), h3(xi + 1, yi + 1, zi), xf), yf),
    l(l(h3(xi, yi, zi + 1), h3(xi + 1, yi, zi + 1), xf), l(h3(xi, yi + 1, zi + 1), h3(xi + 1, yi + 1, zi + 1), xf), yf),
    zf) * 2 - 1;
}
export function fbm(x, y, z, oct = 3) { let s = 0, a = 0.5, f = 1; for (let i = 0; i < oct; i++) { s += a * vnoise(x * f, y * f, z * f); f *= 2.03; a *= 0.5; } return s; }

// ------------------------------------------------------------------ primitives (raw three geometries, meters)
// DETAIL scales every segment count (quality tiers: high 1, medium ~0.75, low ~0.55).
let DETAIL = 1;
export function setDetail(d) { DETAIL = d; }
export function getDetail() { return DETAIL; }
const sg = (n, min = 3) => Math.max(min, Math.round(n * DETAIL));
export const box = (w, h, d, sx = 1, sy = 1, sz = 1) => new THREE.BoxGeometry(w, h, d, sg(sx, 1), sg(sy, 1), sg(sz, 1));
export const rbox = (w, h, d, r, seg = 2) => new RoundedBoxGeometry(w, h, d, sg(seg, 1), Math.min(r, w / 2, h / 2, d / 2) * 0.999);
export const cyl = (rt, rb, h, seg = 16, hs = 1, open = false) => new THREE.CylinderGeometry(rt, rb, h, sg(seg, 5), hs, open);
export const sph = (r, ws = 14, hs = 10) => new THREE.SphereGeometry(r, sg(ws, 5), sg(hs, 4));
export const ico = (r, detail = 1) => new THREE.IcosahedronGeometry(r, Math.max(0, detail - (DETAIL < 0.7 ? 1 : 0)));
export const torus = (R, r, rs = 8, ts = 20, arc = Math.PI * 2) => new THREE.TorusGeometry(R, r, sg(rs, 3), sg(ts, 6), arc);
export const cone = (r, h, seg = 12) => new THREE.ConeGeometry(r, h, sg(seg, 5));
export const lathe = (pts, seg = 20) => new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(p[0], p[1])), sg(seg, 8));
export const tube = (pts, r, tseg = 24, rseg = 8, closed = false) =>
  new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(p[0], p[1], p[2]))), sg(tseg, 6), r, sg(rseg, 4), closed);
export const capsule = (r, len, cs = 4, rs = 10) => new THREE.CapsuleGeometry(r, len, sg(cs, 2), sg(rs, 5));
export function extrude(shapePts, depth, bevel = 0, curveSeg = 6) {
  const s = new THREE.Shape(shapePts.map((p) => new THREE.Vector2(p[0], p[1])));
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: curveSeg });
  g.translate(0, 0, -depth / 2);
  return g;
}

// ------------------------------------------------------------------ deformers (operate on raw position attribute)
const _v = new THREE.Vector3(), _n = new THREE.Vector3();
/** fn(v: Vector3 (mutable position), n: Vector3 (normal, read-only)) — mutate v in place. Recomputes normals unless keepNormals. */
export function deform(g, fn, keepNormals = false) {
  const p = g.attributes.position, nn = g.attributes.normal;
  for (let i = 0; i < p.count; i++) {
    _v.fromBufferAttribute(p, i);
    if (nn) _n.fromBufferAttribute(nn, i); else _n.set(0, 1, 0);
    fn(_v, _n, i);
    p.setXYZ(i, _v.x, _v.y, _v.z);
  }
  p.needsUpdate = true;
  if (!keepNormals) smoothNormals(g);
  return g;
}
/** vertex normals that ignore UV seams (welds by position) — avoids visible seams after deformation. */
export function smoothNormals(g) {
  g.computeVertexNormals();
  const p = g.attributes.position, n = g.attributes.normal;
  const map = new Map();
  const key = (i) => `${Math.round(p.getX(i) * 1e5)},${Math.round(p.getY(i) * 1e5)},${Math.round(p.getZ(i) * 1e5)}`;
  for (let i = 0; i < p.count; i++) {
    const k = key(i); let e = map.get(k);
    if (!e) { e = [0, 0, 0]; map.set(k, e); }
    e[0] += n.getX(i); e[1] += n.getY(i); e[2] += n.getZ(i);
  }
  for (let i = 0; i < p.count; i++) {
    const e = map.get(key(i)); _n.set(e[0], e[1], e[2]).normalize(); n.setXYZ(i, _n.x, _n.y, _n.z);
  }
  n.needsUpdate = true;
  return g;
}
export function flatNormals(g) {
  const ng = g.index ? g.toNonIndexed() : g;
  ng.computeVertexNormals();
  return ng;
}
/** organic lumpiness: displace along normal by fbm(position*freq)*amp */
export const lumpy = (g, amp, freq, seed = 0, oct = 3) =>
  deform(g, (v, n) => { const d = fbm(v.x * freq + seed, v.y * freq + seed * 1.7, v.z * freq - seed, oct) * amp; v.addScaledVector(n, d); });
/** squash everything below y=yCut toward yCut (flat bottom resting on the floor) */
export const flatBottom = (g, yCut, soft = 0) => deform(g, (v) => { if (v.y < yCut) v.y = yCut + (v.y - yCut) * soft; });
export const bendX = (g, k) => deform(g, (v) => { v.y += k * v.x * v.x; });         // parabolic bend along x (kick tails etc.)

// ------------------------------------------------------------------ colors
const _c = new THREE.Color();
export function col(c) { // hex / css / [r,g,b] (sRGB) -> linear [r,g,b]
  if (Array.isArray(c)) { _c.setRGB(c[0], c[1], c[2], THREE.SRGBColorSpace); } else _c.set(c);
  return [_c.r, _c.g, _c.b];
}

// ------------------------------------------------------------------ part builder
const _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(), _t = new THREE.Vector3();

function ensureIndex(g) {
  if (g.index) return g;
  const n = g.attributes.position.count;
  const idx = new (n > 65535 ? Uint32Array : Uint16Array)(n);
  for (let i = 0; i < n; i++) idx[i] = i;
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  return g;
}

/**
 * Parts: add(geometry, opts) collects coloured parts, build(size) merges + normalises.
 * opts: color (hex|css|[r,g,b] sRGB), tint (1 = multiplied by the per-instance colour, default 1),
 *       rough (-1 = material default), metal (-1 = material default), pos [x,y,z], rot [x,y,z] (radians, XYZ), scale (n | [x,y,z]),
 *       colorFn(p: Vector3 (part-local, before transform), n) -> color | null (per-vertex override, returns hex/[r,g,b])
 *       flat (faceted normals)
 */
export class Parts {
  constructor() { this.list = []; }
  add(geo, o = {}) {
    let g = geo;
    if (o.flat) g = flatNormals(g);
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k);
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    const n = g.attributes.position.count;
    const base = col(o.color ?? 0xffffff);
    const colors = new Float32Array(n * 3), surf = new Float32Array(n * 4);
    const tint = o.tint ?? 1, rough = o.rough ?? -1, metal = o.metal ?? -1;
    for (let i = 0; i < n; i++) {
      let c = base;
      if (o.colorFn) {
        _v.fromBufferAttribute(g.attributes.position, i); _n.fromBufferAttribute(g.attributes.normal, i);
        const r = o.colorFn(_v, _n); if (r != null) c = col(r);
      }
      colors[i * 3] = c[0]; colors[i * 3 + 1] = c[1]; colors[i * 3 + 2] = c[2];
      surf[i * 4] = tint; surf[i * 4 + 1] = rough; surf[i * 4 + 2] = metal; surf[i * 4 + 3] = 0;
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    g.setAttribute('aSurf', new THREE.BufferAttribute(surf, 4));
    const sc = o.scale ?? 1;
    _s.set(...(Array.isArray(sc) ? sc : [sc, sc, sc]));
    _e.set(...(o.rot || [0, 0, 0]));
    _q.setFromEuler(_e);
    _t.set(...(o.pos || [0, 0, 0]));
    _m4.compose(_t, _q, _s);
    g.applyMatrix4(_m4);
    this.list.push(ensureIndex(g));
    return this;
  }
  /** merge, rest the bottom on y=0, centre x/z, scale so the bounding-sphere diameter == size. post(g) can deform the result. */
  build(size, post) {
    let g = mergeGeometries(this.list, false);
    if (!g) throw new Error('mergeGeometries failed');
    if (post) post(g);
    g.computeBoundingBox();
    const bb = g.boundingBox, c = bb.getCenter(new THREE.Vector3());
    g.translate(-c.x, -bb.min.y, -c.z);
    const diam = boundingDiameter(g);
    g.scale(size / diam, size / diam, size / diam);
    g.computeBoundingBox(); g.computeBoundingSphere();
    // UVs in meters (box projection by dominant normal axis) + inverse size for the dissolve-noise scale
    const p = g.attributes.position, nn = g.attributes.normal, uv = g.attributes.uv, sf = g.attributes.aSurf;
    for (let i = 0; i < p.count; i++) {
      const ax = Math.abs(nn.getX(i)), ay = Math.abs(nn.getY(i)), az = Math.abs(nn.getZ(i));
      if (ay >= ax && ay >= az) uv.setXY(i, p.getX(i), p.getZ(i));
      else if (ax >= az) uv.setXY(i, p.getZ(i), p.getY(i));
      else uv.setXY(i, p.getX(i), p.getY(i));
      sf.setW(i, 1 / size);
    }
    for (const part of this.list) part.dispose();
    this.list.length = 0;
    return g;
  }
}
export function boundingDiameter(g) {
  g.computeBoundingBox();
  const c = g.boundingBox.getCenter(new THREE.Vector3());
  const p = g.attributes.position; let m = 0;
  for (let i = 0; i < p.count; i++) { _v.fromBufferAttribute(p, i); m = Math.max(m, _v.distanceToSquared(c)); }
  return Math.sqrt(m) * 2;
}
