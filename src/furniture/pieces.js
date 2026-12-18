// Furniture pieces (part 1): seating, tables, lighting, storage, kitchen, decor primitives.
// Every piece is modelled in a local frame: origin on the floor at the footprint centre, front facing +Z, width along X.
import * as THREE from '../../lib/three/build/three.module.js';
import {
  rbox, cushion, pillow, box, cyl, lathe, sphere, torus, tube, slab, roundRectShape, stadiumShape, ellipseShape, pebbleShape,
  bendX, leaf, rng, artCanvas, rugTop, rugRoundTop, ART_PALETTES, setShapeDetail,
} from './shapes.js';

export const K = { B: null, q: 1, r: rng(1), books: null, chairs: {} };
export function initPieces(B, seed = 1) {
  K.B = B; K.q = B.detail; K.r = rng(seed); setShapeDetail(B.detail);
  K.books = B.proto('book', (f) => {
    // unit book, pivot bottom-centre, spine facing +Z; scaled per instance (thickness x, height y, depth z)
    f.add(box(0.07, 1, 1).translate(-0.465, 0.5, 0), 'paper');
    f.add(box(0.07, 1, 1).translate(0.465, 0.5, 0), 'paper');
    f.add(box(1, 1, 0.06).translate(0, 0.5, 0.47), 'paper');
    f.add(box(0.86, 0.96, 0.93).translate(0, 0.5, -0.025), 'fabric_cotton', 0xf1ead8);
  }, { instanceTint: 'paper' });
}
const q = () => K.q;
const seg = (hi, lo = Math.max(6, Math.round(hi / 2))) => (K.q >= 0.9 ? hi : K.q >= 0.6 ? Math.round((hi + lo) / 2) : lo);

// palettes ---------------------------------------------------------------
export const COL = {
  boucle: 0xebe3d4, oat: 0xd6c9b3, sand: 0xc8b496, stone: 0xb9ad9b, terracotta: 0xa8603f, rust: 0x9a4a2c, olive: 0x68693f,
  sage: 0x8e9a84, ink: 0x2c3a4a, charcoal: 0x4b4845, cream: 0xf1ebe0, blush: 0xd9a693, mustard: 0xc99a3c, moss: 0x55613d,
  white: 0xf6f4ef, linenWhite: 0xefe9de, taupe: 0x9d8f7e, cocoa: 0x6b4c3b, sky: 0x9fc3d6, mint: 0xa9d3bd, lemon: 0xf2d16b,
  coral: 0xee8c6e, lilac: 0xb7a6d4,
};
const BOOK_COLS = [0xe8e0cf, 0x2c3a4a, 0xa8603f, 0x68693f, 0xd9c7a1, 0x1f1f22, 0x8e9a84, 0xb5463a, 0xefe9de, 0x7a6a58, 0xc99a3c, 0x3d5a73, 0xd9a693, 0x4b4845];

// ------------------------------------------------------------------ books + objects
/** upright row of books from x0 to x1 (local), standing on y, depth ~d; returns x used */
export function bookRow(f, x0, x1, y, dMax = 0.24, hMax = 0.3, seedOff = 0, lean = true) {
  const r = K.r; let x = x0;
  while (x < x1 - 0.02) {
    const t = r.range(0.018, 0.05), h = r.range(0.62, 1) * hMax, d = Math.min(dMax, h * r.range(0.7, 0.85));
    if (x + t > x1) break;
    f.at(x + t / 2, y, -dMax / 2 + d / 2 + (dMax - d) * 0.9, 0).protoScaled(K.books, t, h, d, r.pick(BOOK_COLS));
    x += t + r.range(0, 0.003);
  }
  if (lean && x1 - x > 0.1 && r() < 0.6) {   // a leaning book at the end
    const t = 0.03, h = hMax * 0.8, d = Math.min(dMax, h * 0.75), a = 0.3;
    const fx = f.at(x + 0.02 + Math.sin(a) * h, y, -dMax / 2 + d / 2 + (dMax - d) * 0.9, 0); const m = new THREE.Matrix4().makeRotationZ(a);
    fx.m.multiply(m); fx.protoScaled(K.books, t, h, d, r.pick(BOOK_COLS));
  }
  return x;
}
export function bookStack(f, x, z, y, n, w = 0.24, l = 0.3) {
  const r = K.r; let yy = y;
  for (let i = 0; i < n; i++) {
    const t = r.range(0.02, 0.045), ww = w * r.range(0.85, 1), ll = l * r.range(0.85, 1);
    const fb = f.at(x + r.range(-0.01, 0.01), 0, z, r.range(-0.12, 0.12)).at(ww / 2, yy + t / 2, 0);
    fb.m.multiply(new THREE.Matrix4().makeRotationZ(Math.PI / 2));
    fb.protoScaled(K.books, t, ww, ll, r.pick(BOOK_COLS));
    yy += t;
  }
  return yy;
}
export function vase(f, x, y, z, h = 0.3, key = 'ceramic_glaze', tint = COL.stone, style = 0) {
  const s = h;
  const prof = style === 0 ? [[0, 0], [0.12, 0], [0.16, 0.25], [0.15, 0.55], [0.07, 0.82], [0.06, 0.95], [0.075, 1], [0.065, 1], [0.05, 0.9]]
    : style === 1 ? [[0, 0], [0.18, 0], [0.26, 0.2], [0.27, 0.45], [0.18, 0.75], [0.12, 0.85], [0.13, 0.9], [0.1, 0.9]]
      : [[0, 0], [0.2, 0], [0.22, 0.05], [0.24, 0.5], [0.2, 0.52], [0.18, 0.1]];
  f.add(lathe(prof.map(([a, b]) => [a * s, b * s]), seg(20, 10)).translate(x, y, z), key, tint);
}
export function bowl(f, x, y, z, rr = 0.15, key = 'ceramic_glaze', tint = COL.cream) {
  f.add(lathe([[0, 0], [rr * 0.45, 0], [rr * 0.8, rr * 0.25], [rr, rr * 0.5], [rr * 0.96, rr * 0.52], [rr * 0.75, rr * 0.3], [rr * 0.4, rr * 0.08], [0, rr * 0.08]], seg(24, 12)).translate(x, y, z), key, tint);
}
export function branches(f, x, y, z, h = 0.7, seed = 4) {
  const r = rng(seed);
  for (let i = 0; i < 4; i++) {
    const a = r() * 6.28, l = h * r.range(0.6, 1);
    const p0 = [x, y, z], p1 = [x + Math.cos(a) * 0.05, y + l * 0.5, z + Math.sin(a) * 0.05], p2 = [x + Math.cos(a) * 0.18 * r(), y + l, z + Math.sin(a) * 0.18 * r()];
    f.add(tube([p0, p1, p2], 0.005, 8, 4), 'wood_walnut');
    if (q() > 0.5) for (let k = 0; k < 8; k++) {
      const t = 0.5 + 0.5 * r(), px = p1[0] + (p2[0] - p1[0]) * t, py = p1[1] + (p2[1] - p1[1]) * t, pz = p1[2] + (p2[2] - p1[2]) * t;
      const g = leaf(0.06, 0.025, { seg: 3, droop: 0.2 }).rotateX(-r.range(0.2, 1)).rotateY(r() * 6.28).translate(px, py, pz);
      f.add(g, 'plant_leaf', r.pick([0x6f7f45, 0x8a8f50, 0x5b6b3a]));
    }
  }
}
export function sculptureSmall(f, x, y, z, s = 0.2, kind = 0) {
  if (kind === 0) f.add(sphere(s * 0.5, seg(20, 10), seg(14, 8)).scale(1, 0.8, 1).translate(x, y + s * 0.4, z), 'ceramic_glaze', COL.terracotta);
  else if (kind === 1) { f.add(torus(s * 0.4, s * 0.1, seg(10, 6), seg(28, 14)).translate(x, y + s * 0.5, z), 'metal_brass'); f.add(box(s * 0.5, s * 0.06, s * 0.3).translate(x, y + 0.03, z), 'marble_black'); }
  else { let yy = y; for (let i = 0; i < 3; i++) { const rr = s * (0.35 - i * 0.08); f.add(sphere(rr, seg(16, 8), seg(10, 6)).scale(1, 0.55, 1).translate(x, yy + rr * 0.5, z), 'stone_travertine', [0xd8c7ad, 0x9d8f7e, 0x4b4845][i]); yy += rr * 1.05; } }
}
export function candle(f, x, y, z) { f.add(cyl(0.035, 0.035, 0.09, 12).translate(x, y, z), 'ceramic_white'); }

