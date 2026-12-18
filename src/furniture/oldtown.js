// Street furniture of the OLD TOWN stage (src/layout-oldtown.js). Same contract as createFurniture:
//   createOldTownFurniture({ scene, Q, house }) -> { group, colliders, surfaces, lamps, stats, update }
// The big fountain and the market on the square, cafe terraces on the quays and the little piazza, benches, lamp posts,
// trees, barrels and crates, the well on the church square, hedges and a pavilion in the hill garden, boats on the river.
// Table tops / stall counters / benches are mess surfaces.
// Rule (co-op): colliders + surfaces are identical on every quality tier (the mess is placed on them).
import * as THREE from '../../lib/three/build/three.module.js';
import { FLOOR_Y, roomById } from '../layout.js';
import { UP, RIVER, NQ, SQ, TOWN_LAMPS, TOWN_LAMP_H } from '../layout-oldtown.js';
import { createBuilder } from './builder.js';
import { buildContactShadows } from './contact.js';
import { rbox, box, cyl, sphere, torus, lathe } from './shapes.js';
import { initPieces, K } from './pieces.js';

const S = 0, N = Math.PI, E = Math.PI / 2, W = -Math.PI / 2;
const RED = 0xd9483c, YEL = 0xf2c744, BLU = 0x3f7ec0, GRN = 0x4f9a5c, CREAM = 0xf6f1e4, ORG = 0xee8a3c;
const STONE = 0xcfc5b3, LEAFS = [0x4f8a45, 0x5c9a4c, 0x457d40];

