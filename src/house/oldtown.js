// Architecture of the OLD TOWN stage (src/layout-oldtown.js). Same contract as createHouse:
// createOldTown({ scene, Q }) -> { group, colliders, rooms, surfaces, glass, spawnPoints, update, ... }
// Cobbled streets on two levels, the river with its quays, three bridges (covered wooden bridge, humped stone bridge, the
// high sky bridge), the sloping street and two stairs up to the upper town, half-timbered houses on the north bank,
// painted stucco houses on the south bank, the clock-tower gate, the town hall with its arcade, a little church, and the
// far backdrop (hill town, castle, hills). Street furniture and everything that carries mess: src/furniture/oldtown.js.
//
// Built with the furniture builder: its tintable keys (stucco, roof_tile, cobble …) take a colour per house through vertex
// colours, so the whole town is a handful of materials, and windows / flower boxes / balconies are instanced.
// Rule (co-op): colliders + surfaces are identical on every quality tier; only decoration depends on Q.
import * as THREE from '../../lib/three/build/three.module.js';
import { ROOMS, FOOT, FLOOR_Y } from '../layout.js';
import {
  UP, RIVER, NQ, SQ, BRIDGES, SKYBRIDGE, TOWN_RAMPS, QUAY_LANDING, HILL_CUT, UPPER_BLOCKS, TOWN_BLOCKS, TOWN_HALL, GATE_TOWER, CHURCH, TOWN_SPAWN,
} from '../layout-oldtown.js';
import { createBuilder } from '../furniture/builder.js';
import { box, rbox, cyl, sphere, lathe, setShapeDetail } from '../furniture/shapes.js';
import { mat } from '../look/materials.js';
import { V, rng, intervalSub } from './builder.js';

// ---------------------------------------------------------------- palettes
const FACH_WALL = [0xf3e6c8, 0xf0cf7c, 0xe8a987, 0xf6f0e2, 0xdcc79c, 0xe59a6a, 0xcbd6b0, 0xeebd5c];      // cream, ochre, salmon, white, sand, apricot, sage, gold
const MED_WALL = [0xf2bd45, 0xe88d6f, 0xf5d3a2, 0x9cc79c, 0xef9f5c, 0xe5b3bf, 0xf6e4a6, 0x8cc1d4, 0xdd7558, 0xf3efdc];      // yellow, coral, peach, mint, orange, rose, lemon, sky, terracotta, cream
const SHUTTER = [0x2f6b4f, 0x7a2e2e, 0x2f4f7a, 0x4a6b2a, 0x6a4630, 0x2e6f7a];
const ROOFS = [0xb65a3c, 0xa64a30, 0xc56c46, 0x8e4a37, 0x9d5439];
const FLOWER = [0xe0483c, 0xff7ad1, 0xf2c744, 0xf6f4ee, 0xb06ad8, 0xff8a3c];
const PAVE = { street: 0xb5ab9c, square: 0xd0c5b0, quay: 0xbcb2a3, alley: 0xc9b193, upper: 0xc4baa6, gravel: 0xd9cdb4, bed: 0x4d5c4a, band: 0x8d8579 };
const TIMBER = 'wood_walnut';
export const H0 = 3.3, HS = 2.75;      // storey heights: ground / upper

// ---------------------------------------------------------------- small geometry helpers (UVs in metres)
function quadXZ(x0, z0, x1, z1, y) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([x0, y, z0, x0, y, z1, x1, y, z1, x1, y, z0], 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute([x0, z0, x0, z1, x1, z1, x1, z0], 2));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  return g;
}
/** a flat polygon in the plane z = 0 facing +z: pts = [[u, y], ...] counter-clockwise, convex */
function polyUY(pts) {
  const pos = [], nor = [], uv = [], idx = [];
  for (const [u, y] of pts) { pos.push(u, y, 0); nor.push(0, 0, 1); uv.push(u, y); }
  for (let i = 1; i < pts.length - 1; i++) idx.push(0, i, i + 1);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}
/** a wall of thickness t (z 0 .. t) along +x from 0 to len, with arched openings cut up from the bottom line `y0`:
 *  openings = [{ u0, u1, spring }] sorted along u; top = optional [[u, y], ...] from the right end back to the left end */
function archWall(len, y0, y1, t, openings, top) {
  const s = new THREE.Shape();
  s.moveTo(0, y0);
  for (const o of openings) {
    const r = (o.u1 - o.u0) / 2, c = (o.u0 + o.u1) / 2;
    s.lineTo(o.u0, y0); s.lineTo(o.u0, o.spring); s.absarc(c, o.spring, r, Math.PI, 0, true); s.lineTo(o.u1, y0);
  }
  s.lineTo(len, y0);
  if (top) for (const [u, y] of top) s.lineTo(u, y); else { s.lineTo(len, y1); s.lineTo(0, y1); }
  s.closePath();
  return new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: false, curveSegments: 7 });
}
const darker = (hex, k) => { const c = new THREE.Color(hex); c.multiplyScalar(k); return c.getHex(); };
/** three's primitives carry 0..1 UVs: stretch them to metres (su, sv = the surface's size along u / v) */
function uvm(g, su, sv) { const a = g.getAttribute('uv'); if (a) for (let i = 0; i < a.count; i++) a.setXY(i, a.getX(i) * su, a.getY(i) * sv); return g; }
const pyramid = (r, h) => uvm(new THREE.ConeGeometry(r, h, 4, 1).rotateY(Math.PI / 4), r * 5.6, Math.hypot(r, h));