// ------------------------------------------------------------------ seating
/** straight modular sofa. o: { w, d, arms:[l,r], back, tint, pillows: [hex...], legs } */
export function sofa(f, o = {}) {
  const w = o.w ?? 2.4, d = o.d ?? 1.05, tint = o.tint ?? COL.boucle, fab = o.fab ?? 'fabric_boucle';
  const armL = o.arms ? o.arms[0] : true, armR = o.arms ? o.arms[1] : true, back = o.back !== false;
  const aw = 0.24, backT = back ? 0.22 : 0, seatY = 0.27;
  const x0 = -w / 2 + (armL ? aw : 0), x1 = w / 2 - (armR ? aw : 0), iw = x1 - x0;
  f.add(box(w - 0.12, 0.06, d - 0.12).translate(0, 0.03, 0), 'wood_black');
  f.add(cushion(w, 0.21, d, { r: 0.06, puff: [0, 0.008, 0], q: q(), seed: 3, skip: ['-y'], wrinkle: 0.002 }).translate(0, 0.06 + 0.105, 0), fab, tint);
  for (const [on, sx] of [[armL, -1], [armR, 1]]) if (on) {
    f.add(cushion(aw, 0.6, d, { r: 0.11, puff: [0.015, 0.01, 0], q: q(), seed: 9 + sx, skip: ['-y'] }).translate(sx * (w / 2 - aw / 2), 0.06 + 0.3, 0), fab, tint);
  }
  if (back) f.add(cushion(iw, 0.5, backT, { r: 0.09, puff: [0, 0.01, 0.01], q: q(), seed: 4, skip: ['-y'] }).translate((x0 + x1) / 2, 0.06 + 0.25 + 0.03, -d / 2 + backT / 2), fab, tint);
  const n = Math.max(1, Math.round(iw / 0.98)), cw = iw / n, sd = d - backT - 0.02;
  for (let i = 0; i < n; i++) {
    const cx = x0 + cw * (i + 0.5);
    f.add(cushion(cw - 0.012, 0.17, sd, { r: 0.075, puff: [0.004, 0.028, 0.006], q: q(), seed: 20 + i + (o.seed || 0), wrinkle: 0.004 }).translate(cx, seatY + 0.085, -d / 2 + backT + sd / 2 + 0.01), fab, tint);
    if (back) f.add(cushion(cw - 0.02, 0.44, 0.2, { r: 0.09, puff: [0.01, 0.01, 0.04], q: q(), seed: 40 + i + (o.seed || 0), wrinkle: 0.005 }).rotateX(-0.2).translate(cx, seatY + 0.17 + 0.2, -d / 2 + backT + 0.07), fab, tint);
  }
  // throw pillows
  const pc = o.pillows || [];
  pc.forEach((c, i) => {
    const side = i % 2 ? 1 : -1, k = Math.floor(i / 2);
    const px = side * (iw / 2 - 0.3 - k * 0.38) + (x0 + x1) / 2;
    if (!back) return;
    f.add(pillow(0.48 - k * 0.06, 0.46 - k * 0.06, 0.17, { q: q(), seed: 60 + i }).rotateX(-0.32).rotateY(side * -0.18 + (i * 0.37 % 0.2)).translate(px, seatY + 0.17 + 0.24, -d / 2 + backT + 0.2 + k * 0.05), 'fabric_linen', c);
  });
  // colliders + seat surface
  f.box(-w / 2, 0, -d / 2, w / 2, seatY + 0.19, d / 2);
  if (back) f.box(x0, 0, -d / 2, x1, 0.82, -d / 2 + backT + 0.12);
  if (armL) f.box(-w / 2, 0, -d / 2, -w / 2 + aw, 0.66, d / 2);
  if (armR) f.box(w / 2 - aw, 0, -d / 2, w / 2, 0.66, d / 2);
  f.surf('sofa', x0 + 0.05, -d / 2 + backT + 0.15, x1 - 0.05, d / 2 - 0.08, seatY + 0.2);
}

