// The mess catalog: 65 procedural item types across ITEM_TIERS. Each type builds ONE merged geometry (vertex colours,
// per-part tint flag / roughness / metalness in `aSurf`) normalised to its nominal bounding diameter `size` (meters).
// Per-instance colour (instanceColor) multiplies the parts flagged tint:1 — `palette` lists the variants.
import * as THREE from '../../lib/three/build/three.module.js';
import { tr } from '../i18n.js';
import { Parts, box, rbox, cyl, sph, ico, torus, cone, lathe, tube, capsule, extrude, deform, lumpy, flatBottom, bendX, fbm, vnoise, setDetail, getDetail } from './geo.js';

const PI = Math.PI, H = PI / 2;
// pose presets (euler XYZ applied before yaw); weights are relative
const UP = [[0, 0, 0], 1];
const SIDE = [[H, 0, 0], 1];
const SIDEZ = [[0, 0, H], 1];
const FLIP = [[PI, 0, 0], 1];

const W = 0xffffff;
const stripes = (axis, period, a, b, duty = 0.5) => (v) => (((v[axis] / period) % 1 + 1) % 1 < duty ? a : b);

// ------------------------------------------------------------------ builders: (rng) => Parts (authoring units ≈ meters)
const B = {
  // =============================== tier 0
  crumb(r) {
    const P = new Parts();
    const g = ico(0.007, 1);
    deform(g, (v) => { v.x *= 1.3; v.y *= 0.65; v.z *= 0.95; });
    lumpy(g, 0.0022, 260, r() * 10, 2);
    P.add(g, { color: W, rough: 0.9, flat: true, colorFn: (v) => (v.y > 0.0025 ? 0xc07a3c : 0xf0d6a2) });
    return P;
  },
  cereal(r) {
    const P = new Parts();
    const g = torus(0.0075, 0.0036, 6, 12);
    lumpy(g, 0.0008, 500, r() * 10, 2);
    P.add(g, { rot: [H, 0, 0], pos: [0, 0.0036, 0], rough: 0.75 });
    return P;
  },
  coin() {
    const P = new Parts();
    P.add(cyl(0.0116, 0.0116, 0.0018, 12), { pos: [0, 0.0009, 0], rough: 0.32, metal: 1, colorFn: (v) => (v.y > 0.0008 && Math.hypot(v.x, v.z) > 0.0105 ? 0xf0f0f0 : null) });
    P.add(cyl(0.0055, 0.0055, 0.0003, 7), { pos: [0, 0.0019, 0], rough: 0.4, metal: 1, color: 0xd9d9d9 });
    return P;
  },
  candy() {
    const P = new Parts();
    const body = sph(0.009, 10, 7); deform(body, (v) => { v.x *= 1.25; });
    P.add(body, { pos: [0, 0.009, 0], rough: 0.12, colorFn: (v) => (Math.sin(Math.atan2(v.z, v.y) * 3 + v.x * 300) > 0.3 ? 0xffffff : null) });
    for (const s of [-1, 1]) {
      const c = cone(0.0068, 0.009, 6); deform(c, (v) => { const a = Math.atan2(v.z, v.x); const k = 1 + 0.25 * Math.sin(a * 8); v.x *= k; v.z *= k; });
      P.add(c, { rot: [0, 0, s * H], pos: [s * 0.0145, 0.009, 0], rough: 0.25, color: 0xf2f2f2 });
    }
    return P;
  },
  popcorn(r) {
    const P = new Parts();
    const n = 4;
    for (let i = 0; i < n; i++) {
      const g = ico(0.0048 + r() * 0.002, i === 0 ? 1 : 0); lumpy(g, 0.0016, 520, r() * 50, 2);
      const a = (i / n) * PI * 2, rr = i === 0 ? 0 : 0.0045;
      P.add(g, { pos: [Math.cos(a) * rr, 0.0055 + (i === 0 ? 0.002 : r() * 0.002), Math.sin(a) * rr], rough: 0.9, tint: 1, color: i === 0 ? 0xfff6e0 : 0xfffaf0 });
    }
    P.add(ico(0.0022, 0), { pos: [0.001, 0.002, 0.0], rough: 0.6, tint: 0, color: 0xd99a3a });
    return P;
  },
  bottlecap() {
    const P = new Parts();
    const g = cyl(0.0145, 0.016, 0.0065, 30, 1, true);
    deform(g, (v) => { const a = Math.atan2(v.z, v.x); const k = 1 + 0.07 * Math.max(0, Math.sin(a * 21)); if (v.y < 0.002) { v.x *= k; v.z *= k; } });
    P.add(g, { pos: [0, 0.00325, 0], rough: 0.35, metal: 0.9 });
    P.add(cyl(0.0145, 0.0145, 0.0008, 16), { pos: [0, 0.0066, 0], rough: 0.3, metal: 0.9, colorFn: (v) => (Math.hypot(v.x, v.z) < 0.009 ? 0xffffff : 0xdddddd) });
    return P;
  },
  button() {
    const P = new Parts();
    P.add(cyl(0.009, 0.0088, 0.0028, 10), { pos: [0, 0.0014, 0], rough: 0.2, colorFn: (v) => (v.y > 0.001 && Math.hypot(v.x, v.z) < 0.004 ? 0x9a9a9a : null) });
    P.add(torus(0.0078, 0.0011, 3, 10), { rot: [H, 0, 0], pos: [0, 0.0028, 0], rough: 0.2 });
    return P;
  },
  gummy() {
    const P = new Parts();
    const o = { rough: 0.08 };
    const body = sph(0.0062, 7, 5); deform(body, (v) => { v.y *= 1.25; });
    P.add(body, { ...o, pos: [0, 0.0085, 0] });
    P.add(sph(0.005, 7, 5), { ...o, pos: [0, 0.0175, 0] });
    for (const s of [-1, 1]) {
      P.add(ico(0.0021, 0), { ...o, pos: [s * 0.0038, 0.0215, 0] });
      P.add(ico(0.0026, 0), { ...o, pos: [s * 0.0055, 0.0115, 0.001] });
      P.add(ico(0.0028, 0), { ...o, pos: [s * 0.0036, 0.0028, 0.0015] });
    }
    return P;
  },

  // =============================== tier 1
  wrapper(r) {
    const P = new Parts();
    const g = box(0.064, 0.0025, 0.04, 4, 1, 2);
    const s = r() * 9;
    deform(g, (v) => { v.y += fbm(v.x * 70 + s, 0, v.z * 70, 3) * 0.006 + Math.abs(v.x) * 0.06; const k = 1 - 0.45 * Math.pow(Math.abs(v.x) / 0.032, 3); v.z *= k; });
    P.add(g, { rough: 0.28, metal: 0.75, colorFn: (v) => (Math.abs(v.x) > 0.022 ? 0xe8e8e8 : Math.abs(v.z) < 0.006 ? 0xfff4c0 : null) });
    return P;
  },
  brick() {
    const P = new Parts();
    P.add(box(0.064, 0.038, 0.032), { pos: [0, 0.019, 0], rough: 0.18 });
    for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++)
      P.add(cyl(0.0048, 0.0048, 0.0045, 5), { pos: [-0.024 + i * 0.016, 0.0402, -0.008 + j * 0.016], rough: 0.18 });
    return P;
  },
  crayon() {
    const P = new Parts();
    P.add(cyl(0.0048, 0.0048, 0.062, 8), { rot: [0, 0, H], pos: [0, 0.0048, 0], rough: 0.55, color: 0xe8e8e8,
      colorFn: (v) => (Math.abs(v.y) > 0.026 ? W : Math.abs(v.y) > 0.024 ? 0x222222 : 0xf2f2f2) });
    P.add(cyl(0.0042, 0.0048, 0.007, 8), { rot: [0, 0, H], pos: [0.0345, 0.0048, 0], rough: 0.5 });
    P.add(cone(0.0042, 0.012, 8), { rot: [0, 0, -H], pos: [0.044, 0.0048, 0], rough: 0.5 });
    P.add(cyl(0.0048, 0.0048, 0.0015, 8), { rot: [0, 0, H], pos: [-0.0318, 0.0048, 0], rough: 0.5 });
    return P;
  },
  battery() {
    const P = new Parts();
    P.add(cyl(0.0072, 0.0072, 0.048, 18), { rot: [0, 0, H], pos: [0, 0.0072, 0], rough: 0.3, metal: 0.6,
      colorFn: (v) => (v.y > 0.012 ? 0xc68a3c : v.y > 0.010 ? 0x222222 : null) });
    P.add(cyl(0.0028, 0.0028, 0.0022, 10), { rot: [0, 0, H], pos: [0.0251, 0.0072, 0], rough: 0.2, metal: 1, tint: 0, color: 0xdadada });
    P.add(cyl(0.0068, 0.0068, 0.0008, 18), { rot: [0, 0, H], pos: [-0.0243, 0.0072, 0], rough: 0.25, metal: 1, tint: 0, color: 0xcfcfcf });
    return P;
  },
  keys(r) {
    const P = new Parts();
    const m = { rough: 0.25, metal: 1, tint: 0 };
    P.add(torus(0.013, 0.0012, 6, 24), { ...m, rot: [H, 0, 0], pos: [0, 0.0012, 0], color: 0xd0d0d0 });
    const key = (ang, c, plastic) => {
      const ca = Math.cos(ang), sa = Math.sin(ang);
      const at = (d) => [ca * d, 0.0016, sa * d];
      P.add(cyl(0.0085, 0.0085, 0.0024, 16), { ...(plastic ? { rough: 0.35, tint: 1 } : m), color: plastic ? W : c, pos: at(0.019) });
      const blade = box(0.034, 0.0018, 0.0065, 8, 1, 1);
      deform(blade, (v) => { if (v.z > 0.002) v.z -= Math.max(0, Math.sin(v.x * 700)) * 0.0022; }, true);
      P.add(blade, { ...m, color: c, rot: [0, -ang, 0], pos: at(0.042) });
    };
    key(0.2, 0xc9a25b, true);
    key(-0.9 + r() * 0.3, 0xcfcfcf, false);
    return P;
  },
  dice() {
    const P = new Parts();
    const s = 0.026, h = s / 2;
    P.add(rbox(s, s, s, 0.004, 1), { pos: [0, h, 0], rough: 0.2 });
    const pip = (x, y, z, rot) => P.add(box(0.0042, 0.0012, 0.0042), { pos: [x, y + h, z], rot, color: 0x1a1a1a, tint: 0, rough: 0.4 });
    const o = 0.0068, e = h - 0.00045;
    pip(0, e, 0, [0, 0, 0]);                                                          // 1 top
    pip(-o, -e, -o, [0, 0, 0]); pip(o, -e, o, [0, 0, 0]);                              // 2 bottom
    for (const k of [-1, 0, 1]) pip(e, k * o, k * o, [0, 0, H]);                      // 3 +x
    for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) pip(-e, a * o, b * o, [0, 0, H]);   // 4 -x
    for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 0]]) pip(a * o, b * o, e, [H, 0, 0]);   // 5 +z
    for (const [a, b] of [[-1, -1], [-1, 0], [-1, 1], [1, -1], [1, 0], [1, 1]]) pip(a * o, b * o, -e, [H, 0, 0]);   // 6 -z
    return P;
  },
  earbuds() {
    const P = new Parts();
    P.add(rbox(0.052, 0.024, 0.044, 0.011, 3), { pos: [0, 0.012, 0], rough: 0.14, colorFn: (v) => (Math.abs(v.y - 0.004) < 0.0006 ? 0xbdbdbd : null) });
    P.add(sph(0.0016, 8, 6), { pos: [0, 0.009, 0.022], color: 0x40ff60, tint: 0, rough: 0.2 });
    return P;
  },
  paperball(r) {
    const P = new Parts();
    const g = ico(0.03, 1);
    const s = r() * 20;
    deform(g, (v) => { const k = 1 + fbm(v.x * 60 + s, v.y * 60, v.z * 60, 2) * 0.45; v.multiplyScalar(k); });
    P.add(g, { pos: [0, 0.028, 0], rough: 0.85, flat: true, colorFn: (v) => (Math.abs((v.y * 400) % 3) < 0.25 ? 0x9cb8e8 : null) });
    return P;
  },
  duck() {
    const P = new Parts();
    const body = sph(0.03, 10, 7); deform(body, (v) => { v.x *= 1.25; v.y *= 0.8; if (v.x < -0.02) v.y += (-v.x - 0.02) * 0.9; });
    flatBottom(body, -0.016);
    P.add(body, { pos: [0, 0.016, 0], rough: 0.3 });
    P.add(sph(0.019, 9, 6), { pos: [0.02, 0.048, 0], rough: 0.3 });
    const beak = sph(0.01, 7, 5); deform(beak, (v) => { v.x *= 1.5; v.y *= 0.5; });
    P.add(beak, { pos: [0.039, 0.044, 0], color: 0xff7a1a, tint: 0, rough: 0.35 });
    for (const s of [-1, 1]) {
      P.add(ico(0.0034, 0), { pos: [0.032, 0.054, s * 0.011], color: 0x111111, tint: 0, rough: 0.1 });
      const wing = sph(0.013, 7, 5); deform(wing, (v) => { v.z *= 0.35; v.x *= 1.3; });
      P.add(wing, { pos: [-0.004, 0.026, s * 0.027], rough: 0.3, color: 0xf0f0f0 });
    }
    return P;
  },
  cookie(r) {
    const P = new Parts();
    const g = cyl(0.03, 0.031, 0.009, 14, 1); const s = r() * 9;
    deform(g, (v) => { const a = Math.atan2(v.z, v.x); const k = 1 + vnoise(a * 2 + s, 0, 0) * 0.06; v.x *= k; v.z *= k; if (v.y > 0) v.y += fbm(v.x * 90 + s, 0, v.z * 90, 2) * 0.002; });
    P.add(g, { pos: [0, 0.0045, 0], rough: 0.85, colorFn: (v) => (v.y > 0.004 ? 0xd9a35a : 0xb57a38) });
    for (let i = 0; i < 4; i++) {
      const a = r() * PI * 2, d = Math.sqrt(r()) * 0.022;
      const ch = ico(0.0035, 0); lumpy(ch, 0.0008, 900, r() * 30, 1);
      P.add(ch, { pos: [Math.cos(a) * d, 0.0095, Math.sin(a) * d], color: 0x3a2014, tint: 0, rough: 0.5, flat: true });
    }
    return P;
  },

  // =============================== tier 2
  sock() {
    const P = new Parts();
    // lying flat: leg along -x, foot turning ~100° toward +z; ribbed cuff, contrast heel + toe
    const g = tube([[-0.12, 0, 0], [-0.04, 0, 0], [0.005, 0, 0.004], [0.03, 0, 0.03], [0.04, 0, 0.09]], 0.03, 8, 5);
    deform(g, (v) => { v.y *= 0.3; v.y += 0.01; v.y += fbm(v.x * 45, 0, v.z * 45, 2) * 0.003; });
    P.add(g, { rough: 0.95, colorFn: (v) => {
      if (v.x < -0.09) return Math.sin(v.x * 700) > 0 ? 0xffffff : 0xcfcfcf;                  // ribbed cuff
      if (v.x < -0.075 && v.x > -0.085) return 0xffffff;                                       // stripe
      if (Math.hypot(v.x - 0.012, v.z + 0.012) < 0.03 && v.x > -0.01) return 0x9a9a9a;        // heel
      if (v.z > 0.07) return 0x9a9a9a;                                                         // toe
      return null;
    } });
        const cuff = cyl(0.03, 0.03, 0.006, 8, 1); deform(cuff, (v) => { v.z *= 0.3; });
    P.add(cuff, { rot: [0, 0, H], pos: [-0.122, 0.01, 0], scale: [1, 1, 1], rough: 0.95, color: 0xd8d8d8, colorFn: (v, n) => null });
    return P;
  },
  coffeecup() {
    const P = new Parts();
    P.add(lathe([[0, 0], [0.026, 0], [0.036, 0.11], [0, 0.112]], 14), { rough: 0.6, tint: 0, color: 0xf6f3ec });
    P.add(cyl(0.0345, 0.031, 0.045, 14, 1, true), { pos: [0, 0.06, 0], rough: 0.85, colorFn: () => null });
    P.add(lathe([[0, 0.124], [0.018, 0.121], [0.039, 0.112], [0.036, 0.107]], 14), { rough: 0.35, tint: 0, color: 0xfaf8f4 });
    return P;
  },
  can(r) {
    const P = new Parts();
    P.add(lathe([[0, 0.002], [0.026, 0.004], [0.0332, 0.012], [0.0332, 0.106], [0.027, 0.118], [0, 0.121]], 10),
      { rough: 0.25, metal: 0.85, colorFn: (v) => (v.y > 0.106 || v.y < 0.012 ? 0xe0e0e0 : (v.y > 0.055 && v.y < 0.075 && v.x > 0) ? 0xffffff : null) });
    P.add(box(0.012, 0.001, 0.007), { pos: [0.006, 0.1215, 0], rough: 0.25, metal: 1, tint: 0, color: 0xcfcfcf });
    return P;
  },
  phone() {
    const P = new Parts();
    P.add(rbox(0.074, 0.0085, 0.153, 0.009, 2), { pos: [0, 0.00425, 0], rough: 0.25, metal: 0.4 });
    P.add(rbox(0.068, 0.0012, 0.146, 0.007, 2), { pos: [0, 0.0084, 0], color: 0x07080a, tint: 0, rough: 0.05, metal: 0.1,
      colorFn: (v) => (Math.abs(v.x) < 0.012 && v.z < -0.066 && v.z > -0.07 ? 0x222222 : null) });
    P.add(rbox(0.024, 0.0016, 0.024, 0.005, 2), { pos: [-0.016, 0.0002, -0.05], rough: 0.2, color: 0x333333, tint: 0 });
    return P;
  },
  remote(r) {
    const P = new Parts();
    const body = rbox(0.046, 0.02, 0.185, 0.009, 2); deform(body, (v) => { if (v.y < 0) v.y *= 1 - 0.3 * Math.cos(v.z * 18); });
    P.add(body, { pos: [0, 0.01, 0], rough: 0.4 });
    P.add(cyl(0.0045, 0.0045, 0.003, 10), { pos: [0.012, 0.0205, -0.07], color: 0xe03030, tint: 0, rough: 0.3 });
    P.add(cyl(0.011, 0.011, 0.0025, 16), { pos: [0, 0.0205, -0.03], color: 0x555555, tint: 0, rough: 0.35 });
    for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++)
      P.add(box(0.008, 0.003, 0.006), { pos: [-0.011 + j * 0.011, 0.0205, 0.0 + i * 0.013], color: 0x8a8a8a, tint: 0, rough: 0.4 });
    P.add(box(0.012, 0.0015, 0.006), { pos: [0, 0.019, -0.0915], color: 0x200808, tint: 0, rough: 0.05 });
    return P;
  },
  toycar() {
    const P = new Parts();
    P.add(rbox(0.11, 0.028, 0.05, 0.008, 1), { pos: [0, 0.022, 0], rough: 0.15 });
    const cab = rbox(0.058, 0.026, 0.044, 0.009, 1); deform(cab, (v) => { if (v.y > 0) v.x *= 0.8; });
    P.add(cab, { pos: [-0.006, 0.044, 0], rough: 0.15, colorFn: (v, n) => (Math.abs(n.y) < 0.6 && v.y > -0.004 ? 0x26394f : null) });
    for (const [x, z] of [[-0.034, -1], [0.034, -1], [-0.034, 1], [0.034, 1]]) {
      P.add(cyl(0.0125, 0.0125, 0.01, 8), { rot: [H, 0, 0], pos: [x, 0.0125, z * 0.025], color: 0x1b1b1b, tint: 0, rough: 0.8,
        colorFn: (v) => (Math.hypot(v.x, v.z) < 0.006 && Math.abs(v.y) > 0.004 ? 0xd0d0d0 : null) });
    }
    return P;
  },
  tissue(r) {
    const P = new Parts(); const s = r() * 20;
    const g = ico(0.05, 1);
    deform(g, (v) => { v.y *= 0.55; const k = 1 + fbm(v.x * 30 + s, v.y * 30, v.z * 30, 3) * 0.55; v.multiplyScalar(k); });
    flatBottom(g, -0.02, 0.2);
    P.add(g, { pos: [0, 0.022, 0], rough: 0.95, flat: true });
    return P;
  },
  chipbag(r) {
    const P = new Parts(); const s = r() * 9;
    const g = box(0.15, 0.05, 0.2, 4, 1, 5);
    deform(g, (v) => {
      const ex = 1 - Math.pow(Math.abs(v.x) / 0.075, 4), ez = 1 - Math.pow(Math.abs(v.z) / 0.1, 6);
      v.y *= Math.max(0.05, ex * ez);
      v.y += fbm(v.x * 50 + s, v.y * 50, v.z * 50, 2) * 0.004;
      if (Math.abs(v.z) > 0.088) v.y *= 0.2;
    });
    P.add(g, { pos: [0, 0.026, 0], rough: 0.3, metal: 0.55,
      colorFn: (v) => (Math.abs(v.z) > 0.088 ? 0xd8d8d8 : (v.y > 0.008 && Math.hypot(v.x, v.z - 0.01) < 0.035) ? 0xffd23a : (v.y > 0.008 && Math.abs(v.z + 0.05) < 0.01) ? 0xffffff : null) });
    return P;
  },
  mug() {
    const P = new Parts();
    P.add(lathe([[0, 0], [0.039, 0.004], [0.039, 0.095], [0.0365, 0.097], [0.034, 0.093], [0, 0.07]], 16), { rough: 0.1 });
    P.add(cyl(0.033, 0.033, 0.002, 12), { pos: [0, 0.07, 0], color: 0x3b2112, tint: 0, rough: 0.05 });
    P.add(torus(0.022, 0.0055, 5, 9, PI * 1.1), { rot: [0, 0, -H - 0.17], pos: [0.039, 0.05, 0], rough: 0.1 });
    return P;
  },
  juicebox() {
    const P = new Parts();
    P.add(rbox(0.045, 0.1, 0.03, 0.003, 1), { pos: [0, 0.05, 0], rough: 0.5,
      colorFn: (v, n) => (n.z > 0.5 && Math.hypot(v.x, v.y + 0.01) < 0.014 ? 0xff9b2e : n.z > 0.5 && Math.hypot(v.x - 0.006, v.y - 0.006) < 0.006 ? 0x4caf50 : v.y > 0.035 ? 0xffffff : null) });
    P.add(tube([[0.012, 0.1, 0.004], [0.012, 0.125, 0.004], [0.016, 0.135, 0.0]], 0.0022, 8, 6), { color: 0xffffff, tint: 0, rough: 0.3 });
    return P;
  },

  // =============================== tier 3
  book(r) {
    const P = new Parts();
    const w = 0.17, d = 0.24, t = 0.032;
    P.add(box(w, t, d), { pos: [0, t / 2, 0], rough: 0.45,
      colorFn: (v, n) => (n.y > 0.5 && Math.abs(v.z + 0.06) < 0.012 && Math.abs(v.x) < 0.06 ? 0xf3e6c4 : n.x < -0.5 ? 0xdddddd : null) });
    P.add(box(w - 0.006, t - 0.006, d - 0.008, 1, 2, 1), { pos: [0.004, t / 2, 0], color: 0xf4eedf, tint: 0, rough: 0.9,
      colorFn: (v, n) => (n.x > 0.5 && Math.abs(Math.sin(v.y * 1200)) < 0.2 ? 0xd9d0bb : null) });
    return P;
  },
  sneaker() {
    const P = new Parts();
    // outline along z (toe at +z): half-width and upper height profiles
    const L = 0.28;
    const wOf = (z) => { const t = (z / L) + 0.5; return 0.036 + 0.018 * Math.sin(Math.min(1, t * 1.25) * PI * 0.92) - (t > 0.92 ? (t - 0.92) * 0.25 : 0); };
    const hOf = (z) => { const t = (z / L) + 0.5; return t < 0.3 ? 0.085 - t * 0.02 : 0.079 - (t - 0.3) * 0.075; };
    const sole = box(1, 1, 1, 2, 1, 7);
    deform(sole, (v) => { const z = v.z * L, w = wOf(z) + 0.004; v.x = v.x * 2 * w; v.y = (v.y + 0.5) * 0.026 + (v.z > 0.4 && v.y < 0 ? (v.z - 0.4) * 0.05 : 0); v.z = z; });
    P.add(sole, { color: 0xf7f5f0, tint: 0, rough: 0.6, colorFn: (v) => (v.y < 0.006 ? 0x8f8478 : Math.abs(v.y - 0.018) < 0.0015 ? 0xd6d0c6 : null) });
    const up = box(1, 1, 1, 5, 3, 9);
    deform(up, (v) => {
      const u = v.x * 2, h = v.y + 0.5, z = v.z * L, t = v.z + 0.5;
      const w = wOf(z), hh = hOf(z);
      const round = 1 - 0.5 * h * h;                         // narrower toward the top
      v.x = u * w * round;
      v.y = 0.024 + h * hh * (1 - 0.35 * u * u) * (t > 0.85 ? 1 - (t - 0.85) * 2.2 : 1);
      v.z = z;
      if (t < 0.38 && h > 0.85 && Math.abs(u) < 0.7) v.y -= (0.38 - t) * 0.06 * (1 - Math.abs(u));   // ankle opening dip
    });
    P.add(up, { rough: 0.75, colorFn: (v) => {
      const t = v.z / L + 0.5;
      if (t < 0.36 && v.y > 0.085 && Math.abs(v.x) < 0.026) return 0x26221f;            // collar opening
      if (t > 0.8) return 0xdedede;                                                       // toe cap (lighter)
      if (t < 0.12) return 0xcfcfcf;                                                      // heel counter
      return null;
    } });
    // laces + tongue
    for (let i = 0; i < 3; i++) {
      const z = -0.01 + i * 0.03, y = 0.024 + hOf(z) * 0.98 + 0.002;
      P.add(box(0.036, 0.004, 0.006), { pos: [0, y, z], rot: [-0.2, 0, i % 2 ? 0.15 : -0.15], color: 0xffffff, tint: 0, rough: 0.8 });
    }
    P.add(box(0.03, 0.006, 0.05), { pos: [0, 0.024 + hOf(-0.05) + 0.004, -0.055], rot: [0.5, 0, 0], color: 0xf2f2f2, tint: 0, rough: 0.8 });
    return P;
  },
  plush() {
    const P = new Parts();
    const fur = { rough: 1 };
    const body = sph(0.075, 9, 6); deform(body, (v) => { v.y *= 1.1; });
    flatBottom(body, -0.06, 0.3);
    P.add(body, { ...fur, pos: [0, 0.07, 0] });
    P.add(sph(0.045, 7, 4), { ...fur, pos: [0, 0.075, 0.046], color: 0xf4e6cf });
    P.add(sph(0.062, 9, 6), { ...fur, pos: [0, 0.18, 0.005] });
    const snout = sph(0.026, 6, 4); deform(snout, (v) => { v.y *= 0.8; });
    P.add(snout, { ...fur, pos: [0, 0.17, 0.058], color: 0xf4e6cf });
    P.add(ico(0.009, 0), { pos: [0, 0.178, 0.081], color: 0x241612, tint: 0, rough: 0.2 });
    for (const s of [-1, 1]) {
      P.add(sph(0.023, 6, 4), { ...fur, pos: [s * 0.048, 0.232, -0.002] });
      P.add(ico(0.0075, 0), { pos: [s * 0.023, 0.196, 0.055], color: 0x111111, tint: 0, rough: 0.1 });
      P.add(capsule(0.022, 0.05, 2, 6), { ...fur, rot: [0.3, 0, s * 0.9], pos: [s * 0.075, 0.1, 0.02] });
      P.add(capsule(0.026, 0.04, 2, 6), { ...fur, rot: [H, 0, s * 0.25], pos: [s * 0.045, 0.026, 0.06] });
    }
    P.add(torus(0.05, 0.008, 3, 10), { rot: [H + 0.2, 0, 0], pos: [0, 0.128, 0.012], color: 0xe23a4e, tint: 0, rough: 0.6 });
    return P;
  },
  bowl(r) {
    const P = new Parts();
    P.add(lathe([[0, 0], [0.045, 0], [0.048, 0.006], [0.085, 0.05], [0.1, 0.075], [0.097, 0.077], [0.082, 0.056], [0.045, 0.012], [0, 0.012]], 30), { rough: 0.08 });
    P.add(cyl(0.078, 0.078, 0.002, 26), { pos: [0, 0.047, 0], color: 0xf3ead6, tint: 0, rough: 0.2 });
    for (let i = 0; i < 8; i++) { const a = r() * PI * 2, d = Math.sqrt(r()) * 0.06; P.add(torus(0.0085, 0.0038, 4, 8), { rot: [H + r() * 0.5, 0, r()], pos: [Math.cos(a) * d, 0.05, Math.sin(a) * d], color: [0xe8a23c, 0xe0452f, 0x7cc24f, 0xf2cf4a][i % 4], tint: 0, rough: 0.7 }); }
    P.add(lathe([[0, 0], [0.014, 0.002], [0.017, 0.006], [0, 0.007]], 10), { scale: [1, 1, 1.5], rot: [0.5, 0.3, 0], pos: [0.065, 0.065, 0.01], color: 0xd8d8d8, tint: 0, rough: 0.15, metal: 1 });
    P.add(box(0.008, 0.003, 0.13), { rot: [0.45, 0.3, 0], pos: [0.083, 0.1, -0.045], color: 0xd8d8d8, tint: 0, rough: 0.15, metal: 1 });
    return P;
  },
  magazines(r) {
    const P = new Parts();
    const cols = [0xe94f64, 0x3d7fd1, 0xf2c14e, 0x2fa37a, 0xf7f3ea];
    let y = 0;
    for (let i = 0; i < 4; i++) {
      const t = 0.007 + r() * 0.004;
      const cc = cols[(i * 2 + 1) % cols.length];
      P.add(box(0.21, t, 0.275), { pos: [(r() - 0.5) * 0.03, y + t / 2, (r() - 0.5) * 0.03], rot: [0, (r() - 0.5) * 0.5, 0], tint: i === 3 ? 1 : 0, rough: 0.35,
        color: i === 3 ? W : cc, colorFn: (v, n) => (n.y > 0.5 && v.z < -0.1 ? 0xffffff : n.y > 0.5 && Math.abs(v.x) < 0.07 && Math.abs(v.z) < 0.06 ? 0xd8b59a : Math.abs(n.y) < 0.5 ? 0xf4f0e8 : null) });
      y += t;
    }
    return P;
  },
  controller() {
    const P = new Parts();
    const body = rbox(0.13, 0.03, 0.065, 0.014, 2);
    deform(body, (v) => { v.z += Math.abs(v.x) * 0.25 - 0.008; });
    P.add(body, { pos: [0, 0.024, 0], rough: 0.4 });
    for (const s of [-1, 1]) {
      const grip = capsule(0.021, 0.04, 4, 10); P.add(grip, { rot: [H - 0.35, 0, s * 0.45], pos: [s * 0.05, 0.022, 0.03], rough: 0.45 });
      P.add(cyl(0.009, 0.0075, 0.012, 14), { pos: [s * 0.024, 0.044, 0.018], color: 0x2a2a2a, tint: 0, rough: 0.7 });
      P.add(cyl(0.011, 0.011, 0.003, 14), { pos: [s * 0.024, 0.051, 0.018], color: 0x3a3a3a, tint: 0, rough: 0.8 });
    }
    const bc = [0x4ac74a, 0xe8463c, 0x3b82f0, 0xf2c624];
    [[0.045, -0.002], [0.055, -0.012], [0.035, -0.012], [0.045, -0.022]].forEach(([x, z], i) => P.add(cyl(0.0042, 0.0042, 0.004, 10), { pos: [x, 0.04, z], color: bc[i], tint: 0, rough: 0.15 }));
    P.add(box(0.018, 0.004, 0.006), { pos: [-0.045, 0.04, -0.012], color: 0x2a2a2a, tint: 0, rough: 0.5 });
    P.add(box(0.006, 0.004, 0.018), { pos: [-0.045, 0.04, -0.012], color: 0x2a2a2a, tint: 0, rough: 0.5 });
    return P;
  },
  cap() {
    const P = new Parts();
    const crown = new THREE.SphereGeometry(0.1, 18, 7, 0, PI * 2, 0, H);
    deform(crown, (v) => { v.z *= 1.08; v.y *= 0.8; });
    P.add(crown, { rough: 0.85, colorFn: (v) => (Math.abs(Math.sin(Math.atan2(v.z, v.x) * 3)) < 0.03 ? 0xd0d0d0 : null) });
    const brim = cyl(0.085, 0.085, 0.006, 24, 1);
    deform(brim, (v) => { v.z = Math.max(0, v.z) * 0.95 + 0.0; v.y -= v.x * v.x * 1.5; });
    P.add(brim, { pos: [0, 0.006, 0.072], rough: 0.8, color: 0xd8d8d8 });
    P.add(sph(0.008, 8, 6), { pos: [0, 0.082, 0], rough: 0.8 });
    P.add(cyl(0.02, 0.02, 0.002, 12), { rot: [-1.0, 0, 0], pos: [0, 0.045, 0.085], color: 0xffffff, tint: 0, rough: 0.6 });
    return P;
  },
  towel(r) {
    const P = new Parts(); const s = r() * 9;
    const g = box(0.34, 0.06, 0.2, 5, 1, 3);
    deform(g, (v) => {
      const fx = v.x / 0.17;
      v.y += Math.sin(fx * 3.2 + s) * 0.018 + fbm(v.x * 18 + s, v.y * 10, v.z * 18, 3) * 0.02;
      v.y *= 1 - 0.5 * Math.abs(fx) ** 3;
      v.z *= 1 + 0.12 * Math.sin(fx * 5 + s);
    });
    flatBottom(g, -0.03, 0.15);
    P.add(g, { pos: [0, 0.03, 0], rough: 1, colorFn: (v) => (Math.abs(v.x) > 0.13 && Math.abs(v.x) < 0.145 ? 0xe6e6e6 : null) });
    return P;
  },
  ball() {
    const P = new Parts();
    const centers = new THREE.IcosahedronGeometry(1, 0).attributes.position;
    const pts = []; const seen = new Set();
    for (let i = 0; i < centers.count; i++) { const k = [centers.getX(i), centers.getY(i), centers.getZ(i)].map((x) => x.toFixed(3)).join(); if (!seen.has(k)) { seen.add(k); pts.push([centers.getX(i), centers.getY(i), centers.getZ(i)]); } }
    const g = ico(0.11, 3);
    P.add(g, { pos: [0, 0.11, 0], rough: 0.35, colorFn: (v) => { const l = Math.hypot(v.x, v.y, v.z); for (const p of pts) { if ((v.x * p[0] + v.y * p[1] + v.z * p[2]) / l > 0.93) return 0x151515; } return null; } });
    return P;
  },

  // =============================== tier 4
  cushion(r) {
    const P = new Parts(); const s = r() * 9;
    const g = box(0.45, 0.2, 0.45, 11, 3, 11);
    deform(g, (v) => {
      const ex = 1 - Math.pow(Math.abs(v.x) / 0.225, 2.6), ez = 1 - Math.pow(Math.abs(v.z) / 0.225, 2.6);
      v.y *= Math.max(0.08, Math.sqrt(Math.max(0, ex * ez)));
      const mid = 1 - Math.min(Math.abs(v.x), Math.abs(v.z)) / 0.225; v.x *= 1 - 0.09 * mid * mid; v.z *= 1 - 0.09 * mid * mid;
      v.y += fbm(v.x * 12 + s, 0, v.z * 12, 2) * 0.008;
    });
    P.add(g, { pos: [0, 0.08, 0], rough: 1, colorFn: (v) => (Math.abs(v.y) < 0.006 ? 0xcfcfcf : null) });
    return P;
  },
  pizzabox() {
    const P = new Parts();
    P.add(box(0.36, 0.045, 0.36, 1, 1, 1), { pos: [0, 0.0225, 0], rough: 0.9,
      colorFn: (v, n) => {
        if (n.y < 0.5) return null;
        const d = Math.hypot(v.x + 0.03, v.z - 0.02);
        if (d < 0.07) return d < 0.055 ? 0xffffff : 0xd8342c;
        if (Math.abs(v.z + 0.11) < 0.012 && Math.abs(v.x) < 0.12) return 0xd8342c;
        return null;
      } });
    // logo / print band slightly raised so it reads as print, plus a corner grease spot
    P.add(cyl(0.05, 0.05, 0.0008, 24), { pos: [-0.03, 0.0452, 0.02], color: 0xd8342c, tint: 0, rough: 0.7, colorFn: (v) => (Math.hypot(v.x, v.z) < 0.03 ? 0xf6d27a : null) });
    P.add(cyl(0.03, 0.03, 0.0006, 14), { pos: [0.12, 0.0452, 0.12], color: 0x8f6a3e, tint: 0, rough: 0.4, scale: [1, 1, 0.7] });
    return P;
  },
  backpack(r) {
    const P = new Parts();
    const body = rbox(0.32, 0.42, 0.16, 0.07, 3);
    deform(body, (v) => { v.z *= 1 + 0.25 * (1 - Math.abs(v.x) / 0.16) * (v.z > 0 ? 1 : 0.3); v.x *= 1 - 0.1 * Math.max(0, v.y / 0.21); });
    P.add(body, { pos: [0, 0.21, 0], rough: 0.75, colorFn: (v) => (v.y > 0.19 && Math.abs(v.z) < 0.01 ? 0x222222 : null) });
    P.add(rbox(0.24, 0.17, 0.07, 0.04, 2), { pos: [0, 0.12, 0.1], rough: 0.75, color: 0xd5d5d5, colorFn: (v) => (v.y > 0.07 ? 0x2a2a2a : null) });
    for (const s of [-1, 1]) P.add(tube([[s * 0.08, 0.38, -0.08], [s * 0.1, 0.3, -0.13], [s * 0.11, 0.12, -0.12], [s * 0.12, 0.03, -0.08]], 0.012, 14, 6), { rough: 0.8, color: 0x2d2d2d, tint: 0, scale: [1, 1, 1] });
    P.add(torus(0.035, 0.008, 6, 14, PI), { pos: [0, 0.405, -0.01], rough: 0.8, color: 0x2d2d2d, tint: 0 });
    P.add(box(0.012, 0.03, 0.006), { pos: [0.08, 0.2, 0.136], color: 0xd0d0d0, tint: 0, metal: 1, rough: 0.3 });
    return P;
  },
  laundry(r) {
    const P = new Parts();
    const cols = [0x2f4d7a, 0xf4f1ea, 0xd96c6c, 0x8fb7d9, 0x3a3a3a, 0xe8c46a, 0x7fa86b];
    for (let i = 0; i < 6; i++) {
      const g = box(0.34, 0.06, 0.24, 5, 1, 4); const s = r() * 20;
      deform(g, (v) => { v.y += fbm(v.x * 12 + s, 0, v.z * 12, 3) * 0.06 + Math.sin(v.x * 14 + s) * 0.02; const e = Math.max(Math.abs(v.x) / 0.17, Math.abs(v.z) / 0.12); v.y *= 1 - 0.6 * e * e; });
      const a = r() * PI * 2, d = i === 0 ? 0 : 0.06 + r() * 0.09;
      P.add(g, { pos: [Math.cos(a) * d, 0.04 + (i === 0 ? 0 : 0.05 + r() * 0.12) * (1 - d * 3), Math.sin(a) * d], rot: [(r() - 0.5) * 0.5, r() * PI, (r() - 0.5) * 0.5],
        color: cols[i % cols.length], tint: i === 2 ? 1 : 0, rough: 1 });
    }
    P.add(tube([[-0.18, 0.03, 0.05], [-0.1, 0.06, 0.12], [0.0, 0.03, 0.2], [0.12, 0.02, 0.22]], 0.03, 10, 6), { color: 0x2f4d7a, tint: 0, rough: 1, scale: [1, 0.6, 1] });
    return P;
  },
  toolbox() {
    const P = new Parts();
    P.add(rbox(0.44, 0.17, 0.21, 0.01, 2), { pos: [0, 0.085, 0], rough: 0.25, colorFn: (v) => (Math.abs(v.y - 0.055) < 0.004 ? 0x222222 : null) });
    P.add(rbox(0.42, 0.035, 0.19, 0.01, 2), { pos: [0, 0.185, 0], rough: 0.25 });
    P.add(rbox(0.22, 0.02, 0.03, 0.009, 2), { pos: [0, 0.235, 0], color: 0x222222, tint: 0, rough: 0.6 });
    for (const s of [-1, 1]) {
      P.add(box(0.015, 0.05, 0.02), { pos: [s * 0.1, 0.215, 0], color: 0x222222, tint: 0, rough: 0.6 });
      P.add(box(0.03, 0.035, 0.008), { pos: [s * 0.16, 0.15, 0.106], color: 0xcfcfcf, tint: 0, rough: 0.25, metal: 1 });
    }
    return P;
  },
  bucket() {
    const P = new Parts();
    P.add(lathe([[0, 0.004], [0.11, 0], [0.115, 0.006], [0.145, 0.28], [0.152, 0.285], [0.152, 0.295], [0.138, 0.292], [0.108, 0.012], [0, 0.012]], 30), { rough: 0.35,
      colorFn: (v) => (v.y > 0.27 ? 0xe0e0e0 : null) });
    P.add(torus(0.152, 0.004, 5, 24, PI), { rot: [0.4, 0, 0], pos: [0, 0.275, 0], color: 0xbdbdbd, tint: 0, metal: 1, rough: 0.3 });
    P.add(cyl(0.022, 0.022, 0.06, 10), { rot: [0, 0, H], pos: [0, 0.275 + 0.152 * Math.cos(0.4) * 0.98, 0.152 * Math.sin(0.4) * 0.98], color: 0x333333, tint: 0, rough: 0.6, scale: [0.4, 1, 0.4] });
    return P;
  },
  shopbag(r) {
    const P = new Parts();
    const g = box(0.32, 0.36, 0.15, 6, 6, 3); const s = r() * 9;
    deform(g, (v) => { v.x += fbm(0, v.y * 10 + s, v.z * 10, 2) * 0.008; v.z += fbm(v.x * 10, v.y * 10 + s, 0, 2) * 0.006; });
    P.add(g, { pos: [0, 0.18, 0], rough: 0.9, colorFn: (v, n) => (n.y > 0.5 ? 0x2a2018 : Math.abs(n.z) > 0.5 && Math.abs(v.x) < 0.07 && Math.abs(v.y) < 0.07 ? 0xffffff : null) });
    for (const z of [-0.06, 0.06]) P.add(torus(0.06, 0.004, 5, 16, PI), { pos: [0, 0.36, z], color: 0xe8dcc0, tint: 0, rough: 0.9 });
    P.add(capsule(0.028, 0.32, 4, 10), { rot: [0.25, 0, 0.35], pos: [-0.06, 0.38, 0.0], color: 0xd9a05a, tint: 0, rough: 0.8,
      colorFn: (v) => (Math.abs(Math.sin(v.y * 60)) < 0.15 && v.x > 0.012 ? 0xf2d9a8 : null) });
    P.add(sph(0.05, 12, 8), { pos: [0.07, 0.36, 0.0], color: 0x6fb84a, tint: 0, rough: 0.7 });
    return P;
  },

  // =============================== tier 5
  trashbag(r) {
    const P = new Parts(); const s = r() * 9;
    const g = sph(0.32, 28, 20);
    deform(g, (v) => {
      v.y *= 1.05; const up = Math.max(0, v.y) / 0.33; v.x *= 1 - 0.5 * up * up; v.z *= 1 - 0.5 * up * up;
      const k = 1 + fbm(v.x * 5 + s, v.y * 5, v.z * 5, 3) * 0.28; v.x *= k; v.z *= k; v.y *= 1 + (k - 1) * 0.5;
      v.x += Math.sin(v.y * 30 + Math.atan2(v.z, v.x) * 6) * 0.006;
    });
    flatBottom(g, -0.22, 0.12);
    P.add(g, { pos: [0, 0.22, 0], rough: 0.22, metal: 0.05 });
    const knot = sph(0.06, 12, 8); lumpy(knot, 0.015, 30, s, 2);
    P.add(knot, { pos: [0, 0.57, 0], rough: 0.25 });
    for (const sx of [-1, 1]) { const ear = cone(0.045, 0.14, 10); lumpy(ear, 0.01, 40, s + sx, 2); P.add(ear, { pos: [sx * 0.06, 0.64, 0.01], rot: [0.1, 0, -sx * 0.7], rough: 0.25 }); }
    return P;
  },
  cardbox(r) {
    const P = new Parts();
    const w = 0.56, h = 0.4, d = 0.42;
    P.add(box(w, h, d, 2, 2, 2), { pos: [0, h / 2, 0], rough: 0.9, colorFn: (v, n) => {
      if (n.y > 0.5 && Math.abs(v.z) < 0.035) return 0xc9ab7a;                                   // packing tape over the seam
      if (n.y > 0.5 && Math.abs(v.z) < 0.002) return 0x6b4f2e;
      if (n.z > 0.5 && v.x > 0.06 && v.x < 0.24 && v.y > 0.02 && v.y < 0.14) return 0xffffff;   // shipping label
      if (n.z > 0.5 && v.x < -0.12 && v.x > -0.2 && v.y > 0.08 && v.y < 0.16) return 0x3a3a3a;  // "this side up" arrows block
      return null;
    } });
    P.add(box(0.07, 0.002, d + 0.004), { pos: [0, h + 0.0008, 0], color: 0xd8bf8c, tint: 0, rough: 0.35 });
    return P;
  },
  beanbag(r) {
    const P = new Parts(); const s = r() * 9;
    const g = sph(0.5, 30, 20);
    deform(g, (v) => {
      v.y *= 0.62;
      const top = Math.max(0, v.y) / 0.31;
      const k = 1 + fbm(v.x * 3 + s, v.y * 3, v.z * 3, 3) * 0.12; v.x *= k; v.z *= k;
      v.y -= Math.exp(-((v.x + 0.08) ** 2 + (v.z - 0.06) ** 2) / 0.04) * 0.14 * top;   // seat dent
      v.y += Math.max(0, -v.z) * top * 0.25;                                              // raised back
    });
    flatBottom(g, -0.22, 0.1);
    P.add(g, { pos: [0, 0.22, 0], rough: 0.85, colorFn: (v) => (Math.abs(Math.sin(Math.atan2(v.z, v.x) * 3)) < 0.02 ? 0x9a9a9a : null) });
    return P;
  },
  suitcase(r) {
    const P = new Parts();
    const w = 0.46, h = 0.68, d = 0.27;
    P.add(rbox(w, h, d, 0.05, 3), { pos: [0, 0.045 + h / 2, 0], rough: 0.18,
      colorFn: (v, n) => (Math.abs(v.z) < 0.006 ? 0x2a2a2a : (Math.abs(n.z) > 0.6 && Math.abs(Math.sin(v.x * 32)) < 0.12) ? 0xdedede : null) });
    P.add(box(0.12, 0.03, 0.02), { pos: [0, 0.045 + h + 0.012, 0], color: 0x2a2a2a, tint: 0, rough: 0.6 });
    for (const sx of [-1, 1]) P.add(cyl(0.008, 0.008, 0.03, 8), { pos: [sx * 0.05, 0.045 + h + 0.005, 0], color: 0x2a2a2a, tint: 0, rough: 0.6 });
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      P.add(cyl(0.025, 0.025, 0.02, 12), { rot: [0, 0, H], pos: [sx * (w / 2 - 0.05), 0.025, sz * (d / 2 - 0.04)], color: 0x1b1b1b, tint: 0, rough: 0.7 });
      P.add(box(0.03, 0.03, 0.04), { pos: [sx * (w / 2 - 0.05), 0.055, sz * (d / 2 - 0.04)], color: 0x333333, tint: 0, rough: 0.5 });
    }
    P.add(rbox(0.09, 0.05, 0.004, 0.004, 1), { pos: [0.12, 0.5, d / 2 + 0.002], rot: [0, 0, 0.2], color: 0xffe066, tint: 0, rough: 0.5 });
    return P;
  },
  basket(r) {
    const P = new Parts();
    const g = lathe([[0, 0.005], [0.2, 0], [0.205, 0.01], [0.245, 0.4], [0.255, 0.405], [0.255, 0.42], [0.235, 0.415], [0.195, 0.015], [0, 0.015]], 36);
    P.add(g, { rough: 0.55, colorFn: (v) => { const a = Math.atan2(v.z, v.x); const r2 = Math.hypot(v.x, v.z); if (v.y > 0.05 && v.y < 0.37 && r2 > 0.2 && Math.sin(a * 36) > 0.2 && Math.sin(v.y * 70) > -0.2) return 0x3a3a3a; return null; } });
    const cols = [0xf4f1ea, 0x6f9fd8, 0xe58a8a, 0x2f2f2f, 0xf2d06b];
    for (let i = 0; i < 5; i++) {
      const c = sph(0.1, 9, 6); const s = r() * 30;
      deform(c, (v) => { v.y *= 0.45; v.x *= 1.4; const k = 1 + fbm(v.x * 15 + s, v.y * 15, v.z * 15, 2) * 0.35; v.multiplyScalar(k); });
      const a = (i / 6) * PI * 2 + r(); const d = i === 0 ? 0 : 0.11;
      P.add(c, { pos: [Math.cos(a) * d, 0.39 + r() * 0.05 + (i === 0 ? 0.04 : 0), Math.sin(a) * d], rot: [0, r() * PI, (r() - 0.5) * 0.4], color: cols[i % cols.length], tint: 0, rough: 1 });
    }
    P.add(tube([[0.05, 0.42, 0.12], [0.16, 0.43, 0.2], [0.27, 0.35, 0.18], [0.3, 0.2, 0.2]], 0.035, 14, 8), { color: 0x6f9fd8, tint: 0, rough: 1, scale: [1, 1, 0.8] });
    return P;
  },
  skateboard() {
    const P = new Parts();
    const deck = rbox(0.8, 0.014, 0.21, 0.006, 2);
    const g2 = deck;
    deform(g2, (v) => { const t = Math.max(0, Math.abs(v.x) - 0.28); v.y += t * t * 4.0; const tip = Math.max(0, Math.abs(v.x) - 0.3); v.z *= 1 - tip * tip * 6; }, false);
    P.add(g2, { pos: [0, 0.095, 0], rough: 0.5, colorFn: (v, n) => (n.y > 0.3 ? 0x1e1e1e : (n.y < -0.5 && Math.abs(v.x) < 0.12 && Math.abs(v.z) < 0.06) ? 0xffffff : null) });
    for (const sx of [-1, 1]) {
      P.add(box(0.06, 0.02, 0.16), { pos: [sx * 0.24, 0.078, 0], color: 0xb8b8b8, tint: 0, rough: 0.3, metal: 1 });
      P.add(cyl(0.006, 0.006, 0.2, 8), { rot: [H, 0, 0], pos: [sx * 0.24, 0.056, 0], color: 0xb8b8b8, tint: 0, rough: 0.3, metal: 1 });
      for (const sz of [-1, 1]) P.add(cyl(0.028, 0.028, 0.032, 14), { rot: [H, 0, 0], pos: [sx * 0.24, 0.028, sz * 0.095], color: 0xf2e7c8, tint: 0, rough: 0.5 });
    }
    return P;
  },

  // =============================== supermarket spill (cheap geometry; colourways via instanceColor on tint:1 parts)
  candybar(r) {           // tier 1: wrapped chocolate / snack bar with crimped ends
    const P = new Parts();
    const g = box(0.08, 0.013, 0.027, 4, 1, 1);
    deform(g, (v) => { const e = Math.abs(v.x) / 0.04; if (e > 0.76) { v.y *= 0.25; v.z *= 1.12; } v.y += Math.sin(v.x * 90 + r() * 0.01) * 0.0008; });
    P.add(g, { pos: [0, 0.0065, 0], rough: 0.32, metal: 0.35,
      colorFn: (v) => (Math.abs(v.x) > 0.03 ? 0xd6d6d6 : (v.y > 0.004 && v.x > -0.012 && v.x < 0.018) ? 0xfff1c8 : null) });
    return P;
  },
  fruit(r) {              // tier 1: apple / orange / lemon (palette), with a stem
    const P = new Parts();
    const g = sph(0.038, 8, 6); const s = r() * 9;
    deform(g, (v) => { v.y *= 0.9; if (v.y > 0.026) v.y -= (v.y - 0.026) * 0.8; v.multiplyScalar(1 + vnoise(v.x * 40 + s, v.y * 40, v.z * 40) * 0.03); });
    P.add(g, { pos: [0, 0.034, 0], rough: 0.35, colorFn: (v) => (v.y > 0.02 && Math.hypot(v.x, v.z) < 0.012 ? 0x8a9a3a : null) });
    P.add(cyl(0.002, 0.0025, 0.014, 4), { pos: [0.002, 0.066, 0], rot: [0, 0, 0.3], color: 0x5a3a1e, tint: 0, rough: 0.8 });
    return P;
  },
  tube(r) {               // tier 1: toothpaste / cosmetic tube (crimped flat end + cap)
    const P = new Parts();
    const g = cyl(0.012, 0.012, 0.07, 8, 2);
    deform(g, (v) => { const t = (v.y + 0.035) / 0.07; v.z *= 1 - 0.85 * t * t; v.x *= 1 + 0.35 * t; });
    P.add(g, { rot: [0, 0, H], pos: [0, 0.012, 0], rough: 0.3, colorFn: (v) => (v.y > 0.03 ? 0xe8e8e8 : (Math.abs(v.y) < 0.012 ? 0xffffff : null)) });
    P.add(cyl(0.008, 0.009, 0.014, 6), { rot: [0, 0, H], pos: [-0.042, 0.012, 0], color: 0xf4f4f4, tint: 0, rough: 0.3 });
    return P;
  },
  carton(r) {             // tier 2: milk / juice carton with a gable top
    const P = new Parts();
    const w = 0.068, h = 0.13;
    P.add(box(w, h, w, 1, 3, 1), { pos: [0, h / 2, 0], rough: 0.45,
      colorFn: (v, n) => (v.y > h * 0.28 ? 0xffffff : (Math.abs(n.z) > 0.5 && v.y > -h * 0.1 && v.y < h * 0.2 && Math.abs(v.x) < 0.02) ? 0xf6f0e0 : null) });
    const roof = box(w, 0.034, w, 1, 1, 1);
    deform(roof, (v) => { const t = (v.y + 0.017) / 0.034; v.x *= 1 - 0.95 * t; }, false);
    P.add(roof, { pos: [0, h + 0.017, 0], color: 0xf7f7f7, tint: 0, rough: 0.45 });
    P.add(box(0.004, 0.012, w), { pos: [0, h + 0.039, 0], color: 0xf0f0f0, tint: 0, rough: 0.45 });
    return P;
  },
  cupnoodle(r) {          // tier 2: instant cup noodle (paper cup + foil lid)
    const P = new Parts();
    P.add(lathe([[0, 0], [0.033, 0], [0.034, 0.004], [0.046, 0.086], [0.048, 0.09], [0, 0.092]], 12), { rough: 0.5,
      colorFn: (v) => (v.y > 0.089 ? 0xd9d9dc : v.y > 0.07 ? 0xffffff : v.y < 0.012 ? 0xffffff : (v.y > 0.035 && v.y < 0.052) ? 0xfff2c0 : null) });
    return P;
  },
  petbottle(r) {          // tier 2: PET drink bottle with a label band
    const P = new Parts();
    P.add(lathe([[0, 0], [0.031, 0.01], [0.031, 0.13], [0.026, 0.16], [0.012, 0.185], [0, 0.199]], 8), { rough: 0.12, color: 0xd8e8ee, tint: 0 });
    P.add(cyl(0.0318, 0.0318, 0.058, 8, 1, true), { pos: [0, 0.08, 0], rough: 0.4, colorFn: (v) => (Math.abs(v.y) < 0.006 ? 0xffffff : null) });
    P.add(cyl(0.0125, 0.0125, 0.014, 6), { pos: [0, 0.205, 0], color: 0xf2f2f2, tint: 0.5, rough: 0.4 });
    return P;
  },
  snackbox(r) {           // tier 2: small biscuit / choco-pie box
    const P = new Parts();
    P.add(box(0.13, 0.085, 0.045, 2, 2, 1), { pos: [0, 0.0425, 0], rough: 0.4,
      colorFn: (v, n) => (Math.abs(n.z) > 0.5 && Math.abs(v.x) < 0.035 && v.y > -0.02 && v.y < 0.03 ? 0xfff0d0 : n.y > 0.5 ? 0xf6f6f6 : null) });
    return P;
  },
  ramen(r) {              // tier 2: instant-noodle / snack pillow pack (flat, rectangular)
    const P = new Parts(); const s = r() * 9;
    const g = box(0.17, 0.04, 0.12, 4, 1, 3);
    deform(g, (v) => {
      const ex = 1 - Math.pow(Math.abs(v.x) / 0.085, 6), ez = 1 - Math.pow(Math.abs(v.z) / 0.06, 4);
      v.y *= Math.max(0.08, ex * ez); v.y += fbm(v.x * 40 + s, 0, v.z * 40, 2) * 0.003;
    });
    P.add(g, { pos: [0, 0.02, 0], rough: 0.3, metal: 0.45,
      colorFn: (v) => (Math.abs(v.x) > 0.075 ? 0xd9d9d9 : (v.y > 0.006 && Math.hypot(v.x - 0.02, v.z) < 0.03) ? 0xfff4d0 : null) });
    return P;
  },
  banana(r) {             // tier 2: banana
    const P = new Parts();
    const g = tube([[-0.085, 0.02, -0.02], [-0.04, 0.012, 0.012], [0.02, 0.012, 0.022], [0.08, 0.022, 0.0]], 0.017, 8, 5);
    deform(g, (v) => { v.y = Math.max(0.0, v.y); });
    P.add(g, { rough: 0.55, colorFn: (v) => (v.x < -0.078 || v.x > 0.075 ? 0x5a3e1e : null) });
    return P;
  },
  lotion(r) {             // tier 2: lotion / shampoo bottle with a pump
    const P = new Parts();
    const g = lathe([[0, 0], [0.026, 0], [0.03, 0.01], [0.03, 0.1], [0.024, 0.115], [0.012, 0.12], [0, 0.121]], 10);
    deform(g, (v) => { v.z *= 0.72; });
    P.add(g, { rough: 0.25, colorFn: (v) => (v.y > 0.03 && v.y < 0.08 && v.z > 0 ? 0xffffff : null) });
    P.add(cyl(0.008, 0.009, 0.022, 6), { pos: [0, 0.132, 0], color: 0xf4f4f4, tint: 0, rough: 0.3 });
    P.add(box(0.03, 0.008, 0.01), { pos: [0.01, 0.146, 0], color: 0xf4f4f4, tint: 0, rough: 0.3 });
    return P;
  },
  paper(r) {              // tier 2: memo / flyer / receipt sheet lying (slightly curled)
    const P = new Parts(); const s = r() * 9;
    const g = box(0.115, 0.0012, 0.155, 2, 1, 2);
    deform(g, (v) => { v.y += (v.x * v.x * 2.2 + v.z * v.z * 0.6) + fbm(v.x * 20 + s, 0, v.z * 20, 2) * 0.004; });
    P.add(g, { rough: 0.85, colorFn: (v, n) => (n.y < -0.5 ? 0xffffff : null) });
    return P;
  },
  cerealbox(r) {          // tier 3: cereal / cracker box (big printed front)
    const P = new Parts();
    const w = 0.2, h = 0.27, d = 0.065;
    P.add(box(w, h, d, 2, 3, 1), { pos: [0, h / 2, 0], rough: 0.45,
      colorFn: (v, n) => {
        if (Math.abs(n.z) > 0.5 && Math.abs(v.x) < 0.06 && v.y < 0.04 && v.y > -0.1) return 0xffe08a;   // bowl picture
        if (Math.abs(n.z) > 0.5 && v.y > 0.08) return 0xffffff;                                         // logo band
        if (n.y > 0.5 || n.y < -0.5) return 0xf2f2f2;
        return null;
      } });
    return P;
  },
  tshirt(r) {             // tier 3: crumpled T-shirt lying flat (sleeves out)
    const P = new Parts(); const s = r() * 20;
    const g = box(0.3, 0.02, 0.28, 4, 1, 4);
    deform(g, (v) => {
      const x = v.x / 0.15, z = v.z / 0.14;
      const sleeve = z < -0.35 ? 1 : 0;
      v.x *= sleeve ? 1 : 0.66 + 0.06 * Math.sin(z * 3 + s);
      if (z > 0.6 && Math.abs(x) < 0.3) v.z -= 0.02;                                   // neckline dip
      v.y += fbm(v.x * 14 + s, 0, v.z * 14, 3) * 0.03 + Math.sin(v.x * 18 + s) * 0.006;
      v.y = Math.max(-0.009, v.y);
    });
    P.add(g, { pos: [0, 0.012, 0], rough: 1, colorFn: (v) => (v.z > 0.12 && Math.abs(v.x) < 0.05 ? 0xe8e8e8 : null) });
    return P;
  },
  jeans(r) {              // tier 4: crumpled pair of jeans
    const P = new Parts(); const s = r() * 20;
    const g = box(0.56, 0.035, 0.3, 8, 1, 4);
    deform(g, (v) => {
      const x = (v.x + 0.28) / 0.56, z = v.z / 0.15;
      if (x > 0.38 && Math.abs(z) < 0.12) v.y -= 0.03;                               // crotch gap
      v.z *= x < 0.35 ? 1 : 0.82 + 0.25 * x;                                          // legs splay
      v.z += Math.sin(x * 5 + s) * 0.03 * x;
      v.y += fbm(v.x * 9 + s, 0, v.z * 9, 3) * 0.05;
      v.y = Math.max(-0.016, v.y);
    });
    P.add(g, { pos: [0, 0.018, 0], rough: 0.95, colorFn: (v) => (v.x < -0.255 ? 0x2a3550 : null) });
    return P;
  },
  drinkpack(r) {          // tier 4: shrink-wrapped 6-pack of PET bottles
    const P = new Parts();
    const body = box(0.198, 0.17, 0.132, 1, 1, 1);
    P.add(body, { pos: [0, 0.085, 0], rough: 0.15, color: 0xd8e8ee, tint: 0,
      colorFn: (v, n) => (Math.abs(n.y) < 0.6 && v.y > -0.03 && v.y < 0.03 ? 0xffffff : null) });
    const band = box(0.2, 0.052, 0.134, 1, 1, 1);
    P.add(band, { pos: [0, 0.09, 0], rough: 0.4 });
    for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) {
      const x = (i - 1) * 0.066, z = (j - 0.5) * 0.066;
      P.add(cone(0.028, 0.045, 6), { pos: [x, 0.1925, z], rough: 0.15, color: 0xd8e8ee, tint: 0 });
      P.add(cyl(0.012, 0.012, 0.012, 6), { pos: [x, 0.217, z], color: 0xf2f2f2, tint: 0, rough: 0.4 });
    }
    return P;
  },
  // =============================== flat "cover" mess (wide footprint, few triangles): what buries a floor
  plasticbag(r) {         // tier 3: crumpled store bag lying flat, handles out
    const P = new Parts(); const s = r() * 9;
    const g = box(0.27, 0.045, 0.2, 4, 1, 3);
    deform(g, (v) => {
      const ex = 1 - Math.pow(Math.abs(v.x) / 0.135, 3), ez = 1 - Math.pow(Math.abs(v.z) / 0.1, 3);
      v.y *= Math.max(0.12, ex * ez); v.y += fbm(v.x * 25 + s, 0, v.z * 25, 2) * 0.012 + 0.005;
      v.z *= 1 + 0.15 * Math.sin(v.x * 20 + s);
    });
    P.add(g, { pos: [0, 0.02, 0], rough: 0.42, colorFn: (v) => (Math.abs(v.z) < 0.035 && Math.abs(v.x) < 0.05 && v.y > 0.006 ? 0xffffff : null) });
    for (const z of [-0.05, 0.05]) P.add(torus(0.035, 0.006, 3, 4, PI), { rot: [H, 0, -H], pos: [0.14, 0.008, z], rough: 0.45 });
    return P;
  },
  newspaper(r) {          // tier 3: folded newspaper / leaflet bundle
    const P = new Parts(); const s = r() * 9;
    for (let i = 0; i < 2; i++) {
      const g = box(0.29, 0.002, 0.2, 2, 1, 1);
      deform(g, (v) => { v.y += Math.abs(v.x) * 0.04 * (i ? 1 : -0.3) + fbm(v.x * 10 + s + i, 0, v.z * 10, 2) * 0.004; });
      P.add(g, { pos: [(i - 0.5) * 0.03, 0.004 + i * 0.003, (i - 0.5) * 0.02], rot: [0, (i - 0.5) * 0.25, 0], rough: 0.9,
        colorFn: (v, n) => (n.y > 0.5 && v.z > 0.055 ? 0x3a3a3a : (n.y > 0.5 && v.x < -0.06 && v.z < 0.03) ? 0x8a8a8a : null) });
    }
    return P;
  },
  flatbox(r) {            // tier 4: flattened delivery box
    const P = new Parts();
    P.add(box(0.5, 0.008, 0.36, 2, 1, 1), { pos: [0, 0.004, 0], rough: 0.9, colorFn: (v, n) => (n.y > 0.5 && Math.abs(v.x) < 0.035 ? 0xc9ab7a : (n.y > 0.5 && v.x > 0.12 && v.z > 0.06) ? 0xffffff : null) });
    return P;
  },
  blanket(r) {            // tier 5: crumpled throw blanket / duvet slid onto the floor
    const P = new Parts(); const s = r() * 20;
    const g = box(0.86, 0.06, 0.66, 6, 1, 5);
    deform(g, (v) => {
      v.y += fbm(v.x * 4 + s, 0, v.z * 4, 3) * 0.08 + Math.sin(v.x * 9 + s) * 0.02 + 0.03;
      const e = Math.max(Math.abs(v.x) / 0.43, Math.abs(v.z) / 0.33); v.y *= 1 - 0.55 * e * e;
      v.x *= 1 + 0.06 * Math.sin(v.z * 7 + s);
    });
    flatBottom(g, 0.0, 0.0);
    P.add(g, { rough: 1, colorFn: (v) => (Math.abs(v.x) > 0.4 ? 0xeeeeee : null) });
    return P;
  },
};