export function createOldTown({ scene, Q } = {}) {
  const t0 = performance.now();
  const group = new THREE.Group(); group.name = 'house';
  const B = createBuilder(Q || { name: 'high', decorDetail: 1 });
  const detail = B.detail, lo = detail < 0.6, hi = detail >= 0.9;
  setShapeDetail(detail);
  const R = rng(1389);
  const root = B.root(null, 0);
  const add = (g, key, tint, ov) => root.add(g, key, tint, ov);
  const solid = (x0, y0, z0, x1, y1, z1, extra) => { B.colliders.push({ kind: 'box', min: V(x0, y0, z0), max: V(x1, y1, z1), ...(extra || {}) }); };
  const unseen = (x0, y0, z0, x1, y1, z1) => solid(x0, y0, z0, x1, y1, z1, { noCamera: true });      // invisible wall
  const { x0: X0, x1: X1, z0: Z0, z1: Z1 } = FOOT;
  const pave = (x0, z0, x1, z1, tint, y = 0) => add(quadXZ(x0, z0, x1, z1, y), 'cobble', tint);
  const stone = (x0, y0, z0, x1, y1, z1, skip) => add(rbox(x1 - x0, y1 - y0, z1 - z0, 0, { mi: 1, skip: skip || ['-y'] }).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), 'wall_stone');

  // ================================================================ ground: two banks, the river between them
  solid(X0 - 6, -0.6, Z0 - 6, X1 + 6, 0, RIVER.z0);
  solid(X0 - 6, -0.6, RIVER.z1, X1 + 6, 0, Z1 + 6);
  pave(X0 - 6, Z0 - 6, -16, NQ, PAVE.street); pave(-16, Z0 - 6, -2, NQ, PAVE.square); pave(-2, Z0 - 6, 10, NQ, PAVE.street);
  pave(X0 - 6, NQ, X1 + 6, RIVER.z0 - 0.0, PAVE.quay);
  pave(X0 - 6, RIVER.z1, X1 + 6, SQ, PAVE.quay);
  pave(X0 - 6, SQ, 12, Z1 + 6, PAVE.alley);
  // a darker border round the square + a band across the foot of the bridge
  for (const [a, b, c, d] of [[-16, -18, -2, -17.6], [-16, NQ - 0.4, -2, NQ], [-16, -17.6, -15.6, NQ - 0.4], [-2.4, -17.6, -2, NQ - 0.4]]) pave(a, b, c, d, PAVE.band, 0.004);
  // quay walls (their top is the coping the railings stand on), river bed
  for (const s of [-1, 1]) stone(X0 - 60, RIVER.bedY, s > 0 ? RIVER.z1 - 0.3 : RIVER.z0, X1 + 60, 0, s > 0 ? RIVER.z1 : RIVER.z0 + 0.3);
  pave(X0 - 60, RIVER.z0 + 0.3, X1 + 60, RIVER.z1 - 0.3, PAVE.bed, RIVER.bedY);
  const water = new THREE.Mesh(quadXZ(X0 - 60, RIVER.z0 + 0.3, X1 + 60, RIVER.z1 - 0.3, RIVER.waterY), mat('water_pool', { color: 0x0f3d3e, opacity: 0.9 }));
  water.name = 'house:river'; water.castShadow = false; water.receiveShadow = true; water.renderOrder = 1; water.matrixAutoUpdate = false;
  group.add(water);

  // ---- quay railings: stone posts, two iron rails; an invisible wall above them (nobody rolls into the river)
  const railRun = (xa, xb, z, inward) => {      // along x at the river edge z; the rail stands on the coping
    const zc = z - inward * 0.15, n = Math.max(1, Math.round((xb - xa) / 2.6));
    for (let i = 0; i <= n; i++) {
      const x = xa + ((xb - xa) * i) / n;
      add(box(0.26, 0.95, 0.26).translate(x, 0.475, zc), 'stone_travertine', 0xb9ae9c);
      add(box(0.34, 0.07, 0.34).translate(x, 0.985, zc), 'stone_travertine', 0xcfc5b3);
    }
    for (const y of [0.42, 0.82]) add(box(xb - xa, 0.045, 0.045).translate((xa + xb) / 2, y, zc), 'metal_black');
    if (!lo) { const m = Math.round((xb - xa) / 0.45); for (let i = 1; i < m; i++) add(box(0.022, 0.4, 0.022).translate(xa + ((xb - xa) * i) / m, 0.62, zc), 'metal_black'); }
    const z0 = Math.min(z, z - inward * 0.3), z1 = Math.max(z, z - inward * 0.3);
    solid(xa, 0, z0, xb, 0.98, z1, { tag: 'railing' });
    // (under the sky bridge the invisible wall ends at its deck: the bridge itself must stay open)
    for (const [ua, ub] of intervalSub(xa, xb, [[SKYBRIDGE.x0, SKYBRIDGE.x1]])) unseen(ua, 0.98, z0, ub, 14, z1);
    const ba = Math.max(xa, SKYBRIDGE.x0), bb = Math.min(xb, SKYBRIDGE.x1);
    if (bb > ba) unseen(ba, 0.98, z0, bb, UP - 0.4, z1);
  };
  const mouths = BRIDGES.map((q) => [q.x0, q.x1]), stair = TOWN_RAMPS.find((q) => q.id === 'quay');
  for (const [a, b] of intervalSub(X0, X1, [...mouths, [stair.x0, X1]])) railRun(a, b, RIVER.z0, -1);      // (the quay stair has its own parapet)
  for (const [a, b] of intervalSub(X0, X1, mouths)) railRun(a, b, RIVER.z1, 1);
  // far land on both banks (under the backdrop houses)
  add(quadXZ(-220, -220, 220, RIVER.z0, -0.06), 'garden_grass'); add(quadXZ(-220, RIVER.z1, 220, 220, -0.06), 'garden_grass');

  // ================================================================ the upper town: raised ground, edges, ramps
  for (const u of UPPER_BLOCKS) { stone(u.x0, -0.4, u.z0, u.x1, UP, u.z1, ['-y', '+y']); solid(u.x0, -0.4, u.z0, u.x1, UP, u.z1); }
  pave(10, -22, 30, -10, PAVE.upper, UP); pave(10, -10, 30, NQ, PAVE.square, UP);
  // the hill garden: gravel paths, lawns inside low hedges (the hedges are furniture)
  for (const u of UPPER_BLOCKS.slice(1)) pave(u.x0, u.z0, u.x1, u.z1, PAVE.gravel, UP);
  // a balustrade: plinth, balusters, a stone rail. (collider: one box, tier independent)
  const BAL = 0xd8cdb8;
  const balustrade = (xa, za, xb, zb, y) => {
    const alongX = Math.abs(xb - xa) > Math.abs(zb - za), L = alongX ? xb - xa : zb - za, len = Math.abs(L);
    const cx = (xa + xb) / 2, cz = (za + zb) / 2, w = 0.2;
    add(box(alongX ? len : w, 0.12, alongX ? w : len).translate(cx, y + 0.06, cz), 'stone_travertine', BAL);
    add(box(alongX ? len : w + 0.06, 0.1, alongX ? w + 0.06 : len).translate(cx, y + 0.9, cz), 'stone_travertine', BAL);
    const n = Math.max(1, Math.round(len / (lo ? 0.6 : 0.3)));
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n, x = alongX ? xa + L * t : cx, z = alongX ? cz : za + L * t;
      add(cyl(0.045, 0.06, 0.73, lo ? 5 : 7).translate(x, y + 0.12, z), 'stone_travertine', BAL);
    }
    const m = Math.max(1, Math.round(len / 3.2));
    for (let i = 0; i <= m; i++) {
      const t = i / m, x = alongX ? xa + L * t : cx, z = alongX ? cz : za + L * t;
      add(box(0.26, 1.05, 0.26).translate(x, y + 0.525, z), 'stone_travertine', BAL);
      if (!lo) add(sphere(0.12, 8, 6).translate(x, y + 1.15, z), 'stone_travertine', BAL);
    }
    solid(Math.min(xa, xb) - (alongX ? 0 : 0.12), y, Math.min(za, zb) - (alongX ? 0.12 : 0), Math.max(xa, xb) + (alongX ? 0 : 0.12), y + 0.97, Math.max(za, zb) + (alongX ? 0.12 : 0), { tag: 'railing' });
  };
  // north terrace edges
  balustrade(10.12, -14, 10.12, -10, UP);                       // over the pocket below the sloping street
  balustrade(13, NQ + 0.12, SKYBRIDGE.x0, NQ + 0.12, UP);
  balustrade(SKYBRIDGE.x1, NQ + 0.12, QUAY_LANDING.x0, NQ + 0.12, UP);
  balustrade(X1 - 0.12, -12, X1 - 0.12, NQ, UP); balustrade(X1 - 0.12, -22, X1 - 0.12, -21, UP);
  balustrade(20, Z0 + 0.12, X1, Z0 + 0.12, UP);                 // the north viewpoint (castle hill beyond)
  // hill garden edges
  balustrade(12, SQ - 0.12, SKYBRIDGE.x0, SQ - 0.12, UP); balustrade(SKYBRIDGE.x1, SQ - 0.12, 26, SQ - 0.12, UP);
  balustrade(HILL_CUT.x0, HILL_CUT.z0 - 0.12, HILL_CUT.x1, HILL_CUT.z0 - 0.12, UP); balustrade(HILL_CUT.x0, HILL_CUT.z1 + 0.12, HILL_CUT.x1, HILL_CUT.z1 + 0.12, UP);
  balustrade(12, Z1 - 0.12, 20, Z1 - 0.12, UP); balustrade(X1 - 0.12, 17, X1 - 0.12, 19, UP);
  // quay stair landing
  solid(QUAY_LANDING.x0, -0.4, QUAY_LANDING.z0, QUAY_LANDING.x1, UP, QUAY_LANDING.z1);
  stone(QUAY_LANDING.x0, 0, QUAY_LANDING.z0, QUAY_LANDING.x1, UP, QUAY_LANDING.z1, ['-y', '+y']);
  pave(QUAY_LANDING.x0, QUAY_LANDING.z0, QUAY_LANDING.x1, QUAY_LANDING.z1, PAVE.square, UP);

  // ---- ramps: a smooth slope for physics; the sloping street is cobbled, the two stairs show their steps
  const deckSurf = (room, x0, z0, x1, z1, y, slope) => {
    const s = { room, kind: 'deck', min: V(x0, y - 0.001, z0), max: V(x1, y, z1), floorLevel: 0 };
    if (slope) s.slope = slope;
    B.surfaces.push(s);
  };
  for (const r of TOWN_RAMPS) {
    const run = r.x1 - r.x0, rise = r.y1 - r.y0, zc = (r.z0 + r.z1) / 2, wz = r.z1 - r.z0;
    B.colliders.push({ kind: 'ramp', min: V(r.x0, r.y0 - 0.4, r.z0), max: V(r.x1, r.y1, r.z1), axis: 'x', dir: 1, y0: r.y0, y1: r.y1, smooth: true, plain: !r.steps });
    if (!r.steps) {      // the sloping street: a cobbled slab, the stone flank under it where it is open to the south
      const len = Math.hypot(run, rise), ang = Math.atan2(rise, run);
      add(box(len, 0.2, wz).rotateZ(ang).translate((r.x0 + r.x1) / 2 + Math.sin(ang) * 0.1, (r.y0 + r.y1) / 2 - Math.cos(ang) * 0.1, zc), 'cobble', PAVE.street);
      root.at(0, 0, r.z1, 0).add(polyUY([[7, 0], [r.x1, 0], [r.x1, r.y1], [7, r.y0 + rise * (7 - r.x0) / run]]), 'wall_stone');
      deckSurf('fork', r.x0 + 0.1, r.z0 + 0.25, r.x1 - 0.1, r.z1 - 0.3, r.y1, { axis: 'x', a: r.x0, b: r.x1, ya: r.y0, yb: r.y1 });
      // a parapet along the open stretch (stepping up with the street)
      for (let k = 0; k < 3; k++) {
        const xa = 7 + k, xb = 8 + k, ya = r.y0 + rise * (xa - r.x0) / run, yb = r.y0 + rise * (xb - r.x0) / run;
        add(box(1, yb + 0.85 - ya + 0.3, 0.28).translate(xa + 0.5, (ya - 0.3 + yb + 0.85) / 2, r.z1 - 0.14), 'wall_stone');
        add(box(1.06, 0.08, 0.36).translate(xa + 0.5, yb + 0.89, r.z1 - 0.14), 'stone_travertine', 0xcfc5b3);
        solid(xa, ya - 0.3, r.z1 - 0.28, xb, yb + 0.93, r.z1, { tag: 'railing' });
      }
    } else {
      const n = Math.max(1, Math.round(rise / 0.2)), tread = run / n, h = rise / n;
      for (let k = 0; k < n; k++) {
        const xa = r.x0 + k * tread, top = r.y0 + (k + 1) * h;
        add(rbox(tread, top - r.y0 + 0.02, wz, 0, { mi: 1, skip: ['-y', '+x'] }).translate(xa + tread / 2, (r.y0 - 0.02 + top) / 2, zc), 'stone_travertine', k % 2 ? 0xc9bea9 : 0xd2c8b4);
        // litter on the front half of every tread (the slime rides on the tread edges)
        deckSurf(r.id === 'quay' ? 'nquay' : 'piazza', xa + 0.03, r.z0 + 0.28, xa + tread * 0.5, r.z1 - 0.28, top);
      }
      if (r.id === 'quay') {      // open to the river side: a parapet on the quay's coping, stepping up with the stair
        for (let k = 0; k < 8; k++) {
          const xa = r.x0 + k, xb = xa + 1, yb = k < 6 ? r.y0 + rise * (k + 1) / 6 : r.y1;
          add(box(1, yb + 0.9, 0.24).translate(xa + 0.5, (yb + 0.9) / 2, r.z1 + 0.12), 'wall_stone');
          add(box(1.06, 0.08, 0.32).translate(xa + 0.5, yb + 0.94, r.z1 + 0.12), 'stone_travertine', 0xcfc5b3);
          solid(xa, 0, r.z1, xb, yb + 0.98, r.z1 + 0.24, { tag: 'railing' });
        }
        unseen(r.x0, 0.9, r.z1, X1, 14, r.z1 + 0.24);
      }
    }
  }

  // ================================================================ bridges
  for (const b of BRIDGES) {
    const xc = (b.x0 + b.x1) / 2, wx = b.x1 - b.x0;
    if (b.id === 'covered') {
      // deck (level with the quays), plank floor
      solid(b.x0, -0.4, RIVER.z0, b.x1, 0, RIVER.z1);
      add(rbox(wx, 0.3, RIVER.z1 - RIVER.z0 - 0.6, 0, { mi: 1 }).translate(xc, -0.15, 0), 'deck_teak');
      const posts = [-3.4, -1.7, 0, 1.7, 3.4];
      for (const s of [-1, 1]) {
        const x = s < 0 ? b.x0 + 0.08 : b.x1 - 0.08;
        for (const z of posts) add(box(0.15, 2.75, 0.15).translate(x, 1.375, z), 'wood_oak');
        add(box(0.1, 0.1, 7.0).translate(x, 1.0, 0), 'wood_oak'); add(box(0.06, 0.5, 7.0).translate(x, 0.55, 0), 'wood_oak');
        add(box(0.12, 0.14, 7.2).translate(x, 2.68, 0), 'wood_oak');
        solid(Math.min(x - 0.1, x + 0.1), 0, RIVER.z0, Math.max(x - 0.1, x + 0.1), 1.05, RIVER.z1, { tag: 'railing' });
        unseen(Math.min(x - 0.1, x + 0.1), 1.05, RIVER.z0, Math.max(x - 0.1, x + 0.1), 2.7, RIVER.z1);
      }
      // the roof: tiles on a timber frame, a little turret in the middle
      const span = wx + 0.9, pitch = 0.62, S = (span / 2) / Math.cos(pitch), rise = (span / 2) * Math.tan(pitch);
      const rf = root.at(xc, 2.75, 0, Math.PI / 2);
      for (const s of [1, -1]) rf.add(box(7.7, 0.09, S).rotateX(s * pitch).translate(0, rise + 0.04 - (S / 2) * Math.sin(pitch), s * (S / 2) * Math.cos(pitch)), 'roof_tile', 0xa64a30);
      rf.add(box(7.74, 0.09, 0.2).translate(0, rise + 0.09, 0), 'roof_tile', 0x8e4a37);
      for (const z of posts) add(box(wx - 0.1, 0.1, 0.1).translate(xc, 2.7, z), 'wood_oak');
      solid(b.x0 - 0.45, 2.7, RIVER.z0 - 0.1, b.x1 + 0.45, 2.75 + rise + 0.1, RIVER.z1 + 0.1);
      // trestles in the water
      for (const z of [-1.7, 1.7]) for (const s of [-1, 1]) add(cyl(0.12, 0.14, -RIVER.bedY, 8).translate(xc + s * (wx / 2 - 0.3), RIVER.bedY, z), 'wood_oak');
      continue;
    }
    // ---- the old stone bridge: up the hump, a flat crown, down again. Two arches over the water.
    const run = b.run, hump = b.hump, zA = RIVER.z0, zB = RIVER.z1, flat0 = zA + run, flat1 = zB - run;
    B.colliders.push({ kind: 'ramp', min: V(b.x0, -0.6, zA), max: V(b.x1, hump, flat0), axis: 'z', dir: 1, y0: 0, y1: hump, smooth: true, plain: true });
    B.colliders.push({ kind: 'ramp', min: V(b.x0, -0.6, flat1), max: V(b.x1, hump, zB), axis: 'z', dir: -1, y0: 0, y1: hump, smooth: true, plain: true });
    solid(b.x0, hump - 0.5, flat0, b.x1, hump, flat1);
    const len = Math.hypot(run, hump), ang = Math.atan2(hump, run);
    add(box(wx - 0.7, 0.24, len).rotateX(-ang).translate(xc, hump / 2 - Math.cos(ang) * 0.12, (zA + flat0) / 2 + Math.sin(ang) * 0.12), 'cobble', PAVE.street);
    add(box(wx - 0.7, 0.24, len).rotateX(ang).translate(xc, hump / 2 - Math.cos(ang) * 0.12, (flat1 + zB) / 2 - Math.sin(ang) * 0.12), 'cobble', PAVE.street);
    add(box(wx - 0.7, 0.24, flat1 - flat0).translate(xc, hump - 0.12, 0), 'cobble', PAVE.street);
    deckSurf('river', b.x0 + 0.5, zA + 0.1, b.x1 - 0.5, flat0, hump, { axis: 'z', a: zA, b: flat0, ya: 0, yb: hump });
    deckSurf('river', b.x0 + 0.5, flat0, b.x1 - 0.5, flat1, hump);
    deckSurf('river', b.x0 + 0.5, flat1, b.x1 - 0.5, zB - 0.1, hump, { axis: 'z', a: flat1, b: zB, ya: hump, yb: 0 });
    // side walls with the arches (profile in z / y), parapet on top following the hump
    const L = zB - zA, P = 0.8, wall = archWall(L, RIVER.bedY, 0, 0.35,
      [{ u0: 0.45, u1: L / 2 - 0.4, spring: RIVER.waterY }, { u0: L / 2 + 0.4, u1: L - 0.45, spring: RIVER.waterY }],
      [[L, P], [L - run, hump + P], [run, hump + P], [0, P]]);
    for (const x of [b.x0 + 0.35, b.x1]) add(wall.clone().rotateY(-Math.PI / 2).translate(x, 0, zA), 'wall_stone');
    stone(b.x0 + 0.35, RIVER.bedY, -0.4, b.x1 - 0.35, hump - 0.24, 0.4, ['-y', '+y']);      // the middle pier
    for (const s of [-1, 1]) {
      const xa = s < 0 ? b.x0 : b.x1 - 0.35;
      solid(xa, -0.6, zA, xa + 0.35, hump + P, zB, { tag: 'railing' });
      unseen(xa, hump + P, zA, xa + 0.35, 14, zB);
      if (!lo) for (const z of [zA + 0.2, zB - 0.2]) { add(box(0.5, P + 0.45, 0.5).translate(xa + 0.175, (P + 0.45) / 2, z), 'wall_stone'); add(sphere(0.2, 10, 8).translate(xa + 0.175, P + 0.62, z), 'stone_travertine', 0xcfc5b3); }
    }
  }
  {      // ---- the sky bridge (upper level): a stone viaduct on three arches, from the terrace to the hill garden
    const b = SKYBRIDGE, L = b.z1 - b.z0, xc = (b.x0 + b.x1) / 2;
    solid(b.x0, UP - 0.4, b.z0, b.x1, UP, b.z1);
    add(rbox(b.x1 - b.x0 - 0.6, 0.4, L, 0, { mi: 1, skip: ['+y'] }).translate(xc, UP - 0.2, 0), 'wall_stone');
    pave(b.x0 + 0.3, b.z0, b.x1 - 0.3, b.z1, PAVE.upper, UP);
    const arches = [{ u0: 0.3, u1: 2.5, spring: 1.6 }, { u0: 3.35, u1: L - 3.35, spring: -0.2 }, { u0: L - 2.5, u1: L - 0.3, spring: 1.6 }];
    const wall = archWall(L, RIVER.bedY, UP + 0.92, 0.3, arches);
    for (const x of [b.x0 + 0.3, b.x1]) add(wall.clone().rotateY(-Math.PI / 2).translate(x, 0, b.z0), 'wall_stone');
    for (const s of [-1, 1]) {
      const za = s < 0 ? b.z0 + 2.5 : b.z1 - 3.35, zb = za + 0.85;
      stone(b.x0 + 0.3, RIVER.bedY, za, b.x1 - 0.3, UP - 0.4, zb, ['-y', '+y']);
      solid(b.x0, RIVER.bedY, za, b.x1, UP - 0.4, zb);
      const xa = s < 0 ? b.x0 : b.x1 - 0.3;
      add(box(0.42, 0.08, L).translate(xa + 0.15, UP + 0.96, 0), 'stone_travertine', 0xcfc5b3);
      solid(xa, UP, b.z0, xa + 0.3, UP + 0.95, b.z1, { tag: 'railing' });
      unseen(xa, UP + 0.95, b.z0, xa + 0.3, UP + 12, b.z1);
    }
  }

  // ================================================================ instanced facade parts (wall plane z = 0, facing +z)
  // One window shape, scaled per use; its pane is dark glass or LIT (a warm glow behind the mullions: the evening look).
  // Shutters are their own instances, tinted per house.
  const WW = 0.8, WH = 1.15, WT = 0.07;
  const mkWin = (lit) => B.proto(lit ? 'window-lit' : 'window', (f) => {
    if (lit) f.add(box(WW, WH, 0.03).translate(0, 0, 0.012), 'lamp_shade', null, { color: 0x3a2410, emissive: 0xff9a3c, emissiveIntensity: 1.05, map: null });
    else f.add(box(WW, WH, 0.03).translate(0, 0, 0.012), 'screen_off');
    f.add(box(WW + 2 * WT, WT, 0.08).translate(0, WH / 2 + WT / 2, 0.04), 'wood_painted_white');
    f.add(box(WW + 2 * WT, WT, 0.08).translate(0, -WH / 2 - WT / 2, 0.04), 'wood_painted_white');
    for (const s of [-1, 1]) f.add(box(WT, WH, 0.08).translate(s * (WW / 2 + WT / 2), 0, 0.04), 'wood_painted_white');
    if (!lo) { f.add(box(0.035, WH, 0.045).translate(0, 0, 0.03), 'wood_painted_white'); f.add(box(WW, 0.035, 0.045).translate(0, WH * 0.2, 0.03), 'wood_painted_white'); }
    f.add(box(WW + 0.3, 0.06, 0.16).translate(0, -WH / 2 - WT - 0.03, 0.08), 'wood_painted_white', 0xd6ccba);
  });
  const WIN = [mkWin(false), mkWin(true)];
  const SHUT = B.proto('shutter', (f) => { for (const s of [-1, 1]) f.add(box(0.3, WH, 0.035).translate(s * (WW / 2 + WT + 0.16), 0, 0.03), 'plastic'); }, { instanceTint: 'plastic' });
  /** a window on a facade frame: centre (u, y), size w x h. o: { shut, tint (shutters), lit } */
  const win = (f, u, y, w, h, o = {}) => {
    const g = f.at(u, y, 0);
    g.protoScaled(WIN[o.lit ? 1 : 0], w / WW, h / WH, 1);
    if (o.shut) g.protoScaled(SHUT, w / WW, h / WH, 1, o.tint);
  };
  const isLit = (share = 0.42) => R() < share;      // (dusk is near: many windows are already lit)
  const FBOX = B.proto('flowerbox', (f) => {
    f.add(box(0.95, 0.13, 0.2).translate(0, 0, 0.13), TIMBER);
    for (let i = 0; i < 2; i++) f.add(new THREE.IcosahedronGeometry(0.17, 0).scale(1.5, 0.62, 0.85).translate(-0.2 + i * 0.4, 0.1, 0.14), 'plant_leaf', 0x3f7a3a);
    const n = lo ? 4 : 7;
    for (let i = 0; i < n; i++) f.add(new THREE.OctahedronGeometry(0.07, 0).translate(-0.39 + (0.78 * i) / (n - 1), 0.18 + (i % 2) * 0.035, 0.17 + (i % 3) * 0.03), 'plastic');
  }, { instanceTint: 'plastic' });
  const BALC = B.proto('balcony', (f) => {
    f.add(box(1.5, 0.08, 0.55).translate(0, 0, 0.275), 'stone_travertine', 0xd6ccba);
    f.add(box(1.5, 0.035, 0.035).translate(0, 0.95, 0.53), 'metal_black');
    for (const s of [-1, 1]) { f.add(box(0.035, 0.035, 0.55).translate(s * 0.74, 0.95, 0.275), 'metal_black'); f.add(box(0.02, 0.93, 0.02).translate(s * 0.74, 0.48, 0.27), 'metal_black'); }
    const n = lo ? 5 : 9;
    for (let i = 0; i <= n; i++) f.add(box(0.02, 0.93, 0.02).translate(-0.74 + (1.48 * i) / n, 0.48, 0.53), 'metal_black');
    for (const s of [-1, 1]) { f.add(cyl(0.11, 0.08, 0.18, 8).translate(s * 0.5, 0.04, 0.38), 'plant_pot', 0xb5694a); f.add(sphere(0.16, 7, 5).translate(s * 0.5, 0.33, 0.38), 'plant_leaf', 0x4a8a44); }
  });
  const beam = (f, ua, ya, ub, yb, t = 0.13, dep = 0.045) => {
    const L = Math.hypot(ub - ua, yb - ya); if (L < 0.05) return;
    f.add(box(L, t, dep).rotateZ(Math.atan2(yb - ya, ub - ua)).translate((ua + ub) / 2, (ya + yb) / 2, dep / 2), TIMBER);
  };
  /** frame on face d of rect r: local x along the wall (width w), y up from `y`, +z = out of the wall */
  const facade = (r, d, y, out = 0) => {
    const cx = (r.x0 + r.x1) / 2, cz = (r.z0 + r.z1) / 2;
    if (d === 's') return { f: root.at(cx, y, r.z1 + out, 0), w: r.x1 - r.x0 + 2 * out };
    if (d === 'n') return { f: root.at(cx, y, r.z0 - out, Math.PI), w: r.x1 - r.x0 + 2 * out };
    if (d === 'e') return { f: root.at(r.x1 + out, y, cz, Math.PI / 2), w: r.z1 - r.z0 + 2 * out };
    return { f: root.at(r.x0 - out, y, cz, -Math.PI / 2), w: r.z1 - r.z0 + 2 * out };
  };
  const door = (f, u, tint, arch) => {
    f.add(box(1.02, 2.1, 0.07).translate(u, 1.05, 0.035), 'wood_painted_white', tint);
    for (const s of [-1, 1]) for (const y of [0.6, 1.5]) f.add(box(0.34, 0.6, 0.02).translate(u + s * 0.24, y, 0.08), 'wood_painted_white', darker(tint, 0.82));
    for (const s of [-1, 1]) f.add(box(0.14, 2.2, 0.12).translate(u + s * 0.58, 1.1, 0.06), 'stone_travertine', 0xcfc5b3);
    f.add(box(1.3, 0.16, 0.14).translate(u, 2.2, 0.07), 'stone_travertine', 0xcfc5b3);
    if (arch) f.add(new THREE.CylinderGeometry(0.51, 0.51, 0.06, 12, 1, false, -Math.PI / 2, Math.PI).rotateX(-Math.PI / 2).translate(u, 2.28, 0.04), 'wood_painted_white', darker(tint, 0.9));
    f.add(sphere(0.035, 6, 5).translate(u + 0.36, 1.05, 0.1), 'metal_brass');
    f.add(box(1.4, 0.12, 0.34).translate(u, 0.06, 0.17), 'stone_travertine', 0xc4baa8);
  };
  const awning = (f, u, y, w, tint) => {
    const n = Math.max(4, Math.round(w / 0.3)), sw = w / n;
    for (let i = 0; i < n; i++) {
      const c = i % 2 ? 0xf6f1e4 : tint, x = u - w / 2 + (i + 0.5) * sw;
      f.add(box(sw, 0.03, 0.9).rotateX(0.42).translate(x, y - 0.18, 0.41), 'fabric_cotton', c);
      f.add(box(sw, 0.16, 0.02).translate(x, y - 0.44, 0.82), 'fabric_cotton', c);
    }
  };

  // ================================================================ houses
  /** one house. o: { base, lift, floors, style, tint, shutter, roof, ridge:'x'|'z', faces, door, shop, skipGround, jetty, pitch } */
  function house(r, o) {
    const fach = o.style === 'fach', base = o.base || 0, lift = o.lift || 0, floors = o.floors;
    const jet = (k) => (o.jetty || 0) * k;
    const wx = r.x1 - r.x0, wz = r.z1 - r.z0, cx = (r.x0 + r.x1) / 2, cz = (r.z0 + r.z1) / 2;
    const wallH = H0 + (floors - 1) * HS, top = base + lift + wallH, jt = jet(floors - 1);
    B.colliders.push({ kind: 'box', min: V(r.x0, base, r.z0), max: V(r.x1, top + 1.5, r.z1) });
    // body: ground storey (down to the ground under a lifted house), upper storeys (each jetty a little wider)
    add(rbox(wx, lift + H0, wz, 0, { mi: 1, skip: ['-y', '+y'] }).translate(cx, base + (lift + H0) / 2, cz), 'stucco', fach ? o.tint : darker(o.tint, 0.94));
    for (let k = 1; k < floors; k++) {
      const j = jet(k), y = base + lift + H0 + (k - 1) * HS;
      add(rbox(wx + 2 * j, HS, wz + 2 * j, 0, { mi: 1, skip: o.jetty ? [] : ['-y', '+y'] }).translate(cx, y + HS / 2, cz), 'stucco', o.tint);
    }
    if (fach) add(rbox(wx + 0.08, lift + 0.6, wz + 0.08, 0, { mi: 1, skip: ['-y'] }).translate(cx, base + (lift + 0.6) / 2, cz), 'wall_stone');
    else {
      add(rbox(wx + 0.06, lift + 0.85, wz + 0.06, 0, { mi: 1, skip: ['-y'] }).translate(cx, base + (lift + 0.85) / 2, cz), 'stucco', darker(o.tint, 0.72));
      for (let k = 1; k < floors; k++) add(rbox(wx + 0.12, 0.1, wz + 0.12, 0, { mi: 1 }).translate(cx, base + lift + H0 + (k - 1) * HS, cz), 'stucco', 0xf3eee2);
      add(rbox(wx + 0.26, 0.16, wz + 0.26, 0, { mi: 1 }).translate(cx, top - 0.08, cz), 'stucco', 0xf3eee2);
    }
    const ridgeZ = o.ridge === 'z';
    const span = (ridgeZ ? wx : wz) + 2 * jt, len = (ridgeZ ? wz : wx) + 2 * jt;
    const pitch = o.pitch ?? (fach ? 0.92 : 0.4), og = 0.26, ov = 0.34;
    const rise = (span / 2) * Math.tan(pitch), S = (span / 2 + ov) / Math.cos(pitch);
    // ---- faces
    for (const d of o.faces) {
      for (let k = 0; k < floors; k++) {
        if (k === 0 && o.skipGround && o.skipGround.includes(d)) continue;
        const y0 = base + lift + (k === 0 ? 0 : H0 + (k - 1) * HS), hS = k === 0 ? H0 : HS;
        const { f, w } = facade(r, d, y0, jet(k));
        if (k === 0) {
          // slots along the wall: the door takes one (the middle one on a lifted house: the street is level with it there)
          const hasDoor = o.door === d, hasShop = o.shop === d && w > 3.6;
          const ns = Math.max(1, Math.min(3, Math.floor((w - 0.3) / 1.75)));
          const slot = (i) => -w / 2 + ((i + 0.5) * w) / ns;
          const di = hasDoor ? (hasShop ? 0 : lift ? Math.floor((ns - 1) / 2) : R() < 0.5 ? 0 : ns - 1) : -1;
          if (hasDoor) door(f, hasShop ? -w / 2 + 0.95 : slot(di), o.doorTint, !fach || o.arch);
          if (hasShop) {
            const sw = Math.min(2.4, w - 2.5), su = w / 2 - 0.4 - sw / 2;
            f.add(box(sw, 1.55, 0.03).translate(su, 1.5, 0.012), 'screen_off');
            for (const s of [-1, 1]) f.add(box(0.08, 1.7, 0.09).translate(su + s * (sw / 2 + 0.04), 1.5, 0.045), 'wood_painted_white', o.doorTint);
            f.add(box(sw + 0.16, 0.08, 0.09).translate(su, 2.32, 0.045), 'wood_painted_white', o.doorTint);
            f.add(box(sw + 0.3, 0.6, 0.14).translate(su, 0.42, 0.07), 'wood_painted_white', o.doorTint);
            awning(f, su, 3.0, sw + 0.5, o.shutter);
          } else for (let i = 0; i < ns; i++) if (i !== di) win(f, slot(i), 1.75, 0.8, 1.15, { shut: !!o.shutGround, tint: o.shutter, lit: isLit(o.lit) });
          continue;
        }
        const shutU = !!o.shutUpper;
        const n = Math.max(1, Math.min(4, Math.floor((w - 0.3) / (shutU ? 1.72 : 1.38))));
        const wh = fach ? 1.15 : 1.5, yc = hS * 0.55, us = [];
        const mid = (n - 1) / 2;
        for (let i = 0; i < n; i++) {
          const u = -w / 2 + ((i + 0.5) * w) / n; us.push(u);
          const balc = !fach && k === 1 && i === Math.round(mid) && o.balcony && w > 2.4;
          if (balc) { win(f, u, 1.12, 0.85, 2.0, { shut: true, tint: o.shutter, lit: isLit(o.lit) }); f.at(u, 0.06, 0).proto(BALC); }
          else {
            win(f, u, yc, 0.8, wh, { shut: shutU, tint: o.shutter, lit: isLit(o.lit) });
            if (o.flowers && R() < (fach ? 0.62 : 0.3)) f.at(u, yc - wh / 2 - 0.24, 0).proto(FBOX, FLOWER[Math.floor(R() * FLOWER.length)]);
          }
        }
        if (fach && o.timber) {      // half-timbering: plates, posts round every window, braces in the bays
          const e = w / 2 - 0.07, ws = 0.55;
          beam(f, -w / 2, 0.08, w / 2, 0.08, 0.17); beam(f, -w / 2, hS - 0.07, w / 2, hS - 0.07, 0.14);
          beam(f, -e, 0, -e, hS); beam(f, e, 0, e, hS);
          const posts = [-e];
          for (const u of us) {
            beam(f, u - ws, 0, u - ws, hS, 0.11); beam(f, u + ws, 0, u + ws, hS, 0.11);
            beam(f, u - ws, yc - wh / 2 - 0.16, u + ws, yc - wh / 2 - 0.16, 0.1);
            if (!lo) { beam(f, u - ws, 0.1, u + ws, yc - wh / 2 - 0.2, 0.09); beam(f, u + ws, 0.1, u - ws, yc - wh / 2 - 0.2, 0.09); }
            posts.push(u - ws, u + ws);
          }
          posts.push(e);
          for (let i = 0; i < posts.length; i += 2) {      // the bays between a post pair and the next
            const a = posts[i], b = posts[i + 1];
            if (b - a > 0.5) { if ((i / 2 + k) % 2) beam(f, a, 0.1, b, hS - 0.1, 0.1); else beam(f, a, hS - 0.1, b, 0.1, 0.1); }
          }
        }
      }
    }
    // ---- gables (always closed, also toward the neighbours) + roof
    for (const d of ridgeZ ? ['n', 's'] : ['e', 'w']) {
      const { f, w } = facade(r, d, top, jt);
      f.add(polyUY([[-w / 2, 0], [w / 2, 0], [0, rise]]), 'stucco', o.tint);
      if (!o.faces.includes(d)) continue;
      if (fach && o.timber) {
        const m = 0.1;
        beam(f, -w / 2 + m, 0.05, -m * 0.3, rise - 0.12, 0.15); beam(f, w / 2 - m, 0.05, m * 0.3, rise - 0.12, 0.15);
        beam(f, -w / 2, 0.07, w / 2, 0.07, 0.15);
        const ty = rise * 0.48, tw = (w / 2) * (1 - 0.48) - 0.1;
        beam(f, -tw, ty, tw, ty, 0.12); beam(f, 0, ty, 0, rise - 0.2, 0.12);
        for (const s of [-1, 1]) { beam(f, s * tw * 0.55, 0.1, s * tw * 0.55, ty, 0.1); if (!lo) beam(f, s * tw * 0.55, ty, 0, rise * 0.82, 0.09); }
      }
      if (rise > 1.5) win(f, 0, rise * (fach ? 0.24 : 0.3), 0.55, 0.7, { lit: isLit(0.5) });
    }
    const rf = root.at(cx, top, cz, ridgeZ ? Math.PI / 2 : 0);      // local x = along the ridge
    for (const s of [1, -1]) rf.add(box(len + 2 * og, 0.1, S).rotateX(s * pitch).translate(0, rise + 0.05 - (S / 2) * Math.sin(pitch), s * (S / 2) * Math.cos(pitch)), 'roof_tile', o.roof);
    rf.add(box(len + 2 * og + 0.04, 0.1, 0.22).translate(0, rise + 0.1, 0), 'roof_tile', darker(o.roof, 0.78));
    if (o.chimney !== false) {
      const cu = (R() - 0.5) * len * 0.5, cw = span * 0.2 * (R() < 0.5 ? 1 : -1), ch = rise * 0.62 + 0.9;
      rf.add(box(0.46, ch, 0.46).translate(cu, ch / 2 + rise * 0.3, cw), 'stucco', 0xd9cdb9);
      rf.add(box(0.58, 0.09, 0.58).translate(cu, ch + rise * 0.3 + 0.04, cw), 'stone_travertine', 0xb9ae9c);
    }
    if (fach && hi && len > 4.2 && o.dormer) {      // a dormer on the long roof
      const dz = (span / 2) * 0.45, dy = rise - dz * Math.tan(pitch);
      for (const s of [1, -1]) {
        rf.add(box(0.9, 0.9, 0.9).translate(0, dy + 0.3, s * (dz + 0.15)), 'stucco', o.tint);
        rf.add(box(1.1, 0.07, 1.0).rotateZ(0.5).translate(-0.26, dy + 0.9, s * (dz + 0.15)), 'roof_tile', o.roof);
        rf.add(box(1.1, 0.07, 1.0).rotateZ(-0.5).translate(0.26, dy + 0.9, s * (dz + 0.15)), 'roof_tile', o.roof);
      }
    }
    return { top, rise };
  }

  // the blocks of src/layout-oldtown.js, cut into houses
  let palette = 0;
  for (const b of TOWN_BLOCKS) {
    const alongX = b.along === 'x', a0 = alongX ? b.x0 : b.z0, L = alongX ? b.x1 - b.x0 : b.z1 - b.z0;
    const fach = b.style === 'fach';
    const cuts = [0];
    for (let i = 1; i < b.n; i++) cuts.push(i / b.n + ((R() - 0.5) * 0.24) / b.n);
    cuts.push(1);
    const main = [...b.faces].find((d) => (alongX ? d === 's' || d === 'n' : d === 'w' || d === 'e'));
    for (let i = 0; i < b.n; i++) {
      const lo2 = a0 + L * cuts[i], hi2 = a0 + L * cuts[i + 1];
      const r = alongX ? { x0: lo2, x1: hi2, z0: b.z0, z1: b.z1 } : { x0: b.x0, x1: b.x1, z0: lo2, z1: hi2 };
      let faces = '';
      for (const d of b.faces) {
        if (alongX && ((d === 'w' && i > 0) || (d === 'e' && i < b.n - 1))) continue;
        if (!alongX && ((d === 'n' && i > 0) || (d === 's' && i < b.n - 1))) continue;
        faces += d;
      }
      const pal = fach ? FACH_WALL : MED_WALL;
      palette += 1 + Math.floor(R() * 3);
      const tint = b.crooked ? 0xf2c94c : pal[palette % pal.length];
      const floors = Math.min(4, b.floors + (R() < 0.38 ? 1 : 0));
      const cxh = (r.x0 + r.x1) / 2;
      house(r, {
        base: b.base, style: b.style, floors: b.crooked ? 3 : floors, tint,
        lift: b.step ? Math.max(0, Math.min(UP, (UP * (cxh - 0)) / 10)) : 0,
        shutter: SHUTTER[Math.floor(R() * SHUTTER.length)], shutGround: fach ? R() < 0.7 : true, shutUpper: !fach,      // (timber frames the upper windows)
        roof: ROOFS[Math.floor(R() * ROOFS.length)], doorTint: [0x6b4a34, 0x2f5d4a, 0x7a2f2f, 0x2f4a6b, 0x8a6a3a][Math.floor(R() * 5)],
        ridge: b.ridge || (fach ? (alongX ? 'z' : 'x') : (alongX ? 'x' : 'z')),
        faces, door: main, shop: !b.step && R() < (fach ? 0.5 : 0.4) ? main : null, arch: R() < 0.4,
        timber: fach, flowers: true, balcony: !fach && R() < 0.7, dormer: R() < 0.5,
        jetty: b.crooked ? 0.2 : 0, pitch: b.crooked ? 1.02 : undefined,
        skipGround: b.crooked ? 'n' : b.id === 's4' || b.id === 's7' ? (i === b.n - 1 ? 'e' : '') : '',      // (walls that stand in a slope / against the hill)
      });
    }
  }

  // ================================================================ landmarks
  {      // ---- TOWN HALL: an arcade along the square, two storeys over it, a steep roof with a clock turret
    const T = TOWN_HALL, w = T.x1 - T.x0, zf = T.z1, zb = T.z1 - T.arcade, HG = UP, HU = 6.2, topY = HG + HU;
    const CREAM = 0xf2e7cf, RED = 0x9c3b2e;
    add(rbox(w, HG, zb - T.z0, 0, { mi: 1, skip: ['-y', '+y'] }).translate((T.x0 + T.x1) / 2, HG / 2, (T.z0 + zb) / 2), 'stucco', CREAM);
    solid(T.x0, 0, T.z0, T.x1, topY + 2, zb);
    add(rbox(w, HU, zf - T.z0, 0, { mi: 1, skip: ['+y'] }).translate((T.x0 + T.x1) / 2, HG + HU / 2, (T.z0 + zf) / 2), 'stucco', CREAM);
    solid(T.x0, HG, zb, T.x1, topY + 2, zf);
    const bays = 5, bw = w / bays, ops = [];
    for (let i = 0; i < bays; i++) ops.push({ u0: i * bw + 0.42, u1: (i + 1) * bw - 0.42, spring: 1.75 });
    add(archWall(w, 0, HG, 0.32, ops).translate(T.x0, 0, zf - 0.32), 'wall_stone');
    for (let i = 0; i <= bays; i++) { const x = T.x0 + i * bw; solid(Math.max(T.x0, x - 0.42), 0, zf - 0.32, Math.min(T.x1, x + 0.42), HG, zf); }
    const F = facade({ x0: T.x0, x1: T.x1, z0: T.z0, z1: zf }, 's', HG);
    for (let k = 0; k < 2; k++) for (let i = 0; i < bays; i++) {
      const u = -w / 2 + (i + 0.5) * bw;
      win(F.f, u, 1.6 + k * 3.0, 1.0, 1.7, { shut: true, tint: RED, lit: (i + k) % 2 === 0 });
      if (k === 0) F.f.at(u, 0.5, 0).proto(FBOX, FLOWER[i % FLOWER.length]);
    }
    for (const y of [0.05, 3.05, HU - 0.08]) F.f.add(box(w + 0.1, 0.16, 0.1).translate(0, y, 0.05), 'stone_travertine', 0xcfc5b3);
    // back wall of the arcade: shop doors and windows
    const A = facade({ x0: T.x0, x1: T.x1, z0: T.z0, z1: zb }, 's', 0);
    for (let i = 0; i < bays; i++) { const u = -w / 2 + (i + 0.5) * bw; if (i % 2) door(A.f, u, 0x6b4a34, true); else win(A.f, u, 1.6, 1.3, 1.5, { lit: true }); }
    // roof (ridge along x) + stepped gables at both ends + the clock turret
    const span = zf - T.z0, pitch = 0.95, rise = (span / 2) * Math.tan(pitch), S = (span / 2 + 0.3) / Math.cos(pitch), zc = (T.z0 + zf) / 2, xc = (T.x0 + T.x1) / 2;
    for (const s of [1, -1]) add(box(w + 0.2, 0.1, S).rotateX(s * pitch).translate(xc, topY + rise + 0.05 - (S / 2) * Math.sin(pitch), zc + s * (S / 2) * Math.cos(pitch)), 'roof_tile', 0xa64a30);
    add(box(w + 0.24, 0.1, 0.22).translate(xc, topY + rise + 0.1, zc), 'roof_tile', 0x8e4a37);
    for (const d of ['e', 'w']) {
      const G = facade({ x0: T.x0, x1: T.x1, z0: T.z0, z1: zf }, d, topY);
      const steps = 4;
      for (let i = 0; i < steps; i++) { const hw = (span / 2) * (1 - i / steps), y1 = rise * ((i + 1) / steps) + 0.25; G.f.add(box(2 * hw + 0.1, y1, 0.3).translate(0, y1 / 2, -0.12), 'stucco', CREAM); }
    }
    const turret = root.at(xc, topY + rise * 0.55, zf - 0.6, 0);
    turret.add(box(2.2, 3.2, 1.4).translate(0, 1.6, 0), 'stucco', CREAM);
    turret.add(pyramid(1.75, 2.4).translate(0, 4.4, 0), 'roof_tile', 0x8e4a37);
    turret.add(sphere(0.16, 10, 8).translate(0, 5.75, 0), 'metal_brass');
    turret.add(cyl(0.72, 0.72, 0.05, 20).rotateX(Math.PI / 2).translate(0, 2.0, 0.72), 'plastic', 0xf6f1e4);
    turret.add(cyl(0.8, 0.8, 0.04, 20).rotateX(Math.PI / 2).translate(0, 2.0, 0.705), 'metal_brass');
    turret.add(box(0.05, 0.5, 0.02).translate(0, 2.22, 0.79), 'metal_black'); turret.add(box(0.36, 0.05, 0.02).translate(0.16, 2.0, 0.79), 'metal_black');
    // flags on the facade
    for (const s of [-1, 1]) {
      const fx = s * (w / 2 - 1.3);
      F.f.add(cyl(0.025, 0.025, 1.6, 6).rotateX(Math.PI / 3).translate(fx, HU - 2.4, 0.05), 'metal_black');
      F.f.add(box(0.03, 1.0, 0.7).translate(fx, HU - 2.25, 0.95), 'fabric_cotton', s < 0 ? 0xc9413a : 0x2f6fb0);
    }
  }
  {      // ---- GATE TOWER in the west wall: a closed timber gate at the outer end of the passage, clocks, a steep roof
    const G = GATE_TOWER, [p0, p1] = G.pass, xc = (G.x0 + G.x1) / 2, zc = (G.z0 + G.z1) / 2, wx = G.x1 - G.x0, wz = G.z1 - G.z0, HP = 4.4;
    const WALL = 0xe9dcc0;
    stone(G.x0, 0, G.z0, G.x1, HP, p0, ['-y', '+y']); stone(G.x0, 0, p1, G.x1, HP, G.z1, ['-y', '+y']);
    solid(G.x0, 0, G.z0, G.x1, HP, p0); solid(G.x0, 0, p1, G.x1, HP, G.z1);
    add(rbox(wx, G.h - HP, wz, 0, { mi: 1 }).translate(xc, (HP + G.h) / 2, zc), 'stucco', WALL);
    solid(G.x0, HP, G.z0, G.x1, G.h + 3, G.z1);
    // arch rings on both faces + the gate leaves
    for (const x of [G.x1 + 0.02, G.x0 - 0.02]) add(archWall(p1 - p0 + 0.9, 0, HP, 0.3, [{ u0: 0.45, u1: p1 - p0 + 0.45, spring: 2.6 }]).rotateY(-Math.PI / 2).translate(x + (x > xc ? 0.28 : 0), 0, p0 - 0.45), 'wall_stone');
    add(box(0.16, 4.3, p1 - p0).translate(X0 - 0.9, 2.15, (p0 + p1) / 2), 'wood_oak');
    for (const y of [0.7, 2.0, 3.3]) add(box(0.2, 0.1, p1 - p0).translate(X0 - 0.86, y, (p0 + p1) / 2), 'metal_black');
    add(box(0.2, 4.3, 0.06).translate(X0 - 0.86, 2.15, (p0 + p1) / 2), 'metal_black');
    solid(X0 - 1.0, 0, p0, X0 - 0.8, HP, p1);
    // upper part: bands, clock faces east + west, windows, roof
    for (const y of [HP + 0.1, G.h - 2.6, G.h - 0.1]) add(rbox(wx + 0.16, 0.2, wz + 0.16, 0, { mi: 1 }).translate(xc, y, zc), 'stone_travertine', 0xcfc5b3);
    for (const d of ['e', 'w']) {
      const F = facade({ x0: G.x0, x1: G.x1, z0: G.z0, z1: G.z1 }, d, 0);
      F.f.add(cyl(1.1, 1.1, 0.05, 28).rotateX(Math.PI / 2).translate(0, G.h - 4.4, 0.03), 'plastic', 0xf6f1e4);
      F.f.add(cyl(1.22, 1.22, 0.04, 28).rotateX(Math.PI / 2).translate(0, G.h - 4.4, 0.012), 'metal_brass');
      F.f.add(box(0.07, 0.8, 0.02).translate(0, G.h - 4.05, 0.07), 'metal_black'); F.f.add(box(0.55, 0.07, 0.02).translate(0.25, G.h - 4.4, 0.07), 'metal_black');
      for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; F.f.add(box(0.05, 0.16, 0.02).rotateZ(-a).translate(Math.sin(a) * 0.92, G.h - 4.4 + Math.cos(a) * 0.92, 0.06), 'metal_black'); }
      win(F.f, 0, HP + 2.4, 0.8, 1.3, { shut: true, tint: 0x7a2e2e, lit: true });
      win(F.f, -0.9, G.h - 1.4, 0.6, 0.9, { lit: true }); win(F.f, 0.9, G.h - 1.4, 0.6, 0.9, {});
    }
    add(pyramid(wx * 0.78, 5.6).translate(xc, G.h + 2.8, zc), 'roof_tile', 0x8e4a37);
    add(cyl(0.05, 0.08, 1.4, 6).translate(xc, G.h + 5.4, zc), 'metal_brass'); add(sphere(0.2, 10, 8).translate(xc, G.h + 6.9, zc), 'metal_brass');
    // the town wall north + south of the tower, with battlements
    for (const [za, zb] of [[Z0 - 2, G.z0], [G.z1, NQ + 1.2]]) {
      stone(X0 - 0.9, 0, za, X0, 5.2, zb, ['-y']);
      solid(X0 - 0.9, 0, za, X0, 6, zb);
      const n = Math.round((zb - za) / 1.1);
      for (let i = 0; i < n; i += 2) add(box(0.9, 0.7, (zb - za) / n).translate(X0 - 0.45, 5.55, za + ((i + 0.5) * (zb - za)) / n), 'wall_stone');
    }
  }
  {      // ---- CHURCH on the upper square: nave, an onion-domed tower on its west front
    const C = CHURCH, T = C.tower, WHT = 0xf5f0e4, y = UP;
    const hN = 6.4, wx = C.x1 - C.x0, wz = C.z1 - C.z0, xc = (C.x0 + C.x1) / 2, zc = (C.z0 + C.z1) / 2;
    add(rbox(wx, hN, wz, 0, { mi: 1, skip: ['-y', '+y'] }).translate(xc, y + hN / 2, zc), 'stucco', WHT);
    solid(C.x0, y, C.z0, C.x1, y + hN + 4, C.z1);
    const pitch = 0.85, span = wx, rise = (span / 2) * Math.tan(pitch), S = (span / 2 + 0.3) / Math.cos(pitch);
    const rf = root.at(xc, y + hN, zc, Math.PI / 2);
    for (const s of [1, -1]) rf.add(box(wz + 0.5, 0.1, S).rotateX(s * pitch).translate(0, rise + 0.05 - (S / 2) * Math.sin(pitch), s * (S / 2) * Math.cos(pitch)), 'roof_tile', 0x8e4a37);
    for (const d of ['n', 's']) facade({ x0: C.x0, x1: C.x1, z0: C.z0, z1: C.z1 }, d, y + hN).f.add(polyUY([[-wx / 2, 0], [wx / 2, 0], [0, rise]]), 'stucco', WHT);
    const Wf = facade({ x0: C.x0, x1: C.x1, z0: C.z0, z1: C.z1 }, 'w', y);
    for (const u of [-3.2, 3.2]) { Wf.f.add(box(0.9, 3.0, 0.03).translate(u, 3.2, 0.012), 'screen_off'); Wf.f.add(new THREE.CylinderGeometry(0.45, 0.45, 0.03, 14, 1, false, -Math.PI / 2, Math.PI).rotateX(-Math.PI / 2).translate(u, 4.7, 0.012), 'screen_off'); }
    const Sf = facade({ x0: C.x0, x1: C.x1, z0: C.z0, z1: C.z1 }, 's', y);
    door(Sf.f, 0, 0x6b4a34, true);
    Sf.f.add(cyl(0.7, 0.7, 0.04, 20).rotateX(Math.PI / 2).translate(0, 4.6, 0.02), 'screen_off');
    Sf.f.add(new THREE.TorusGeometry(0.74, 0.07, 6, 24).translate(0, 4.6, 0.04), 'stone_travertine', 0xcfc5b3);
    // tower
    const tx = (T.x0 + T.x1) / 2, tz = (T.z0 + T.z1) / 2, tw = T.x1 - T.x0, hT = 11.5;
    add(rbox(tw, hT, T.z1 - T.z0, 0, { mi: 1, skip: ['-y'] }).translate(tx, y + hT / 2, tz), 'stucco', WHT);
    solid(T.x0, y, T.z0, T.x1, y + hT + 4, T.z1);
    for (const yy of [y + 4, y + hT - 2.4, y + hT - 0.1]) add(rbox(tw + 0.14, 0.18, tw + 0.14, 0, { mi: 1 }).translate(tx, yy, tz), 'stone_travertine', 0xcfc5b3);
    const TW = facade({ x0: T.x0, x1: T.x1, z0: T.z0, z1: T.z1 }, 'w', y);
    door(TW.f, 0, 0x5a3b2c, true);
    for (const d of ['w', 'n', 's']) {
      const F = facade({ x0: T.x0, x1: T.x1, z0: T.z0, z1: T.z1 }, d, y);
      F.f.add(box(0.7, 1.5, 0.03).translate(0, hT - 1.3, 0.012), 'screen_off');
      F.f.add(cyl(0.62, 0.62, 0.04, 20).rotateX(Math.PI / 2).translate(0, 6.6, 0.025), 'plastic', 0xf6f1e4);
      F.f.add(new THREE.TorusGeometry(0.64, 0.05, 5, 24).translate(0, 6.6, 0.04), 'metal_brass');
      F.f.add(box(0.045, 0.46, 0.02).translate(0, 6.8, 0.06), 'metal_black'); F.f.add(box(0.32, 0.045, 0.02).translate(-0.14, 6.6, 0.06), 'metal_black');
    }
    const dome = lathe([[1.75, 0], [1.9, 0.25], [1.95, 0.7], [1.7, 1.35], [1.05, 2.0], [0.5, 2.5], [0.28, 3.0], [0.2, 3.5], [0, 3.9]], hi ? 20 : 12);
    add(dome.translate(tx, y + hT, tz), 'plastic', 0x4f8f7a);
    add(cyl(0.035, 0.035, 0.9, 6).translate(tx, y + hT + 3.9, tz), 'metal_brass'); add(box(0.5, 0.05, 0.05).translate(tx, y + hT + 4.5, tz), 'metal_brass');
  }
  // the cellar tavern in the hill, at the end of the lower street: an arched door between two lit windows
  {
    const cf = facade({ x0: 10, x1: 30, z0: -13.8, z1: -10.2 }, 'w', 0);
    door(cf.f, 0, 0x6b4a34, true); win(cf.f, -1.25, 1.7, 0.6, 0.8, { lit: true }); win(cf.f, 1.25, 1.7, 0.6, 0.8, { lit: true });
    cf.f.add(box(1.7, 0.4, 0.06).translate(0, 2.9, 0.04), 'wood_walnut'); cf.f.add(box(1.5, 0.24, 0.02).translate(0, 2.9, 0.08), 'metal_brass');
  }
  // closing walls where a street ends at the edge of the map
  {
    stone(X0 - 0.5, 0, 12.6, X0, 4.6, 16);                             // west end of the long alley
    stone(-14.4, 0, Z1, -3.6, 5.2, Z1 + 0.5);                          // south side of the little piazza
    stone(-21.4, 0, Z1, -18, 4.6, Z1 + 0.5);                           // south end of the west lane
    // tiled copings, and on the piazza wall a fountain niche under ivy
    add(box(0.9, 0.1, 3.8).translate(X0 - 0.25, 4.65, 14.3), 'roof_tile', 0xa64a30); add(box(11.2, 0.1, 0.9).translate(-9, 5.25, Z1 + 0.25), 'roof_tile', 0xa64a30); add(box(3.8, 0.1, 0.9).translate(-19.7, 4.65, Z1 + 0.25), 'roof_tile', 0xa64a30);
    const pf = root.at(-9, 0, Z1, Math.PI);      // (faces north, into the piazza)
    pf.add(archWall(3.2, 0, 3.4, 0.22, [{ u0: 0.6, u1: 2.6, spring: 1.6 }]).translate(-1.6, 0, 0), 'stone_travertine', 0xdcd3c2);
    pf.add(new THREE.CylinderGeometry(0.95, 0.8, 0.6, 12, 1, false, -Math.PI / 2, Math.PI).translate(0, 0.3, 0.02), 'stone_travertine', 0xcfc5b3);
    pf.add(new THREE.CylinderGeometry(0.82, 0.82, 0.03, 12, 1, false, -Math.PI / 2, Math.PI).translate(0, 0.5, 0.02), 'water_pool');
    pf.add(sphere(0.14, 8, 6).translate(0, 1.5, 0.08), 'metal_brass'); pf.add(cyl(0.02, 0.02, 0.3, 5).rotateX(Math.PI / 2).translate(0, 1.44, 0.08), 'metal_brass');
    solid(-9.95, 0, Z1 - 0.95, -8.05, 0.6, Z1);
    const ivy = rng(77);
    for (let i = 0; i < (lo ? 14 : 40); i++) {
      const u = (ivy() - 0.5) * 10.4, y = 1.2 + ivy() * 3.9, s = 0.35 + ivy() * 0.5;
      if (Math.abs(u) < 1.7 && y < 3.5) continue;
      pf.add(sphere(s, 6, 4).scale(1, 0.8, 0.22).translate(u, y, 0.06), 'plant_leaf', [0x3f7a3a, 0x4f8a45, 0x356b34][i % 3]);
    }
  }
  {
    stone(X1, 0, SQ - 3.2, X1 + 0.5, UP + 1, SQ + 0.2);                // east end of the south quay
    stone(X0 - 0.9, 0, NQ + 1.2, X0, 3.0, RIVER.z0);                   // west end of the north quay
    stone(X0 - 0.5, 0, RIVER.z1, X0, 3.0, SQ + 0.2);
  }
  // the edge of the map: nobody leaves (the houses and walls stand right on it)
  unseen(X0 - 0.4, 0, Z0 - 0.4, X1 + 0.4, 20, Z0); unseen(X0 - 0.4, 0, Z1, X1 + 0.4, 20, Z1 + 0.4);
  unseen(X0 - 0.4, 0, Z0, X0, 20, Z1); unseen(X1, 0, Z0, X1 + 0.4, 20, Z1);

  // ================================================================ backdrop: more town, a castle on the hill, hills
  {
    const RB = rng(4242);
    const far = (x0, z0, x1, z1, h, tint, roof, ridgeZ, y = 0, face = null) => {
      const wx = x1 - x0, wz = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
      add(rbox(wx, h, wz, 0, { mi: 1, skip: ['-y', '+y'] }).translate(cx, y + h / 2, cz), 'stucco', tint);
      if (face && !lo) {      // windows on the side that looks at the town
        const { f, w } = facade({ x0, x1, z0, z1 }, face, y), n = Math.max(1, Math.floor(w / 1.9)), sh = SHUTTER[Math.floor(RB() * SHUTTER.length)];
        for (let yy = h - 1.6; yy > 3.4; yy -= 2.8) for (let i = 0; i < n; i++) win(f, -w / 2 + ((i + 0.5) * w) / n, yy, 0.8, 1.3, { shut: true, tint: sh, lit: RB() < 0.42 });
      }
      const span = ridgeZ ? wx : wz, len = ridgeZ ? wz : wx, pitch = 0.85, rise = (span / 2) * Math.tan(pitch), S = (span / 2 + 0.2) / Math.cos(pitch);
      const rf = root.at(cx, y + h, cz, ridgeZ ? Math.PI / 2 : 0);
      for (const s of [1, -1]) rf.add(box(len + 0.3, 0.1, S).rotateX(s * pitch).translate(0, rise + 0.05 - (S / 2) * Math.sin(pitch), s * (S / 2) * Math.cos(pitch)), 'roof_tile', roof);
      for (const d of ridgeZ ? ['n', 's'] : ['e', 'w']) facade({ x0, x1, z0, z1 }, d, y + h).f.add(polyUY([[-span / 2, 0], [span / 2, 0], [0, rise]]), 'stucco', tint);
    };
    const row = (xa, xb, z0, z1, hMin, y, pal, ridgeZ, face) => {
      let x = xa;
      while (x < xb - 2) {
        const w = Math.min(xb - x, 3.6 + RB() * 2.8);
        far(x, z0, x + w, z1, hMin + RB() * 3.2, pal[Math.floor(RB() * pal.length)], ROOFS[Math.floor(RB() * ROOFS.length)], ridgeZ, y, face);
        x += w;
      }
    };
    const k = lo ? 1 : 2;
    // north: the town climbs the castle hill in rows
    for (let i = 0; i < k + 1; i++) row(X0 - 8 + i * 3, X1 + 10, Z0 - 9 - i * 9, Z0 - 2.5 - i * 9, 7 + i * 1.5, i * 2.6, FACH_WALL, true, i ? null : 's');
    // south, west and east: roofs behind the last houses
    for (let i = 0; i < k; i++) row(X0 - 10, X1 + 10, Z1 + 2.5 + i * 9, Z1 + 9 + i * 9, 8 + i * 2, i * 1.5, MED_WALL, false, i ? null : 'n');
    for (const s of [-1, 1]) for (let i = 0; i < k; i++) {
      let z = Z0 - 4;
      while (z < Z1 + 4) {
        const w = 4 + RB() * 3; if (Math.abs(z + w / 2) < 6.5) { z += w; continue; }      // not across the river
        const xa = s < 0 ? X0 - 8.5 - i * 8 : X1 + 2.5 + i * 8;
        far(xa, z, xa + 6, z + w, 8 + RB() * 4 + (s > 0 ? UP : 0), (z < 0 ? FACH_WALL : MED_WALL)[Math.floor(RB() * 8)], ROOFS[Math.floor(RB() * ROOFS.length)], false, 0, i ? null : s < 0 ? 'e' : 'w');
        z += w;
      }
    }
    // far bridges over the river, both ways
    for (const x of [X0 - 26, X1 + 30]) {
      const wall = archWall(7, RIVER.bedY, 1.4, 3.0, [{ u0: 0.5, u1: 3.2, spring: RIVER.waterY }, { u0: 3.8, u1: 6.5, spring: RIVER.waterY }]);
      add(wall.rotateY(-Math.PI / 2).translate(x, 0, RIVER.z0), 'wall_stone');
    }
    // the castle hill (north-east) and the round hills all around
    const hill = (x, z, r, h, tint) => add(uvm(new THREE.SphereGeometry(r, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2), r * 6, r * 1.5).scale(1, h / r, 1).translate(x, -1, z), 'stucco', tint);
    hill(34, -96, 62, 30, 0x5f8a56);
    for (let i = 0; i < 11; i++) { const a = (i / 11) * Math.PI * 2 + 0.4, rr = 150 + RB() * 30; hill(Math.cos(a) * rr, Math.sin(a) * rr, 60 + RB() * 40, 16 + RB() * 22, [0x6f9a66, 0x7da672, 0x64905e][i % 3]); }
    const cs = root.at(34, 27.5, -96, 0.3);      // the castle: keep, towers with pointed roofs, walls
    const CW = 0xf2ecde, CR = 0x3f6f9a;
    cs.add(box(13, 9, 8).translate(0, 4.5, 0), 'stucco', CW); cs.add(box(13.6, 1.2, 8.6).translate(0, 9.3, 0), 'stucco', CW);
    cs.add(box(6, 6, 6).translate(-1, 12, 0), 'stucco', CW); cs.add(pyramid(4.8, 5).translate(-1, 17.5, 0), 'plastic', CR);
    for (const [tx, tz, th, tr] of [[-7, 4.2, 17, 1.9], [7, 4.2, 15, 1.7], [7, -4.2, 20, 2.0], [-7, -4.2, 14, 1.6], [2.5, 4.4, 22, 1.4]]) {
      cs.add(cyl(tr, tr * 1.08, th, 12).translate(tx, 0, tz), 'stucco', CW);
      cs.add(cyl(tr * 1.18, tr * 1.18, 0.7, 12).translate(tx, th - 0.4, tz), 'stucco', CW);
      cs.add(new THREE.ConeGeometry(tr * 1.3, tr * 3.4, 12, 1).translate(tx, th + 0.3 + tr * 1.7, tz), 'plastic', CR);
    }
    for (const [wx2, wz2, ww, wd] of [[0, 9, 26, 1.2], [-13, 2, 1.2, 15], [13, 2, 1.2, 15]]) cs.add(box(ww, 5, wd).translate(wx2, 2.5, wz2), 'stucco', CW);
  }

  // ================================================================ finalize
  const stats = B.finalize(group);
  group.updateMatrixWorld(true);
  if (scene) scene.add(group);
  const rooms = ROOMS.map((r) => {
    const floorY = FLOOR_Y[r.level];
    return { ...r, floorY, ceilY: floorY + 8, bounds: { min: V(r.x0, floorY, r.z0), max: V(r.x1, floorY + 8, r.z1) }, center: V((r.x0 + r.x1) / 2, floorY, (r.z0 + r.z1) / 2), doors: [], lights: 0 };
  });
  const spawnPoints = TOWN_SPAWN.map(([x, z]) => V(x, 0, z));
  const info = { tris: stats.tris, drawCalls: stats.meshes + 1, meshes: stats.meshes, colliders: B.colliders.length, surfaces: B.surfaces.length, buildMs: Math.round(performance.now() - t0) };
  // the river drifts east: slide the water's ripple map
  const wm = water.material, flow = wm.normalMap ? wm.normalMap.clone() : null;
  if (flow) { flow.needsUpdate = true; wm.normalMap = flow; }
  return {
    group, colliders: B.colliders, rooms, surfaces: B.surfaces, glass: [], spawnPoints,
    doors: [], niches: [], lights: [], glazing: [], frontDoor: null, features: {}, water, info,
    update(dt) { if (flow) flow.offset.x -= dt * 0.035; },
  };
}