/** lounge chair: walnut frame, curved back shell, leather/fabric cushions */
export function loungeChair(f, o = {}) {
  const key = o.key ?? 'leather_cognac', tint = o.tint;
  const W = 0.78, D = 0.8;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const lx = sx * (W / 2 - 0.06), lz = sz * (D / 2 - 0.08);
    f.add(cyl(0.018, 0.024, 0.3, 10).translate(lx, 0, lz), 'wood_walnut');
  }
  f.add(rbox(W, 0.05, D - 0.06, 0.02, { rs: 2 }).translate(0, 0.32, 0), 'wood_walnut');
  f.add(cushion(W - 0.1, 0.12, D - 0.16, { r: 0.05, puff: [0, 0.02, 0], q: q(), seed: 71 }).translate(0, 0.41, 0.04), key, tint);
  // back shell: bent plywood
  const shell = bendX(rbox(W + 0.08, 0.6, 0.035, 0.015, { rs: 2, mi: 8, miScale: true }), 0.55);
  f.add(shell.rotateX(-0.3).translate(0, 0.66, -D / 2 + 0.06), 'wood_walnut');
  f.add(cushion(W - 0.14, 0.5, 0.11, { r: 0.05, puff: [0, 0, 0.03], q: q(), seed: 72 }).rotateX(-0.3).translate(0, 0.68, -D / 2 + 0.16), key, tint);
  for (const sx of [-1, 1]) {
    f.add(rbox(0.06, 0.04, D - 0.12, 0.015, { rs: 2 }).translate(sx * (W / 2 + 0.0), 0.58, 0.02), 'wood_walnut');
    f.add(cyl(0.014, 0.014, 0.22, 8).translate(sx * (W / 2), 0.36, D / 2 - 0.12), 'wood_walnut');
  }
  f.box(-W / 2 - 0.03, 0, -D / 2, W / 2 + 0.03, 0.5, D / 2);
  f.box(-W / 2, 0, -D / 2, W / 2, 0.95, -D / 2 + 0.22);
}

/** simple armless dining chair (prototype content) */
export function diningChairGeom(f, o = {}) {
  const fab = o.fab ?? 'fabric_linen', tint = o.tint ?? COL.oat;
  const W = 0.5, D = 0.52, sh = 0.46;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const top = sz < 0 ? 0.82 : sh - 0.03;
    f.add(cyl(0.016, 0.02, top, 10).translate(sx * (W / 2 - 0.035), 0, sz * (D / 2 - 0.04)), 'wood_walnut');
  }
  f.add(rbox(W - 0.03, 0.04, D - 0.04, 0.012, { rs: 2 }).translate(0, sh - 0.05, 0), 'wood_walnut');
  f.add(cushion(W - 0.02, 0.06, D - 0.03, { r: 0.025, puff: [0, 0.012, 0], q: q(), seed: 81 }).translate(0, sh, 0.01), fab, tint);
  const back = bendX(rbox(W - 0.02, 0.2, 0.025, 0.01, { rs: 2, mi: 6, miScale: true }), 0.45);
  f.add(back.rotateX(-0.12).translate(0, 0.72, -D / 2 + 0.02), 'wood_walnut');
  f.add(rbox(W - 0.06, 0.02, 0.02, 0.006).translate(0, 0.14, D / 2 - 0.04), 'wood_walnut');
  f.add(rbox(W - 0.06, 0.02, 0.02, 0.006).translate(0, 0.14, -D / 2 + 0.04), 'wood_walnut');
}

export function barStoolGeom(f) {
  const sh = 0.66;
  f.add(cushion(0.42, 0.06, 0.4, { r: 0.028, puff: [0, 0.01, 0], q: q(), seed: 91 }).translate(0, sh, 0), 'leather_cognac');
  f.add(rbox(0.4, 0.02, 0.38, 0.008).translate(0, sh - 0.04, 0), 'metal_black');
  const back = bendX(rbox(0.38, 0.09, 0.02, 0.008, { rs: 2, mi: 6, miScale: true }), 0.3);
  f.add(back.translate(0, sh + 0.16, -0.18), 'leather_cognac');
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const p0 = [sx * 0.2, 0, sz * 0.19], p1 = [sx * 0.165, sh - 0.05, sz * 0.165];
    f.add(tube([p0, [(p0[0] + p1[0]) / 2, sh / 2, (p0[2] + p1[2]) / 2], p1], 0.011, 4, 6), 'metal_black');
  }
  f.add(torus(0.185, 0.009, 6, seg(28, 14)).rotateX(Math.PI / 2).translate(0, 0.26, 0), 'metal_brass');
  for (const sx of [-1, 1]) f.add(cyl(0.008, 0.008, 0.16, 6).translate(sx * 0.15, sh + 0.02, -0.18), 'metal_black');
}

export function benchUph(f, o = {}) {
  const w = o.w ?? 1.4, d = o.d ?? 0.42, h = o.h ?? 0.45;
  for (const sx of [-1, 1]) {
    f.add(rbox(0.04, h - 0.08, d - 0.06, 0.012).translate(sx * (w / 2 - 0.08), (h - 0.08) / 2, 0), 'wood_walnut');
  }
  f.add(rbox(w - 0.12, 0.03, 0.04, 0.01).translate(0, 0.12, 0), 'wood_walnut');
  f.add(cushion(w, 0.1, d, { r: 0.04, puff: [0, 0.015, 0], q: q(), seed: 33 }).translate(0, h - 0.05, 0), o.fab ?? 'fabric_boucle', o.tint ?? COL.oat);
  f.box(-w / 2, 0, -d / 2, w / 2, h, d / 2);
  f.surf('sofa', -w / 2 + 0.05, -d / 2 + 0.05, w / 2 - 0.05, d / 2 - 0.05, h + 0.01);
}
export function benchWood(f, o = {}) {
  const w = o.w ?? 1.6, d = o.d ?? 0.38, h = o.h ?? 0.44, key = o.key ?? 'wood_oak';
  const n = Math.round(d / 0.06);
  for (let i = 0; i < n; i++) f.add(rbox(w, 0.04, d / n - 0.008, 0.008).translate(0, h - 0.02, -d / 2 + (i + 0.5) * d / n), key);
  for (const sx of [-1, 1]) f.add(rbox(0.05, h - 0.04, d - 0.04, 0.008).translate(sx * (w / 2 - 0.12), (h - 0.04) / 2, 0), 'metal_black');
  f.box(-w / 2, 0, -d / 2, w / 2, h, d / 2);
  f.surf('table', -w / 2 + 0.05, -d / 2 + 0.04, w / 2 - 0.05, d / 2 - 0.04, h);
}

