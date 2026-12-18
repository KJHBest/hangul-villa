// Architecture of the SHOPPING MALL stage (src/layout-mall.js). Same contract as createHouse:
// createMall({ scene, Q }) -> { group, colliders, rooms, surfaces, glass, spawnPoints, update, ramps, ... }
// Three floors around an atrium void with a giant Christmas tree under a glass roof; open-front shops west + east;
// ramps along the void edges (two are escalators: their collider's ride() carries you up).
import * as THREE from '../../lib/three/build/three.module.js';
import { ROOMS, FLOOR_Y, FOOT } from '../layout.js';
import { MALL_VOID as VOID, MALL_RAMPS, MALL_HOLES, MALL_ROOF_Y as ROOF } from '../layout-mall.js';
import { Builder, V, boxCollider, rectSubAll, rng } from './builder.js';
import { face } from './walls.js';
import { tr } from '../i18n.js';

const paint = (color, roughness = 0.9) => ({ key: 'wall_plaster', ov: { color, roughness } });
const glow = (color, k = 1.4) => ({ key: 'led_strip', ov: { emissive: color, color, emissiveIntensity: k } });
const metal = (color, roughness = 0.4) => ({ key: 'frame_black', ov: { color, roughness } });
const SHOP_FLOOR = { toys: 0xf2d9a0, bakery: 0xe9c9a4, market: 0xcfe0c9, fashion: 0xe6d5e6, books: 0xc9b08a, gadgets: 0xbfc9d9, shoes: 0xd9c7b0, arcade: 0x6a5a9a, food: 0xf0c9a0, gifts: 0xe9b8b8, cinema: 0x7a3a44, cafe: 0xc9a27a };
const SHOP_ACCENT = { toys: 0xe0483c, bakery: 0xc9813a, market: 0x3f9a58, fashion: 0xb05ab8, books: 0x8a5a2c, gadgets: 0x3a6fc4, shoes: 0xa0724a, arcade: 0x6a3fc4, food: 0xe07a2c, gifts: 0xc9413a, cinema: 0x8a2f3a, cafe: 0x7a5236 };
const SHOP_ICON = { toys: '🧸', bakery: '🥐', market: '🛒', fashion: '👗', books: '📚', gadgets: '📱', shoes: '👟', arcade: '🕹️', food: '🍜', gifts: '🎁', cinema: '🎬', cafe: '☕' };
const SLAB = 0.25, WT = 0.3;