export function createOldTownFurniture({ scene, Q, house } = {}) {
  const t0 = performance.now();
  const B = createBuilder(Q);
  initPieces(B, 20271225);
  const q = B.detail, lo = q < 0.6;
  const group = new THREE.Group(); group.name = 'furniture';
  const put = (room, x, z, rot = 0) => { const R = roomById(room); return B.root(room, R.level).at(x, FLOOR_Y[R.level], z, rot); };

  // ---------------------------------------------------------------- pieces
  /** a round-crowned street tree in a stone ring */
  const tree = (room, x, z, h = 4.6, r = 1.5, seed = 1) => {
    const f = put(room, x, z);
    f.add(cyl(0.11, 0.17, h * 0.55, 8), 'wood_walnut');
    f.add(torus(0.48, 0.07, 5, 14).rotateX(Math.PI / 2).translate(0, 0.05, 0), 'stone_travertine', STONE);
    const n = lo ? 2 : 4;
    for (let i = 0; i < n; i++) {
      const a = seed * 1.7 + i * 2.4, d = i ? r * 0.45 : 0, rc = r * (i ? 0.7 : 1);
      f.add(sphere(rc, lo ? 7 : 10, lo ? 5 : 7).scale(1, 0.85, 1).translate(Math.cos(a) * d, h * 0.55 + rc * 0.55 + (i ? Math.sin(a * 2) * r * 0.2 : 0), Math.sin(a) * d), 'plant_leaf', LEAFS[(seed + i) % 3]);
    }
    f.cyl(0, 0, 0.2, 0, h * 0.55);
  };
  /** an old iron street lamp: a glowing glass lantern in an iron cage (it blooms; the light itself: src/look/lighting.js) */
  const GLOW = { color: 0xffe2b4, emissive: 0xffa94a, emissiveIntensity: 5 };
  const lamp = (room, x, z) => {
    const f = put(room, x, z), H = TOWN_LAMP_H;
    f.add(cyl(0.05, 0.1, 0.5, 8), 'metal_black'); f.add(cyl(0.035, 0.05, H - 0.72, 8).translate(0, 0.5, 0), 'metal_black');
    f.add(torus(0.07, 0.02, 4, 8).rotateX(Math.PI / 2).translate(0, 1.1, 0), 'metal_black');
    f.add(box(0.46, 0.035, 0.035).translate(0, H - 0.34, 0), 'metal_black');
    f.add(new THREE.CylinderGeometry(0.13, 0.085, 0.3, 4, 1).rotateY(Math.PI / 4).translate(0, H, 0), 'lamp_shade', null, GLOW);      // the glass
    for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) f.add(box(0.016, 0.32, 0.016).translate(sx * 0.082, H, sz * 0.082), 'metal_black');
    f.add(new THREE.ConeGeometry(0.2, 0.16, 4, 1).rotateY(Math.PI / 4).translate(0, H + 0.23, 0), 'metal_black'); f.add(sphere(0.03, 6, 4).translate(0, H + 0.33, 0), 'metal_black');
    f.add(box(0.2, 0.025, 0.2).translate(0, H - 0.16, 0), 'metal_black');
    f.lamp(0, H, 0, 0xffb866, 1, 'lamp');
    f.cyl(0, 0, 0.1, 0, H);
  };
  for (const [room, x, z] of TOWN_LAMPS) lamp(room, x, z);
  /** cafe table for two / four with chairs; the top carries mess */
  const cafe = (room, x, z, rot, tint, chairs = 2) => {
    const f = put(room, x, z, rot);
    f.add(cyl(0.38, 0.38, 0.035, 16).translate(0, 0.72, 0), 'marble_white');
    f.add(cyl(0.03, 0.03, 0.72, 8), 'metal_black'); f.add(cyl(0.22, 0.24, 0.03, 12), 'metal_black');
    f.cyl(0, 0, 0.06, 0, 0.7); f.box(-0.38, 0.7, -0.38, 0.38, 0.755, 0.38, { crawl: true });
    f.surf('table', -0.27, -0.27, 0.27, 0.27, 0.755);
    for (let i = 0; i < chairs; i++) {
      const a = (i / chairs) * Math.PI * 2 + 0.4, c = f.at(Math.sin(a) * 0.72, 0, Math.cos(a) * 0.72, a + Math.PI);
      c.add(box(0.38, 0.035, 0.38).translate(0, 0.45, 0), 'rattan'); c.add(box(0.38, 0.42, 0.03).translate(0, 0.72, -0.18), 'plastic', tint);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) c.add(box(0.03, sz < 0 ? 0.92 : 0.45, 0.03).translate(sx * 0.17, (sz < 0 ? 0.92 : 0.45) / 2, sz * 0.17), 'metal_black');
      c.box(-0.19, 0, -0.19, 0.19, 0.47, 0.19);
    }
  };
  /** a cafe parasol */
  const parasol = (room, x, z, tint) => {
    const f = put(room, x, z);
    f.add(cyl(0.2, 0.22, 0.08, 10), 'metal_black'); f.add(cyl(0.025, 0.025, 2.5, 8), 'wood_oak');
    f.add(new THREE.ConeGeometry(1.45, 0.5, 8, 1, true).translate(0, 2.45, 0), 'fabric_cotton', tint);
    f.add(new THREE.ConeGeometry(1.45, 0.5, 8, 1, true).scale(-1, 1, 1).translate(0, 2.44, 0), 'fabric_cotton', CREAM);
    f.cyl(0, 0, 0.06, 0, 2.3);
  };
  /** a market stall: counter with crates of fruit, a striped roof on four posts */
  const stall = (room, x, z, rot, tint, goods) => {
    const f = put(room, x, z, rot), w = 2.2, d = 1.0, h = 0.9;
    f.add(rbox(w, 0.06, d, 0.01, { rs: 1 }).translate(0, h - 0.03, 0), 'wood_oak');
    f.add(box(w - 0.1, h - 0.1, d - 0.1).translate(0, (h - 0.1) / 2, 0), 'wood_painted_white', tint);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) f.add(box(0.06, 2.3, 0.06).translate(sx * (w / 2 - 0.04), 1.15, sz * (d / 2 - 0.04)), 'wood_oak');
    const n = 8, sw = (w + 0.5) / n;
    for (let i = 0; i < n; i++) f.add(box(sw, 0.03, d + 0.7).rotateX(0.16).translate(-(w + 0.5) / 2 + (i + 0.5) * sw, 2.36, 0.1), 'fabric_cotton', i % 2 ? CREAM : tint);
    // crates at the back of the counter, tilted toward the customer
    for (let i = 0; i < 3; i++) {
      const cx = -0.7 + i * 0.7;
      f.add(box(0.56, 0.16, 0.36).rotateX(0.25).translate(cx, h + 0.12, -0.26), 'wood_oak');
      if (!lo) for (let k = 0; k < 6; k++) f.add(sphere(0.07, 7, 5).translate(cx - 0.17 + (k % 3) * 0.17, h + 0.24 - Math.floor(k / 3) * 0.03, -0.32 + Math.floor(k / 3) * 0.15), 'plastic', goods[(i + k) % goods.length]);
    }
    f.box(-w / 2, 0, -d / 2, w / 2, h, d / 2);
    f.surf('counter', -w / 2 + 0.08, -0.08, w / 2 - 0.08, d / 2 - 0.06, h);
  };
  const barrel = (room, x, z, s = 1) => {
    const f = put(room, x, z);
    f.add(lathe([[0.24 * s, 0], [0.3 * s, 0.3 * s], [0.3 * s, 0.5 * s], [0.24 * s, 0.8 * s], [0, 0.8 * s]], 12), 'wood_walnut');
    for (const y of [0.16, 0.64]) f.add(torus(0.275 * s, 0.014, 4, 14).rotateX(Math.PI / 2).translate(0, y * s, 0), 'metal_black');
    f.cyl(0, 0, 0.3 * s, 0, 0.8 * s); f.surf('table', -0.16 * s, -0.16 * s, 0.16 * s, 0.16 * s, 0.8 * s);
  };
  const crate = (room, x, z, rot = 0, n = 1) => {
    const f = put(room, x, z, rot);
    for (let i = 0; i < n; i++) f.add(box(0.6, 0.36, 0.42).translate(0, 0.18 + i * 0.37, (i % 2) * 0.04), 'wood_oak');
    f.box(-0.3, 0, -0.21, 0.3, 0.37 * n, 0.21); f.surf('table', -0.24, -0.16, 0.24, 0.16, 0.37 * n);
  };
  const planter = (room, x, z, tint = RED) => {
    const f = put(room, x, z);
    f.add(cyl(0.3, 0.22, 0.42, 10), 'plant_pot', 0xb5694a); f.add(sphere(0.34, 9, 6).scale(1, 0.75, 1).translate(0, 0.52, 0), 'plant_leaf', LEAFS[0]);
    if (!lo) for (let i = 0; i < 6; i++) { const a = i * 1.05; f.add(sphere(0.07, 6, 4).translate(Math.cos(a) * 0.22, 0.7 + (i % 2) * 0.05, Math.sin(a) * 0.22), 'plastic', tint); }
    f.cyl(0, 0, 0.3, 0, 0.5);
  };
  /** a park bench: three seat slats, two back slats, iron ends. The seat carries mess. */
  const bench = (room, x, z, rot) => {
    const f = put(room, x, z, rot), w = 1.7;
    for (let i = 0; i < 3; i++) f.add(box(w, 0.035, 0.11).translate(0, 0.45, -0.13 + i * 0.13), 'wood_oak');
    for (let i = 0; i < 2; i++) f.add(box(w, 0.1, 0.03).translate(0, 0.66 + i * 0.16, -0.22), 'wood_oak');
    for (const sx of [-1, 1]) { f.add(box(0.05, 0.45, 0.42).translate(sx * (w / 2 - 0.12), 0.225, -0.02), 'metal_black'); f.add(box(0.05, 0.5, 0.04).translate(sx * (w / 2 - 0.12), 0.68, -0.22), 'metal_black'); }
    f.box(-w / 2, 0, -0.24, w / 2, 0.47, 0.2); f.surf('sofa', -w / 2 + 0.08, -0.16, w / 2 - 0.08, 0.16, 0.47);
  };

  // ======================================================================= the square: fountain, market, cafe
  {
    const id = 'square', f = put(id, -9, -12.2);
    // basin (octagon), water, a column with a statue and four spouts
    f.add(cyl(1.75, 1.85, 0.55, 8), 'stone_travertine', STONE); f.add(torus(1.72, 0.12, 5, 8).rotateX(Math.PI / 2).translate(0, 0.58, 0), 'stone_travertine', 0xdcd3c2);
    f.add(cyl(1.55, 1.55, 0.04, 8).translate(0, 0.46, 0), 'water_pool');
    f.add(cyl(0.26, 0.34, 1.7, 10), 'stone_travertine', STONE); f.add(cyl(0.6, 0.3, 0.22, 10).translate(0, 1.7, 0), 'stone_travertine', 0xdcd3c2);
    f.add(cyl(0.16, 0.22, 0.9, 8).translate(0, 1.92, 0), 'plastic', BLU); f.add(sphere(0.19, 10, 8).translate(0, 2.98, 0), 'metal_brass');
    f.add(box(0.5, 0.42, 0.06).translate(0, 2.4, 0.2), 'plastic', RED); f.add(cyl(0.02, 0.02, 1.1, 5).translate(0.28, 2.2, 0), 'metal_brass');
    for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2; f.add(cyl(0.03, 0.03, 0.5, 6).rotateZ(Math.PI / 2).rotateY(a).translate(Math.cos(a) * 0.5, 1.25, -Math.sin(a) * 0.5), 'metal_brass'); }
    f.cyl(0, 0, 1.85, 0, 0.7); f.cyl(0, 0, 0.4, 0.7, 2.6);
    // steps round the basin: one low stone ring
    f.add(cyl(2.5, 2.6, 0.12, 8), 'stone_travertine', 0xc4baa8);
    B.colliders.push({ kind: 'cyl', center: new THREE.Vector3(-9, 0, -12.2), radius: 2.55, height: 0.12 });
    // the market
    // (the ways from the gate street to the bridge, to the sloping street and to the lower street stay open)
    stall(id, -13.3, -16.2, S, RED, [RED, ORG, YEL]); stall(id, -13.6, -8.9, 0.5, GRN, [GRN, YEL, 0x9b6ad8]);
    stall(id, -5.4, -9.0, -0.5, BLU, [ORG, RED, 0xf6e7b0]); stall(id, -6.6, -16.6, S, YEL, [0xd9a05c, 0xe9c48a, 0xb5793a]);
    crate(id, -11.4, -16.9, 0.2, 2); crate(id, -15.2, -9.9, -0.4, 1); barrel(id, -14.9, -15.2); barrel(id, -15.2, -14.4, 0.8); crate(id, -8.6, -17.2, 0.5, 1);
    planter(id, -11.8, -17.3); planter(id, -6.2, -17.3, 0xff7ad1); planter(id, -9, -17.3, YEL);
    bench(id, -12.6, -7.2, N); bench(id, -5.4, -7.2, N);
  }
  // ======================================================================= gate street + fork
  {
    barrel('gate', -28.6, -11.5); barrel('gate', -29.2, -12.2, 0.8); crate('gate', -19.2, -14.4, 0.3, 2); planter('gate', -24.6, -14.5); planter('gate', -20.8, -11.5, 0xff7ad1);
    bench('gate', -27.2, -14.55, S);
    // the little fountain where the street forks, barrels by the cellar door in the pocket
    const f = put('fork', -0.9, -12.0);
    f.add(cyl(0.62, 0.68, 0.5, 8), 'stone_travertine', STONE); f.add(cyl(0.52, 0.52, 0.04, 8).translate(0, 0.42, 0), 'water_pool');
    f.add(cyl(0.11, 0.14, 1.3, 8), 'stone_travertine', STONE); f.add(sphere(0.16, 8, 6).translate(0, 1.42, 0), 'metal_brass');
    f.cyl(0, 0, 0.68, 0, 0.6); f.cyl(0, 0, 0.16, 0.6, 1.5);
    barrel('fork', 9.3, -13.2); barrel('fork', 9.35, -12.3, 0.85); barrel('fork', 8.6, -13.4, 0.8); crate('fork', 9.2, -10.6, 0.1, 2); planter('fork', 7.6, -13.4, YEL);
    cafe('fork', 3.2, -8.2, 0.3, GRN); cafe('fork', 5.4, -8.0, 1.2, GRN);
  }
  // ======================================================================= quays: trees, lamps, benches, cafe terraces
  {
    // trees + lamps stand along the water (crowns over the river), benches against the houses: the lane between stays
    // wide enough for the biggest slime
    for (const [x, sd] of [[-20.5, 1], [-14.2, 2], [-4.6, 3], [1.2, 1], [7.4, 2], [11.6, 3], [20.2, 3]]) tree('nquay', x, -3.95, 4.4 + (sd % 2) * 0.5, 1.3, sd);
    for (const [x, sd] of [[-28.2, 2], [-13.4, 1], [-5.0, 2], [0.2, 1], [7.2, 3], [10.6, 2], [21.5, 1], [27.0, 3]]) tree('squay', x, 3.95, 4.2 + (sd % 2) * 0.6, 1.25, sd + 3);
    for (const x of [-27.4, -17.4, -1.6, 4.4, 9.6, 19.0])
    for (const x of [-22.0, -14.4, -2.6, 3.6, 8.9, 12.6, 24.4])
    bench('nquay', -17.4, -6.26, S); bench('nquay', 4.4, -6.26, S); bench('squay', -25.0, 6.26, N); bench('squay', 24.4, 6.26, N); bench('squay', -2.6, 6.26, N);
    cafe('piazza', -10.3, 8.4, 0.6, BLU); cafe('piazza', -10.3, 11.0, 1.5, BLU); cafe('piazza', -7.7, 9.8, 0.2, BLU);      // along the walls of the bridge street
    barrel('nquay', 21.4, -6.15); barrel('nquay', 20.7, -6.18, 0.8); crate('nquay', 11.4, -6.2, 0, 2); crate('squay', 28.6, 6.2, 0.3, 2); barrel('squay', 29.4, 6.1);
  }
  // ======================================================================= the alley quarter + the little piazza
  {
    // the piazza: a tree in the middle, a well, cafe tables
    tree('alleys', -12.6, 20.2, 4.8, 1.6, 2);
    const w = put('piazza', -6.2, 19.6);
    w.add(cyl(0.7, 0.74, 0.75, 10), 'stone_travertine', STONE); w.add(cyl(0.58, 0.58, 0.03, 10).translate(0, 0.6, 0), 'water_pool');
    for (const sx of [-1, 1]) w.add(box(0.09, 1.5, 0.09).translate(sx * 0.62, 1.5, 0), 'wood_walnut');
    w.add(box(1.5, 0.08, 0.5).rotateX(0.5).translate(0, 2.34, 0.2), 'roof_tile', 0xa64a30); w.add(box(1.5, 0.08, 0.5).rotateX(-0.5).translate(0, 2.34, -0.2), 'roof_tile', 0xa64a30);
    w.add(cyl(0.04, 0.04, 1.3, 6).rotateZ(Math.PI / 2).translate(0.65, 2.0, 0), 'wood_walnut');
    w.cyl(0, 0, 0.75, 0, 0.9);
    cafe('piazza', -9.4, 17.4, 0.3, RED, 4); cafe('piazza', -7.0, 16.9, 1.1, RED); cafe('alleys', -12.2, 17.0, 2.2, RED); parasol('piazza', -8.4, 17.0, RED);
    planter('piazza', -4.5, 21.3, 0xff7ad1); planter('alleys', -13.5, 16.2, YEL); bench('piazza', -9.0, 21.6, N);
    // lanes: pots by the doors, lamps and crates against the walls (the middle stays free)
    for (const [room, x, z, t] of [['alleys', -20.7, 8.2, RED], ['alleys', -18.7, 10.6, YEL], ['alleys', -20.7, 17.4, 0xff7ad1], ['alleys', -18.7, 19.8, RED], ['alleys', -24.4, 13.3, YEL], ['alleys', -27.6, 15.3, RED],
      ['piazza', -10.7, 8.4, 0xff7ad1], ['piazza', -7.3, 11.0, YEL], ['piazza', 2.3, 8.6, RED], ['piazza', 4.3, 11.2, 0xff7ad1], ['piazza', 0.4, 13.3, YEL], ['piazza', 6.8, 15.3, RED], ['piazza', 10.2, 13.3, 0xff7ad1]]) planter(room, x, z, t);
    crate('alleys', -28.8, 13.3, 0.1, 2); crate('piazza', 2.36, 12.2, Math.PI / 2, 1); barrel('piazza', -7.4, 7.0); barrel('alleys', -18.8, 21.5);
  }
  // ======================================================================= the upper town
  {
    // church square: a well under a wrought-iron hood, two trees, benches
    const w = put('church', 15.2, -14.2);
    w.add(cyl(0.8, 0.85, 0.8, 10), 'stone_travertine', STONE); w.add(cyl(0.66, 0.66, 0.03, 10).translate(0, 0.62, 0), 'water_pool');
    for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + Math.PI / 4; w.add(cyl(0.025, 0.025, 1.9, 6).translate(Math.cos(a) * 0.78, 0.8, Math.sin(a) * 0.78), 'metal_black'); }
    w.add(torus(0.78, 0.025, 4, 16).rotateX(Math.PI / 2).translate(0, 2.7, 0), 'metal_black'); w.add(new THREE.ConeGeometry(0.82, 0.7, 8, 1, true).translate(0, 3.05, 0), 'metal_black');
    w.cyl(0, 0, 0.85, 0, 0.95);
    tree('church', 12.2, -11.6, 4.6, 1.5, 1); tree('church', 19.6, -11.4, 4.4, 1.4, 2);
    bench('church', 12.4, -17.6, S); bench('church', 18.0, -17.6, S);
    planter('church', 14.0, -17.7, RED); planter('church', 16.4, -17.7, 0xff7ad1);
    // belvedere: cafe terrace with a view, telescopes
    cafe('belvedere', 20.2, -8.2, 0.4, BLU); cafe('belvedere', 23.0, -8.6, 1.3, BLU, 4); cafe('belvedere', 25.8, -8.1, 2.2, BLU); parasol('belvedere', 21.6, -8.8, BLU); parasol('belvedere', 24.8, -8.9, CREAM);
    for (const x of [19.4, 26.6]) { const t = put('belvedere', x, -7.0); t.add(cyl(0.04, 0.06, 1.1, 6), 'metal_black'); t.add(cyl(0.07, 0.09, 0.5, 8).rotateX(Math.PI / 2 - 0.25).translate(0, 1.15, -0.2), 'metal_brass'); t.cyl(0, 0, 0.08, 0, 1.2); } planter('belvedere', 13.4, -9.4, YEL);
    // hill garden: an open gravel court where the sky bridge lands, two lawns inside box hedges, a pavilion, cypresses
    const HG = 0x3d7a3f, hh = 0.55;
    const g = B.root('garden', 1).at(0, UP, 0);
    const hedge = (x0, z0, x1, z1) => { g.add(rbox(x1 - x0, hh, z1 - z0, 0.06, { rs: 1 }).translate((x0 + x1) / 2, hh / 2, (z0 + z1) / 2), 'plant_leaf', HG); g.box(x0, 0, z0, x1, hh, z1); };
    const lawn = (x0, z0, x1, z1) => {      // a lawn framed by a hedge with a 2.4 m gap in the middle of each long side
      g.add(box(x1 - x0 - 0.5, 0.03, z1 - z0 - 0.5).translate((x0 + x1) / 2, 0.015, (z0 + z1) / 2), 'garden_grass');
      const xm = (x0 + x1) / 2;
      hedge(x0, z0, xm - 1.2, z0 + 0.3); hedge(xm + 1.2, z0, x1, z0 + 0.3); hedge(x0, z1 - 0.3, xm - 1.2, z1); hedge(xm + 1.2, z1 - 0.3, x1, z1);
      hedge(x0, z0 + 0.3, x0 + 0.3, z1 - 0.3); hedge(x1 - 0.3, z0 + 0.3, x1, z1 - 0.3);
    };
    lawn(20.7, 8.4, 25.8, 12.1); lawn(20.7, 14.3, 25.8, 18.6);      // (the walk west of them runs straight from the north rail to the pavilion)
    const pv = put('garden', 15.6, 18.8);      // the pavilion: eight posts, a pointed roof
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; pv.add(cyl(0.06, 0.07, 2.5, 7).translate(Math.cos(a) * 1.6, 0.1, Math.sin(a) * 1.6), 'wood_painted_white'); pv.cyl(Math.cos(a) * 1.6, Math.sin(a) * 1.6, 0.08, 0, 2.6); }
    pv.add(cyl(1.85, 1.95, 0.1, 8), 'stone_travertine', STONE); pv.add(new THREE.ConeGeometry(2.1, 1.3, 8, 1).translate(0, 3.25, 0), 'roof_tile', 0x3f6f9a); pv.add(sphere(0.12, 8, 6).translate(0, 3.98, 0), 'metal_brass');
    pv.add(torus(1.62, 0.05, 4, 16).rotateX(Math.PI / 2).translate(0, 2.58, 0), 'wood_painted_white');
    B.colliders.push({ kind: 'cyl', center: new THREE.Vector3(15.6, UP, 18.8), radius: 1.95, height: 0.1 });
    cafe('garden', 15.6, 18.8, 0.3, CREAM, 4);
    const fo = put('garden', 13.2, 9.8);
    fo.add(cyl(0.8, 0.86, 0.45, 10), 'stone_travertine', STONE); fo.add(cyl(0.68, 0.68, 0.03, 10).translate(0, 0.38, 0), 'water_pool'); fo.add(cyl(0.1, 0.14, 1.0, 8), 'stone_travertine', STONE); fo.add(cyl(0.34, 0.1, 0.1, 10).translate(0, 1.0, 0), 'stone_travertine', STONE);
    fo.cyl(0, 0, 0.86, 0, 0.55);
    for (const [x, z] of [[12.7, 16.4], [12.7, 21.2], [18.7, 21.3], [22.4, 10.25], [23.2, 16.4], [12.6, 7.2]]) {
      const c = put('garden', x, z); c.add(cyl(0.08, 0.1, 0.5, 6), 'wood_walnut'); c.add(new THREE.ConeGeometry(0.42, 3.6, 8).translate(0, 2.3, 0), 'plant_leaf', 0x2f6a3a); c.cyl(0, 0, 0.3, 0, 3.4);
    }
    bench('garden', 16.0, 12.5, N); bench('garden', 22.4, 7.2, S);
  }
  // ======================================================================= overhead: bunting, washing lines, fairy lights
  {
    const r = B.root(null, 0), PAL = [RED, YEL, BLU, GRN, ORG, 0xff7ad1, CREAM];
    /** a sagging line from a to b ([x, y, z]); fn(point, i, t) hangs something every `step` metres */
    const line = (a, b, sag, step, fn) => {
      const L = Math.hypot(b[0] - a[0], b[2] - a[2]), n = Math.max(2, Math.round(L / step)), pts = [];
      for (let i = 0; i <= n; i++) { const t = i / n; pts.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * Math.sin(Math.PI * t), a[2] + (b[2] - a[2]) * t]); }
      const yaw = Math.atan2(-(b[2] - a[2]), b[0] - a[0]);
      for (let i = 0; i < n; i++) {
        const p = pts[i], q2 = pts[i + 1], d = Math.hypot(q2[0] - p[0], q2[1] - p[1], q2[2] - p[2]);
        r.add(box(d, 0.012, 0.012).rotateZ(Math.atan2(q2[1] - p[1], Math.hypot(q2[0] - p[0], q2[2] - p[2]))).rotateY(yaw).translate((p[0] + q2[0]) / 2, (p[1] + q2[1]) / 2, (p[2] + q2[2]) / 2), 'metal_black');
        if (i > 0) fn(p, i, yaw);
      }
    };
    const bunting = (a, b) => line(a, b, 0.5, lo ? 0.7 : 0.42, (p, i, yaw) => r.add(new THREE.ConeGeometry(0.13, 0.3, 3, 1).rotateX(Math.PI).scale(1, 1, 0.08).rotateY(yaw).translate(p[0], p[1] - 0.16, p[2]), 'plastic', PAL[i % PAL.length]));
    const lights = (a, b) => line(a, b, 0.35, lo ? 0.9 : 0.5, (p) => r.add(sphere(0.06, 6, 5).translate(p[0], p[1] - 0.07, p[2]), 'lamp_shade', null, GLOW));
    const washing = (a, b) => line(a, b, 0.14, 0.52, (p, i, yaw) => {
      const w = 0.3 + (i % 3) * 0.08, h = 0.34 + ((i * 7) % 4) * 0.09;
      r.add(box(w, h, 0.015).rotateY(yaw).translate(p[0], p[1] - h / 2 - 0.01, p[2]), 'fabric_cotton', [CREAM, 0x9cc4e4, CREAM, 0xf0b6b6, 0xf6e7a8][i % 5]);
    });
    // gate street + square: bunting from house to house
    bunting([-28.5, 7.2, -15], [-24.5, 6.6, -11]); bunting([-23.0, 6.8, -15], [-18.5, 6.4, -11]);
    for (const [a, b] of [[[-16, 8.2, -17.6], [-9, 4.4, -12.2]], [[-2, 8.2, -17.6], [-9, 4.4, -12.2]], [[-16, 6.8, -7.2], [-9, 4.4, -12.2]], [[-2.2, 7.4, -9.6], [-9, 4.4, -12.2]]]) bunting(a, b);
    // lanes of the south bank: washing between the windows, fairy lights over the piazza and the stair street
    washing([-21, 5.6, 8.6], [-18.4, 5.6, 8.9]); washing([-21, 5.2, 10.9], [-18.4, 5.4, 10.6]); washing([-21, 5.7, 18.3], [-18.4, 5.5, 18.0]); washing([-21, 5.2, 20.4], [-18.4, 5.3, 20.7]);
    washing([2, 5.5, 9.0], [4.6, 5.5, 9.3]); washing([2, 5.2, 11.4], [4.6, 5.3, 11.1]);
    for (const x of [-27, -24, -15.5, -1.5, 1.5, 7.5, 10]) washing([x, 5.3 + ((x * 7) % 3) * 0.15, 13], [x + 0.3, 5.3, 15.6]);
    lights([-14, 4.6, 15.8], [-4, 4.6, 21.8]); lights([-14, 4.6, 21.8], [-4, 4.6, 15.8]); lights([-11, 4.3, 6.8], [-7, 4.3, 12.8]); lights([-7, 4.3, 6.8], [-11, 4.3, 12.8]);
    lights([12.2, 5.6, 13.1], [18.4, 7.4, 15.5]); lights([12.2, 5.6, 15.5], [18.4, 7.4, 13.1]);
    lights([0.6, 4.2, -9.5], [9.8, 4.6, -6.7]); lights([13.2, UP + 3.4, -10], [26, UP + 3.4, -6.7]);
  }
  // ======================================================================= on the river: rowing boats, a water wheel, willows
  {
    const r = B.root(null, 0);
    const boat = (x, z, rot, tint) => {
      const f = r.at(x, RIVER.waterY + 0.02, z, rot);
      f.add(lathe([[0.02, 0], [0.5, 0.05], [0.62, 0.35], [0.6, 0.42], [0.52, 0.42], [0.5, 0.12], [0, 0.1]], 10).scale(1, 1, 2.3), 'wood_painted_white', tint);
      for (const z2 of [-0.55, 0.45]) f.add(box(0.95, 0.04, 0.22).translate(0, 0.3, z2), 'wood_oak');
      if (!lo) for (const sx of [-1, 1]) f.add(cyl(0.02, 0.02, 1.7, 5).rotateZ(Math.PI / 2 + sx * 0.5).rotateY(0.2 * sx).translate(sx * 0.2, 0.5, 0), 'wood_oak');
    };
    boat(-17.4, -2.1, 1.45, RED); boat(-3.6, 2.2, 1.7, BLU); boat(8.6, -2.0, 1.5, GRN); boat(22.6, 2.1, 1.62, YEL); boat(-28.2, 1.9, 1.52, CREAM);
    // mooring posts
    for (const [x, z] of [[-18.6, -2.9], [-16.2, -2.9], [-2.4, 2.9], [-4.8, 2.9], [7.4, -2.9], [9.8, -2.9], [21.4, 2.9], [23.8, 2.9]]) r.add(cyl(0.07, 0.08, 1.7, 6).translate(x, RIVER.waterY - 0.5, z), 'wood_walnut');
    void NQ; void SQ;
  }

  // ======================================================================= finalize
  const stats = B.finalize(group);
  const contact = buildContactShadows({ colliders: B.colliders, surfaces: B.surfaces, Q });
  if (contact) { group.add(contact); stats.meshes++; }
  group.updateMatrixWorld(true);
  if (scene) scene.add(group);
  stats.ms = Math.round(performance.now() - t0);
  stats.colliders = B.colliders.length; stats.surfaces = B.surfaces.length;
  void house; void K; void E; void W;
  return { group, colliders: B.colliders, surfaces: B.surfaces, lamps: B.lamps, stats, update() {} };
}