/** daybed: walnut frame, thick mattress cushion, round bolsters at both ends, folded throw */
export function daybed(f, o = {}) {
  const w = o.w ?? 2.1, d = o.d ?? 0.82, fab = o.fab ?? 'fabric_boucle', tint = o.tint ?? COL.cream;
  f.add(box(w - 0.16, 0.08, d - 0.16).translate(0, 0.04, 0), 'wood_black');
  f.add(rbox(w, 0.18, d, 0.02, { rs: 2 }).translate(0, 0.08 + 0.09, 0), 'wood_walnut');
  f.add(cushion(w - 0.06, 0.16, d - 0.06, { r: 0.06, puff: [0.005, 0.022, 0.005], q: q(), seed: 140, wrinkle: 0.003 }).translate(0, 0.26 + 0.08, 0), fab, tint);
  for (const sx of [-1, 1]) {
    const bol = cyl(0.11, 0.11, d - 0.14, seg(24, 12)).rotateX(Math.PI / 2).translate(0, 0, -(d - 0.14) / 2);
    f.add(bol.translate(sx * (w / 2 - 0.15), 0.42 + 0.11, 0), fab, tint);
    for (const sz of [-1, 1]) f.add(sphere(0.105, seg(16, 8), seg(8, 4)).scale(1, 1, 0.25).translate(sx * (w / 2 - 0.15), 0.53, sz * (d - 0.14) / 2), fab, tint);
  }
  f.add(cushion(0.55, 0.05, d * 0.9, { r: 0.022, puff: [0, 0.008, 0], q: q(), seed: 141, wrinkle: 0.004 }).rotateY(0.04).translate(w * 0.18, 0.445, 0), 'fabric_wool', o.throwTint ?? COL.rust);
  f.add(pillow(0.5, 0.36, 0.16, { q: q(), seed: 142 }).rotateX(-0.25).rotateY(0.5).translate(-w / 2 + 0.42, 0.62, -0.08), 'fabric_linen', COL.sand);
  f.box(-w / 2, 0, -d / 2, w / 2, 0.45, d / 2);
  f.surf('sofa', -w / 2 + 0.3, -d / 2 + 0.06, w / 2 - 0.3, d / 2 - 0.06, 0.45);
}

// ------------------------------------------------------------------ tables
export function coffeeTable(f, o = {}) {
  const w = o.w ?? 1.5, d = o.d ?? 0.9, h = 0.36;
  f.add(slab(pebbleShape(w, d, o.seed ?? 3, seg(72, 36)), 0.07, 0.015, 24, seg(4, 2)).translate(0, h - 0.07, 0), 'stone_travertine', 0xdccbb0);
  f.add(slab(ellipseShape(w * 0.38, d * 0.42, seg(40, 20)), h - 0.07, 0.008, 12, 1).translate(-w * 0.2, 0, 0), 'stone_travertine', 0xcfbb9c);
  f.add(slab(ellipseShape(w * 0.3, d * 0.36, seg(40, 20)), h - 0.07, 0.008, 12, 1).translate(w * 0.24, 0, 0.02), 'stone_travertine', 0xcfbb9c);
  f.box(-w / 2, 0, -d / 2, w / 2, h, d / 2);
  f.surf('table', -w / 2 + 0.1, -d / 2 + 0.08, w / 2 - 0.1, d / 2 - 0.08, h);
  if (q() > 0.3) { bookStack(f, -0.3, -0.12, h, 3, 0.26, 0.34); bowl(f, 0.3, h, 0.05, 0.16, 'ceramic_glaze', 0x3c3a36); }
  if (q() > 0.6) { vase(f, 0.05, h, -0.2, 0.18, 'ceramic_glaze', COL.terracotta, 1); }
}
export function sideTable(f, o = {}) {
  const r = o.r ?? 0.24, h = o.h ?? 0.5, key = o.key ?? 'wood_walnut';
  f.add(lathe([[0, 0], [r * 0.7, 0], [r * 0.62, h * 0.5], [r * 0.75, h - 0.03], [r, h - 0.03], [r, h], [0, h]], seg(32, 14)), key, o.tint);
  f.cyl(0, 0, r, 0, h);
  f.surf('table', -r * 0.65, -r * 0.65, r * 0.65, r * 0.65, h);
  if (o.lamp) tableLamp(f.at(0, h, 0), { h: 0.48 });
  else if (q() > 0.5) { candle(f, -0.06, h, 0.05); bookStack(f, 0.04, -0.02, h, 2, 0.16, 0.22); }
}
export function diningTable(f, o = {}) {
  const w = o.w ?? 3.0, d = o.d ?? 1.1, h = 0.75;
  f.add(slab(roundRectShape(w, d, 0.12), 0.05, 0.012, 12, seg(3, 1)).translate(0, h - 0.05, 0), 'wood_oak');
  for (const sx of [-1, 1]) {
    f.add(rbox(0.16, h - 0.05, d * 0.62, 0.05, { rs: seg(3, 1), taper: 1.15 }).translate(sx * w * 0.3, (h - 0.05) / 2, 0), 'stone_travertine', 0xd2c1a5);
    f.box(sx * w * 0.3 - 0.1, 0, -d * 0.36, sx * w * 0.3 + 0.1, h, d * 0.36);
  }
  f.box(-w / 2, h - 0.06, -d / 2, w / 2, h, d / 2, { crawl: true });   // open underneath: small Pomu can roll under the table
  f.surf('table', -w / 2 + 0.06, -d / 2 + 0.06, w / 2 - 0.06, d / 2 - 0.06, h);
  if (q() > 0.3) {
    vase(f, 0, h, 0, 0.34, 'ceramic_glaze', COL.cream, 0); branches(f, 0, h + 0.3, 0, 0.6, 12);
    bowl(f, 0.7, h, 0.05, 0.18, 'wood_walnut');
    if (q() > 0.6) for (let i = 0; i < 5; i++) f.add(sphere(0.04, 10, 8).translate(0.7 + Math.cos(i * 1.3) * 0.07, h + 0.07, 0.05 + Math.sin(i * 1.3) * 0.07), 'ceramic_glaze', [0xe0802c, 0xd9a43a, 0x9db04a][i % 3]);
    candle(f, -0.6, h, 0.06); candle(f, -0.72, h, -0.04);
  }
}