// ------------------------------------------------------------------ catalog definitions
// tier/size: bounding diameter (m) inside ITEM_TIERS; mat: base key for mat(); fill: volume fill factor for growth (0..1);
// poses: [[euler], weight]; tilt: random extra tilt (rad); places: tags the scatterer uses (room affinities).
export const CATALOG = [
  // tier 0 — crumbs
  { key: 'crumb', tier: 0, size: 0.016, mat: 'plastic', fill: 0.8, palette: ['#ffffff', '#f3e3c8', '#e9cc9e'], poses: [UP], tilt: 0.3 },
  { key: 'cereal', tier: 0, size: 0.02, mat: 'plastic', fill: 0.6, palette: ['#e8a23c', '#e0452f', '#7cc24f', '#f2cf4a', '#b45ad8', '#f08a3a'], poses: [UP, [[H, 0, 0], 0.4]], tilt: 0.2 },
  { key: 'coin', tier: 0, size: 0.024, mat: 'plastic', fill: 0.7, palette: ['#e6c065', '#d9d9d9', '#c88456', '#e6c065'], poses: [UP], tilt: 0.04 },
  { key: 'candy', tier: 0, size: 0.034, mat: 'plastic', fill: 0.6, palette: ['#ff5c7a', '#ffb43a', '#5cc8ff', '#8be36b', '#c38bff', '#ff8fd0'], poses: [UP], tilt: 0.1 },
  { key: 'popcorn', tier: 0, size: 0.022, mat: 'plastic', fill: 0.7, palette: ['#ffffff', '#fff3d6', '#ffe9b8'], poses: [UP], tilt: 0.5 },
  { key: 'bottlecap', tier: 0, size: 0.032, mat: 'plastic', fill: 0.5, palette: ['#d83a2e', '#e6c065', '#d9d9d9', '#2f6fd1', '#2fa34f'], poses: [UP, [[PI, 0, 0], 0.5]], tilt: 0.05 },
  { key: 'button', tier: 0, size: 0.018, mat: 'plastic', fill: 0.6, palette: ['#f4efe4', '#2a2a2a', '#8a5a3a', '#d9415a', '#4a7fd1'], poses: [UP], tilt: 0.05 },
  { key: 'gummy', tier: 0, size: 0.026, mat: 'plastic', fill: 0.8, palette: ['#ff4a5a', '#ffb02e', '#ffe14a', '#5ad15a', '#ff7ab8', '#ffffff'], poses: [UP, [[-H, 0, 0], 1.5]], tilt: 0.1 },
  // tier 1 — small
  { key: 'wrapper', tier: 1, size: 0.07, mat: 'plastic', fill: 0.5, palette: ['#e8463c', '#f2c624', '#3b82f0', '#b45ad8', '#2fa37a', '#ff7ab8'], poses: [UP], tilt: 0.1 },
  { key: 'brick', tier: 1, size: 0.06, mat: 'plastic', fill: 0.9, palette: ['#d8262c', '#f6c400', '#1e5fc6', '#2f9e44', '#f4f4f4', '#f08a24', '#8b5cf6'], poses: [UP, [[H, 0, 0], 0.4]], tilt: 0 },
  { key: 'crayon', tier: 1, size: 0.085, mat: 'plastic', fill: 0.5, palette: ['#e8302c', '#f28a1e', '#f2d21e', '#38a838', '#2a64d6', '#7a3fc4', '#e85aa8', '#6b3e1e'], poses: [UP], tilt: 0 },
  { key: 'battery', tier: 1, size: 0.055, mat: 'plastic', fill: 0.6, palette: ['#202020', '#1e5fc6', '#d8262c', '#2a2a2a'], poses: [UP], tilt: 0 },
  { key: 'keys', tier: 1, size: 0.085, mat: 'plastic', fill: 0.5, palette: ['#e8463c', '#3b82f0', '#f2c624', '#2fa37a', '#ff8fb1'], poses: [UP], tilt: 0.03 },
  { key: 'dice', tier: 1, size: 0.045, mat: 'plastic', fill: 1, palette: ['#ffffff', '#f6efe0', '#e8463c', '#ffd23a', '#7fc4ff'], poses: [UP, [[H, 0, 0], 1], [[0, 0, H], 1], [[PI, 0, 0], 1]], tilt: 0 },
  { key: 'earbuds', tier: 1, size: 0.07, mat: 'plastic', fill: 0.9, palette: ['#ffffff', '#ffffff', '#1e1e1e', '#ffc8d8', '#c8e6ff'], poses: [UP, [[H, 0, 0], 0.5]], tilt: 0 },
  { key: 'paperball', tier: 1, size: 0.07, mat: 'plastic', fill: 0.7, palette: ['#ffffff', '#fbf7ec', '#fff4b8'], poses: [UP], tilt: 0.4 },
  { key: 'duck', tier: 1, size: 0.085, mat: 'plastic', fill: 0.8, palette: ['#ffd12a', '#ffd12a', '#ff9fc6', '#7fd4ff'], poses: [UP, [[0, 0, H], 0.25]], tilt: 0.05 },
  { key: 'candybar', tier: 1, size: 0.084, mat: 'plastic', fill: 0.7, palette: ['#d8262c', '#3b2a8a', '#f2c624', '#2f9e44', '#f08a24', '#8a4a2a', '#1d1d1f', '#2a8ad8'], poses: [UP], tilt: 0.08 },
  { key: 'fruit', tier: 1, size: 0.082, mat: 'plastic', fill: 1, palette: ['#d8262c', '#b81d22', '#f08a24', '#f2d22a', '#8cc43a', '#e85a3a'], poses: [UP], tilt: 0.15 },
  { key: 'tube', tier: 1, size: 0.088, mat: 'plastic', fill: 0.6, palette: ['#2a7ad8', '#e8463c', '#2fa37a', '#ffb3c7', '#f2f2f2', '#7a3fc4'], poses: [UP], tilt: 0.05 },
  { key: 'cookie', tier: 1, size: 0.065, mat: 'plastic', fill: 0.6, palette: ['#ffffff', '#f2e2c8', '#c79a7a'], poses: [UP], tilt: 0.06 },
  // tier 2 — handheld
  { key: 'sock', tier: 2, size: 0.2, mat: 'fabric_cotton', fill: 0.45, palette: ['#ffffff', '#2a2a2a', '#ff8fb1', '#7fb6ff', '#ffd166', '#9be38b', '#c4a3ff', '#ff7a5c'], poses: [UP], tilt: 0 },
  { key: 'coffeecup', tier: 2, size: 0.14, mat: 'plastic', fill: 0.7, palette: ['#b07a4a', '#3a6b4a', '#c45a3a', '#8a8a8a'], poses: [UP, [[H, 0, 0], 1.2]], tilt: 0 },
  { key: 'can', tier: 2, size: 0.135, mat: 'plastic', fill: 0.8, palette: ['#d8262c', '#1e5fc6', '#2f9e44', '#f2c624', '#f08a24', '#cfcfcf', '#7a3fc4'], poses: [UP, [[H, 0, 0], 1.5]], tilt: 0 },
  { key: 'phone', tier: 2, size: 0.17, mat: 'plastic', fill: 0.5, palette: ['#1d1d1f', '#f2f2f2', '#c9a7e8', '#a8d8c8', '#ff8fa0'], poses: [UP, [[PI, 0, 0], 0.3]], tilt: 0 },
  { key: 'remote', tier: 2, size: 0.19, mat: 'plastic', fill: 0.5, palette: ['#1d1d1f', '#2a2a2a', '#e8e8e8', '#3a3a3a'], poses: [UP], tilt: 0 },
  { key: 'toycar', tier: 2, size: 0.13, mat: 'plastic', fill: 0.7, palette: ['#d8262c', '#1e5fc6', '#f6c400', '#2f9e44', '#f08a24', '#ffffff'], poses: [UP, [[0, 0, H], 0.2]], tilt: 0 },
  { key: 'tissue', tier: 2, size: 0.11, mat: 'plastic', fill: 0.5, palette: ['#ffffff', '#fdf8f2', '#ffeef2'], poses: [UP], tilt: 0.3 },
  { key: 'chipbag', tier: 2, size: 0.2, mat: 'plastic', fill: 0.5, palette: ['#d8262c', '#1e5fc6', '#f08a24', '#2f9e44', '#7a3fc4', '#1d1d1f'], poses: [UP], tilt: 0.08 },
  { key: 'mug', tier: 2, size: 0.12, mat: 'plastic', fill: 0.7, palette: ['#ffffff', '#f2c6c6', '#9fc3e8', '#2a2a2a', '#f6d77a', '#a8d8a8'], poses: [UP], tilt: 0 },
  { key: 'juicebox', tier: 2, size: 0.13, mat: 'plastic', fill: 0.7, palette: ['#ffb347', '#ff6b8a', '#8be36b', '#7fd4ff'], poses: [UP, [[H, 0, 0], 1]], tilt: 0 },
  { key: 'carton', tier: 2, size: 0.17, mat: 'plastic', fill: 0.85, palette: ['#3b82f0', '#e8463c', '#f2c624', '#2fa37a', '#ff8fb1', '#8a5a3a'], poses: [UP, [[H, 0, 0], 1.6], [[0, 0, H], 0.6]], tilt: 0 },
  { key: 'cupnoodle', tier: 2, size: 0.13, mat: 'plastic', fill: 0.8, palette: ['#d8262c', '#f08a24', '#f2c624', '#2f9e44', '#1d1d1f', '#c8102e'], poses: [UP, [[H, 0, 0], 1.0]], tilt: 0 },
  { key: 'petbottle', tier: 2, size: 0.2, mat: 'plastic', fill: 0.6, palette: ['#d8262c', '#2a7ad8', '#2fa37a', '#f2c624', '#f08a24', '#7fd4ff', '#1d1d1f'], poses: [[[0, 0, H], 3], UP], tilt: 0 },
  { key: 'snackbox', tier: 2, size: 0.155, mat: 'plastic', fill: 0.7, palette: ['#d8262c', '#f2c624', '#3b2a8a', '#2f9e44', '#f08a24', '#ff8fb1', '#2a7ad8', '#8a4a2a'], poses: [UP, [[H, 0, 0], 2.5], [[0, 0, H], 0.7]], tilt: 0 },
  { key: 'ramen', tier: 2, size: 0.19, mat: 'plastic', fill: 0.6, palette: ['#d8262c', '#f08a24', '#f2c624', '#2f9e44', '#1d1d1f', '#c8102e', '#2a7ad8'], poses: [UP], tilt: 0.06 },
  { key: 'banana', tier: 2, size: 0.18, mat: 'plastic', fill: 0.7, palette: ['#f2d22a', '#f6dc4a', '#d8c43a', '#e8c82a'], poses: [UP], tilt: 0.05 },
  { key: 'lotion', tier: 2, size: 0.16, mat: 'plastic', fill: 0.75, palette: ['#ffb3c7', '#c8e6ff', '#fff2c6', '#d8b8f0', '#f2f2f2', '#9be3d8'], poses: [UP, [[0, 0, H], 2]], tilt: 0 },
  { key: 'paper', tier: 2, size: 0.19, mat: 'plastic', fill: 0.15, palette: ['#ffffff', '#ffffff', '#fbf7ec', '#fff4b8', '#cfe8ff', '#ffd6e0', '#ffb347', '#9be38b', '#ff7a7a', '#c4a3ff'], poses: [UP], tilt: 0.05 },
  // tier 3 — medium
  { key: 'book', tier: 3, size: 0.3, mat: 'plastic', fill: 0.6, palette: ['#c0392b', '#2c5aa0', '#2f8f5b', '#e6b422', '#6b3fa0', '#1d1d1f', '#e87a5d'], poses: [UP, [[PI, 0, 0], 0.4]], tilt: 0 },
  { key: 'sneaker', tier: 3, size: 0.32, mat: 'plastic', fill: 0.55, palette: ['#ffffff', '#e8463c', '#2c5aa0', '#1d1d1f', '#ffb3c7', '#9be38b', '#f2c624'], poses: [UP, [[0, 0, H], 0.35]], tilt: 0 },
  { key: 'plush', tier: 3, size: 0.32, mat: 'fabric_boucle', fill: 0.6, palette: ['#b07a4a', '#ffb3c7', '#e8d8b8', '#9fc3e8', '#d8b8f0'], poses: [UP, [[-H, 0, 0], 0.4]], tilt: 0.1 },
  { key: 'bowl', tier: 3, size: 0.24, mat: 'plastic', fill: 0.6, palette: ['#ffffff', '#e8f0f8', '#f8e8d8', '#c8dcc8'], poses: [UP], tilt: 0 },
  { key: 'magazines', tier: 3, size: 0.37, mat: 'plastic', fill: 0.5, palette: ['#e94f64', '#3d7fd1', '#f2c14e', '#2fa37a', '#ffffff'], poses: [UP], tilt: 0 },
  { key: 'controller', tier: 3, size: 0.22, mat: 'plastic', fill: 0.6, palette: ['#1d1d1f', '#f2f2f2', '#3b5bd6', '#e8463c'], poses: [UP], tilt: 0 },
  { key: 'cap', tier: 3, size: 0.29, mat: 'fabric_cotton', fill: 0.4, palette: ['#e8463c', '#2c5aa0', '#1d1d1f', '#f2f2f2', '#2f8f5b', '#f2c624'], poses: [UP, [[PI, 0, 0], 0.3]], tilt: 0.05 },
  { key: 'towel', tier: 3, size: 0.36, mat: 'fabric_cotton', fill: 0.5, palette: ['#ffffff', '#bfe0f0', '#f6c8d0', '#f2e2b0', '#c8e6c8', '#d8d0f0'], poses: [UP], tilt: 0 },
  { key: 'ball', tier: 3, size: 0.23, mat: 'plastic', fill: 0.9, palette: ['#ffffff', '#fff4d6'], poses: [UP], tilt: 0 },
  { key: 'cerealbox', tier: 3, size: 0.34, mat: 'plastic', fill: 0.7, palette: ['#e8463c', '#f2c624', '#2a7ad8', '#2fa37a', '#f08a24', '#7a3fc4'], poses: [[[H, 0, 0], 2.2], UP, [[0, 0, H], 0.6]], tilt: 0 },
  { key: 'tshirt', tier: 3, size: 0.37, mat: 'fabric_cotton', fill: 0.3, palette: ['#ffffff', '#1d1d1f', '#e8463c', '#2c5aa0', '#f2c624', '#9be38b', '#ff8fb1', '#8a8a8a', '#7fd4ff'], poses: [UP], tilt: 0.04 },
  { key: 'plasticbag', tier: 3, size: 0.33, mat: 'plastic', fill: 0.15, palette: ['#ffffff', '#f4f4f4', '#e8463c', '#2a7ad8', '#f2c624', '#2fa37a', '#1d1d1f', '#ff8fb1'], poses: [UP], tilt: 0.04 },
  { key: 'newspaper', tier: 3, size: 0.36, mat: 'plastic', fill: 0.15, palette: ['#f4f1ea', '#ece6d8', '#f6e8e8', '#e8eef6', '#fff6d0'], poses: [UP], tilt: 0.03 },
  // tier 4 — large
  { key: 'cushion', tier: 4, size: 0.55, mat: 'fabric_velvet', fill: 0.5, palette: ['#e8a87c', '#7fa8c8', '#d8c8a8', '#c87a8a', '#8ab88a', '#f2d06b', '#b8a0d8'], poses: [UP, [[H * 0.9, 0, 0], 0.4]], tilt: 0.06 },
  { key: 'pizzabox', tier: 4, size: 0.51, mat: 'cardboard', fill: 0.4, palette: ['#ffffff', '#f6efe4', '#ffffff'], poses: [UP], tilt: 0 },
  { key: 'backpack', tier: 4, size: 0.52, mat: 'plastic', fill: 0.6, palette: ['#e8463c', '#2c5aa0', '#f2c624', '#2f8f5b', '#ff8fb1', '#7a3fc4'], poses: [UP, [[-H, 0, 0], 0.6]], tilt: 0.05 },
  { key: 'laundry', tier: 4, size: 0.6, mat: 'fabric_cotton', fill: 0.45, palette: ['#ffffff', '#ffd6e0', '#d6ecff', '#fff2c6'], poses: [UP], tilt: 0 },
  { key: 'toolbox', tier: 4, size: 0.5, mat: 'plastic', fill: 0.8, palette: ['#d8262c', '#d8262c', '#1e5fc6', '#f6c400', '#2a2a2a'], poses: [UP], tilt: 0 },
  { key: 'bucket', tier: 4, size: 0.43, mat: 'plastic', fill: 0.6, palette: ['#2f86d6', '#e8463c', '#f2c624', '#3fae6a', '#f2f2f2'], poses: [UP, [[H, 0, 0], 0.4]], tilt: 0 },
  { key: 'shopbag', tier: 4, size: 0.5, mat: 'plastic', fill: 0.5, palette: ['#c8a070', '#f2ece0', '#f6c8d0', '#1d1d1f'], poses: [UP], tilt: 0 },
  { key: 'jeans', tier: 4, size: 0.6, mat: 'fabric_cotton', fill: 0.35, palette: ['#3a5a8a', '#2a3f66', '#5a7aa8', '#1d1d1f', '#d8c8a8'], poses: [UP], tilt: 0.04 },
  { key: 'drinkpack', tier: 4, size: 0.42, mat: 'plastic', fill: 0.8, palette: ['#2a7ad8', '#d8262c', '#2fa37a', '#f2c624', '#f08a24'], poses: [UP, [[H, 0, 0], 0.5]], tilt: 0 },
  { key: 'flatbox', tier: 4, size: 0.62, mat: 'cardboard', fill: 0.2, palette: ['#ffffff', '#f6ecdc', '#e8dcc8'], poses: [UP], tilt: 0.02 },
  // tier 5 — huge
  { key: 'trashbag', tier: 5, size: 0.8, mat: 'plastic', fill: 0.6, palette: ['#1d1d1f', '#2a2a2a', '#3a5a3a', '#2a3a5a', '#f0f0f0'], poses: [UP], tilt: 0.06 },
  { key: 'cardbox', tier: 5, size: 0.8, mat: 'cardboard', fill: 0.8, palette: ['#ffffff', '#f6ecdc', '#e8dcc8'], poses: [UP], tilt: 0 },
  { key: 'beanbag', tier: 5, size: 1.0, mat: 'fabric_velvet', fill: 0.6, palette: ['#e8a87c', '#7fa8c8', '#c87a8a', '#8ab88a', '#f2d06b', '#d8d0c8'], poses: [UP], tilt: 0 },
  { key: 'suitcase', tier: 5, size: 0.86, mat: 'plastic', fill: 0.8, palette: ['#e8463c', '#2c5aa0', '#f2c624', '#1d1d1f', '#ff8fb1', '#9be3d8'], poses: [UP, [[-H, 0, 0], 0.8]], tilt: 0 },
  { key: 'basket', tier: 5, size: 0.76, mat: 'plastic', fill: 0.6, palette: ['#ffffff', '#cfe6f5', '#f5d0dc', '#d8ecd0'], poses: [UP], tilt: 0 },
  { key: 'blanket', tier: 5, size: 1.05, mat: 'fabric_cotton', fill: 0.3, palette: ['#e8a87c', '#7fa8c8', '#d8c8a8', '#c87a8a', '#8ab88a', '#f2d06b', '#b8a0d8', '#f4f1ea'], poses: [UP], tilt: 0.02 },
  { key: 'skateboard', tier: 5, size: 0.82, mat: 'plastic', fill: 0.35, palette: ['#e8463c', '#2c5aa0', '#f2c624', '#2f8f5b', '#ff8fb1', '#7a3fc4'], poses: [UP], tilt: 0 },
];
// def.name = localized display name (src/i18n: item.<key>), read on demand; the generator only ever uses def.key
for (const d of CATALOG) Object.defineProperty(d, 'name', { enumerable: true, get: () => tr('item.' + d.key) });

