// Furniture + decor of the SCHOOL stage (src/layout-school.js). Same contract as createFurniture (furniture.js forwards here):
// createSchoolFurniture({ scene, Q, house }) -> { group, colliders, surfaces, lamps, stats, update }
//
// Rule (co-op): colliders + surfaces must be IDENTICAL on every quality tier — the mess generator places items on them and
// every client must build the same item set. So only decor (no f.box / f.cyl / f.surf / proto cols) may depend on `q`.
// Rooms keep the villa's slot ids (living = gym, kitchen = cafeteria, den / kids = classrooms, …): see layout-school.js.
import * as THREE from '../../lib/three/build/three.module.js';
import { FLOOR_Y, WALL_T, FOOT, roomById } from '../layout.js';
import { createBuilder } from './builder.js';
import { buildContactShadows } from './contact.js';
import { rbox, box, cyl, sphere, torus, tube, lathe, ART_PALETTES } from './shapes.js';
import { initPieces, K, COL, benchWood, shelving, art, rug, figTree, bladePlant, mirrorRect, bookStack, smallPlant } from './pieces.js';
import { baseRun, tallUnit, bed, desk, deskChair, vanity, toilet } from './pieces2.js';

const S = 0, N = Math.PI, E = Math.PI / 2, W = -Math.PI / 2;   // facing directions (local +Z -> world)
const EXT = WALL_T.exterior / 2, INT = WALL_T.interior / 2;
const PASTEL = [COL.mint, COL.sky, COL.lemon, COL.coral, COL.lilac, COL.blush];
const q = () => K.q;

function face(room, side) {      // wall inner-face coordinate for a room side ('n','s','w','e')
  const R = roomById(room);
  const near = (a, b) => Math.abs(a - b) < 1e-6;
  if (side === 'n') return R.z0 + (near(R.z0, FOOT.z0) ? EXT : INT);
  if (side === 's') return R.z1 - (near(R.z1, FOOT.z1) ? EXT : INT);
  if (side === 'w') return R.x0 + (near(R.x0, FOOT.x0) ? EXT : INT);
  return R.x1 - (near(R.x1, FOOT.x1) ? EXT : INT);
}

// ------------------------------------------------------------------ instanced prototypes (student desk / chair / stool)
/** school desk: pupil sits at +Z, 0.62 wide, 0.44 deep, top at 0.72 */
function studentDeskGeom(f) {
  f.add(box(0.62, 0.028, 0.44).translate(0, 0.706, 0), 'wood_oak');
  f.add(box(0.54, 0.012, 0.36).translate(0, 0.58, -0.02), 'metal_steel');                    // book tray
  f.add(box(0.54, 0.11, 0.012).translate(0, 0.635, -0.2), 'metal_steel');
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) f.add(box(0.024, 0.69, 0.024).translate(sx * 0.285, 0.345, sz * 0.19), 'metal_steel');
    f.add(box(0.024, 0.024, 0.42).translate(sx * 0.285, 0.012, 0), 'metal_steel');
    f.add(box(0.012, 0.11, 0.36).translate(sx * 0.27, 0.635, -0.02), 'metal_steel');
  }
}
const DESK_COLS = [[-0.31, 0.57, -0.22, 0.31, 0.72, 0.22, { crawl: true }], [-0.31, 0, -0.21, -0.26, 0.57, 0.21], [0.26, 0, -0.21, 0.31, 0.57, 0.21]];
const DESK_SURFS = [['desk', -0.27, -0.18, 0.27, 0.18, 0.72]];
/** school chair: sitter faces +Z, seat at 0.43 */
function studentChairGeom(f) {
  f.add(box(0.38, 0.026, 0.38).translate(0, 0.417, 0), 'wood_oak');
  f.add(box(0.36, 0.2, 0.022).translate(0, 0.69, -0.175), 'wood_oak');
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const h = sz < 0 ? 0.79 : 0.405; f.add(box(0.022, h, 0.022).translate(sx * 0.17, h / 2, sz * 0.17), 'metal_steel'); }
}
const CHAIR_COLS = [[-0.19, 0.37, -0.19, 0.19, 0.44, 0.19, { crawl: true }], [-0.19, 0.44, -0.2, 0.19, 0.8, -0.15],
  [-0.19, 0, -0.19, -0.14, 0.37, 0.19], [0.14, 0, -0.19, 0.19, 0.37, 0.19]];
function labStoolGeom(f) {
  f.add(cyl(0.16, 0.16, 0.035, 14).translate(0, 0.5, 0), 'wood_oak');
  for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + i * Math.PI / 2; f.add(box(0.022, 0.5, 0.022).translate(Math.cos(a) * 0.13, 0.25, Math.sin(a) * 0.13), 'metal_black'); }
  f.add(torus(0.13, 0.008, 4, 14).rotateX(Math.PI / 2).translate(0, 0.2, 0), 'metal_black');
}
const STOOL_COLS = [[-0.15, 0.46, -0.15, 0.15, 0.54, 0.15, { crawl: true }], [-0.15, 0, -0.15, -0.09, 0.46, 0.15], [0.09, 0, -0.15, 0.15, 0.46, 0.15]];