// ------------------------------------------------------------------ lighting objects (emissive; register lamps)
export function tableLamp(f, o = {}) {
  const h = o.h ?? 0.5;
  f.add(lathe([[0, 0], [0.07, 0], [0.11, 0.08], [0.1, 0.2], [0.05, 0.27], [0.02, 0.29], [0, 0.29]], seg(20, 10)).scale(h / 0.5, h / 0.5, h / 0.5), 'ceramic_glaze', o.tint ?? 0xb7a48a);
  f.add(cyl(0.006, 0.006, h * 0.2, 6).translate(0, h * 0.56, 0), 'metal_brass');
  f.add(cyl(0.13 * h / 0.5, 0.17 * h / 0.5, h * 0.36, seg(24, 12), true).translate(0, h * 0.64, 0), 'lamp_shade');
  f.lamp(0, h * 0.8, 0, 0xffc985, 0.6, 'table');
}
export function floorLampArc(f, o = {}) {
  const reach = o.reach ?? 1.6, H = 2.0;
  f.add(cyl(0.18, 0.18, 0.04, seg(28, 14)).translate(0, 0, 0), 'marble_black');
  f.add(tube([[0, 0.04, 0], [0, 1.3, 0], [reach * 0.25, H, 0], [reach * 0.8, H - 0.1, 0], [reach, H - 0.4, 0]], 0.01, seg(30, 14), 6), 'metal_brass');
  f.add(lathe([[0.01, 0.2], [0.06, 0.18], [0.14, 0.06], [0.17, 0]], seg(24, 12)).translate(reach, H - 0.62, 0), 'metal_brass');
  f.add(sphere(0.05, 10, 8).translate(reach, H - 0.58, 0), 'bulb_warm');
  f.cyl(0, 0, 0.18, 0, 1.9);
  f.lamp(reach, H - 0.6, 0, 0xffc985, 1.0, 'floor');
}
export function floorLampPaper(f, o = {}) {
  const h = o.h ?? 1.5;
  for (const a of [0.4, 2.5, 4.6]) f.add(cyl(0.008, 0.008, h * 0.2, 6).translate(Math.cos(a) * 0.12, 0, Math.sin(a) * 0.12), 'metal_black');
  const prof = []; for (let i = 0; i <= 12; i++) { const t = i / 12; prof.push([0.2 + 0.04 * Math.sin(t * Math.PI) + 0.012 * Math.sin(t * Math.PI * 12), t * h * 0.78]); }
  f.add(lathe(prof, seg(28, 14)).translate(0, h * 0.2, 0), 'lamp_shade');
  f.cyl(0, 0, 0.22, 0, h);
  f.lamp(0, h * 0.6, 0, 0xffd3a0, 1.0, 'floor');
}
export function pendantGlobe(f, drop, r = 0.15) {
  // f at the ceiling point (y = ceiling), hangs down `drop`
  f.add(cyl(0.06, 0.06, 0.03, 16).translate(0, -0.03, 0), 'metal_brass');
  f.add(cyl(0.004, 0.004, drop - r, 4).translate(0, -drop + r, 0), 'metal_black');
  f.add(cyl(0.03, 0.025, 0.05, 12).translate(0, -drop + r * 0.9, 0), 'metal_brass');
  f.add(sphere(r, seg(24, 12), seg(16, 10)).translate(0, -drop, 0), 'lamp_shade');
  f.lamp(0, -drop, 0, 0xffc985, 1.2, 'pendant');
}
export function linearPendant(f, drop, len = 1.8) {
  for (const sx of [-1, 1]) { f.add(cyl(0.035, 0.035, 0.02, 12).translate(sx * len * 0.4, -0.02, 0), 'metal_black'); f.add(cyl(0.002, 0.002, drop, 3).translate(sx * len * 0.4, -drop, 0), 'metal_black'); }
  f.add(rbox(len, 0.05, 0.07, 0.012).translate(0, -drop - 0.025, 0), 'metal_brass');
  f.add(box(len - 0.06, 0.004, 0.035).translate(0, -drop - 0.052, 0), 'led_strip');
  f.lamp(0, -drop - 0.06, 0, 0xffd1a0, 1.4, 'linear');
}
export function sconce(f) {   // wall sconce, back on the wall at local z = 0
  f.add(cyl(0.05, 0.05, 0.015, 16).rotateX(Math.PI / 2).translate(0, 0, 0.008), 'metal_brass');
  f.add(sphere(0.075, seg(18, 10), seg(12, 8)).translate(0, 0, 0.1), 'lamp_shade');
  f.lamp(0, 0, 0.1, 0xffc985, 0.5, 'sconce');
}

