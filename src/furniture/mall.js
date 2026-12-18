// Shop fittings of the SHOPPING MALL stage + the CLEANING ROBOT (src/layout-mall.js). Contract as createFurniture, plus
//   step(dt, tAbs?)   advances the robot (tAbs = shared clock in co-op: everybody sees it in the same place)
//   robot             { pos: Vector3, radius, level } — main.js checks who it catches (caught = dazed for a few seconds)
// Rule (co-op): colliders + surfaces are identical on every quality tier.
import * as THREE from '../../lib/three/build/three.module.js';
import { FLOOR_Y, roomById } from '../layout.js';
import { mat } from '../look/materials.js';
import { createBuilder } from './builder.js';
import { buildContactShadows } from './contact.js';
import { rbox, box, cyl, sphere, torus } from './shapes.js';
import { initPieces, K, COL, benchWood, shelving, bladePlant } from './pieces.js';

const S = 0, N = Math.PI, E = Math.PI / 2, W = -Math.PI / 2;
const q = () => K.q;

export function createMallFurniture({ scene, Q, house } = {}) {
  const t0 = performance.now();
  const B = createBuilder(Q);
  initPieces(B, 20271225);
  const put = (room, x, z, rot = 0) => { const R = roomById(room); return B.root(room, R.level).at(x, FLOOR_Y[R.level], z, rot); };

  const counter = (f, w, tint, top = 'marble_white') => {
    f.add(rbox(w, 0.9, 0.6, 0.02, { rs: 1 }).translate(0, 0.45, 0), 'plastic', tint);
    f.add(rbox(w + 0.06, 0.04, 0.66, 0.01, { rs: 1 }).translate(0, 0.92, 0), top);
    f.box(-w / 2, 0, -0.3, w / 2, 0.94, 0.3); f.surf('counter', -w / 2 + 0.06, -0.24, w / 2 - 0.06, 0.24, 0.94);
  };
  const table = (f, w = 1.4, d = 0.8, key = 'wood_white_oak') => {
    const h = 0.72;
    f.add(rbox(w, 0.05, d, 0.012, { rs: 1 }).translate(0, h - 0.025, 0), key);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const x = sx * (w / 2 - 0.07), z = sz * (d / 2 - 0.07); f.add(box(0.05, h - 0.05, 0.05).translate(x, (h - 0.05) / 2, z), 'metal_steel'); f.box(x - 0.03, 0, z - 0.03, x + 0.03, h - 0.05, z + 0.03); }
    f.box(-w / 2, h - 0.06, -d / 2, w / 2, h, d / 2, { crawl: true });
    f.surf('table', -w / 2 + 0.06, -d / 2 + 0.06, w / 2 - 0.06, d / 2 - 0.06, h);
  };
  const rack = (f, w = 1.6, tints = [COL.coral, COL.sky, COL.mint, COL.lemon]) => {      // clothes rail
    for (const sx of [-1, 1]) { f.add(cyl(0.02, 0.02, 1.5, 6).translate(sx * w / 2, 0, 0), 'metal_chrome'); f.cyl(sx * w / 2, 0, 0.05, 0, 1.5); }
    f.add(cyl(0.018, 0.018, w, 6).rotateZ(Math.PI / 2).translate(w / 2, 1.5, 0), 'metal_chrome');
    const n = Math.round(w / 0.16);
    for (let i = 0; i < n; i++) f.add(box(0.03, 0.75, 0.42).translate(-w / 2 + 0.12 + i * (w - 0.24) / Math.max(1, n - 1), 1.08, 0), 'fabric_cotton', tints[i % tints.length]);
    f.box(-w / 2, 0.7, -0.22, w / 2, 1.52, 0.22);
  };
  const cabinet = (f, tint, glowTint) => {      // arcade cabinet / kiosk
    f.add(rbox(0.7, 1.7, 0.75, 0.03, { rs: 1 }).translate(0, 0.85, 0), 'plastic_glossy', tint);
    f.add(box(0.56, 0.42, 0.02).rotateX(-0.25).translate(0, 1.25, 0.37), 'screen_on');
    f.add(box(0.6, 0.12, 0.02).translate(0, 1.6, 0.385), 'led_strip', glowTint);
    f.box(-0.35, 0, -0.375, 0.35, 1.7, 0.375);
  };
  const planter = (room, x, z) => bladePlant(put(room, x, z), { h: 1.0, seed: Math.round(x * 7 + z * 13 + 99), potR: 0.26, potH: 0.5, potTint: 0xe8e0d2 });

  // ---------------------------------------------------------------- shops: back-wall shelves + a theme
  const shopKit = {
    toys:    (id, s, x) => { table(put(id, x + s * 1.2, -5.6, E), 1.6, 0.9); table(put(id, x + s * 1.2, -2.4, E), 1.6, 0.9); },
    bakery:  (id, s, x) => { counter(put(id, x + s * 1.3, 3.0, s > 0 ? W : E), 3.0, 0xf2d9b8); table(put(id, x + s * 1.6, 6.3), 0.9, 0.9); },
    market:  (id, s, x) => { for (const z of [-6.0, -3.6]) shelving(put(id, x + s * 1.7, z, S), { w: 2.0, h: 1.5, d: 0.4, cols: 3, rows: 4, key: 'wood_white_oak', fill: 0.9 }); counter(put(id, x + s * 2.0, -1.0, N), 1.6, 0xc9e0c9); },
    fashion: (id, s, x) => { rack(put(id, x + s * 1.4, 2.2, E)); rack(put(id, x + s * 1.4, 4.4, E)); rack(put(id, x + s * 2.6, 6.4, S), 1.4); },
    books:   (id, s, x) => { for (const z of [-6.2, -4.0]) { shelving(put(id, x + s * 1.8, z - 0.16, N), { w: 2.2, h: 1.5, d: 0.3, cols: 3, rows: 4, key: 'wood_oak', books: true, back: false }); shelving(put(id, x + s * 1.8, z + 0.16, S), { w: 2.2, h: 1.5, d: 0.3, cols: 3, rows: 4, key: 'wood_oak', books: true }); } table(put(id, x + s * 1.6, -1.5), 1.4, 0.8, 'wood_oak'); },
    gadgets: (id, s, x) => { table(put(id, x + s * 1.3, 2.4, E), 2.0, 0.8); table(put(id, x + s * 1.3, 5.4, E), 2.0, 0.8); },
    shoes:   (id, s, x) => { for (const z of [-6.0, -3.4]) benchWood(put(id, x + s * 1.5, z, E), { w: 1.6, d: 0.4 }); counter(put(id, x + s * 2.2, -0.9, N), 1.4, 0xd9c7b0); },
    arcade:  (id, s, x) => { [1.6, 3.2, 4.8, 6.4].forEach((z, i) => cabinet(put(id, x + s * 1.0, z, s > 0 ? W : E), [0x6a3fc4, 0xd9413a, 0x2f8fd0, 0xf2a03a][i], [0xff5ad1, 0xffd23a, 0x4ae0ff, 0x7aff8a][i])); },
    food:    (id, s, x) => { counter(put(id, x + s * 0.4, -6.9, S), 2.6, 0xf2c79c); table(put(id, x + s * 2.6, -4.6), 1.2, 0.8); table(put(id, x + s * 1.2, -2.2), 1.2, 0.8); },
    gifts:   (id, s, x) => { table(put(id, x + s * 1.4, 2.6, E), 1.6, 0.9, 'wood_oak'); table(put(id, x + s * 1.4, 5.6, E), 1.6, 0.9, 'wood_oak'); },
    cinema:  (id, s, x) => { counter(put(id, x + s * 2.0, -6.9, S), 2.4, 0x8a2f3a); cabinet(put(id, x + s * 0.9, -3.2, s > 0 ? W : E), 0xd9413a, 0xffd23a); benchWood(put(id, x + s * 2.6, -1.0, N), { w: 1.8, d: 0.4 }); },
    cafe:    (id, s, x) => { counter(put(id, x + s * 1.4, 7.0, N), 2.6, 0xc9a27a); for (const z of [2.0, 4.4]) table(put(id, x + s * 1.6, z), 0.9, 0.9, 'wood_walnut'); },
  };
  for (const id of Object.keys(shopKit)) {
    const R = roomById(id), s = R.x0 < 0 ? -1 : 1, back = s < 0 ? R.x0 + 0.18 : R.x1 - 0.18, zc = (R.z0 + R.z1) / 2;
    shelving(put(id, back, zc, s < 0 ? E : W), { w: 6.4, h: 2.1, d: 0.34, cols: 6, rows: 5, key: 'wood_white_oak', fill: 0.85, books: id === 'books' });
    shopKit[id](id, s, s < 0 ? R.x0 + 4 : R.x1 - 4);      // x = the shop-front side; kit offsets go toward the back wall
  }
  // ---------------------------------------------------------------- what makes each shop ITS shop (props; colliders on every tier)
  {
    const RED = 0xd9413a, YEL = 0xf2c744, BLU = 0x3f8ed0, GRN = 0x58b368, PNK = 0xff7ad1, CRM = 0xf4efe2, DRK = 0x2a2d33;
    const mannequin = (id, x, z, tint) => { const f = put(id, x, z);
      f.add(cyl(0.2, 0.22, 0.05, 12), 'metal_chrome'); f.add(cyl(0.02, 0.02, 0.85, 6).translate(0, 0.05, 0), 'metal_chrome');
      f.add(cyl(0.13, 0.2, 0.55, 10).translate(0, 0.8, 0), 'fabric_cotton', tint); f.add(cyl(0.17, 0.12, 0.4, 10).translate(0, 1.3, 0), 'fabric_cotton', tint);
      f.add(sphere(0.1, 10, 8).scale(1, 1.2, 1).translate(0, 1.84, 0), 'plastic', CRM); f.add(cyl(0.04, 0.04, 0.1, 6).translate(0, 1.68, 0), 'plastic', CRM);
      f.cyl(0, 0, 0.22, 0, 1.95); };
    const crate = (id, x, z, tint) => { const f = put(id, x, z);
      f.add(rbox(0.7, 0.34, 0.5, 0.02, { rs: 1 }).translate(0, 0.17, 0), 'wood_oak');
      for (let i = 0; i < 6; i++) f.add(sphere(0.09, 8, 6).translate(-0.22 + (i % 3) * 0.22, 0.38, i < 3 ? -0.1 : 0.1), 'plastic', tint);
      f.box(-0.35, 0, -0.25, 0.35, 0.36, 0.25); };
    const giftTower = (id, x, z) => { const f = put(id, x, z); let y = 0;
      [[0.7, RED], [0.52, GRN], [0.36, YEL]].forEach(([sz, c], i) => { f.add(rbox(sz, sz * 0.8, sz, 0.02, { rs: 1 }).rotateY(i * 0.4).translate(0, y + sz * 0.4, 0), 'plastic', c); f.add(box(0.07, sz * 0.8 + 0.01, sz + 0.01).rotateY(i * 0.4).translate(0, y + sz * 0.4, 0), 'plastic', CRM); f.add(box(sz + 0.01, sz * 0.8 + 0.01, 0.07).rotateY(i * 0.4).translate(0, y + sz * 0.4, 0), 'plastic', CRM); y += sz * 0.8; });
      for (const sd of [-1, 1]) f.add(sphere(0.08, 7, 5).scale(1, 0.6, 0.5).translate(sd * 0.07, y + 0.04, 0), 'plastic', CRM);
      f.box(-0.35, 0, -0.35, 0.35, y, 0.35); };
    const blocks = (id, x, z) => { const f = put(id, x, z);
      [[0, 0, 0, RED], [0.52, 0, 0.05, BLU], [0.26, 0.5, 0.02, YEL], [-0.5, 0, -0.1, GRN]].forEach(([bx, by, bz, c]) => f.add(rbox(0.5, 0.5, 0.5, 0.04, { rs: 1 }).translate(bx, by + 0.25, bz), 'plastic_glossy', c));
      f.box(-0.75, 0, -0.35, 0.77, 0.5, 0.3); f.box(0.0, 0.5, -0.25, 0.52, 1.0, 0.27); };
    const teddy = (id, x, z, rot) => { const f = put(id, x, z, rot), B0 = 0xb9814e;
      f.add(sphere(0.34, 12, 10).scale(1, 1.1, 0.95).translate(0, 0.36, 0), 'fabric_cotton', B0); f.add(sphere(0.24, 12, 10).translate(0, 0.9, 0), 'fabric_cotton', B0);
      for (const sx of [-1, 1]) { f.add(sphere(0.09, 8, 6).translate(sx * 0.18, 1.1, 0), 'fabric_cotton', B0); f.add(sphere(0.12, 8, 6).scale(1, 1.5, 1).translate(sx * 0.36, 0.5, 0.05), 'fabric_cotton', B0); f.add(sphere(0.14, 8, 6).scale(1, 0.8, 1.5).translate(sx * 0.2, 0.1, 0.3), 'fabric_cotton', B0); f.add(sphere(0.025, 6, 5).translate(sx * 0.08, 0.95, 0.22), 'plastic', DRK); }
      f.add(sphere(0.09, 8, 6).scale(1, 0.8, 0.8).translate(0, 0.86, 0.2), 'plastic', CRM); f.add(sphere(0.03, 6, 5).translate(0, 0.89, 0.27), 'plastic', DRK);
      f.add(torus(0.2, 0.04, 5, 12).rotateX(Math.PI / 2).translate(0, 0.7, 0), 'fabric_cotton', RED);
      f.cyl(0, 0, 0.38, 0, 1.15); };
    /** panels on the wall between the two shops (z ~ 0): posters / screens / a menu board. side = +1 south face, -1 north face */
    const wallPanels = (id, side, x0, n, w, h, key, tints) => { const f = put(id, 0, 0);
      for (let i = 0; i < n; i++) { const x = x0 + i * (w + 0.25); f.add(box(w + 0.08, h + 0.08, 0.03).translate(x, 1.65, side * 0.085), 'metal_black'); f.add(box(w, h, 0.012).translate(x, 1.65, side * 0.105), key, tints ? tints[i % tints.length] : undefined); } };
    const claw = (id, x, z, rot) => { const f = put(id, x, z, rot);
      f.add(rbox(0.9, 0.8, 0.9, 0.03, { rs: 1 }).translate(0, 0.4, 0), 'plastic_glossy', PNK); f.add(box(0.84, 0.9, 0.84).translate(0, 1.25, 0), 'glass_clear'); f.add(rbox(0.94, 0.16, 0.94, 0.03, { rs: 1 }).translate(0, 1.78, 0), 'plastic_glossy', PNK);
      for (let i = 0; i < 7; i++) f.add(sphere(0.11, 8, 6).translate(-0.26 + (i % 3) * 0.26, 0.9, -0.2 + Math.floor(i / 3) * 0.2), 'fabric_cotton', [RED, YEL, BLU, GRN][i % 4]);
      f.add(cyl(0.012, 0.012, 0.45, 5).translate(0.1, 1.25, 0), 'metal_chrome'); f.add(box(0.84, 0.1, 0.02).translate(0, 1.78, 0.48), 'led_strip', 0xffd23a);
      f.box(-0.47, 0, -0.47, 0.47, 1.86, 0.47); };
    const stool = (id, x, z, tint) => { const f = put(id, x, z); f.add(cyl(0.03, 0.03, 0.48, 6), 'metal_chrome'); f.add(cyl(0.16, 0.16, 0.02, 10), 'metal_chrome'); f.add(cyl(0.17, 0.17, 0.06, 12).translate(0, 0.48, 0), 'fabric_cotton', tint); f.cyl(0, 0, 0.17, 0, 0.54); };
    const pendant = (id, x, z, tint) => { const f = put(id, x, z); f.add(cyl(0.006, 0.006, 0.9, 4).translate(0, 2.2, 0), 'metal_black'); f.add(new THREE.ConeGeometry(0.2, 0.22, 12, 1, true).translate(0, 2.1, 0), 'plastic_glossy', tint, { side: THREE.DoubleSide }); f.add(sphere(0.06, 8, 6).translate(0, 2.02, 0), 'bulb_warm'); };
    const board = (id, x, z, rot) => { const f = put(id, x, z, rot);      // an A-frame chalkboard
      for (const sd of [-1, 1]) f.add(box(0.6, 0.95, 0.03).rotateX(sd * 0.22).translate(0, 0.46, sd * 0.1), 'wood_oak');
      f.add(box(0.5, 0.62, 0.012).rotateX(0.22).translate(0, 0.52, 0.125), 'plastic', DRK); for (let i = 0; i < 3; i++) f.add(box(0.3 - i * 0.06, 0.03, 0.006).rotateX(0.22).translate(0, 0.66 - i * 0.13, 0.135 + i * 0.03), 'plastic', CRM);
      f.box(-0.3, 0, -0.22, 0.3, 0.95, 0.22); };

    blocks('toys', -10.7, -7.2); teddy('toys', -8.9, -0.8, E); teddy('toys', -11.2, -0.7, 0.6);
    board('bakery', -8.6, 0.9, E); wallPanels('bakery', 1, -11.3, 3, 0.7, 0.9, 'plastic', [0x3a2f2a]); crate('bakery', -11.2, 7.4, 0xe0a84a); pendant('bakery', -9.3, 3.0, YEL);
    crate('market', 8.8, -7.4, RED); crate('market', 9.7, -7.4, 0xf08a3c); crate('market', 10.6, -7.4, GRN); crate('market', 8.8, -0.7, YEL);
    mannequin('fashion', 8.7, 0.8, RED); mannequin('fashion', 8.7, 7.2, BLU); mannequin('fashion', 11.2, 0.8, PNK);
    wallPanels('gadgets', 1, -11.2, 2, 1.3, 0.8, 'screen_on'); stool('gadgets', -9.0, 3.6, BLU); stool('gadgets', -9.0, 6.6, BLU);
    mannequin('shoes', 8.7, -7.3, GRN); wallPanels('shoes', -1, 9.0, 3, 0.7, 0.9, 'plastic', [0xd9c7b0, 0xc9a27a, 0xe6d5e6]);
    claw('arcade', 8.9, 7.3, N); wallPanels('arcade', 1, 9.0, 3, 0.7, 0.5, 'plastic_glossy', [0xff5ad1, 0x4ae0ff, 0xffd23a]);
    for (const [x, z] of [[-10.6, -5.3], [-10.6, -3.9], [-9.2, -2.9], [-9.2, -1.5]]) stool('food', x, z, RED); wallPanels('food', -1, -11.3, 3, 0.8, 0.5, 'screen_on'); pendant('food', -10.6, -4.6, RED); pendant('food', -9.2, -2.2, RED);
    giftTower('gifts', -8.8, 0.9); giftTower('gifts', -8.8, 7.2); giftTower('gifts', -11.2, 0.9);
    wallPanels('cinema', -1, 9.0, 3, 0.8, 1.15, 'plastic_glossy', [0xe07a2c, 0x3f8ed0, 0xd9413a]); crate('cinema', 8.8, -7.4, 0xfff0c0);
    for (const [x, z] of [[9.3, 2.0], [11.5, 2.0], [9.3, 4.4], [11.5, 4.4]]) stool('cafe', x, z, 0x7a5236); pendant('cafe', 10.4, 2.0, 0x7a5236); pendant('cafe', 10.4, 4.4, 0x7a5236); board('cafe', 8.6, 0.9, W);
  }
  // ---------------------------------------------------------------- concourse: benches, planters, kiosks, food-court tables
  for (const [id, y] of [['g0', 0], ['g1', 1], ['g2', 2]]) {
    for (const sx of [-1, 1]) { benchWood(put(id, sx * 7.0, -6.9, sx < 0 ? S : S), { w: 1.6, d: 0.4 }); planter(id, sx * 7.6, 7.5); planter(id, sx * 5.2, -7.5); }
    void y;
  }
  cabinet(put('g0', -6.6, 6.9, N), 0x2f6fb5, 0xcfe6ff); cabinet(put('g0', 6.6, 6.9, N), 0xc9413a, 0xffe0c0);      // vending machines by the entrance
  // (tables keep to the corners + walls: the robots' loops run along the middle of the walkways)
  table(put('g1', 7.2, 7.3), 1.2, 0.8); table(put('g1', -7.2, 7.3), 1.2, 0.8);
  for (const [x, z] of [[-7.2, -6.0], [7.2, -6.0], [-7.2, 7.3], [7.2, 7.3], [0, 7.4], [0, -7.4]]) table(put('g2', x, z), 1.2, 0.8, 'wood_walnut');

  // ---------------------------------------------------------------- THE CLEANING ROBOTS: one per floor
  // Each one patrols a closed loop on a shared clock (co-op: everybody sees it in the same place): it drives for MOVE
  // seconds, then RESTS for REST seconds (beacon off, harmless) — the moment to slip past it.
  const RM = (color, extra) => mat('frame_black', { color, roughness: 0.4, ...(extra || {}) });
  const UPPER = [[-6.9, -4.5], [-5.0, -6.15], [5.0, -6.15], [6.9, -4.5], [6.9, 4.5], [5.0, 6.15], [-5.0, 6.15], [-6.9, 4.5]];
  const GROUND = [[0, 6.2], [-3.0, 5.6], [-6.9, 5.2], [-6.9, 0], [-6.9, -5.2], [-3.0, -6.2], [0, -5.9], [3.0, -6.2], [6.9, -5.2], [6.9, 0], [6.9, 5.2], [3.0, 5.6]];
  const robots = [
    { level: 0, path: GROUND, speed: 2.5, move: 11, rest: 4, offset: 0, dir: 1, tint: 0x3a8fd6 },
    { level: 1, path: UPPER, speed: 2.3, move: 9, rest: 4.5, offset: 5, dir: -1, tint: 0x58b368 },
    { level: 2, path: UPPER, speed: 2.7, move: 8, rest: 5, offset: 9, dir: 1, tint: 0xd9534a },
  ].map((cfg) => {
    const rb = { ...cfg, pos: new THREE.Vector3(0, FLOOR_Y[cfg.level], 0), radius: 0.62, heading: 0, resting: false };
    const g = new THREE.Group(); g.name = 'robot';
    g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.62, 0.26, 28).translate(0, 0.17, 0), RM(0xf2f4f6)));
    g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.52, 0.1, 28).translate(0, 0.35, 0), RM(cfg.tint)));
    g.add(new THREE.Mesh(new THREE.TorusGeometry(0.6, 0.05, 6, 28).rotateX(Math.PI / 2).translate(0, 0.1, 0), RM(0x2b2d33)));
    rb.beacon = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8).translate(0, 0.46, 0), RM(0xff5a3a, { emissive: 0xff3a1e, emissiveIntensity: 2.5 }));
    rb.eyes = [-1, 1].map((sx) => new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8).translate(sx * 0.18, 0.3, 0.5), RM(0x111318, { emissive: 0x7ae0ff, emissiveIntensity: 1.8 })));
    rb.brushes = [-1, 1].map((sx) => { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.03, 6), RM(0xf2c744)); b.position.set(sx * 0.42, 0.03, 0.46); b.userData.spin = sx; return b; });
    g.add(rb.beacon, ...rb.eyes, ...rb.brushes);
    rb.g = g;
    rb.segLen = cfg.path.map((p, i) => { const n = cfg.path[(i + 1) % cfg.path.length]; return Math.hypot(n[0] - p[0], n[1] - p[1]); });
    rb.total = rb.segLen.reduce((a, b) => a + b, 0);
    return rb;
  });
  let tLocal = 0;
  const step = (dt, tAbs) => {
    tLocal += dt;
    const t0 = Number.isFinite(tAbs) ? tAbs : tLocal;
    for (const rb of robots) {
      const t = t0 + rb.offset, cyc = rb.move + rb.rest, k = Math.floor(t / cyc), ph = t - k * cyc;
      rb.resting = ph >= rb.move;
      const driven = (k * rb.move + Math.min(rb.move, ph)) * rb.speed * rb.dir;      // metres driven so far (frozen while resting)
      let d = ((driven % rb.total) + rb.total) % rb.total, i = 0;
      while (d > rb.segLen[i]) { d -= rb.segLen[i]; i = (i + 1) % rb.path.length; }
      const a = rb.path[i], b = rb.path[(i + 1) % rb.path.length], f = d / rb.segLen[i];
      rb.pos.set(a[0] + (b[0] - a[0]) * f, FLOOR_Y[rb.level], a[1] + (b[1] - a[1]) * f);
      rb.heading = Math.atan2((b[0] - a[0]) * rb.dir, (b[1] - a[1]) * rb.dir);
      rb.g.position.copy(rb.pos); rb.g.rotation.y = rb.heading;
      rb.beacon.material.emissiveIntensity = rb.resting ? 0.05 : 1.2 + 1.6 * (0.5 + 0.5 * Math.sin(t * 9));
      for (const e of rb.eyes) e.material.emissiveIntensity = rb.resting ? 0.15 : 1.8;
      if (!rb.resting) for (const br of rb.brushes) br.rotation.y = t * 9 * br.userData.spin;
    }
  };

  const group = new THREE.Group(); group.name = 'furniture';
  const stats = B.finalize(group);
  const contact = buildContactShadows({ colliders: B.colliders, surfaces: B.surfaces, Q });
  if (contact) { group.add(contact); stats.meshes++; }
  for (const rb of robots) group.add(rb.g);
  group.updateMatrixWorld(true);
  if (scene) scene.add(group);
  step(0);
  stats.ms = Math.round(performance.now() - t0);
  stats.colliders = B.colliders.length; stats.surfaces = B.surfaces.length;
  void house; void q; void sphere; void W;
  return { group, colliders: B.colliders, surfaces: B.surfaces, lamps: B.lamps, stats, step, robots, update() {} };
}