// ------------------------------------------------------------------ pieces (local frame: floor origin, front +Z, back at -Z)
/** wall blackboard: back on the wall at local z = 0, bottom edge at local y = 0 */
function blackboard(f, w = 3.6, h = 1.2) {
  f.add(box(w, h, 0.02).translate(0, h / 2, 0.012), 'plastic', 0x24463a);
  for (const sy of [0, 1]) f.add(box(w + 0.08, 0.04, 0.035).translate(0, sy * h + (sy ? 0.02 : -0.02), 0.018), 'metal_steel');
  for (const sx of [-1, 1]) f.add(box(0.04, h + 0.08, 0.035).translate(sx * (w / 2 + 0.02), h / 2, 0.018), 'metal_steel');
  f.add(box(w, 0.02, 0.09).translate(0, -0.05, 0.045), 'metal_steel');                         // chalk tray
  if (q() > 0.25) {
    const r = K.r;
    for (let i = 0; i < 5; i++) f.add(box(r.range(0.5, 1.3), 0.012, 0.002).translate(r.range(-w / 2 + 0.9, w / 2 - 0.9), h - 0.22 - i * 0.17, 0.023), 'plastic', 0xe9eee6);
    f.add(box(0.07, 0.03, 0.12).translate(-w / 2 + 0.3, -0.025, 0.05), 'fabric_wool', 0x3a3a3c);                   // eraser
    for (let i = 0; i < 3; i++) f.add(box(0.07, 0.012, 0.012).translate(w / 2 - 0.3 - i * 0.12, -0.034, 0.05), 'plastic', [0xffffff, 0xf2d16b, 0xee8c6e][i]);
  }
}
function wallClock(f, r = 0.16) {      // back on the wall at local z = 0, centre at local origin
  f.add(cyl(r, r, 0.03, 24).rotateX(Math.PI / 2).translate(0, 0, 0.015), 'plastic', 0xf6f4ef);
  f.add(torus(r, 0.012, 4, 24).translate(0, 0, 0.03), 'metal_black');
  f.add(box(0.012, r * 0.62, 0.004).translate(0, r * 0.3, 0.034), 'metal_black');
  f.add(box(r * 0.5, 0.012, 0.004).translate(r * 0.24, 0, 0.034), 'metal_black');
}
/** cork notice board with paper notes: back on the wall at local z = 0, centre at local origin */
function noticeBoard(f, w = 1.6, h = 1.0, seed = 3) {
  f.add(box(w, h, 0.018).translate(0, 0, 0.009), 'cardboard', 0xb58a56);
  for (const sy of [-1, 1]) f.add(box(w + 0.05, 0.025, 0.028).translate(0, sy * (h / 2 + 0.0125), 0.014), 'wood_oak');
  for (const sx of [-1, 1]) f.add(box(0.025, h, 0.028).translate(sx * (w / 2 + 0.0125), 0, 0.014), 'wood_oak');
  if (q() < 0.25) return;
  let a = seed * 9301 + 49297;
  const rnd = () => { a = (a * 9301 + 49297) % 233280; return a / 233280; };
  const n = Math.round(w * h * 9);
  for (let i = 0; i < n; i++) {
    const pw = 0.13 + rnd() * 0.12, ph = 0.16 + rnd() * 0.12;
    f.add(box(pw, ph, 0.002).rotateZ((rnd() - 0.5) * 0.2).translate((rnd() - 0.5) * (w - pw - 0.06), (rnd() - 0.5) * (h - ph - 0.06), 0.02 + i * 0.0004), 'paper',
      [0xf6f4ef, 0xf6f4ef, COL.lemon, COL.mint, COL.sky, COL.blush, COL.lilac][Math.floor(rnd() * 7)]);
  }
}
/** row of steel lockers along X, doors at +Z */
function lockers(f, o = {}) {
  const w = o.w ?? 2.4, h = o.h ?? 1.8, d = o.d ?? 0.42, rows = o.rows ?? 2, tints = o.tints ?? PASTEL;
  const n = Math.max(1, Math.round(w / 0.4)), dw = w / n, rh = (h - 0.1) / rows;
  f.add(box(w - 0.02, 0.1, d - 0.06).translate(0, 0.05, -0.03), 'metal_black');
  f.add(box(w, h - 0.1, d - 0.03).translate(0, 0.1 + (h - 0.1) / 2, -0.015), 'metal_steel');
  for (let i = 0; i < n; i++) for (let j = 0; j < rows; j++) {
    const cx = -w / 2 + dw * (i + 0.5), cy = 0.1 + rh * (j + 0.5);
    f.add(rbox(dw - 0.012, rh - 0.012, 0.02, 0.004, { rs: 1 }).translate(cx, cy, d / 2 - 0.01), 'plastic', tints[(i * 3 + j * 5 + (o.seed ?? 0)) % tints.length]);
    f.add(box(0.016, 0.07, 0.02).translate(cx + dw / 2 - 0.05, cy, d / 2 + 0.008), 'metal_steel');
    if (q() > 0.55) for (let k = 0; k < 3; k++) f.add(box(dw * 0.5, 0.008, 0.004).translate(cx, cy + rh / 2 - 0.07 - k * 0.03, d / 2 + 0.001), 'metal_black');
  }
  f.box(-w / 2, 0, -d / 2, w / 2, h, d / 2);
}
/** open shoe rack (신발장): cubbies with indoor shoes, top at h */
function shoeRack(f, o = {}) {
  const w = o.w ?? 2.2, h = o.h ?? 1.1, d = o.d ?? 0.34, rows = 4, key = 'wood_white_oak';
  const n = Math.max(2, Math.round(w / 0.3)), cw = w / n, rh = (h - 0.06) / rows;
  f.add(box(w, 0.03, d).translate(0, h - 0.015, 0), key);
  f.add(box(w, 0.06, d - 0.02).translate(0, 0.03, 0), key);
  f.add(box(w - 0.02, h - 0.06, 0.012).translate(0, h / 2, -d / 2 + 0.006), key);
  for (let i = 0; i <= n; i++) f.add(box(0.016, h - 0.06, d - 0.012).translate(-w / 2 + i * cw + (i === 0 ? 0.008 : i === n ? -0.008 : 0), h / 2, 0.006), key);
  for (let j = 1; j < rows; j++) f.add(box(w - 0.02, 0.014, d - 0.012).translate(0, 0.06 + j * rh, 0.006), key);
  if (q() > 0.3) {
    const r = K.r;
    for (let i = 0; i < n; i++) for (let j = 0; j < rows; j++) {
      if (r() < 0.35) continue;
      const cx = -w / 2 + cw * (i + 0.5), y = 0.06 + j * rh + 0.007, tint = r.pick([0xf6f4ef, 0xf6f4ef, COL.sky, COL.coral, COL.mint, 0x3a3a3c]);
      for (const sx of [-1, 1]) f.add(rbox(0.085, 0.07, 0.22, 0.03, { rs: 1 }).translate(cx + sx * 0.055, y + 0.035, 0.03), 'fabric_cotton', tint);
    }
  }
  f.box(-w / 2, 0, -d / 2, w / 2, h, d / 2);
  f.surf('shelf', -w / 2 + 0.04, -d / 2 + 0.04, w / 2 - 0.04, d / 2 - 0.04, h);
}
/** glass-front trophy case */
function trophyCase(f, o = {}) {
  const w = o.w ?? 2.0, h = 1.9, d = 0.4, key = 'wood_walnut';
  f.add(box(w, 0.5, d).translate(0, 0.25, 0), key);
  f.add(box(w, 0.05, d).translate(0, h - 0.025, 0), key);
  f.add(box(w - 0.02, h - 0.55, 0.014).translate(0, 0.5 + (h - 0.55) / 2, -d / 2 + 0.007), key);
  for (const sx of [-1, 1]) f.add(box(0.03, h - 0.55, d).translate(sx * (w / 2 - 0.015), 0.5 + (h - 0.55) / 2, 0), key);
  for (const y of [0.98, 1.42]) f.add(box(w - 0.06, 0.012, d - 0.05).translate(0, y, 0), 'glass_clear');
  f.add(box(w - 0.06, h - 0.56, 0.008).translate(0, 0.5 + (h - 0.55) / 2, d / 2 - 0.008), 'glass_clear');
  if (q() > 0.25) {
    const cup = (x, y, s) => {
      f.add(lathe([[0, 0], [0.05 * s, 0], [0.05 * s, 0.02 * s], [0.012 * s, 0.04 * s], [0.012 * s, 0.1 * s], [0.06 * s, 0.14 * s], [0.075 * s, 0.26 * s], [0.07 * s, 0.26 * s], [0, 0.15 * s]], 12).translate(x, y, 0), 'metal_brass');
    };
    let i = 0;
    for (const y of [0.5, 0.986, 1.426]) for (let x = -w / 2 + 0.25; x < w / 2 - 0.15; x += 0.34) { cup(x, y, 0.8 + ((i * 7) % 5) * 0.12); i++; }
  }
  f.box(-w / 2, 0, -d / 2, w / 2, h, d / 2);
}
/** cafeteria table with attached benches (long axis X) */
function lunchTable(f, o = {}) {
  const w = o.w ?? 2.6, d = 0.7, h = 0.74, bz = 0.55, bw = 0.28, bh = 0.44;
  f.add(rbox(w, 0.04, d, 0.012, { rs: 1 }).translate(0, h - 0.02, 0), 'wood_white_oak');
  for (const sz of [-1, 1]) f.add(rbox(w, 0.035, bw, 0.01, { rs: 1 }).translate(0, bh - 0.0175, sz * bz), 'plastic', o.tint ?? COL.sky);
  for (const sx of [-1, 1]) {
    const x = sx * (w / 2 - 0.25);
    f.add(box(0.04, h - 0.04, 0.04).translate(x, (h - 0.04) / 2, 0), 'metal_steel');
    f.add(box(0.04, 0.04, 2 * bz + 0.1).translate(x, bh - 0.055, 0), 'metal_steel');
    f.add(box(0.04, 0.03, 2 * bz + 0.2).translate(x, 0.015, 0), 'metal_steel');
    for (const sz of [-1, 1]) f.add(box(0.04, bh - 0.05, 0.04).translate(x, (bh - 0.05) / 2, sz * bz), 'metal_steel');
    f.box(x - 0.03, 0, -bz - 0.1, x + 0.03, bh - 0.035, bz + 0.1);
    f.box(x - 0.03, bh - 0.035, -0.03, x + 0.03, h - 0.04, 0.03);
  }
  f.box(-w / 2, h - 0.05, -d / 2, w / 2, h, d / 2, { crawl: true });
  for (const sz of [-1, 1]) f.box(-w / 2, bh - 0.04, sz * bz - bw / 2, w / 2, bh, sz * bz + bw / 2, { crawl: true });
  f.surf('table', -w / 2 + 0.06, -d / 2 + 0.05, w / 2 - 0.06, d / 2 - 0.05, h);
}
/** science-lab island bench with a sink (long axis X) */
function labBench(f, o = {}) {
  const w = o.w ?? 1.8, d = 0.8, h = 0.86;
  f.add(box(w - 0.1, h - 0.04, d - 0.12).translate(0, (h - 0.04) / 2, 0), 'wood_white_oak');
  f.add(box(w - 0.12, 0.08, d - 0.14).translate(0, 0.04, 0), 'metal_black');
  f.add(rbox(w, 0.04, d, 0.008, { rs: 1 }).translate(0, h - 0.02, 0), 'marble_black');
  const n = Math.round(w / 0.45);
  for (let i = 0; i < n; i++) for (const sz of [-1, 1]) {
    const cx = -w / 2 + 0.05 + (w - 0.1) / n * (i + 0.5);
    f.add(box((w - 0.1) / n - 0.012, h - 0.18, 0.012).translate(cx, 0.1 + (h - 0.18) / 2, sz * (d / 2 - 0.054)), 'wood_white_oak');
    f.add(box(0.09, 0.012, 0.016).translate(cx, h - 0.16, sz * (d / 2 - 0.044)), 'metal_steel');
  }
  // sink + gooseneck tap at one end
  const sx = w / 2 - 0.32;
  f.add(box(0.34, 0.006, 0.3).translate(sx, h + 0.001, 0), 'metal_steel');
  f.add(tube([[sx + 0.1, h, -0.2], [sx + 0.1, h + 0.3, -0.2], [sx + 0.1, h + 0.34, -0.1], [sx + 0.1, h + 0.26, -0.04]], 0.012, 12, 6), 'metal_chrome');
  if (q() > 0.3) {
    const flask = (x, z, s, tint) => f.add(lathe([[0, 0], [0.05 * s, 0], [0.055 * s, 0.02 * s], [0.018 * s, 0.11 * s], [0.018 * s, 0.17 * s], [0.022 * s, 0.175 * s]], 12).translate(x, h, z), 'plastic_glossy', tint);
    flask(-w / 2 + 0.25, -0.1, 1.1, 0x7fd4c0); flask(-w / 2 + 0.42, 0.12, 0.9, 0xf2a65a); flask(-0.1, -0.18, 1.0, 0xb7a6d4);
    f.add(cyl(0.035, 0.035, 0.11, 10).translate(0.1, h, 0.15), 'plastic_glossy', 0x9fc3d6);
  }
  f.box(-w / 2, 0, -d / 2, w / 2, h, d / 2);
  f.surf('counter', -w / 2 + 0.06, -d / 2 + 0.06, w / 2 - 0.45, d / 2 - 0.06, h);
}
/** plain four-leg table (library / teachers' room), long axis X */
function plainTable(f, o = {}) {
  const w = o.w ?? 1.6, d = o.d ?? 0.9, h = 0.74, key = o.key ?? 'wood_oak';
  f.add(rbox(w, 0.04, d, 0.012, { rs: 1 }).translate(0, h - 0.02, 0), key);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const x = sx * (w / 2 - 0.07), z = sz * (d / 2 - 0.07);
    f.add(box(0.05, h - 0.04, 0.05).translate(x, (h - 0.04) / 2, z), key);
    f.box(x - 0.03, 0, z - 0.03, x + 0.03, h - 0.05, z + 0.03);
  }
  f.box(-w / 2, h - 0.05, -d / 2, w / 2, h, d / 2, { crawl: true });
  f.surf('table', -w / 2 + 0.06, -d / 2 + 0.06, w / 2 - 0.06, d / 2 - 0.06, h);
}
/** drinks vending machine, front +Z */
function vendingMachine(f, o = {}) {
  const w = 0.95, h = 1.9, d = 0.78, tint = o.tint ?? 0xc9413a;
  f.add(rbox(w, h, d, 0.02, { rs: 1 }).translate(0, h / 2, 0), 'plastic_glossy', tint);
  f.add(box(w * 0.62, h * 0.62, 0.01).translate(-w * 0.13, h * 0.6, d / 2 + 0.004), 'screen_off');
  f.add(box(w * 0.2, h * 0.3, 0.01).translate(w * 0.33, h * 0.68, d / 2 + 0.004), 'led_strip');
  f.add(box(w * 0.7, 0.16, 0.02).translate(-w * 0.1, 0.3, d / 2 + 0.004), 'metal_black');
  f.add(box(0.05, 0.1, 0.012).translate(w * 0.33, h * 0.45, d / 2 + 0.006), 'metal_steel');
  if (q() > 0.3) {
    const cols = [0xe0483c, 0x3f8ed0, 0xf2c744, 0x58b368, 0xf08a3c, 0xf6f4ef];
    for (let j = 0; j < 4; j++) for (let i = 0; i < 5; i++) {
      f.add(cyl(0.03, 0.03, 0.11, 8).translate(-w * 0.13 - w * 0.25 + i * w * 0.125, h * 0.34 + j * h * 0.145, d / 2 + 0.012), 'plastic_glossy', cols[(i + j * 2) % cols.length]);
    }
  }
  f.lamp(0, h * 0.65, d / 2 + 0.25, 0xcfe6ff, 0.5, 'screen');
  f.box(-w / 2, 0, -d / 2, w / 2, h, d / 2);
}
/** wall-mounted basketball hoop: back on the wall at local z = 0; origin at floor level under the board centre */
function hoop(f, o = {}) {
  const y = o.y ?? 3.05, reach = o.reach ?? 0.6;
  f.add(box(0.1, 0.1, reach).translate(0, y + 0.35, reach / 2), 'metal_black');
  f.add(box(1.8, 1.05, 0.04).translate(0, y + 0.4, reach + 0.02), 'plastic', 0xf6f4ef);
  for (const [bw, bh, by] of [[0.6, 0.03, 0.45], [0.6, 0.03, 0.0], ]) f.add(box(bw, bh, 0.004).translate(0, y + by + 0.015, reach + 0.043), 'plastic', 0xe0652c);
  for (const sx of [-1, 1]) f.add(box(0.03, 0.48, 0.004).translate(sx * 0.3, y + 0.24, reach + 0.043), 'plastic', 0xe0652c);
  f.add(torus(0.23, 0.012, 5, 20).rotateX(Math.PI / 2).translate(0, y, reach + 0.3), 'plastic_glossy', 0xe0652c);
  f.add(box(0.06, 0.02, 0.1).translate(0, y, reach + 0.07), 'plastic_glossy', 0xe0652c);
  const net = new THREE.CylinderGeometry(0.225, 0.15, 0.38, 12, 1, true);
  f.add(net.translate(0, y - 0.19, reach + 0.3), 'fabric_cotton', 0xf6f4ef, { side: THREE.DoubleSide });
}
/** rolling hoop stand, board toward +Z */
function hoopStand(f) {
  f.add(rbox(0.9, 0.3, 1.3, 0.04, { rs: 1 }).translate(0, 0.15, -0.3), 'plastic', 0x2c3a4a);
  f.add(tube([[0, 0.3, -0.5], [0, 2.4, -0.45], [0, 3.3, 0.1]], 0.05, 10, 6), 'metal_black');
  hoop(f.at(0, 0, 0.1), { reach: 0.25 });
  f.box(-0.45, 0, -0.95, 0.45, 0.3, 0.35);
  f.box(-0.08, 0.3, -0.58, 0.08, 2.4, -0.38);
}
function matStack(f, o = {}) {
  const w = o.w ?? 2.0, d = o.d ?? 1.0, n = o.n ?? 3, t = 0.1;
  for (let i = 0; i < n; i++) f.add(rbox(w - i * 0.02, t - 0.006, d - i * 0.02, 0.02, { rs: 1 }).rotateY((i - 1) * 0.03).translate(0, t * (i + 0.5), 0), 'fabric_cotton', [0x3f7ec0, 0x58a36a, 0xd9534a, 0x3f7ec0][i % 4]);
  f.box(-w / 2, 0, -d / 2, w / 2, t * n, d / 2);
  f.surf('sofa', -w / 2 + 0.08, -d / 2 + 0.08, w / 2 - 0.08, d / 2 - 0.08, t * n);
}
function vaultBox(f) {      // 뜀틀
  const tiers = 4, th = 0.22;
  for (let i = 0; i < tiers; i++) {
    const k = i / (tiers - 1), w = 1.25 - 0.3 * k, d = 0.7 - 0.25 * k;
    f.add(box(w, th - 0.012, d).translate(0, th * (i + 0.5), 0), 'wood_oak');
    f.add(box(w + 0.004, 0.05, d + 0.004).translate(0, th * i + 0.03, 0), 'plastic', 0xf6f4ef);
  }
  f.add(rbox(1.0, 0.1, 0.42, 0.04, { rs: 1 }).translate(0, tiers * th + 0.05, 0), 'leather_cognac');
  f.box(-0.63, 0, -0.35, 0.63, tiers * th + 0.1, 0.35);
}
function ballCart(f) {
  const w = 0.95, d = 0.6, h = 0.75;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) f.add(box(0.03, h, 0.03).translate(sx * (w / 2 - 0.015), h / 2, sz * (d / 2 - 0.015)), 'metal_steel');
  for (const y of [0.18, h - 0.015]) {
    for (const sz of [-1, 1]) f.add(box(w, 0.03, 0.03).translate(0, y, sz * (d / 2 - 0.015)), 'metal_steel');
    for (const sx of [-1, 1]) f.add(box(0.03, 0.03, d).translate(sx * (w / 2 - 0.015), y, 0), 'metal_steel');
  }
  f.add(box(w - 0.04, 0.012, d - 0.04).translate(0, 0.17, 0), 'metal_black');
  const cols = [0xd9772c, 0xd9772c, 0xf6f4ef, 0xe0c23c, 0xd9772c, 0x3f7ec0];
  let i = 0;
  for (const [x, y, z] of [[-0.3, 0.3, -0.13], [0, 0.3, -0.13], [0.3, 0.3, -0.13], [-0.3, 0.3, 0.13], [0, 0.3, 0.13], [0.3, 0.3, 0.13], [-0.15, 0.5, 0], [0.15, 0.5, 0]]) {
    if (q() < 0.3 && i > 3) break;
    f.add(sphere(0.12, 12, 8).translate(x, y, z), 'plastic', cols[i++ % cols.length]);
  }
  f.box(-w / 2, 0, -d / 2, w / 2, h, d / 2);
}
/** wall bars (늑목): back on the wall at local z = 0 */
function wallBars(f, o = {}) {
  const w = o.w ?? 2.7, h = o.h ?? 2.5, bays = Math.max(1, Math.round(w / 0.9)), bw = w / bays;
  for (let i = 0; i <= bays; i++) f.add(box(0.06, h, 0.11).translate(-w / 2 + i * bw, h / 2, 0.055), 'wood_oak');
  const rung = cyl(0.017, 0.017, w, 6).rotateZ(Math.PI / 2).translate(w / 2, 0, 0);
  const n = q() > 0.5 ? 13 : 8;
  for (let j = 0; j < n; j++) f.add(rung.clone().translate(-w / 2, 0.18 + j * (h - 0.3) / (n - 1), 0.07), 'wood_oak');
  f.box(-w / 2 - 0.03, 0, 0, w / 2 + 0.03, h, 0.12);
}
function scoreboard(f) {      // back on the wall at local z = 0, centre at local origin
  f.add(rbox(1.7, 0.75, 0.08, 0.01).translate(0, 0, 0.04), 'metal_black');
  for (const sx of [-1, 1]) f.add(box(0.5, 0.38, 0.004).translate(sx * 0.5, 0.05, 0.083), 'screen_on');
  f.add(box(0.26, 0.14, 0.004).translate(0, 0.2, 0.083), 'led_strip');
}
/** painted court line on the floor (no collider) */
function courtLine(f, x0, z0, x1, z1, wd = 0.05, tint = 0xf6f4ef) {
  const lx = Math.abs(x1 - x0) + wd, lz = Math.abs(z1 - z0) + wd;
  f.add(box(lx, 0.002, lz).translate((x0 + x1) / 2, 0.003, (z0 + z1) / 2), 'plastic', tint);
}
function fireExtinguisher(f) {
  f.add(cyl(0.065, 0.065, 0.42, 12).translate(0, 0.04, 0), 'plastic_glossy', 0xc9302c);
  f.add(sphere(0.065, 10, 6).scale(1, 0.5, 1).translate(0, 0.46, 0), 'plastic_glossy', 0xc9302c);
  f.add(cyl(0.02, 0.02, 0.07, 8).translate(0, 0.48, 0), 'metal_black');
  f.add(box(0.12, 0.02, 0.03).translate(0.03, 0.56, 0), 'metal_black');
  f.add(cyl(0.075, 0.075, 0.04, 12), 'metal_black');
  f.cyl(0, 0, 0.08, 0, 0.6);
}
function trashBins(f, n = 3) {
  const tints = [0x3f7ec0, 0xe0c23c, 0x58a36a, 0xd9534a];
  for (let i = 0; i < n; i++) {
    const x = (i - (n - 1) / 2) * 0.46;
    f.add(lathe([[0, 0], [0.15, 0], [0.19, 0.58], [0.2, 0.6], [0.17, 0.6], [0.14, 0.03]], 14).translate(x, 0, 0), 'plastic', tints[i % tints.length]);
    f.cyl(x, 0, 0.2, 0, 0.6);
  }
}
function beanbag(f, tint) {
  f.add(sphere(0.42, 14, 10).scale(1, 0.62, 1).translate(0, 0.25, 0), 'fabric_linen', tint);
  f.cyl(0, 0, 0.38, 0, 0.45);
}
function copyMachine(f) {
  f.add(rbox(0.62, 0.9, 0.6, 0.02, { rs: 1 }).translate(0, 0.45, 0), 'plastic', 0xe6e4df);
  f.add(rbox(0.64, 0.1, 0.62, 0.02, { rs: 1 }).translate(0, 0.95, 0), 'plastic', 0x55585c);
  f.add(box(0.2, 0.006, 0.12).translate(0.15, 1.003, 0.2), 'screen_on');
  f.add(box(0.46, 0.02, 0.3).translate(-0.5, 0.62, 0), 'plastic', 0xe6e4df);
  f.box(-0.32, 0, -0.31, 0.32, 1.0, 0.31);
}
function fileCabinet(f, o = {}) {
  const w = o.w ?? 1.2, h = o.h ?? 1.3, d = 0.45, n = Math.max(1, Math.round(w / 0.45)), rows = Math.round(h / 0.33);
  f.add(box(w, h, d - 0.02).translate(0, h / 2, -0.01), 'metal_steel');
  for (let i = 0; i < n; i++) for (let j = 0; j < rows; j++) {
    const cx = -w / 2 + (w / n) * (i + 0.5), cy = (h / rows) * (j + 0.5);
    f.add(rbox(w / n - 0.012, h / rows - 0.012, 0.02, 0.004, { rs: 1 }).translate(cx, cy, d / 2 - 0.01), 'plastic', 0xcfd2d3);
    f.add(box(0.12, 0.014, 0.02).translate(cx, cy + 0.06, d / 2 + 0.008), 'metal_black');
  }
  f.box(-w / 2, 0, -d / 2, w / 2, h, d / 2);
  f.surf('shelf', -w / 2 + 0.04, -d / 2 + 0.04, w / 2 - 0.04, d / 2 - 0.05, h);
}
/** fabric privacy screen (nurse's office): long axis X */
function screenPanel(f, w = 1.9, h = 1.7) {
  for (const sx of [-1, 1]) { f.add(box(0.03, h, 0.03).translate(sx * w / 2, h / 2, 0), 'metal_chrome'); f.add(box(0.03, 0.03, 0.4).translate(sx * w / 2, 0.015, 0), 'metal_chrome'); }
  f.add(box(w, 0.025, 0.025).translate(0, h - 0.0125, 0), 'metal_chrome');
  f.add(box(w - 0.04, h - 0.35, 0.012).translate(0, 0.3 + (h - 0.35) / 2, 0), 'fabric_cotton', 0xdfeee9);
  f.box(-w / 2 - 0.02, 0, -0.03, w / 2 + 0.02, h, 0.03);
}
function skeleton(f) {      // anatomy model on a stand (science lab)
  const bone = 'plastic', c = 0xefe9d8;
  f.add(cyl(0.2, 0.22, 0.03, 12), 'metal_black');
  f.add(cyl(0.012, 0.012, 1.75, 6), 'metal_steel');
  f.add(sphere(0.095, 12, 8).scale(1, 1.15, 1.1).translate(0, 1.6, 0.03), bone, c);
  f.add(box(0.03, 0.5, 0.03).translate(0, 1.22, 0.02), bone, c);
  for (let i = 0; i < 5; i++) f.add(torus(0.13 - i * 0.008, 0.01, 3, 10).rotateX(Math.PI / 2).scale(1, 1, 0.7).translate(0, 1.4 - i * 0.06, 0.04), bone, c);
  f.add(box(0.26, 0.09, 0.1).translate(0, 0.96, 0.03), bone, c);
  for (const sx of [-1, 1]) {
    f.add(box(0.025, 0.5, 0.025).rotateZ(sx * 0.12).translate(sx * 0.2, 1.2, 0.03), bone, c);
    f.add(box(0.03, 0.45, 0.03).translate(sx * 0.09, 0.7, 0.03), bone, c);
    f.add(box(0.026, 0.45, 0.026).translate(sx * 0.09, 0.26, 0.03), bone, c);
  }
  f.cyl(0, 0, 0.22, 0, 1.7);
}
function umbrellaStand(f) {
  f.add(cyl(0.16, 0.14, 0.5, 12, true), 'metal_black', undefined, { side: THREE.DoubleSide });
  f.add(cyl(0.14, 0.14, 0.02, 12), 'metal_black');
  const tints = [0x3f7ec0, 0xd9534a, 0xe0c23c, 0x2c3a4a];
  for (let i = 0; i < 4; i++) { const a = i * 1.7; f.add(cyl(0.022, 0.012, 0.8, 6).rotateZ(Math.cos(a) * 0.12).rotateX(Math.sin(a) * 0.12).translate(Math.cos(a) * 0.05, 0.04, Math.sin(a) * 0.05), 'fabric_cotton', tints[i]); }
  f.cyl(0, 0, 0.17, 0, 0.55);
}
/** children's drawings taped to a wall: back at local z = 0, row centred at local origin */
function drawings(f, w, n, seed = 1) {
  if (q() < 0.25) return;
  let a = seed * 7919 + 13;
  const rnd = () => { a = (a * 9301 + 49297) % 233280; return a / 233280; };
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + (w / n) * (i + 0.5), pw = 0.3, ph = 0.21 + rnd() * 0.08;
    f.add(box(pw, ph, 0.002).rotateZ((rnd() - 0.5) * 0.12).translate(x, (rnd() - 0.5) * 0.08, 0.004), 'paper', [0xf6f4ef, COL.lemon, COL.sky, COL.mint, COL.blush][i % 5]);
    f.add(box(pw * 0.5, ph * 0.45, 0.002).translate(x + (rnd() - 0.5) * 0.06, (rnd() - 0.5) * 0.05, 0.006), 'paper', [COL.coral, 0x58a36a, 0x3f7ec0, COL.mustard, COL.lilac][Math.floor(rnd() * 5)]);
  }
}