// ------------------------------------------------------------------ storage
/** open shelving unit with contents. o: { w, h, d, cols, rows, key, fill(0..1) } */
export function shelving(f, o = {}) {
  const w = o.w ?? 2.4, h = o.h ?? 2.2, d = o.d ?? 0.38, cols = o.cols ?? 3, rows = o.rows ?? 5, key = o.key ?? 'wood_walnut';
  const t = 0.03, r = K.r;
  for (const sx of [-1, 1]) f.add(box(t, h, d).translate(sx * (w / 2 - t / 2), h / 2, 0), key);
  for (let c = 1; c < cols; c++) f.add(box(t, h - 0.1, d - 0.01).translate(-w / 2 + (w / cols) * c, h / 2 - 0.05 + 0.05, 0), key);
  const rh = (h - 0.1) / rows;
  for (let i = 0; i <= rows; i++) f.add(box(w, t, d).translate(0, 0.08 + i * rh - (i === rows ? t / 2 : 0), 0), key);
  f.add(box(w - 0.02, 0.08, d - 0.04).translate(0, 0.04, -0.01), 'wood_black');
  if (o.back !== false) f.add(box(w - 0.02, h - 0.1, 0.012).translate(0, h / 2 + 0.04, -d / 2 + 0.006), o.backKey ?? key);
  if (o.led) for (let i = 1; i <= rows; i++) f.add(box(w - 0.08, 0.004, 0.012).translate(0, 0.08 + i * rh - t / 2 - 0.003, d / 2 - 0.03), 'led_strip');
  f.box(-w / 2, 0, -d / 2, w / 2, h, d / 2);
  const fill = (o.fill ?? 1) * Math.min(1, q() * q() + 0.1);
  const cw = w / cols;
  for (let i = 0; i < rows; i++) {
    const y = 0.08 + i * rh + t / 2;
    for (let c = 0; c < cols; c++) {
      const x0 = -w / 2 + c * cw + t + 0.01, x1 = x0 + cw - 2 * t - 0.02, mid = (x0 + x1) / 2;
      f.surf('shelf', x0, -d / 2 + 0.05, x1, d / 2 - 0.03, y);
      if (r() > fill) continue;
      const kind = o.books ? (r() < 0.85 ? 0 : r.int(1, 3)) : r.int(0, 4);
      const fs = f.at(0, 0, 0.0);
      if (kind === 0) {
        const end = bookRow(fs, x0, x1 - (r() < 0.5 ? r.range(0.1, cw * 0.4) : 0), y, d - 0.06, Math.min(rh - 0.04, 0.34));
        if (end < x1 - 0.18 && r() < 0.6) vase(fs, (end + x1) / 2 + 0.02, y, 0, Math.min(0.2, rh * 0.55), 'ceramic_glaze', r.pick([COL.terracotta, COL.cream, 0x3c3a36, COL.sage]), r.int(0, 1));
      } else if (kind === 1) {
        const top = bookStack(fs, mid - 0.05, 0, y, r.int(2, 4), 0.2, 0.26);
        if (r() < 0.7) sculptureSmall(fs, mid - 0.05, top, 0, 0.12, r.int(0, 2));
      } else if (kind === 2) { vase(fs, mid - cw * 0.15, y, 0, Math.min(0.3, rh * 0.8), 'ceramic_glaze', r.pick([COL.cream, COL.stone, COL.terracotta]), 0); bowl(fs, mid + cw * 0.18, y, 0, 0.1, 'ceramic_glaze', 0x3c3a36); }
      else if (kind === 3) { sculptureSmall(fs, mid, y, 0, Math.min(0.25, rh * 0.7), r.int(0, 2)); }
      else { photoFrame(fs, mid, y, -0.05, 0.18, 0.24); candle(fs, mid + 0.18, y, 0.02); }
    }
  }
}
export function photoFrame(f, x, y, z, w = 0.2, h = 0.25) {
  const fr = f.at(x, y, z, 0);
  fr.add(rbox(w, h, 0.02, 0.004).rotateX(-0.12).translate(0, h / 2, 0), 'wood_black');
  fr.add(artCanvas(w - 0.04, h - 0.04, K.r.pick(['field', 'horizon', 'arcs']), K.r.pick(ART_PALETTES), K.r.int(1, 999), 0.3).map((g) => g.rotateX(-0.12).translate(0, h / 2 + 0.001, 0.012)), 'paper');
}

/** low credenza / media console with fluted fronts. o: { w, h, d, key, top } */
export function credenza(f, o = {}) {
  const w = o.w ?? 2.6, h = o.h ?? 0.5, d = o.d ?? 0.45, key = o.key ?? 'wood_walnut';
  f.add(box(w - 0.08, 0.08, d - 0.08).translate(0, 0.04, -0.02), 'wood_black');
  f.add(rbox(w, h - 0.1, d - 0.02, 0.006, { skip: ['-y'] }).translate(0, 0.08 + (h - 0.1) / 2, -0.01), key);
  f.add(rbox(w + 0.01, 0.025, d, 0.006).translate(0, h - 0.0125, 0), o.top ?? 'stone_travertine', o.topTint);
  // fluted fronts: half-round ribs
  const ribs = Math.round((w - 0.04) / (q() >= 0.6 ? 0.03 : 0.06)), rw = (w - 0.04) / ribs;
  const rib = cyl(rw * 0.5, rw * 0.5, h - 0.14, q() >= 0.9 ? 8 : 5, true);
  rib.scale(1, 1, 0.5);
  for (let i = 0; i < ribs; i++) f.add(rib.clone().translate(-w / 2 + 0.02 + rw * (i + 0.5), 0.1, d / 2 - 0.02), key);
  const doors = Math.max(2, Math.round(w / 0.65));
  for (let i = 1; i < doors; i++) f.add(box(0.004, h - 0.13, 0.01).translate(-w / 2 + (w / doors) * i, 0.1 + (h - 0.13) / 2, d / 2 - 0.018 + 0.005), 'wood_black');
  f.box(-w / 2, 0, -d / 2, w / 2, h, d / 2);
  f.surf('counter', -w / 2 + 0.04, -d / 2 + 0.04, w / 2 - 0.04, d / 2 - 0.04, h);
}
export function tv(f, o = {}) {   // wall-mounted TV: back at local z = 0, centre at local y
  const w = o.w ?? 1.9, h = w * 0.5625;
  f.add(rbox(w, h, 0.03, 0.004).translate(0, 0, 0.03), 'metal_black');
  f.add(box(w - 0.012, h - 0.012, 0.002).translate(0, 0, 0.0455), o.on ? 'screen_on' : 'screen_off');
  f.add(box(w * 0.4, h * 0.4, 0.03).translate(0, 0, 0.015), 'metal_black');
}
export function soundbar(f, w = 1.0) { f.add(rbox(w, 0.06, 0.1, 0.02).translate(0, 0.03, 0), 'fabric_wool', 0x2a2a2c); }
export function gameConsole(f) {
  f.add(rbox(0.1, 0.32, 0.26, 0.02).translate(0, 0.16, 0), 'plastic', 0xf0f0f0);
  f.add(box(0.105, 0.01, 0.262).translate(0, 0.15, 0), 'plastic_glossy', 0x111111);
  const pad = f.at(0.35, 0, 0.05, 0.4);
  pad.add(rbox(0.15, 0.04, 0.09, 0.02).translate(0, 0.02, 0), 'plastic', 0x1f1f22);
  for (const sx of [-1, 1]) pad.add(sphere(0.03, 10, 8).scale(1, 0.6, 1).translate(sx * 0.06, 0.02, 0.03), 'plastic', 0x1f1f22);
}