// ------------------------------------------------------------------ low-poly proxies
// The mess is thousands of items: on the lower tiers the bulk types use these proxies (built at literal segment counts).
// LO_SMALL is used from medium detail down for tiers 0–1, everything in LO below LO_DETAIL. Placement never depends on the
// geometry (metrics.js), only the look.
const LO = {
  crumb(r) { const P = new Parts(); const g = ico(0.007, 0); deform(g, (v) => { v.x *= 1.3; v.y *= 0.6; }); P.add(g, { rough: 0.9, flat: true, colorFn: (v) => (v.y > 0.002 ? 0xc07a3c : 0xf0d6a2) }); return P; },
  cereal() { const P = new Parts(); P.add(torus(0.0075, 0.0036, 3, 6), { rot: [H, 0, 0], pos: [0, 0.0036, 0], rough: 0.75 }); return P; },
  coin() { const P = new Parts(); P.add(cyl(0.0116, 0.0116, 0.0018, 7), { pos: [0, 0.0009, 0], rough: 0.32, metal: 1 }); return P; },
  candy() { const P = new Parts(); const b = ico(0.0095, 0); deform(b, (v) => { v.x *= 1.25; }); P.add(b, { pos: [0, 0.009, 0], rough: 0.12 });
    P.add(box(0.03, 0.009, 0.004), { pos: [0, 0.009, 0], rough: 0.25, color: 0xf2f2f2 }); return P; },
  popcorn(r) { const P = new Parts(); const g = ico(0.0065, 0); lumpy(g, 0.002, 400, r() * 9, 1); P.add(g, { pos: [0, 0.0055, 0], rough: 0.9, flat: true, color: 0xfffaf0 }); return P; },
  bottlecap() { const P = new Parts(); P.add(cyl(0.0145, 0.016, 0.0065, 7), { pos: [0, 0.00325, 0], rough: 0.35, metal: 0.9, colorFn: (v, n) => (n.y > 0.5 ? 0xe8e8e8 : null) }); return P; },
  button() { const P = new Parts(); P.add(cyl(0.009, 0.0088, 0.0028, 6), { pos: [0, 0.0014, 0], rough: 0.2 }); return P; },
  gummy() { const P = new Parts(); const b = ico(0.0068, 0); deform(b, (v) => { v.y *= 1.3; }); P.add(b, { pos: [0, 0.009, 0], rough: 0.08 }); P.add(ico(0.0052, 0), { pos: [0, 0.019, 0], rough: 0.08 }); return P; },
  wrapper(r) { const P = new Parts(); const g = box(0.064, 0.0025, 0.04, 2, 1, 1); deform(g, (v) => { v.y += Math.abs(v.x) * 0.08; if (Math.abs(v.x) > 0.02) v.z *= 0.6; });
    P.add(g, { rough: 0.28, metal: 0.75, colorFn: (v) => (Math.abs(v.x) > 0.022 ? 0xe8e8e8 : null) }); return P; },
  brick() { const P = new Parts(); P.add(box(0.064, 0.038, 0.032), { pos: [0, 0.019, 0], rough: 0.18 });
    for (const z of [-0.008, 0.008]) P.add(box(0.058, 0.0045, 0.0085), { pos: [0, 0.0402, z], rough: 0.18 }); return P; },
  crayon() { const P = new Parts(); P.add(cyl(0.0048, 0.0048, 0.068, 4), { rot: [0, 0, H], pos: [0, 0.0048, 0], rough: 0.55, colorFn: (v) => (Math.abs(v.y) < 0.022 ? 0xf2f2f2 : null) });
    P.add(cone(0.0048, 0.012, 4), { rot: [0, 0, -H], pos: [0.04, 0.0048, 0], rough: 0.5 }); return P; },
  battery() { const P = new Parts(); P.add(cyl(0.0072, 0.0072, 0.05, 6), { rot: [0, 0, H], pos: [0, 0.0072, 0], rough: 0.3, metal: 0.6, colorFn: (v) => (v.y > 0.018 ? 0xc68a3c : null) }); return P; },
  keys(r) { const P = new Parts(); P.add(torus(0.013, 0.0014, 3, 6), { rot: [H, 0, 0], pos: [0, 0.0014, 0], rough: 0.25, metal: 1, tint: 0, color: 0xd0d0d0 });
    P.add(box(0.05, 0.002, 0.012), { pos: [0.035, 0.0015, 0.004], rough: 0.3, tint: 1 }); P.add(box(0.045, 0.002, 0.008), { pos: [0.02, 0.0015, -0.03], rot: [0, 0.9, 0], rough: 0.25, metal: 1, tint: 0, color: 0xcfcfcf }); return P; },
  dice() { const P = new Parts(); P.add(box(0.026, 0.026, 0.026), { pos: [0, 0.013, 0], rough: 0.2 }); return P; },
  earbuds() { const P = new Parts(); P.add(box(0.052, 0.024, 0.044), { pos: [0, 0.012, 0], rough: 0.14 }); return P; },
  paperball(r) { const P = new Parts(); const g = ico(0.03, 0); lumpy(g, 0.008, 60, r() * 9, 1); P.add(g, { pos: [0, 0.028, 0], rough: 0.85, flat: true }); return P; },
  duck() { const P = new Parts(); const b = ico(0.03, 0); deform(b, (v) => { v.x *= 1.25; v.y *= 0.75; }); P.add(b, { pos: [0, 0.022, 0], rough: 0.3 });
    P.add(ico(0.019, 0), { pos: [0.02, 0.048, 0], rough: 0.3 }); P.add(box(0.016, 0.006, 0.012), { pos: [0.042, 0.044, 0], color: 0xff7a1a, tint: 0, rough: 0.35 }); return P; },
  cookie() { const P = new Parts(); P.add(cyl(0.03, 0.031, 0.009, 7), { pos: [0, 0.0045, 0], rough: 0.85, colorFn: (v) => (v.y > 0.004 ? 0xd9a35a : 0xb57a38) }); return P; },
  candybar() { const P = new Parts(); P.add(box(0.08, 0.013, 0.027), { pos: [0, 0.0065, 0], rough: 0.32, metal: 0.35 }); return P; },
  fruit() { const P = new Parts(); const g = ico(0.038, 0); deform(g, (v) => { v.y *= 0.9; }); P.add(g, { pos: [0, 0.034, 0], rough: 0.35 }); return P; },
  tube() { const P = new Parts(); const g = box(0.07, 0.016, 0.024, 2, 1, 1); deform(g, (v) => { if (v.x > 0) { v.y *= 0.4; v.z *= 1.3; } });
    P.add(g, { pos: [0, 0.008, 0], rough: 0.3 }); P.add(box(0.014, 0.016, 0.016), { pos: [-0.042, 0.008, 0], color: 0xf4f4f4, tint: 0, rough: 0.3 }); return P; },
  sock() { const P = new Parts(); const g = tube([[-0.12, 0, 0], [-0.02, 0, 0], [0.03, 0, 0.03], [0.04, 0, 0.09]], 0.03, 5, 4); deform(g, (v) => { v.y *= 0.3; v.y += 0.01; });
    P.add(g, { rough: 0.95, colorFn: (v) => (v.x < -0.09 ? 0xffffff : v.z > 0.07 ? 0x9a9a9a : null) }); return P; },
  coffeecup() { const P = new Parts(); P.add(cyl(0.036, 0.026, 0.11, 6), { pos: [0, 0.055, 0], rough: 0.6, tint: 0, color: 0xf6f3ec, colorFn: (v) => (Math.abs(v.y) < 0.02 ? W : null) });
    P.add(cyl(0.039, 0.039, 0.01, 6), { pos: [0, 0.115, 0], rough: 0.35, tint: 0, color: 0xfaf8f4 }); return P; },
  can() { const P = new Parts(); P.add(cyl(0.0332, 0.0332, 0.122, 6, 1), { pos: [0, 0.061, 0], rough: 0.25, metal: 0.85, colorFn: (v, n) => (Math.abs(n.y) > 0.5 ? 0xe0e0e0 : null) }); return P; },
  phone() { const P = new Parts(); P.add(box(0.074, 0.0085, 0.153), { pos: [0, 0.00425, 0], rough: 0.25, metal: 0.4 });
    P.add(box(0.068, 0.001, 0.146), { pos: [0, 0.009, 0], color: 0x07080a, tint: 0, rough: 0.05 }); return P; },
  remote() { const P = new Parts(); P.add(box(0.046, 0.02, 0.185), { pos: [0, 0.01, 0], rough: 0.4, colorFn: (v, n) => (n.y > 0.5 && v.z < -0.05 ? 0x8a8a8a : null) }); return P; },
  toycar() { const P = new Parts(); P.add(box(0.11, 0.028, 0.05), { pos: [0, 0.022, 0], rough: 0.15 }); P.add(box(0.05, 0.024, 0.044), { pos: [-0.006, 0.046, 0], rough: 0.15, color: 0xb8c4d0 });
    P.add(box(0.1, 0.022, 0.056), { pos: [0, 0.011, 0], color: 0x1b1b1b, tint: 0, rough: 0.8 }); return P; },
  tissue(r) { const P = new Parts(); const g = ico(0.05, 0); deform(g, (v) => { v.y *= 0.5; }); lumpy(g, 0.012, 30, r() * 9, 1); P.add(g, { pos: [0, 0.022, 0], rough: 0.95, flat: true }); return P; },
  chipbag(r) { const P = new Parts(); const g = box(0.15, 0.05, 0.2, 2, 1, 2); deform(g, (v) => { if (Math.abs(v.x) > 0.07 || Math.abs(v.z) > 0.09) v.y *= 0.15; });
    P.add(g, { pos: [0, 0.026, 0], rough: 0.3, metal: 0.55, colorFn: (v) => (Math.abs(v.z) > 0.088 ? 0xd8d8d8 : null) }); return P; },
  mug() { const P = new Parts(); P.add(cyl(0.039, 0.036, 0.097, 6), { pos: [0, 0.0485, 0], rough: 0.1 }); P.add(box(0.012, 0.05, 0.01), { pos: [0.045, 0.05, 0], rough: 0.1 }); return P; },
  juicebox() { const P = new Parts(); P.add(box(0.045, 0.1, 0.03), { pos: [0, 0.05, 0], rough: 0.5, colorFn: (v) => (v.y > 0.035 ? 0xffffff : null) }); return P; },
  carton() { const P = new Parts(); P.add(box(0.068, 0.13, 0.068), { pos: [0, 0.065, 0], rough: 0.45, colorFn: (v) => (v.y > 0.036 ? 0xffffff : null) });
    const roof = box(0.068, 0.034, 0.068); deform(roof, (v) => { if (v.y > 0) v.x *= 0.05; }); P.add(roof, { pos: [0, 0.147, 0], color: 0xf7f7f7, tint: 0, rough: 0.45 }); return P; },
  cupnoodle() { const P = new Parts(); P.add(cyl(0.047, 0.034, 0.092, 6), { pos: [0, 0.046, 0], rough: 0.5, colorFn: (v, n) => (n.y > 0.5 ? 0xd9d9dc : v.y > 0.025 ? 0xffffff : null) }); return P; },
  petbottle() { const P = new Parts(); P.add(cyl(0.031, 0.031, 0.15, 6), { pos: [0, 0.075, 0], rough: 0.3, colorFn: (v) => (Math.abs(v.y) > 0.03 ? 0xd8e8ee : null) });
    P.add(cyl(0.012, 0.028, 0.055, 5), { pos: [0, 0.1775, 0], rough: 0.12, color: 0xd8e8ee, tint: 0 }); return P; },
  snackbox() { const P = new Parts(); P.add(box(0.13, 0.085, 0.045), { pos: [0, 0.0425, 0], rough: 0.4 }); return P; },
  ramen() { const P = new Parts(); const g = box(0.17, 0.04, 0.12, 2, 1, 1); deform(g, (v) => { if (Math.abs(v.x) > 0.04) v.y *= 0.25; });
    P.add(g, { pos: [0, 0.02, 0], rough: 0.3, metal: 0.45 }); return P; },
  banana() { const P = new Parts(); P.add(tube([[-0.085, 0.02, -0.02], [0.0, 0.012, 0.02], [0.08, 0.022, 0.0]], 0.017, 3, 3), { rough: 0.55 }); return P; },
  lotion() { const P = new Parts(); const g = cyl(0.026, 0.03, 0.12, 6); deform(g, (v) => { v.z *= 0.72; }); P.add(g, { pos: [0, 0.06, 0], rough: 0.25 });
    P.add(box(0.03, 0.03, 0.012), { pos: [0.005, 0.135, 0], color: 0xf4f4f4, tint: 0, rough: 0.3 }); return P; },
  paper() { const P = new Parts(); P.add(box(0.115, 0.0012, 0.155), { rough: 0.85 }); return P; },
  book() { const P = new Parts(); P.add(box(0.17, 0.032, 0.24), { pos: [0, 0.016, 0], rough: 0.45, colorFn: (v, n) => (n.x > 0.5 ? 0xf4eedf : null) }); return P; },
  sneaker() { const P = new Parts(); P.add(box(0.1, 0.026, 0.28), { pos: [0, 0.013, 0], color: 0xf7f5f0, tint: 0, rough: 0.6 });
    const up = box(0.09, 0.07, 0.25, 1, 1, 2); deform(up, (v) => { if (v.z > 0.04 && v.y > 0) v.y -= (v.z - 0.04) * 0.4; if (v.y > 0) v.x *= 0.75; }); P.add(up, { pos: [0, 0.06, -0.01], rough: 0.75 }); return P; },
  plush() { const P = new Parts(); const fur = { rough: 1 }; P.add(ico(0.075, 1), { ...fur, pos: [0, 0.075, 0] }); P.add(ico(0.06, 0), { ...fur, pos: [0, 0.18, 0.005] });
    for (const s of [-1, 1]) { P.add(ico(0.022, 0), { ...fur, pos: [s * 0.048, 0.232, 0] }); P.add(ico(0.026, 0), { ...fur, pos: [s * 0.06, 0.03, 0.06] }); } return P; },
  bowl() { const P = new Parts(); P.add(lathe([[0, 0], [0.045, 0], [0.085, 0.05], [0.1, 0.075], [0, 0.05]], 6), { rough: 0.08, colorFn: (v) => (v.y > 0.045 && Math.hypot(v.x, v.z) < 0.08 ? 0xf3ead6 : null) }); return P; },
  controller() { const P = new Parts(); P.add(box(0.13, 0.03, 0.065), { pos: [0, 0.024, 0], rough: 0.4 }); for (const s of [-1, 1]) P.add(box(0.04, 0.03, 0.06), { pos: [s * 0.05, 0.02, 0.035], rot: [0, s * 0.45, 0], rough: 0.45 }); return P; },
  towel(r) { const P = new Parts(); const g = box(0.34, 0.05, 0.2, 3, 1, 2); const s = r() * 9; deform(g, (v) => { v.y += fbm(v.x * 18 + s, 0, v.z * 18, 2) * 0.02; }); P.add(g, { pos: [0, 0.025, 0], rough: 1 }); return P; },
  plasticbag(r) { const P = new Parts(); const g = box(0.27, 0.03, 0.2, 2, 1, 2); const s = r() * 9; deform(g, (v) => { v.y += fbm(v.x * 25 + s, 0, v.z * 25, 2) * 0.01; if (Math.abs(v.x) > 0.1 || Math.abs(v.z) > 0.08) v.y *= 0.3; }); P.add(g, { pos: [0, 0.015, 0], rough: 0.42 }); return P; },
  newspaper() { const P = new Parts(); P.add(box(0.29, 0.004, 0.2), { pos: [0, 0.002, 0], rough: 0.9 }); return P; },
  flatbox() { const P = new Parts(); P.add(box(0.5, 0.008, 0.36), { pos: [0, 0.004, 0], rough: 0.9 }); return P; },
  blanket(r) { const P = new Parts(); const s = r() * 9; const g = box(0.86, 0.06, 0.66, 3, 1, 3); deform(g, (v) => { v.y += fbm(v.x * 4 + s, 0, v.z * 4, 2) * 0.06 + 0.03; }); flatBottom(g, 0.0, 0.0); P.add(g, { rough: 1 }); return P; },
  tshirt(r) { const P = new Parts(); const g = box(0.3, 0.02, 0.28, 2, 1, 2); deform(g, (v) => { if (v.z > -0.04) v.x *= 0.66; }); P.add(g, { pos: [0, 0.01, 0], rough: 1 }); return P; },
  jeans() { const P = new Parts(); const g = box(0.56, 0.03, 0.3, 3, 1, 2); deform(g, (v) => { if (v.x > 0.05 && Math.abs(v.z) < 0.03) v.y *= 0.3; }); P.add(g, { pos: [0, 0.015, 0], rough: 0.95 }); return P; },
  ball() { const P = new Parts(); P.add(ico(0.11, 1), { pos: [0, 0.11, 0], rough: 0.35, flat: true, colorFn: (v) => (v.y > 0.08 || v.x > 0.08 || v.z < -0.08 ? 0x151515 : null) }); return P; },
};
// ------------------------------------------------------------------ "pile" proxies (cheapest): the buried-floor bulk layer
// Thousands of items carpet the floors (heap.js 'pile' kind); they are mostly covered by others and seen from a distance, so
// they use 8–24-triangle stand-ins (open-bottom boxes, octahedra, 5-sided prisms). The low tier uses them for every small
// item too. Types without an entry fall back to LO, else to a box of the full geometry's bounds in its average colour.
// The engulf close-up layer always uses the full builders. Placement never depends on the geometry (metrics.js).
function openBox(w, h, d) {          // box without its bottom face (10 tris)
  const g = new THREE.BoxGeometry(w, h, d, 1, 1, 1);
  const ix = g.index.array, keep = [];
  for (let i = 0; i < ix.length; i++) if (i < 18 || i >= 24) keep.push(ix[i]);    // faces: +x -x +y -y +z -z
  g.setIndex(keep); g.clearGroups();
  return g;
}
function oct(rx, ry, rz) { const g = new THREE.OctahedronGeometry(1, 0); g.scale(rx, ry, rz); return g; }   // 8 tris
const prism = (rt, rb, h) => new THREE.CylinderGeometry(rt, rb, h, 5, 1, false);                      // 20 tris
const PILE = {
  crumb() { const P = new Parts(); P.add(oct(0.007, 0.0035, 0.006), { rough: 0.9, flat: true, colorFn: (v) => (v.y > 0.0005 ? 0xc07a3c : 0xf0d6a2) }); return P; },
  cereal() { const P = new Parts(); P.add(oct(0.0085, 0.004, 0.0085), { rough: 0.75, flat: true }); return P; },
  coin() { const P = new Parts(); P.add(oct(0.0116, 0.0012, 0.0116), { rough: 0.32, metal: 1, flat: true }); return P; },
  candy() { const P = new Parts(); P.add(oct(0.0135, 0.0085, 0.0085), { rough: 0.12, flat: true }); return P; },
  popcorn() { const P = new Parts(); P.add(oct(0.0065, 0.006, 0.0065), { rough: 0.9, flat: true, color: 0xfffaf0 }); return P; },
  bottlecap() { const P = new Parts(); P.add(oct(0.0145, 0.0032, 0.0145), { rough: 0.35, metal: 0.9, flat: true }); return P; },
  button() { const P = new Parts(); P.add(oct(0.009, 0.0014, 0.009), { rough: 0.2, flat: true }); return P; },
  gummy() { const P = new Parts(); P.add(oct(0.0068, 0.0125, 0.0068), { rough: 0.08, flat: true }); return P; },
  wrapper() { const P = new Parts(); P.add(openBox(0.064, 0.0025, 0.04), { rough: 0.28, metal: 0.75 }); return P; },
  brick() { const P = new Parts(); P.add(box(0.064, 0.038, 0.032), { pos: [0, 0.019, 0], rough: 0.18 }); return P; },
  crayon() { const P = new Parts(); P.add(box(0.072, 0.0096, 0.0096), { rough: 0.55 }); return P; },
  battery() { const P = new Parts(); P.add(box(0.05, 0.0144, 0.0144), { rough: 0.3, metal: 0.6 }); return P; },
  keys() { const P = new Parts(); P.add(openBox(0.06, 0.003, 0.034), { rough: 0.25, metal: 1 }); return P; },
  paperball() { const P = new Parts(); P.add(oct(0.03, 0.028, 0.03), { rough: 0.85, flat: true }); return P; },
  duck() { const P = new Parts(); P.add(oct(0.035, 0.022, 0.028), { pos: [0, 0.022, 0], rough: 0.3, flat: true }); P.add(oct(0.019, 0.019, 0.019), { pos: [0.02, 0.048, 0], rough: 0.3, flat: true }); return P; },
  cookie() { const P = new Parts(); P.add(oct(0.031, 0.0045, 0.031), { rough: 0.85, flat: true, color: 0xd9a35a }); return P; },
  candybar() { const P = new Parts(); P.add(openBox(0.08, 0.013, 0.027), { rough: 0.32, metal: 0.35 }); return P; },
  fruit() { const P = new Parts(); P.add(oct(0.038, 0.034, 0.038), { rough: 0.35, flat: true }); return P; },
  tube() { const P = new Parts(); P.add(openBox(0.084, 0.016, 0.026), { rough: 0.3 }); return P; },
  tissue() { const P = new Parts(); P.add(oct(0.05, 0.024, 0.05), { rough: 0.95, flat: true }); return P; },
  sock() { const P = new Parts(); P.add(openBox(0.15, 0.045, 0.06), { pos: [-0.03, 0, 0], rough: 0.95 }); P.add(openBox(0.05, 0.04, 0.085), { pos: [0.035, 0, 0.03], rough: 0.95 }); return P; },
  coffeecup() { const P = new Parts(); P.add(prism(0.036, 0.026, 0.11), { pos: [0, 0.055, 0], rough: 0.6, tint: 0, color: 0xf6f3ec }); return P; },
  can() { const P = new Parts(); P.add(prism(0.0332, 0.0332, 0.122), { pos: [0, 0.061, 0], rough: 0.25, metal: 0.85 }); return P; },
  mug() { const P = new Parts(); P.add(prism(0.039, 0.036, 0.097), { pos: [0, 0.0485, 0], rough: 0.1 }); return P; },
  cupnoodle() { const P = new Parts(); P.add(prism(0.047, 0.034, 0.092), { pos: [0, 0.046, 0], rough: 0.5, colorFn: (v, n) => (n.y > 0.5 ? 0xd9d9dc : null) }); return P; },
  petbottle() { const P = new Parts(); P.add(prism(0.031, 0.031, 0.15), { pos: [0, 0.075, 0], rough: 0.3 });
    P.add(new THREE.CylinderGeometry(0.012, 0.028, 0.055, 4, 1, true), { pos: [0, 0.1775, 0], rough: 0.12, color: 0xd8e8ee, tint: 0 }); return P; },
  lotion() { const P = new Parts(); P.add(prism(0.026, 0.03, 0.13), { pos: [0, 0.065, 0], rough: 0.25 }); return P; },
  phone() { const P = new Parts(); P.add(box(0.074, 0.0085, 0.153), { rough: 0.25, metal: 0.4 }); return P; },
  remote() { const P = new Parts(); P.add(box(0.046, 0.02, 0.185), { rough: 0.4 }); return P; },
  toycar() { const P = new Parts(); P.add(box(0.11, 0.034, 0.05), { pos: [0, 0.017, 0], rough: 0.15 }); P.add(openBox(0.05, 0.024, 0.044), { pos: [-0.006, 0.046, 0], rough: 0.15, color: 0xb8c4d0 }); return P; },
  chipbag() { const P = new Parts(); const g = openBox(0.15, 0.05, 0.2); deform(g, (v) => { if (v.y > 0) { v.x *= 0.72; v.z *= 0.88; } }, true);
    P.add(g, { pos: [0, 0.025, 0], rough: 0.3, metal: 0.55 }); return P; },
  ramen() { const P = new Parts(); const g = openBox(0.17, 0.04, 0.12); deform(g, (v) => { if (v.y > 0) { v.x *= 0.8; v.z *= 0.8; } }, true);
    P.add(g, { pos: [0, 0.02, 0], rough: 0.3, metal: 0.45 }); return P; },
  juicebox() { const P = new Parts(); P.add(box(0.045, 0.1, 0.03), { pos: [0, 0.05, 0], rough: 0.5 }); return P; },
  carton() { const P = new Parts(); P.add(box(0.068, 0.164, 0.068), { pos: [0, 0.082, 0], rough: 0.45 }); return P; },
  snackbox() { const P = new Parts(); P.add(box(0.13, 0.085, 0.045), { pos: [0, 0.0425, 0], rough: 0.4 }); return P; },
  banana() { const P = new Parts(); P.add(openBox(0.17, 0.038, 0.06), { rough: 0.55 }); return P; },
  paper() { const P = new Parts(); P.add(openBox(0.115, 0.009, 0.155), { rough: 0.85 }); return P; },
  newspaper() { const P = new Parts(); P.add(openBox(0.29, 0.012, 0.21), { rough: 0.9 }); return P; },
  flatbox() { const P = new Parts(); P.add(openBox(0.5, 0.008, 0.36), { rough: 0.9 }); return P; },
  book() { const P = new Parts(); P.add(box(0.17, 0.032, 0.24), { pos: [0, 0.016, 0], rough: 0.45 }); return P; },
  tshirt() { const P = new Parts(); const g = openBox(0.3, 0.036, 0.28); deform(g, (v) => { if (v.z > 0) v.x *= 0.7; }, true); P.add(g, { rough: 1 }); return P; },
  jeans() { const P = new Parts(); P.add(openBox(0.56, 0.048, 0.31), { rough: 0.95 }); return P; },
  towel() { const P = new Parts(); P.add(openBox(0.34, 0.068, 0.21), { rough: 1 }); return P; },
  plasticbag() { const P = new Parts(); const g = openBox(0.27, 0.045, 0.2); deform(g, (v) => { if (v.y > 0) { v.x *= 0.75; v.z *= 0.75; } }, true); P.add(g, { rough: 0.42 }); return P; },
  sneaker() { const P = new Parts(); P.add(openBox(0.1, 0.026, 0.28), { pos: [0, 0.013, 0], color: 0xf7f5f0, tint: 0, rough: 0.6 }); P.add(openBox(0.07, 0.06, 0.22), { pos: [0, 0.056, -0.02], rough: 0.75 }); return P; },
  plush() { const P = new Parts(); P.add(oct(0.075, 0.075, 0.075), { pos: [0, 0.075, 0], rough: 1, flat: true }); P.add(oct(0.06, 0.06, 0.06), { pos: [0, 0.18, 0.005], rough: 1, flat: true }); return P; },
};
const _bb = new THREE.Box3(), _bc = new THREE.Vector3();
/** generic pile stand-in: a box of the full geometry's bounds in its average colour (tint share decides the tint flag) */
function boxProxy(def, rng) {
  const g = B[def.key](rng).build(def.size);
  _bb.setFromBufferAttribute(g.attributes.position); _bb.getSize(_bc);
  const c = g.attributes.color, sf = g.attributes.aSurf, n = c.count;
  let r = 0, gg = 0, b = 0, t = 0, ro = 0, me = 0;
  for (let i = 0; i < n; i++) { r += c.getX(i); gg += c.getY(i); b += c.getZ(i); t += sf.getX(i); ro += Math.max(0, sf.getY(i)); me += Math.max(0, sf.getZ(i)); }
  g.dispose();
  const P = new Parts();
  const single = def.poses.length === 1;
  P.add(single ? openBox(_bc.x, _bc.y, _bc.z) : box(_bc.x, _bc.y, _bc.z), { color: new THREE.Color(r / n, gg / n, b / n).getHex(), tint: t / n > 0.5 ? 1 : 0, rough: ro / n || 0.6, metal: me / n });
  return P;
}
const LO_SMALL_DETAIL = 0.8, LO_DETAIL = 0.6;
let MODE = 0;      // 0: tier LOD (LO proxies by detail), 1: full builders (engulf layer), 2: pile proxies
const LO_ALWAYS = new Set(['wrapper', 'brick', 'crayon', 'battery', 'cookie', 'candybar', 'fruit', 'tube', 'paperball']);
/** geometry variant for the next buildGeometry calls: true = full builders (engulf close-up), 'pile' = cheapest stand-ins, false = tier LOD */
export function setFullDetail(on) { MODE = on === 'pile' ? 2 : on ? 1 : 0; }
export function buildGeometry(def, rng) {
  const d = getDetail();
  if (MODE === 2) {
    const f = PILE[def.key] || LO[def.key];
    setDetail(1);
    try { return f ? f(rng).build(def.size) : boxProxy(def, rng).build(def.size); } finally { setDetail(d); }
  }
  const lo = MODE === 0 && LO[def.key] && (d < LO_DETAIL || (d < LO_SMALL_DETAIL && def.tier <= 1) || def.tier === 0 || LO_ALWAYS.has(def.key));
  if (lo) {
    setDetail(1);
    try { return LO[def.key](rng).build(def.size); } finally { setDetail(d); }
  }
  const P = B[def.key](rng);
  return P.build(def.size);
}
export const CATALOG_BY_KEY = Object.fromEntries(CATALOG.map((d) => [d.key, d]));