export function createMall({ scene, Q } = {}) {
  const t0 = performance.now();
  const group = new THREE.Group(); group.name = 'house';
  const B = new Builder();
  const detail = Q ? Q.decorDetail : 1;
  const R = rng(1225);
  const colliders = [], surfaces = [], lights = [];
  const { x0: X0, x1: X1, z0: Z0, z1: Z1 } = FOOT;
  const solid = (m, a, b, opts) => { B.box(m, a, b, opts); colliders.push(boxCollider(a, b)); };
  const GOLD = metal(0xd9b56a, 0.3), RED = paint(0xb8322e, 0.6), GREEN = { key: 'plant_leaf', ov: { color: 0x2f6a3a } }, SNOW = paint(0xf6f6f2, 0.8);
  const G = (m, g) => B.geometry(m, g);
  // a SMALL fixed set of light colours / shiny paints (every distinct material is a draw call)
  const LW = glow(0xfff0c0, 2.0), LR = glow(0xff5a4a, 2.0), LB = glow(0x7ad8ff, 2.0), LY = glow(0xffd23a, 2.0), LS = glow(0xf4f4f0, 2.0), LIGHTS = [LW, LR, LB, LY];
  const CREAM = paint(0xf6f2ea, 0.7), BLK = paint(0x1b1d22, 0.5);
  const SHINY = [0xff3a2e, 0xffd23a, 0x4ab8ff, 0xff7ad1, 0xf4f4f0, 0xd9b56a].map((c) => ({ key: 'frame_black', ov: { color: c, roughness: 0.18, metalness: 0.5, emissive: c, emissiveIntensity: 0.6 } }));
  const signs = [];      // { row, x, y, z, w, h, nx | nz } text panels, drawn from one canvas atlas after the build

  // ---------------------------------------------------------------- floors per level (holes: void + stair openings)
  const holesOf = (L) => MALL_HOLES.filter((h) => h.level === L).map((h) => ({ x0: h.x0, x1: h.x1, z0: h.z0, z1: h.z1 }));
  const rampFoot = (L) => MALL_RAMPS.filter((r) => r.from === L).map((r) => ({ x0: r.x0 - 0.08, x1: r.x1 + 0.08, z0: r.z0 - 0.08, z1: r.z1 + 0.08 }));
  for (let L = 0; L < FLOOR_Y.length; L++) {
    const y = FLOOR_Y[L];
    for (const r of ROOMS.filter((q) => q.level === L)) {
      const m = r.type === 'concourse' ? 'floor_marble' : paint(SHOP_FLOOR[r.id] || 0xddd6c8, 0.7);
      for (const q of rectSubAll([{ x0: r.x0, x1: r.x1, z0: r.z0, z1: r.z1 }], holesOf(L))) face(B, m, 'y', 1, y, q.x0, q.x1, q.z0, q.z1);
      const inner = { x0: r.x0 + (r.x0 === X0 ? 0.2 : 0.06), x1: r.x1 - (r.x1 === X1 ? 0.2 : 0.06), z0: r.z0 + (r.z0 === Z0 ? 0.2 : 0.06), z1: r.z1 - (r.z1 === Z1 ? 0.2 : 0.06) };
      const cut = [...holesOf(L).map((h) => ({ x0: h.x0 - 0.14, x1: h.x1 + 0.14, z0: h.z0 - 0.14, z1: h.z1 + 0.14 })), ...rampFoot(L)];
      if (L === 0 && r.id === 'g0') cut.push({ x0: -0.8, x1: 0.8, z0: -0.8, z1: 0.8 });      // the tree's tub
      for (const q of rectSubAll([inner], cut)) {
        if (q.x1 - q.x0 < 0.3 || q.z1 - q.z0 < 0.3) continue;
        surfaces.push({ room: r.id, kind: 'floor', min: V(q.x0, y, q.z0), max: V(q.x1, y, q.z1), floorLevel: L });
      }
    }
    // the slab itself (collider + underside)
    const top = y, bot = L === 0 ? -0.4 : y - SLAB;
    for (const q of rectSubAll([{ x0: X0, x1: X1, z0: Z0, z1: Z1 }], holesOf(L))) {
      colliders.push(boxCollider([q.x0, bot, q.z0], [q.x1, top, q.z1]));
      if (L > 0) face(B, 'ceiling_plaster', 'y', -1, bot, q.x0, q.x1, q.z0, q.z1);
    }
    if (L > 0) for (const h of holesOf(L)) {      // slab edges round the openings
      face(B, paint(0xf2efe8), 'x', 1, h.x0, h.z0, h.z1, bot, top); face(B, paint(0xf2efe8), 'x', -1, h.x1, h.z0, h.z1, bot, top);
      face(B, paint(0xf2efe8), 'z', 1, h.z0, h.x0, h.x1, bot, top); face(B, paint(0xf2efe8), 'z', -1, h.z1, h.x0, h.x1, bot, top);
    }
  }
  // roof: solid over the shops + concourse, glass over the atrium
  for (const q of rectSubAll([{ x0: X0, x1: X1, z0: Z0, z1: Z1 }], [VOID])) { face(B, 'ceiling_plaster', 'y', -1, ROOF - SLAB, q.x0, q.x1, q.z0, q.z1); B.box(paint(0xd9d6cf), [q.x0, ROOF - SLAB, q.z0], [q.x1, ROOF, q.z1], { skip: { ny: true } }); }
  B.box('glass_clear', [VOID.x0, ROOF - 0.06, VOID.z0], [VOID.x1, ROOF, VOID.z1]);
  for (let k = 1; k < 4; k++) { B.box(metal(0xeeeeea), [VOID.x0 + k * 2 - 0.04, ROOF - 0.12, VOID.z0], [VOID.x0 + k * 2 + 0.04, ROOF + 0.02, VOID.z1]); B.box(metal(0xeeeeea), [VOID.x0, ROOF - 0.12, VOID.z0 + k * 2 - 0.04], [VOID.x1, ROOF + 0.02, VOID.z0 + k * 2 + 0.04]); }
  colliders.push(boxCollider([X0, ROOF - SLAB, Z0], [X1, ROOF + 0.2, Z1]));

  // ---------------------------------------------------------------- exterior walls, shop partitions, pillars
  const WALL = paint(0xf4f0e8);
  for (const [a, b] of [[[X0 - WT, -0.4, Z0 - WT], [X1 + WT, ROOF, Z0]], [[X0 - WT, -0.4, Z1], [X1 + WT, ROOF, Z1 + WT]], [[X0 - WT, -0.4, Z0], [X0, ROOF, Z1]], [[X1, -0.4, Z0], [X1 + WT, ROOF, Z1]]]) {
    B.box(WALL, a, b);
    colliders.push(boxCollider(a, b));
  }
  for (let L = 0; L < FLOOR_Y.length; L++) {
    const y = FLOOR_Y[L], yt = y + 3.4 - SLAB;
    for (const sx of [-1, 1]) {
      const xa = sx < 0 ? X0 : 8, xb = sx < 0 ? -8 : X1;
      solid(WALL, [xa, y, -0.07], [xb, yt, 0.07]);                                    // wall between the two shops
      for (const z of [Z0 + 0.25, 0, Z1 - 0.25]) solid(paint(0xe9e2d6), [sx * 8 - 0.22, y, z - 0.22], [sx * 8 + 0.22, yt, z + 0.22]);      // shop-front pillars
      // sign band over each shop front, in the shop's colour
      for (const r of ROOMS.filter((q) => q.level === L && q.type === 'shop' && (q.x0 < 0) === (sx < 0))) {
        B.box(paint(SHOP_FLOOR[r.id] || 0xcccccc, 0.6), [sx * 8 - 0.1, y + 2.5, r.z0 + 0.4], [sx * 8 + 0.1, yt, r.z1 - 0.4]);
        // the shop's name in lights, a striped awning under it, a frame in the shop's colour round the opening
        const acc = SHOP_ACCENT[r.id] || 0x888888, fx = sx * 8 - sx * 0.3;
        signs.push({ id: r.id, x: sx * 8 - sx * 0.112, y: y + 2.83, z: (r.z0 + r.z1) / 2, w: 4.4, h: 0.5, nx: -sx });
        B.box(GOLD, [sx * 8 - sx * 0.12 - 0.01, y + 2.52, r.z0 + 0.5], [sx * 8 - sx * 0.12 + 0.01, y + 2.55, r.z1 - 0.5]);
        const nS = 16, z0s = r.z0 + 0.5, dz = (r.z1 - r.z0 - 1.0) / nS;
        for (let i = 0; i < nS; i++) {
          const m = i % 2 ? CREAM : paint(acc, 0.7);
          G(m, new THREE.BoxGeometry(0.75, 0.03, dz).rotateZ(sx * 0.42).translate(fx - sx * 0.2, y + 2.36, z0s + (i + 0.5) * dz));
          B.box(m, [fx - sx * 0.54 - 0.012, y + 2.06, z0s + i * dz], [fx - sx * 0.54 + 0.012, y + 2.22, z0s + (i + 1) * dz]);
        }
        for (const zz of [r.z0 + 0.47, r.z1 - 0.47]) B.box(paint(acc, 0.7), [sx * 8 - 0.14, y, zz - 0.05], [sx * 8 + 0.14, y + 2.5, zz + 0.05]);
        // back wall: an accent band over the shelves
        const bx = sx < 0 ? X0 : X1;
        B.box(paint(acc, 0.7), [Math.min(bx, bx - sx * 0.02), y + 2.25, r.z0 + 0.1], [Math.max(bx, bx - sx * 0.02), yt, r.z1 - 0.1]);
      }
    }
    // ceiling downlights (warm) over the concourse + shops
    const cy = y + 3.4 - SLAB;
    for (let x = -10; x <= 10; x += 4) for (let z = -6; z <= 6; z += 4) {
      if (x > VOID.x0 && x < VOID.x1 && z > VOID.z0 && z < VOID.z1 && L < 2) continue;
      if (x > VOID.x0 && x < VOID.x1 && z > VOID.z0 && z < VOID.z1) continue;
      B.box(glow(0xfff0d0, 1.3), [x - 0.16, cy - 0.012, z - 0.16], [x + 0.16, cy - 0.004, z + 0.16], { skip: { py: true } });
      lights.push({ kind: 'downlight', room: null, level: L, pos: V(x, cy - 0.03, z), color: 0xffe9c4 });
    }
  }
  // main entrance (south): glass doors, closed
  B.box('glass_clear', [-2.2, 0, Z1 - 0.02], [2.2, 2.7, Z1 + 0.02]);
  for (const x of [-2.2, -0.02, 2.16]) B.box(metal(0x3c4a5a), [x, 0, Z1 - 0.05], [x + 0.06, 2.7, Z1 + 0.05]);
  B.box(RED, [-2.6, 2.74, Z1 - 0.06], [2.6, 3.12, Z1 - 0.02]);
  signs.push({ id: 'xmas', x: 0, y: 2.93, z: Z1 - 0.065, w: 4.6, h: 0.36, nz: -1 });
  signs.push({ id: 'xmas', x: 0, y: 2.6, z: Z0 + 0.012, w: 6.0, h: 0.5, nz: 1 });
  B.box(RED, [-3.3, 2.3, Z0], [3.3, 2.9, Z0 + 0.01]);

  // ---------------------------------------------------------------- railings round the void + the stair openings
  const rail = (x0, z0, x1, z1, y) => {
    const alongX = Math.abs(x1 - x0) > Math.abs(z1 - z0);
    const a = [Math.min(x0, x1) - (alongX ? 0 : 0.02), y, Math.min(z0, z1) - (alongX ? 0.02 : 0)], b = [Math.max(x0, x1) + (alongX ? 0 : 0.02), y + 1.1, Math.max(z0, z1) + (alongX ? 0.02 : 0)];
    B.box('glass_clear', a, [b[0], y + 1.06, b[2]]);
    B.box(metal(0xd9b56a, 0.3), [a[0] - 0.02, y + 1.06, a[2] - 0.02], [b[0] + 0.02, y + 1.1, b[2] + 0.02]);
    colliders.push({ ...boxCollider([a[0] - 0.02, y, a[2] - 0.02], [b[0] + 0.02, y + 1.15, b[2] + 0.02]), tag: 'railing' });
    // garland + bows
    if (detail >= 0.4) {
      const n = Math.max(1, Math.round((alongX ? b[0] - a[0] : b[2] - a[2]) / 1.3));
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n, x = alongX ? a[0] + (b[0] - a[0]) * t : (a[0] + b[0]) / 2, z = alongX ? (a[2] + b[2]) / 2 : a[2] + (b[2] - a[2]) * t;
        B.geometry({ key: 'plant_leaf', ov: { color: 0x2f6a3a } }, new THREE.SphereGeometry(0.11, 7, 5).scale(alongX ? 3.0 : 1, 0.8, alongX ? 1 : 3.0).translate(x, y + 1.02, z));
        B.geometry(LIGHTS[i % 4], new THREE.SphereGeometry(0.05, 6, 5).translate(x, y + 0.9, z));
      }
    }
  };
  for (const L of [1, 2]) {
    const y = FLOOR_Y[L], adj = MALL_RAMPS.filter((r) => r.from === L - 1), up = MALL_RAMPS.filter((r) => r.from === L);
    const edge = (axis, c, lo, hi) => {
      // skip the stretch where a ramp (coming up to this level, or leaving it) runs along this edge: its side guard is the rail
      const gaps = [...adj, ...up].filter((r) => (axis === 'x' ? (r.axis === 'z' && Math.abs((c < 0 ? r.x1 : r.x0) - c) < 0.1) : (r.axis === 'x' && Math.abs((c < 0 ? r.z1 : r.z0) - c) < 0.1)))
        .map((r) => (axis === 'x' ? [r.z0, r.z1] : [r.x0, r.x1]));
      let segs = [[lo, hi]];
      for (const [g0, g1] of gaps) segs = segs.flatMap(([s0, s1]) => [[s0, Math.min(s1, g0)], [Math.max(s0, g1), s1]]).filter(([s0, s1]) => s1 - s0 > 0.1);
      for (const [s0, s1] of segs) axis === 'x' ? rail(c, s0, c, s1, y) : rail(s0, c, s1, c, y);
    };
    edge('x', VOID.x0, VOID.z0, VOID.z1); edge('x', VOID.x1, VOID.z0, VOID.z1); edge('z', VOID.z0, VOID.x0, VOID.x1); edge('z', VOID.z1, VOID.x0, VOID.x1);
  }

  // ---------------------------------------------------------------- ramps (stairs / escalators)
  const ramps = [];
  for (const r of MALL_RAMPS) {
    const y0 = FLOOR_Y[r.from], y1 = FLOOR_Y[r.from + 1], run = r.axis === 'z' ? r.z1 - r.z0 : r.x1 - r.x0, slope = Math.hypot(run, y1 - y0);
    const ang = Math.atan2(y1 - y0, run);
    const cx = (r.x0 + r.x1) / 2, cz = (r.z0 + r.z1) / 2, cy = (y0 + y1) / 2;
    const wid = r.axis === 'z' ? r.x1 - r.x0 : r.z1 - r.z0;
    // the deck: a tilted slab + step ridges; escalators are dark with yellow edges, stairs are stone
    let deck = r.axis === 'z' ? new THREE.BoxGeometry(wid, 0.12, slope).rotateX(r.dir > 0 ? -ang : ang) : new THREE.BoxGeometry(slope, 0.12, wid).rotateZ(r.dir > 0 ? ang : -ang);
    B.geometry(r.esc ? metal(0x3a3f47, 0.5) : 'stone_travertine', deck.translate(cx, cy - 0.06, cz));
    const n = Math.round(run / 0.3);
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n, u = (r.dir > 0 ? t : 1 - t), yy = y0 + (y1 - y0) * t;
      const px = r.axis === 'x' ? r.x0 + run * u : cx, pz = r.axis === 'z' ? r.z0 + run * u : cz;
      B.box(r.esc ? metal(0xf2c744, 0.5) : paint(0xe6ddcc, 0.8), r.axis === 'z' ? [r.x0 + 0.04, yy - 0.01, pz - 0.02] : [px - 0.02, yy - 0.01, r.z0 + 0.04], r.axis === 'z' ? [r.x1 - 0.04, yy + 0.025, pz + 0.02] : [px + 0.02, yy + 0.025, r.z1 - 0.04]);
    }
    // the walkable slope
    const col = { kind: 'ramp', min: V(r.x0, y0, r.z0), max: V(r.x1, y1, r.z1), axis: r.axis, dir: r.dir, y0, y1, smooth: true };
    if (r.esc) col.ride = (st, info) => {      // escalator: carried up at walking pace
      const v = 1.6 * info.dt;
      if (r.axis === 'z') st.pos.z += r.dir * v; else st.pos.x += r.dir * v;
      st.pos.y += v * (y1 - y0) / run + 0.002;      // stay on the slope while being carried
    };
    colliders.push(col); ramps.push({ ...r, y0, y1, collider: col });
    // side guards (glass) on both long sides, following the slope
    for (const side of [0, 1]) {
      const c = r.axis === 'z' ? (side ? r.x1 : r.x0) : (side ? r.z1 : r.z0);
      const segs = 4;
      for (let k = 0; k < segs; k++) {
        const ta = k / segs, tb = (k + 1) / segs, ua = r.dir > 0 ? ta : 1 - ta, ub = r.dir > 0 ? tb : 1 - tb;
        const lo = Math.min(ua, ub), hi = Math.max(ua, ub), ya = y0 + (y1 - y0) * ta, yb = y0 + (y1 - y0) * tb;
        const a = r.axis === 'z' ? [c - 0.03, y0, r.z0 + run * lo] : [r.x0 + run * lo, y0, c - 0.03];
        const b = r.axis === 'z' ? [c + 0.03, Math.max(ya, yb) + 1.1, r.z0 + run * hi] : [r.x0 + run * hi, Math.max(ya, yb) + 1.1, c + 0.03];
        colliders.push({ ...boxCollider(a, b), tag: 'railing' });
        B.box('glass_clear', [a[0], Math.min(ya, yb) + 0.1, a[2]], [b[0], Math.max(ya, yb) + 1.05, b[2]]);
      }
    }
    // stringers under both edges, a handrail on top of each glass guard, newel posts at the foot, columns under the deck
    const slopeBar = (w, h, dy, c, m) => {
      const g = r.axis === 'z' ? new THREE.BoxGeometry(w, h, slope).rotateX(r.dir > 0 ? -ang : ang).translate(c, cy + dy, cz) : new THREE.BoxGeometry(slope, h, w).rotateZ(r.dir > 0 ? ang : -ang).translate(cx, cy + dy, c);
      G(m, g);
    };
    for (const side of [0, 1]) {
      const c = r.axis === 'z' ? (side ? r.x1 : r.x0) : (side ? r.z1 : r.z0);
      slopeBar(0.1, r.esc ? 0.5 : 0.34, r.esc ? 0.1 : -0.2, c, r.esc ? metal(0xc9ced6, 0.35) : paint(0xf2efe8, 0.7));
      slopeBar(r.esc ? 0.09 : 0.06, r.esc ? 0.07 : 0.05, 1.1, c, r.esc ? metal(0x17191d, 0.6) : GOLD);
      const lowU = r.dir > 0 ? 0 : 1, px = r.axis === 'x' ? r.x0 + run * lowU : c, pz = r.axis === 'z' ? r.z0 + run * lowU : c;
      B.box(r.esc ? metal(0xc9ced6, 0.35) : GOLD, [px - 0.06, y0, pz - 0.06], [px + 0.06, y0 + 1.16, pz + 0.06]);
      G(GOLD, new THREE.SphereGeometry(0.09, 10, 8).translate(px, y0 + 1.22, pz));
      for (const t of [0.5, 0.85]) {
        const u = r.dir > 0 ? t : 1 - t, hgt = (y1 - y0) * t - 0.2, qx = r.axis === 'x' ? r.x0 + run * u : c + (side ? -0.12 : 0.12), qz = r.axis === 'z' ? r.z0 + run * u : c + (side ? -0.12 : 0.12);
        G(paint(0xe9e2d6, 0.7), new THREE.CylinderGeometry(0.08, 0.08, hgt, 10).translate(qx, y0 + hgt / 2, qz));
        colliders.push({ kind: 'cyl', center: V(qx, y0, qz), radius: 0.09, height: hgt });
      }
    }
    if (r.esc) for (const end of [0, 1]) {      // steel comb plates at both landings
      const u = (r.dir > 0 ? end : 1 - end), yy = end ? y1 : y0, e = end ? 0.5 : -0.5;
      if (r.axis === 'z') B.box(metal(0xc9ced6, 0.35), [r.x0 + 0.03, yy, r.z0 + run * u + Math.min(0, e * r.dir)], [r.x1 - 0.03, yy + 0.012, r.z0 + run * u + Math.max(0, e * r.dir)]);
      else B.box(metal(0xc9ced6, 0.35), [r.x0 + run * u + Math.min(0, e * r.dir), yy, r.z0 + 0.03], [r.x0 + run * u + Math.max(0, e * r.dir), yy + 0.012, r.z1 - 0.03]);
    }
    // the low end's end rail on the level above (where the opening would be an open drop)
    const yTop = y1, lowU = r.dir > 0 ? 0 : 1;
    if (r.axis === 'z') rail(r.x0, r.z0 + run * lowU, r.x1, r.z0 + run * lowU, yTop); else rail(r.x0 + run * lowU, r.z0, r.x0 + run * lowU, r.z1, yTop);
  }

  // ---------------------------------------------------------------- THE TREE (9 m, in a red tub) + star + lights
  {
    // a round red-carpet dais with a gold rope fence, the tub, the trunk
    G(paint(0x9a2630, 0.9), new THREE.CylinderGeometry(3.3, 3.3, 0.02, 40).translate(0, 0.011, 0));
    G(GOLD, new THREE.TorusGeometry(3.3, 0.03, 5, 48).rotateX(Math.PI / 2).translate(0, 0.02, 0));
    for (let i = 0; i < 10; i++) {
      const a = (i + 0.5) / 10 * Math.PI * 2, px = Math.cos(a) * 3.0, pz = Math.sin(a) * 3.0;
      G(GOLD, new THREE.CylinderGeometry(0.035, 0.05, 0.85, 8).translate(px, 0.425, pz)); G(GOLD, new THREE.SphereGeometry(0.07, 8, 6).translate(px, 0.9, pz));
      G(GOLD, new THREE.CylinderGeometry(0.12, 0.14, 0.04, 10).translate(px, 0.02, pz));
      colliders.push({ kind: 'cyl', center: V(px, 0, pz), radius: 0.07, height: 0.9 });
      if (i % 5 === 2) continue;      // two gaps in the rope (walk in from the east / west)
      const b = (i + 1.5) / 10 * Math.PI * 2, mx = (px + Math.cos(b) * 3.0) / 2, mz = (pz + Math.sin(b) * 3.0) / 2, L = Math.hypot(Math.cos(b) * 3.0 - px, Math.sin(b) * 3.0 - pz);
      G(RED, new THREE.TorusGeometry(L / 2, 0.025, 5, 10, Math.PI).rotateX(Math.PI).scale(1, 0.3, 1).rotateY(-(a + b) / 2 + Math.PI / 2).translate(mx, 0.8, mz));
    }
    solid(RED, [-0.75, 0, -0.75], [0.75, 0.7, 0.75]);
    B.box(GOLD, [-0.78, 0.3, -0.78], [0.78, 0.38, 0.78]); B.box(GOLD, [-0.78, 0.66, -0.78], [0.78, 0.72, 0.78]);
    G({ key: 'wood_oak', ov: { color: 0x5a4030 } }, new THREE.CylinderGeometry(0.22, 0.28, 1.4, 10).translate(0, 1.2, 0));
    // boughs: eight overlapping tiers, each a dark cone with a lighter skirt, a tinsel ring and a ring of lights at its hem
    const tiers = [[2.7, 1.9, 1.3], [2.45, 1.8, 2.2], [2.15, 1.8, 3.1], [1.85, 1.7, 4.0], [1.55, 1.6, 4.9], [1.25, 1.5, 5.75], [0.95, 1.4, 6.55], [0.62, 1.4, 7.3]];
    const seg = detail >= 0.6 ? 22 : 12;
    tiers.forEach(([rad, h, y], k) => {
      G({ key: 'plant_leaf', ov: { color: k % 2 ? 0x2c6a3c : 0x25603a, roughness: 0.9 } }, new THREE.ConeGeometry(rad, h, seg, 1).translate(0, y + h / 2, 0));
      G({ key: 'plant_leaf', ov: { color: 0x3a7d48, roughness: 0.9 } }, new THREE.ConeGeometry(rad * 1.04, h * 0.3, seg, 1, true).translate(0, y + h * 0.15 - 0.04, 0));
      G(GOLD, new THREE.TorusGeometry(rad * 0.86, 0.035, 5, 28).rotateX(Math.PI / 2 + 0.12 * (k % 2 ? 1 : -1)).translate(0, y + h * 0.2, 0));
      const nL = Math.round(rad * 9);
      for (let i = 0; i < nL; i++) { const a = (i / nL) * Math.PI * 2 + k; G(LIGHTS[(i + k) % 4], new THREE.SphereGeometry(0.05, 6, 5).translate(Math.cos(a) * rad * 0.99, y + 0.02, Math.sin(a) * rad * 0.99)); }
    });
    const nOrn = Math.round(150 * Math.min(1, 0.4 + detail * 0.6));
    for (let i = 0; i < nOrn; i++) {
      const [rad, h, y] = tiers[Math.min(tiers.length - 1, Math.floor(R() * tiers.length))], f = 0.08 + R() * 0.55, a = R() * Math.PI * 2, rr = rad * (1 - f) * 1.03, sz = 0.09 + R() * 0.07;
      const x = Math.cos(a) * rr, z = Math.sin(a) * rr, yy = y + h * f;
      if (i % 9 === 4) { for (const sd of [-1, 1]) G(RED, new THREE.SphereGeometry(0.13, 7, 5).scale(1, 0.6, 0.35).translate(sd * 0.11, 0, 0).rotateY(-a + Math.PI / 2).translate(x, yy, z)); continue; }      // a red bow
      G(SHINY[i % SHINY.length], new THREE.SphereGeometry(sz, 10, 8).translate(x, yy, z));
    }
    // the star: five points round a glowing core
    for (let k = 0; k < 5; k++) G(LY, new THREE.ConeGeometry(0.17, 0.62, 4, 1).translate(0, 0.36, 0).rotateZ((k / 5) * Math.PI * 2).scale(1, 1, 0.45).translate(0, 9.1, 0));
    G(LW, new THREE.SphereGeometry(0.2, 10, 8).scale(1, 1, 0.6).translate(0, 9.1, 0));
    G(GOLD, new THREE.CylinderGeometry(0.03, 0.05, 0.5, 6).translate(0, 8.55, 0));
    lights.push({ kind: 'downlight', room: null, level: 0, pos: V(0, 9.0, 0), color: 0xffe07a });
    colliders.push({ kind: 'cyl', center: V(0, 1.5, 0), radius: 2.0, height: 2.0 });      // the lowest boughs (small Pomu passes under)
    colliders.push({ kind: 'cyl', center: V(0, 3.5, 0), radius: 1.6, height: 4.5 });
    // wrapped presents round the tub: box, ribbon both ways, a bow
    const pres = [[1.3, 0.9, 0.5, 0xe0483c], [-1.4, 0.6, 0.4, 0x3f8ed0], [0.4, -1.5, 0.6, 0x58b368], [-0.9, -1.3, 0.35, 0xf2c744], [1.5, -0.7, 0.45, 0xff7ad1], [-1.6, -0.3, 0.55, 0x9b7fd1], [0.2, 1.6, 0.42, 0x3fb8b0], [-0.6, 1.5, 0.3, 0xe07a2c], [2.0, 0.1, 0.34, 0xf4f4f0], [-2.0, 1.2, 0.3, 0xc9413a]];
    for (const [x, z, sz, c] of pres) {
      solid(paint(c, 0.5), [x - sz / 2, 0, z - sz / 2], [x + sz / 2, sz, z + sz / 2]);
      const rb = c === 0xf4f4f0 ? RED : CREAM;
      B.box(rb, [x - 0.04, 0, z - sz / 2 - 0.004], [x + 0.04, sz + 0.004, z + sz / 2 + 0.004]); B.box(rb, [x - sz / 2 - 0.004, 0, z - 0.04], [x + sz / 2 + 0.004, sz + 0.004, z + 0.04]);
      for (const sd of [-1, 1]) G(rb, new THREE.SphereGeometry(0.09, 7, 5).scale(1, 0.55, 0.5).translate(x + sd * 0.08, sz + 0.05, z));
    }
  }
  // ---------------------------------------------------------------- Christmas dressing
  // giant baubles, stars and snowflakes hanging from the glass roof into the atrium
  {
    const hang = [[2.9, 0.3, 7.4, 0], [-2.9, -0.4, 6.6, 1], [0.5, 3.0, 8.0, 2], [-0.6, -3.0, 7.0, 0], [2.6, 2.6, 6.0, 1], [-2.6, 2.7, 8.3, 2], [2.7, -2.6, 8.4, 2], [-2.7, -2.6, 5.6, 0], [3.3, -1.2, 5.2, 1], [-3.4, 1.3, 4.8, 2], [1.4, -3.3, 5.4, 0], [-1.5, 3.4, 5.0, 1]];
    hang.forEach(([x, z, y, kind], i) => {
      B.box(metal(0xcfd3d8, 0.4), [x - 0.006, y, z - 0.006], [x + 0.006, ROOF - 0.1, z + 0.006]);
      if (kind === 0) { G(SHINY[i % SHINY.length], new THREE.SphereGeometry(0.34, 16, 12).translate(x, y - 0.34, z)); G(GOLD, new THREE.CylinderGeometry(0.07, 0.07, 0.1, 8).translate(x, y - 0.02, z)); }
      else if (kind === 1) { for (let k = 0; k < 5; k++) G(LY, new THREE.ConeGeometry(0.13, 0.5, 4, 1).translate(0, 0.28, 0).rotateZ((k / 5) * Math.PI * 2).scale(1, 1, 0.4).rotateY(i).translate(x, y - 0.4, z)); G(LW, new THREE.SphereGeometry(0.14, 8, 6).translate(x, y - 0.4, z)); }
      else { for (let k = 0; k < 3; k++) { G(LS, new THREE.BoxGeometry(0.9, 0.05, 0.03).rotateZ((k / 3) * Math.PI).rotateY(i).translate(x, y - 0.5, z)); for (const sd of [-1, 1]) G(LS, new THREE.BoxGeometry(0.22, 0.04, 0.03).rotateZ(0.9).translate(sd * 0.3, 0, 0).rotateZ((k / 3) * Math.PI).rotateY(i).translate(x, y - 0.5, z)); } }
    });
  }
  // icicle lights under every slab edge round the atrium, wreaths on the shop-front pillars
  for (let L = 1; L <= 3; L++) {
    const y = (L < 3 ? FLOOR_Y[L] : ROOF) - SLAB - 0.01, stepI = detail >= 0.6 ? 0.25 : 0.5;
    for (const [ax, c] of [['x', VOID.x0 + 0.05], ['x', VOID.x1 - 0.05], ['z', VOID.z0 + 0.05], ['z', VOID.z1 - 0.05]]) {
      let i = 0;
      for (let u = -3.9; u <= 3.9; u += stepI, i++) {
        const len = [0.18, 0.42, 0.26, 0.5, 0.2, 0.34][i % 6], px = ax === 'x' ? c : u, pz = ax === 'x' ? u : c;
        B.box(i % 3 ? LW : LS, [px - 0.012, y - len, pz - 0.012], [px + 0.012, y, pz + 0.012]);
      }
    }
  }
  for (let L = 0; L < FLOOR_Y.length; L++) for (const sx of [-1, 1]) for (const z of [Z0 + 0.25, 0, Z1 - 0.25]) {
    const x = sx * 8 - sx * 0.25, y = FLOOR_Y[L] + 1.85;
    G(GREEN, new THREE.TorusGeometry(0.3, 0.1, 7, 16).rotateY(Math.PI / 2).translate(x, y, z));
    for (const sd of [-1, 1]) G(RED, new THREE.SphereGeometry(0.11, 7, 5).scale(0.4, 0.6, 1).translate(x - sx * 0.08, y - 0.3, z + sd * 0.09));
    if (detail >= 0.6) for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2 + 0.5; G([LY, LR, LS][k % 3], new THREE.SphereGeometry(0.04, 6, 5).translate(x - sx * 0.1, y + Math.sin(a) * 0.3, z + Math.cos(a) * 0.3)); }
  }
  // tall night windows in the north + south end walls (snow falling outside)
  for (let L = 0; L < FLOOR_Y.length; L++) for (const [zc, nz] of [[Z0 + 0.012, 1], [Z1 - 0.012, -1]]) for (const xc of [-5.4, 0, 5.4]) {
    if (L === 0 && (xc === 0)) continue;      // the entrance (south) / the big banner (north)
    const y = FLOOR_Y[L] + 0.75, w = 2.2, h = 1.75, a = [xc - w / 2, y, Math.min(zc, zc + nz * 0.006)], b = [xc + w / 2, y + h, Math.max(zc, zc + nz * 0.006)];
    B.box(glow(0x1c2a52, 0.55), a, b);
    const F = CREAM, zf0 = Math.min(zc, zc + nz * 0.03), zf1 = Math.max(zc, zc + nz * 0.03);
    for (const fx of [xc - w / 2, xc, xc + w / 2]) B.box(F, [fx - 0.04, y - 0.04, zf0], [fx + 0.04, y + h + 0.04, zf1]);
    for (const fy of [y, y + h * 0.62, y + h]) B.box(F, [xc - w / 2 - 0.04, fy - 0.04, zf0], [xc + w / 2 + 0.04, fy + 0.04, zf1]);
    B.box(F, [xc - w / 2 - 0.1, y - 0.1, zf0], [xc + w / 2 + 0.1, y - 0.04, Math.max(zf1, zc + 0.09) * (nz > 0 ? 1 : 1)]);
    if (detail >= 0.6) for (let i = 0; i < 14; i++) { const sxp = xc - w / 2 + 0.12 + R() * (w - 0.24), syp = y + 0.1 + R() * (h - 0.2); B.box(LS, [sxp - 0.018, syp - 0.018, Math.min(zc + nz * 0.007, zc + nz * 0.009)], [sxp + 0.018, syp + 0.018, Math.max(zc + nz * 0.007, zc + nz * 0.009)]); }
  }
  // a snowman and a nutcracker on each side of the entrance
  for (const sx of [-1, 1]) {
    const x = sx * 3.5, z = 7.1;
    [[0.46, 0.42], [0.34, 1.08], [0.25, 1.58]].forEach(([rr, yy]) => G(SNOW, new THREE.SphereGeometry(rr, 16, 12).translate(x, yy, z)));
    G(paint(0xf08a3c, 0.6), new THREE.ConeGeometry(0.05, 0.26, 8).rotateX(-Math.PI / 2).translate(x, 1.58, z - 0.34));
    for (const ex of [-0.09, 0.09]) G(BLK, new THREE.SphereGeometry(0.03, 6, 5).translate(x + ex, 1.67, z - 0.22));
    for (const by of [0.95, 1.12, 1.28]) G(BLK, new THREE.SphereGeometry(0.035, 6, 5).translate(x, by, z - 0.33 + (by - 1.08) * (by - 1.08) * 1.2));
    G(RED, new THREE.TorusGeometry(0.22, 0.06, 6, 14).rotateX(Math.PI / 2).translate(x, 1.38, z)); B.box(RED, [x + 0.12, 1.05, z - 0.26], [x + 0.22, 1.4, z - 0.2]);
    G(BLK, new THREE.CylinderGeometry(0.3, 0.3, 0.03, 14).translate(x, 1.8, z)); G(BLK, new THREE.CylinderGeometry(0.19, 0.19, 0.3, 14).translate(x, 1.96, z)); G(RED, new THREE.CylinderGeometry(0.195, 0.195, 0.06, 14).translate(x, 1.85, z));
    for (const ax of [-1, 1]) G({ key: 'wood_oak', ov: { color: 0x5a4030 } }, new THREE.CylinderGeometry(0.02, 0.02, 0.6, 5).rotateZ(ax * 1.0).translate(x + ax * 0.52, 1.2, z));
    colliders.push({ kind: 'cyl', center: V(x, 0, z), radius: 0.46, height: 2.0 });
    // nutcracker soldier
    const nx = sx * 5.0, nzz = 7.3, SKIN = paint(0xf2c9a8, 0.7);
    B.box(GOLD, [nx - 0.3, 0, nzz - 0.3], [nx + 0.3, 0.12, nzz + 0.3]);
    for (const lx of [-0.1, 0.1]) { G(SNOW, new THREE.CylinderGeometry(0.075, 0.075, 0.62, 8).translate(nx + lx, 0.43, nzz)); G(BLK, new THREE.CylinderGeometry(0.085, 0.1, 0.2, 8).translate(nx + lx, 0.22, nzz)); }
    G(RED, new THREE.CylinderGeometry(0.2, 0.23, 0.66, 12).translate(nx, 1.07, nzz)); B.box(GOLD, [nx - 0.24, 0.78, nzz - 0.24], [nx + 0.24, 0.84, nzz + 0.24]);
    for (const by of [0.92, 1.08, 1.24]) G(GOLD, new THREE.SphereGeometry(0.03, 6, 5).translate(nx, by, nzz - 0.21));
    for (const ax of [-1, 1]) { G(RED, new THREE.CylinderGeometry(0.06, 0.06, 0.56, 8).translate(nx + ax * 0.27, 1.1, nzz)); G(GOLD, new THREE.SphereGeometry(0.085, 8, 6).translate(nx + ax * 0.27, 1.39, nzz)); G(SNOW, new THREE.SphereGeometry(0.065, 8, 6).translate(nx + ax * 0.27, 0.8, nzz)); }
    G(SKIN, new THREE.CylinderGeometry(0.17, 0.17, 0.3, 12).translate(nx, 1.55, nzz));
    G(SNOW, new THREE.BoxGeometry(0.2, 0.14, 0.05).translate(nx, 1.47, nzz - 0.16)); for (const ex of [-0.07, 0.07]) G(BLK, new THREE.SphereGeometry(0.025, 6, 5).translate(nx + ex, 1.6, nzz - 0.165));
    G(BLK, new THREE.CylinderGeometry(0.18, 0.18, 0.42, 12).translate(nx, 1.91, nzz)); G(GOLD, new THREE.CylinderGeometry(0.185, 0.185, 0.05, 12).translate(nx, 1.73, nzz)); G(RED, new THREE.SphereGeometry(0.06, 8, 6).translate(nx, 2.16, nzz));
    colliders.push({ kind: 'cyl', center: V(nx, 0, nzz), radius: 0.3, height: 2.2 });
  }
  // inlaid border in the ground-floor marble (a dark band round the atrium)
  for (const [a, b] of [[[-5.95, 0, -5.95], [5.95, 0.004, -5.7]], [[-5.95, 0, 5.7], [5.95, 0.004, 5.95]], [[-5.95, 0, -5.7], [-5.7, 0.004, 5.7]], [[5.7, 0, -5.7], [5.95, 0.004, 5.7]]]) B.box(paint(0x8a6f58, 0.4), a, b);
  // string lights across the atrium (level 2 height)
  if (detail >= 0.4) for (let k = 0; k < 4; k++) {
    const a = [[VOID.x0, VOID.z0], [VOID.x1, VOID.z0], [VOID.x1, VOID.z1], [VOID.x0, VOID.z1]][k];
    for (let i = 1; i < 14; i++) { const t = i / 14, sag = Math.sin(t * Math.PI) * 0.7; G([LY, LR, LB, LS][i % 4], new THREE.SphereGeometry(0.06, 6, 5).translate(a[0] * (1 - t), 9.5 - sag - (1 - t) * 0.1 * 0 - (t) * 0.3, a[1] * (1 - t))); }
  }

  const stats = B.build(group);
  if (scene) scene.add(group);
  // ---- text panels (shop names, banners): ONE canvas atlas, one mesh
  if (signs.length && typeof document !== 'undefined') {
    const ids = [...new Set(signs.map((q) => q.id))], RW = 1024, RH = 128;
    const cv = document.createElement('canvas'); cv.width = RW; cv.height = RH * ids.length;
    const g = cv.getContext('2d');
    ids.forEach((id, k) => {
      const text = id === 'xmas' ? '🎄  MERRY CHRISTMAS  🎄' : `${SHOP_ICON[id] || ''}  ${tr('place.mall.' + id)}`;
      g.font = `800 ${id === 'xmas' ? 74 : 84}px "Jua", "Baloo 2", "Noto Sans KR", system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.lineJoin = 'round'; g.lineWidth = 12; g.strokeStyle = 'rgba(60,30,20,0.55)'; g.strokeText(text, RW / 2, RH * k + RH / 2 + 4, RW - 40);
      g.fillStyle = '#fff6dc'; g.fillText(text, RW / 2, RH * k + RH / 2 + 4, RW - 40);
    });
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    const pos = [], uv = [], idx = [];
    signs.forEach((q, n) => {
      const k = ids.indexOf(q.id), v1 = 1 - k / ids.length, v0 = 1 - (k + 1) / ids.length, hw = q.w / 2, hh = q.h / 2;
      // right-hand direction for a viewer facing the panel
      const rx = q.nz ? q.nz : 0, rz = q.nx ? -q.nx : 0;
      for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { pos.push(q.x + rx * (u - 0.5) * 2 * hw, q.y + (v - 0.5) * 2 * hh, q.z + rz * (u - 0.5) * 2 * hw); uv.push(u, v ? v1 : v0); }
      idx.push(n * 4, n * 4 + 1, n * 4 + 2, n * 4, n * 4 + 2, n * 4 + 3);
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx);
    const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide, depthWrite: false, toneMapped: false }));
    mesh.name = 'mall-signs'; mesh.renderOrder = 2; group.add(mesh);
  }
  const glass = [];
  group.traverse((o) => { if (o.isMesh && o.userData.materialKey === 'glass_clear') glass.push(o); });
  const rooms = ROOMS.map((r) => {
    const floorY = FLOOR_Y[r.level], ceilY = floorY + 3.4 - SLAB;
    return { ...r, floorY, ceilY, bounds: { min: V(r.x0, floorY, r.z0), max: V(r.x1, ceilY, r.z1) }, center: V((r.x0 + r.x1) / 2, floorY, (r.z0 + r.z1) / 2), doors: [], lights: 0 };
  });
  // players start just inside the main entrance, looking at the tree
  const spawnPoints = [V(-0.7, 0, 6.9), V(0.7, 0, 6.9), V(-0.7, 0, 6.0), V(0.7, 0, 6.0)];
  const info = { tris: stats.tris, drawCalls: stats.calls, meshes: stats.calls, colliders: colliders.length, surfaces: surfaces.length, buildMs: Math.round(performance.now() - t0) };
  return { group, colliders, rooms, surfaces, glass, spawnPoints, ramps, doors: [], niches: [], lights, glazing: [], frontDoor: null, features: {}, water: null, info, update() {} };
}