// ------------------------------------------------------------------ rugs + art + mirrors
export function rug(f, w, d, pal, style = 'border', seed = 5) {
  const t = 0.014;
  if (style === 'round') {
    f.add(rugRoundTop(w, d, pal, seed, q()).translate(0, t, 0), 'rug_wool');
    f.add(cyl(w / 2 - 0.004, w / 2, t, seg(64, 32), true).scale(1, 1, d / w), 'rug_wool', pal[1]);
    f.surf('rug', -w * 0.34, -d * 0.34, w * 0.34, d * 0.34, t);
    return;
  }
  f.add(rugTop(w, d, pal, style, seed, q()).translate(0, t, 0), 'rug_wool');
  f.add(rbox(w, t, d, 0, { skip: ['+y', '-y'] }).translate(0, t / 2, 0), 'rug_wool', pal[1]);
  f.surf('rug', -w / 2 + 0.05, -d / 2 + 0.05, w / 2 - 0.05, d / 2 - 0.05, t);
}
/** framed abstract art. Back on the wall at local z = 0, centre at local (0, y). */
export function art(f, w, h, o = {}) {
  const frame = o.frame ?? 'wood_oak', depth = o.depth ?? 0.04, fw = o.fw ?? 0.025, seed = o.seed ?? 7;
  const pal = o.pal ?? ART_PALETTES[seed % ART_PALETTES.length];
  if (frame !== 'none') {
    f.add(box(w + 2 * fw, fw, depth).translate(0, h / 2 + fw / 2, depth / 2), frame);
    f.add(box(w + 2 * fw, fw, depth).translate(0, -h / 2 - fw / 2, depth / 2), frame);
    f.add(box(fw, h, depth).translate(-w / 2 - fw / 2, 0, depth / 2), frame);
    f.add(box(fw, h, depth).translate(w / 2 + fw / 2, 0, depth / 2), frame);
    f.add(box(w, h, 0.01).translate(0, 0, 0.005), 'paper', 0xf3efe7);
  } else f.add(box(w, h, depth - 0.004).translate(0, 0, (depth - 0.004) / 2), 'paper', pal[0]);
  const mat = o.mat ?? (frame !== 'none' ? 0.06 : 0);
  f.add(artCanvas(w - 2 * mat, h - 2 * mat, o.style ?? 'field', pal, seed, q()).map((g) => g.translate(0, 0, frame !== 'none' ? depth * 0.55 : depth)), 'paper');
}
export function mirrorRound(f, r = 0.45) {
  f.add(cyl(r, r, 0.012, seg(48, 24)).rotateX(Math.PI / 2).translate(0, 0, 0.012), 'mirror');
  f.add(torus(r, 0.012, 8, seg(64, 32)).translate(0, 0, 0.014), 'metal_brass');
}
export function mirrorRect(f, w, h, r = 0.1, frameKey = 'metal_brass') {
  f.add(slab(roundRectShape(w, h, r), 0.012, 0.002, 12, 1).rotateX(Math.PI / 2).translate(0, 0, 0.004), 'mirror');
  f.add(slab(roundRectShape(w + 0.03, h + 0.03, r + 0.015), 0.01, 0.002, 12, 1).rotateX(Math.PI / 2).translate(0, 0, -0.002), frameKey);
}