export function createSchoolFurniture({ scene, Q, house } = {}) {
  const t0 = performance.now();
  const B = createBuilder(Q);
  initPieces(B, 20270301);
  const put = (room, x, z, rot = 0) => { const R = roomById(room); return B.root(room, R.level).at(x, FLOOR_Y[R.level], z, rot); };
  const wall = (room, x, y, z, rot) => { const R = roomById(room); return B.root(room, R.level).at(x, FLOOR_Y[R.level] + y, z, rot); };
  const PAL = ART_PALETTES;
  const deskP = B.proto('schoolDesk', studentDeskGeom, { cols: DESK_COLS, surfs: DESK_SURFS });
  const chairP = B.proto('schoolChair', studentChairGeom, { cols: CHAIR_COLS });
  const stoolP = B.proto('labStool', labStoolGeom, { cols: STOOL_COLS });
  /** one seat: desk at (x, z) with the pupil on the east side of it, facing the blackboard on the west wall */
  const seat = (room, x, z) => { put(room, x, z, E).proto(deskP); put(room, x + 0.47, z, W).proto(chairP); };

  // ---------------- a classroom (8 x 8 m bay): blackboard on the west wall, desks facing it, lockers at the back,
  // the teacher by the windows. Aisles stay >= 1.2 m so a grown Pomu still gets through.
  function classroom(id, seed) {
    const w = face(id, 'w'), e = face(id, 'e'), n = face(id, 'n'), s = face(id, 's');
    blackboard(wall(id, w, 0.92, -1.0, E), 4.2, 1.2);
    wallClock(wall(id, w, 2.5, -1.0, E));
    noticeBoard(wall(id, w, 1.5, 2.15, E), 1.0, 1.0, seed);                       // timetable board beside it
    for (const dx of [2.35, 3.65, 4.95, 6.25]) {
      const x = w + dx;
      seat(id, x, -3.31); seat(id, x, -2.69);          // pair by the corridor
      seat(id, x, -0.81); seat(id, x, -0.19);          // middle pair
      seat(id, x, 1.8);                                // window row
    }
    desk(put(id, w + 0.95, 2.1, E), { w: 1.3, d: 0.6, key: 'wood_oak' });         // teacher's desk by the window
    deskChair(put(id, w + 0.38, 2.1, E));
    lockers(put(id, e - 0.21, -0.2, W), { w: 4.4, h: 1.5, rows: 2, seed });
    shelving(put(id, e - 0.17, 2.25, W), { w: 1.1, h: 1.1, d: 0.3, cols: 2, rows: 3, key: 'wood_white_oak', books: true });
    drawings(wall(id, e, 1.95, -0.2, W), 4.2, 9, seed);
    bladePlant(put(id, w + 0.3, s - 0.3), { h: 0.7, seed: 60 + seed, potTint: COL.terracotta });
    {      // cleaning corner by the back door: mop bucket + broom locker
      const c = put(id, e - 0.25, n + 0.32, W);
      tallUnit(c, { w: 0.5, h: 1.8, d: 0.42, kind: 'pantry', front: 'metal_steel' });
    }
    void s;
  }

  // ======================================================================= GROUND FLOOR
  // ---------------- corridor + main entrance (stairHall): shoe racks under the north windows, lockers between the doors
  {
    const id = 'stairHall', n = face(id, 'n'), s = face(id, 's'), e = face(id, 'e'), w = face(id, 'w');
    shoeRack(put(id, -8.9, n + 0.17, S), { w: 3.2, h: 0.86 });
    shoeRack(put(id, -4.5, n + 0.17, S), { w: 3.2, h: 0.86 });
    trophyCase(put(id, 2.75, n + 0.2, S), { w: 1.6 });
    umbrellaStand(put(id, 1.35, n + 0.22));
    for (const x0 of [-12, -4]) lockers(put(id, x0 + 4.0, s - 0.21, N), { w: 3.6, h: 1.2, rows: 2, seed: x0 < -5 ? 1 : 3 });
    vendingMachine(put(id, e - 0.39, -6.9, W));
    vendingMachine(put(id, e - 0.39, -5.85, W), { tint: 0x2f6fb5 });
    benchWood(put(id, 10.0, n + 0.25, S), { w: 1.6, d: 0.36 });
    fireExtinguisher(put(id, 3.75, s - 0.12));
    noticeBoard(wall(id, 8.9, 1.55, s, N), 1.6, 0.9, 8);
    wallClock(wall(id, 0, 2.95, n, S), 0.2);
  }
  classroom('class11', 1);
  classroom('class12', 2);
  // ---------------- cafeteria
  {
    const id = 'cafeteria', e = face(id, 'e'), s = face(id, 's'), n = face(id, 'n'), w = face(id, 'w');
    baseRun(put(id, w + 0.32, -0.6, E), { w: 3.6, sink: -1.0, cook: 0.9, front: 'metal_steel', top: 'metal_steel', decor: false });      // serving line
    tallUnit(put(id, w + 0.33, 1.75, E), { w: 0.8, kind: 'fridge', front: 'metal_steel' });
    if (q() > 0.3) {
      const c = put(id, w + 0.32, -0.6, E);
      for (let i = 0; i < 6; i++) c.add(rbox(0.42, 0.012, 0.3, 0.02, { rs: 1 }).translate(-1.55, 0.916 + i * 0.014, 0.05), 'plastic', [COL.sky, COL.mint, COL.lemon][i % 3]);
      c.add(cyl(0.16, 0.15, 0.2, 14).translate(0.9, 0.915, 0.02), 'metal_steel');
    }
    art(wall(id, w, 1.95, -0.6, E), 1.8, 0.7, { frame: 'wood_black', style: 'field', pal: PAL[2], seed: 211 });      // menu board
    let k = 0;
    for (const x of [7.5, 10.3]) for (const z of [-2.3, 1.1]) lunchTable(put(id, x, z, E), { w: 2.4, tint: [COL.sky, COL.mint, COL.lemon, COL.coral][k++] });
    trashBins(put(id, e - 0.75, n + 0.3, S), 3);
    {      // water dispenser
      const f = put(id, e - 0.25, s - 0.3, W);
      f.add(rbox(0.36, 1.0, 0.36, 0.02, { rs: 1 }).translate(0, 0.5, 0), 'plastic', 0xf2f2ee);
      f.add(lathe([[0, 0], [0.13, 0], [0.14, 0.3], [0.05, 0.36], [0, 0.36]], 12).translate(0, 1.0, 0), 'plastic_glossy', 0x9fc3d6);
      f.box(-0.18, 0, -0.18, 0.18, 1.36, 0.18);
    }
    for (let i = 0; i < 3; i++) {      // milk crates
      const f = put(id, w + 0.35 + (i > 1 ? 0.5 : 0), s - 0.3, S);
      f.add(rbox(0.44, 0.3, 0.34, 0.02, { rs: 1 }).translate(0, 0.15 + (i === 1 ? 0.31 : 0), 0), 'plastic', [0x3f7ec0, 0x58a36a, 0xd9534a][i]);
      if (i !== 1) f.box(-0.22, 0, -0.17, 0.22, i === 0 ? 0.62 : 0.31, 0.17);
    }
  }

  // ======================================================================= UPPER FLOOR
  // ---------------- upper corridor (landing)
  {
    const id = 'landing', n = face(id, 'n'), s = face(id, 's'), e = face(id, 'e'), w = face(id, 'w');
    for (const x0 of [-12, -4]) lockers(put(id, x0 + 4.0, s - 0.21, N), { w: 3.6, h: 1.2, rows: 2, seed: x0 < -5 ? 2 : 4 });
    benchWood(put(id, -9.0, n + 0.25, S), { w: 1.8, d: 0.36 });
    benchWood(put(id, -3.6, n + 0.25, S), { w: 1.8, d: 0.36 });
    noticeBoard(wall(id, 1.6, 1.6, n, S), 1.4, 0.75, 21);
    fireExtinguisher(put(id, 3.75, s - 0.12));
    wallClock(wall(id, e, 2.6, -6.5, W), 0.2);
  }
  classroom('class21', 3);
  // ---------------- science lab: four island benches, stools on their south side, shelves at the back
  {
    const id = 'lab', w = face(id, 'w'), e = face(id, 'e'), n = face(id, 'n'), s = face(id, 's');
    blackboard(wall(id, w, 0.92, -1.0, E), 3.6, 1.2);
    for (const x of [-1.6, 1.7]) for (const z of [-2.5, 0.7]) {
      labBench(put(id, x, z), { w: 1.8 });
      for (const dx of [-0.45, 0.45]) put(id, x + dx, z + 0.62).proto(stoolP);
    }
    shelving(put(id, e - 0.19, -0.6, W), { w: 4.0, h: 2.0, d: 0.34, cols: 4, rows: 5, key: 'wood_white_oak', fill: 0.9 });
    skeleton(put(id, e - 0.45, s - 0.5, -2.2));
    tallUnit(put(id, e - 0.3, n + 0.55, W), { w: 0.9, h: 2.1, d: 0.5, kind: 'pantry', front: 'metal_steel' });      // chemicals cabinet
    art(wall(id, w, 1.6, 2.1, E), 1.1, 0.9, { frame: 'wood_black', style: 'field', pal: PAL[3], seed: 241 });      // periodic table
    desk(put(id, w + 0.95, 2.1, E), { w: 1.3, d: 0.6, key: 'wood_white_oak' });
    deskChair(put(id, w + 0.38, 2.1, E));
  }
  // ---------------- library: wall shelves, two double-sided stacks, a reading table by the windows, beanbags
  {
    const id = 'library', w = face(id, 'w'), s = face(id, 's'), n = face(id, 'n'), e = face(id, 'e');
    shelving(put(id, w + 0.17, -0.2, E), { w: 6.0, h: 2.2, d: 0.32, cols: 6, rows: 5, key: 'wood_oak', books: true });
    for (const x of [6.6, 8.6]) {
      shelving(put(id, x - 0.15, -1.6, W), { w: 2.6, h: 1.5, d: 0.3, cols: 3, rows: 4, key: 'wood_oak', books: true, back: false });
      shelving(put(id, x + 0.15, -1.6, E), { w: 2.6, h: 1.5, d: 0.3, cols: 3, rows: 4, key: 'wood_oak', books: true });
    }
    rug(put(id, 7.6, 1.55), 4.4, 2.2, [0xb9c7b0, 0x8ea088, 0xd6dccb], 'border', 41);
    plainTable(put(id, 7.6, 1.55), { w: 2.0, d: 0.9 });
    for (const dx of [-0.5, 0.5]) { put(id, 7.6 + dx, 0.82, S).proto(chairP); put(id, 7.6 + dx, 2.28, N).proto(chairP); }
    desk(put(id, e - 0.95, n + 1.0, W), { w: 1.4, d: 0.62, key: 'wood_oak' });      // librarian, beside the side door
    deskChair(put(id, e - 0.38, n + 1.0, W));
    beanbag(put(id, e - 0.75, 1.9), COL.mustard); beanbag(put(id, e - 0.85, 0.75), COL.sage);
    bladePlant(put(id, w + 0.35, s - 0.35), { h: 0.9, seed: 67, potTint: COL.cream });
    art(wall(id, e, 1.9, -4.2, W), 0.9, 0.7, { frame: 'wood_oak', style: 'horizon', pal: PAL[0], seed: 251 });
    void n;
  }

  // ======================================================================= finalize
  const group = new THREE.Group(); group.name = 'furniture';
  const stats = B.finalize(group);
  const contact = buildContactShadows({ colliders: B.colliders, surfaces: B.surfaces, Q });
  if (contact) { group.add(contact); stats.meshes++; }
  group.updateMatrixWorld(true);
  if (scene) scene.add(group);
  stats.ms = Math.round(performance.now() - t0);
  stats.colliders = B.colliders.length; stats.surfaces = B.surfaces.length;
  void house; void figTree; void hoop; void hoopStand; void matStack; void vaultBox; void ballCart; void wallBars; void scoreboard; void courtLine; void fileCabinet; void copyMachine; void screenPanel; void bed; void vanity; void toilet; void mirrorRect; void bookStack; void smallPlant; void torus; void tube; void sphere; void box;
  return { group, colliders: B.colliders, surfaces: B.surfaces, lamps: B.lamps, stats, update() {} };
}