// ------------------------------------------------------------------ plants
export function pot(f, o = {}) {
  const r = o.r ?? 0.25, h = o.h ?? 0.45, key = o.key ?? 'plant_pot', tint = o.tint;
  const style = o.style ?? 0;
  const prof = style === 0 ? [[0, 0], [r * 0.8, 0], [r * 0.92, 0.03], [r, h * 0.6], [r * 0.97, h], [r * 0.9, h], [r * 0.88, h * 0.9]]
    : style === 1 ? [[0, 0], [r * 0.55, 0], [r * 0.95, h * 0.35], [r, h * 0.6], [r * 0.8, h * 0.95], [r * 0.82, h], [r * 0.72, h], [r * 0.7, h * 0.92]]
      : [[0, 0], [r, 0], [r, h], [r * 0.9, h], [r * 0.9, h * 0.9]];
  f.add(lathe(prof, seg(28, 12)), key, tint);
  const sr = style === 1 ? r * 0.71 : r * 0.89;
  f.add(cyl(sr, sr, 0.01, seg(20, 10)).translate(0, h * 0.9 - 0.02, 0), 'soil');
  f.cyl(0, 0, r, 0, h);
  return h * 0.9 - 0.01;
}
/** fiddle-leaf-fig-ish tree. h total height */
export function figTree(f, o = {}) {
  const h = o.h ?? 2.0, r = rng(o.seed ?? 17), soil = pot(f, { r: 0.26, h: 0.48, style: 1, key: 'ceramic_glaze', tint: o.potTint ?? 0xe8e0d2 });
  const trunk = [[0, soil, 0], [0.03, soil + h * 0.25, 0.02], [-0.02, soil + h * 0.5, 0.0], [0.02, soil + h * 0.78, -0.02]];
  f.add(tube(trunk, 0.022, 10, 6), 'wood_walnut');
  const n = Math.round(54 * Math.max(0.35, q()));
  for (let i = 0; i < n; i++) {
    const t = 0.35 + 0.65 * (i / n), y = soil + h * 0.78 * t + r.range(-0.05, 0.1), yaw = i * 2.39996 + r.range(-0.3, 0.3);
    const L = r.range(0.22, 0.34) * (1.15 - t * 0.4), W = L * r.range(0.6, 0.75);
    const g = leaf(L, W, { seg: 5, droop: r.range(0.2, 0.5), fold: 0.35, shape: 0.6, heart: true }).rotateX(-r.range(0.1, 0.8)).rotateY(yaw).translate(Math.sin(yaw) * 0.02, y, Math.cos(yaw) * 0.02);
    f.add(g, 'plant_leaf', r.pick([0x2f5a2a, 0x3a6a31, 0x2a4f27, 0x456f38]));
  }
}
export function olive(f, o = {}) {
  const h = o.h ?? 2.2, r = rng(o.seed ?? 21);
  const soil = pot(f, { r: o.potR ?? 0.36, h: o.potH ?? 0.55, style: 0, key: o.potKey ?? 'plant_pot', tint: o.potTint ?? 0xa89a88 });
  const tips = [];
  for (let s = 0; s < 3; s++) {
    const a = s * 2.1 + r(), lean = 0.12;
    const pts = [[0, soil, 0], [Math.cos(a) * lean * 0.5, soil + h * 0.25, Math.sin(a) * lean * 0.5], [Math.cos(a) * lean, soil + h * 0.5, Math.sin(a) * lean], [Math.cos(a) * lean * 2.2, soil + h * 0.7, Math.sin(a) * lean * 2.2]];
    f.add(tube(pts, 0.028 - s * 0.006, 10, 6), 'wood_walnut', null);
    tips.push(pts[3], pts[2]);
  }
  const n = Math.round(300 * Math.max(0.3, q()));
  for (let i = 0; i < n; i++) {
    const c = tips[i % tips.length], R = h * 0.17;
    const u = r() * 6.28, v = Math.acos(r.range(-0.6, 1)), rr = R * Math.cbrt(r());
    const x = c[0] + Math.sin(v) * Math.cos(u) * rr, y = c[1] + Math.cos(v) * rr * 0.8 + 0.1, z = c[2] + Math.sin(v) * Math.sin(u) * rr;
    const g = leaf(r.range(0.09, 0.13), 0.027, { seg: 3, droop: 0.15, fold: 0.1 }).rotateX(-r.range(-0.6, 0.9)).rotateY(r() * 6.28).translate(x, y, z);
    f.add(g, 'plant_leaf', r.pick([0x6e7d55, 0x7e8b62, 0x5e6e4a, 0x8b977a]));
  }
}
export function paddlePlant(f, o = {}) {   // bird-of-paradise / banana
  const h = o.h ?? 1.8, r = rng(o.seed ?? 31), soil = pot(f, { r: 0.3, h: 0.5, style: 2, key: o.potKey ?? 'plant_pot', tint: o.potTint ?? 0x8f8172 });
  const n = Math.round(14 * Math.max(0.5, q()));
  for (let i = 0; i < n; i++) {
    const yaw = i * 2.39996 + r.range(-0.2, 0.2), tilt = r.range(0.05, 0.35), sl = h * r.range(0.45, 0.7);
    const top = [Math.sin(yaw) * sl * tilt, soil + sl, Math.cos(yaw) * sl * tilt];
    f.add(tube([[0, soil, 0], [top[0] * 0.5, soil + sl * 0.5, top[2] * 0.5], top], 0.01, 5, 4), 'plant_leaf', 0x4e6b3a);
    const L = r.range(0.5, 0.75), W = L * r.range(0.28, 0.38);
    f.add(leaf(L, W, { seg: 7, droop: r.range(0.15, 0.4), fold: 0.15, shape: 0.7, wave: true }).rotateX(-r.range(0.6, 1.2)).rotateY(yaw).translate(top[0], top[1], top[2]), 'plant_leaf', r.pick([0x2e5e33, 0x356b3a, 0x2a5530]));
  }
}
export function bladePlant(f, o = {}) {    // snake plant / grasses
  const h = o.h ?? 0.8, r = rng(o.seed ?? 41), n = Math.round((o.n ?? 22) * Math.max(0.4, q()));
  const soil = o.noPot ? (o.soilY ?? 0) : pot(f, { r: o.potR ?? 0.2, h: o.potH ?? 0.35, style: o.potStyle ?? 2, key: o.potKey ?? 'ceramic_glaze', tint: o.potTint ?? 0x34322f });
  const spread = o.spread ?? 0.12;
  for (let i = 0; i < n; i++) {
    const yaw = r() * 6.28, d = r() * spread;
    const g = leaf(h * r.range(0.6, 1), (o.w ?? 0.06) * r.range(0.7, 1.1), { seg: 5, droop: o.droop ?? -0.05, fold: 0.5, shape: 0.5 })
      .rotateX(-Math.PI / 2 + r.range(0.03, o.tilt ?? 0.25)).rotateY(yaw).translate(Math.sin(yaw) * d, soil, Math.cos(yaw) * d);
    f.add(g, 'plant_leaf', o.tint ? r.pick(o.tint) : r.pick([0x3d5a33, 0x4d6b3a, 0x5c7a45, 0x6c7f3e]));
  }
}
export function smallPlant(f, x, y, z, s = 0.25, seed = 51) {   // trailing pothos in a small pot on shelves / tables
  const r = rng(seed), fp = f.at(x, y, z, 0);
  fp.add(lathe([[0, 0], [0.07 * s / 0.25, 0], [0.09 * s / 0.25, 0.12 * s / 0.25], [0.085 * s / 0.25, 0.13 * s / 0.25]], 14), 'ceramic_glaze', r.pick([COL.cream, COL.terracotta, 0x3c3a36]));
  const n = Math.round(16 * Math.max(0.4, q()));
  for (let i = 0; i < n; i++) {
    const yaw = r() * 6.28, L = r.range(0.05, 0.08);
    fp.add(leaf(L, L * 0.75, { seg: 3, droop: r.range(0.3, 1.2), fold: 0.2, heart: true }).rotateX(-r.range(-0.4, 0.7)).rotateY(yaw).translate(Math.sin(yaw) * 0.04, 0.12 * s / 0.25 + r() * 0.05, Math.cos(yaw) * 0.04), 'plant_leaf', r.pick([0x3f7a35, 0x5a8f3c, 0x356b2c]));
  }
}
