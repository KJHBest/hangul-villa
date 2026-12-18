// Floors (per-room finishes), the upper slab (with exposed edges + downstand beams at the void), suspended ceilings with
// perimeter cove-light slots, linear diffuser slots and downlights, the flat roof with a deep timber soffit overhang.
// Emits floor colliders (a thin box per room), ceiling/roof colliders, floor surfaces and light spots.
import { FLOOR_Y, SLAB, ROOMS, UPPER_SLAB, STAIRWELL_HOLE, STAIRS, FOOT } from '../layout.js';
import { STAGE } from '../stage.js';
import { boxCollider, rectSubAll, rectInset, V } from './builder.js';
import { face } from './walls.js';

export const CEIL = { ground: 3.0, upper: 6.6, roof: 6.8, roofTop: 7.12 };
const SLAB_BOT = FLOOR_Y[1] - SLAB; // 3.15

const FLOOR_MAT = {
  living: 'floor_oak', kitchen: 'floor_terrazzo', bedroom: 'floor_oak', bath: 'floor_tile_bath', den: 'floor_oak',
  foyer: 'floor_marble', hall: 'floor_oak', kids: 'floor_carpet', study: 'floor_oak', master: 'floor_oak',
  // school
  gym: 'floor_oak', cafeteria: 'floor_terrazzo', nurse: 'floor_terrazzo', classroom: 'floor_oak', entrance: 'floor_terrazzo',
  corridor: 'floor_terrazzo', lab: 'floor_terrazzo', library: 'floor_carpet', office: 'floor_oak',
};
export function floorMat(room) {
  if (room.id === 'stairHall' && room.type === 'hall') return 'floor_marble';
  return FLOOR_MAT[room.type] || 'floor_oak';
}
const VILLA = STAGE === 'villa';
const near = (a, b) => Math.abs(a - b) < 1e-6;
const onFootX = (v) => near(v, FOOT.x0) || near(v, FOOT.x1), onFootZ = (v) => near(v, FOOT.z0) || near(v, FOOT.z1);
/** room rect inset to the inside of its walls (exterior 0.15 + margin, interior 0.07 + margin). */
export function innerRect(r, margin = 0.01) {
  return {
    x0: r.x0 + (onFootX(r.x0) ? 0.15 : 0.07) + margin, x1: r.x1 - (onFootX(r.x1) ? 0.15 : 0.07) - margin,
    z0: r.z0 + (onFootZ(r.z0) ? 0.15 : 0.07) + margin, z1: r.z1 - (onFootZ(r.z1) ? 0.15 : 0.07) - margin,
  };
}
const HOLE = STAIRWELL_HOLE;
const rr = (r) => ({ x0: r.x0, x1: r.x1, z0: r.z0, z1: r.z1 });
/** world y of each room's (suspended) ceiling, filled by buildFloors */
export const ceilY = { living: 6.8 };

export function buildFloors(ctx) {
  const { B, colliders, surfaces, Q, lights, features } = ctx;
  const detail = Q ? Q.decorDetail : 1;

  // ---------------------------------------------------------------- floors per room
  for (const r of ROOMS) {
    const y = FLOOR_Y[r.level];
    const rects = r.level === 1 ? rectSubAll([rr(r)], [HOLE]) : [rr(r)];
    const m = floorMat(r);
    for (const q of rects) {
      face(B, m, 'y', 1, y, q.x0, q.x1, q.z0, q.z1);
      colliders.push(boxCollider([q.x0, y - (r.level ? SLAB : 0.3), q.z0], [q.x1, y, q.z1]));
    }
    // surfaces: inside the walls, minus stairs / feature wall + hearth / stairwell hole
    const holes = [];
    if (r.level === 1) holes.push({ x0: HOLE.x0 - 0.12, x1: HOLE.x1 + 0.12, z0: HOLE.z0 - 0.3, z1: HOLE.z1 + 0.12 });
    if (r.id === 'stairHall') holes.push({ x0: STAIRS.x0 - 0.1, x1: STAIRS.x1 + 0.15, z0: -8.5, z1: STAIRS.z1 + 0.1 });
    if (!VILLA && r.id === 'landing') holes.push({ x0: STAIRS.x0 - 0.12, x1: STAIRWELL_HOLE.x1 + 0.12, z0: -8.5, z1: STAIRWELL_HOLE.z1 + 0.12 });
    if (r.id === 'living' && features.livingExclude) holes.push(...features.livingExclude);
    if (r.id === 'kitchen' && features.kitchenExclude) holes.push(...features.kitchenExclude);
    if (r.type === 'bath' && features.bathExclude) holes.push(...features.bathExclude.filter((h) => h.room === r.id));
    for (const q of rectSubAll([innerRect(r)], holes)) {
      if (q.x1 - q.x0 < 0.3 || q.z1 - q.z0 < 0.3) continue;
      surfaces.push({ room: r.id, kind: 'floor', min: V(q.x0, y, q.z0), max: V(q.x1, y, q.z1), floorLevel: r.level });
    }
  }

  // ---------------------------------------------------------------- upper slab: underside per ground room + exposed edges
  const slabRects = rectSubAll(UPPER_SLAB.map(rr), [HOLE]);
  const inSlab = (x, z) => slabRects.some((q) => x > q.x0 && x < q.x1 && z > q.z0 && z < q.z1);
  const inWallZone = (x, z) => x < FOOT.x0 + 0.16 || x > FOOT.x1 - 0.16 || z < FOOT.z0 + 0.16 || z > FOOT.z1 - 0.16;
  const ground = ROOMS.filter((r) => r.level === 0);
  for (const q of slabRects) {
    for (const g of ground) {
      const x0 = Math.max(q.x0, g.x0), x1 = Math.min(q.x1, g.x1), z0 = Math.max(q.z0, g.z0), z1 = Math.min(q.z1, g.z1);
      if (x1 - x0 < 1e-4 || z1 - z0 < 1e-4) continue;
      face(B, g.id === 'living' ? 'ceiling_wood' : 'ceiling_plaster', 'y', -1, SLAB_BOT, x0, x1, z0, z1);
    }
    // edges
    const edges = [
      ['x', 1, q.x1, q.z0, q.z1, (a) => [q.x1 + 0.05, a]], ['x', -1, q.x0, q.z0, q.z1, (a) => [q.x0 - 0.05, a]],
      ['z', 1, q.z1, q.x0, q.x1, (a) => [a, q.z1 + 0.05]], ['z', -1, q.z0, q.x0, q.x1, (a) => [a, q.z0 - 0.05]],
    ];
    for (const [ax, s, cc, a0, a1, P] of edges) {
      const [px, pz] = P((a0 + a1) / 2);
      if (inSlab(px, pz) || inWallZone(px, pz)) continue;
      face(B, 'wall_plaster', ax, s, cc, a0, a1, SLAB_BOT, FLOOR_Y[1]);
    }
  }
  // downstand beams along the living void edges (gallery edge z=-0.8, corridor edge x=0)
  if (VILLA) {
    B.box('wall_plaster', [-11.85, 2.95, -1.0], [0.2, SLAB_BOT, -0.8], { skip: { py: true } });
    B.box('wall_plaster', [0, 2.95, -0.8], [0.2, SLAB_BOT, 0.9], { skip: { py: true } });
  }

  // ---------------------------------------------------------------- suspended ceilings with cove slots
  const panel = (rect, yb, yt, room) => {
    const { x0, x1, z0, z1 } = rect;
    if (x1 - x0 < 0.4 || z1 - z0 < 0.4) return;
    B.box('ceiling_plaster', [x0, yb, z0], [x1, yt, z1], { skip: { py: true } });
    // LED band hidden in the slot, along the top edge of the panel
    // (a taller, softer strip: a 2 cm one aliased into a dotted line of bloom sparkles from across the room)
    const a = yt - 0.06, b = yt - 0.012, LED = { key: 'led_strip', ov: { emissiveIntensity: 1.5 } };
    B.box(LED, [x0 - 0.006, a, z0 + 0.02], [x0, b, z1 - 0.02]); B.box(LED, [x1, a, z0 + 0.02], [x1 + 0.006, b, z1 - 0.02]);
    B.box(LED, [x0 + 0.02, a, z0 - 0.006], [x1 - 0.02, b, z0]); B.box(LED, [x0 + 0.02, a, z1], [x1 - 0.02, b, z1 + 0.006]);
    lights.push({ kind: 'cove', room: room.id, level: room.level, min: V(x0, a, z0), max: V(x1, b, z1) });
  };
  const slotsAndDownlights = (rect, yb, room, opts = {}) => {
    const { x0, x1, z0, z1 } = rect;
    const along = (x1 - x0) >= (z1 - z0) ? 'x' : 'z';
    const len = along === 'x' ? x1 - x0 : z1 - z0, wid = along === 'x' ? z1 - z0 : x1 - x0;
    const slots = [];
    if (opts.slots !== false && wid > 2.2 && len > 2.4) {
      for (const f of wid > 4.5 ? [0.22, 0.78] : [0.5]) {
        const L0 = 0.6, L1 = len - 0.6;
        const cpos = (along === 'x' ? z0 : x0) + f * wid;
        const mn = along === 'x' ? [x0 + L0, yb - 0.004, cpos - 0.02] : [cpos - 0.02, yb - 0.004, z0 + L0];
        const mx = along === 'x' ? [x0 + L1, yb + 0.001, cpos + 0.02] : [cpos + 0.02, yb + 0.001, z0 + L1];
        // recessed linear LED profile: dark trim with a warm diffuser strip (dusk: the lights are on)
        B.box('frame_black', mn, mx, { skip: { py: true } });
        const lm = along === 'x' ? [mn[0] + 0.03, yb - 0.006, cpos - 0.011] : [cpos - 0.011, yb - 0.006, mn[2] + 0.03];
        const lx = along === 'x' ? [mx[0] - 0.03, yb - 0.0035, cpos + 0.011] : [cpos + 0.011, yb - 0.0035, mx[2] - 0.03];
        B.box({ key: 'led_strip', ov: { emissiveIntensity: 1.6 } }, lm, lx, { skip: { py: true } });
        slots.push(cpos);
        lights.push({ kind: 'diffuser', room: room.id, level: room.level, min: V(...mn), max: V(...mx) });
      }
    }
    if (detail < 0.3 || opts.downlights === false) return;
    const sp = opts.spacing || 1.7;
    const nL = Math.max(1, Math.floor((len - 0.6) / sp)), nW = Math.max(1, Math.floor((wid - 0.6) / sp));
    for (let i = 0; i < nL; i++) for (let j = 0; j < nW; j++) {
      const a = (along === 'x' ? x0 : z0) + (i + 0.5) * len / nL;
      const bpos = (along === 'x' ? z0 : x0) + (j + 0.5) * wid / nW;
      if (slots.some((sc) => Math.abs(sc - bpos) < 0.35)) continue;
      const x = along === 'x' ? a : bpos, z = along === 'x' ? bpos : a;
      B.box('metal_black', [x - 0.055, yb - 0.003, z - 0.055], [x + 0.055, yb + 0.001, z + 0.055], { skip: { py: true } });
      B.box('bulb_warm', [x - 0.035, yb - 0.006, z - 0.035], [x + 0.035, yb - 0.002, z + 0.035], { skip: { py: true } });
      lights.push({ kind: 'downlight', room: room.id, level: room.level, pos: V(x, yb - 0.01, z) });
    }
  };
  const holeMargin = { x0: HOLE.x0 - 0.25, x1: HOLE.x1 + 0.25, z0: HOLE.z0 - 0.25, z1: HOLE.z1 + 0.25 };
  // school: plain white ceilings with rows of fluorescent tube fixtures (cool white), no cove slots
  const tubes = (r, yb) => {
    const q = innerRect(r, 0.02);
    const alongX = (q.x1 - q.x0) >= (q.z1 - q.z0) * 1.6;      // corridors: one row along the corridor; rooms: rows across
    const TUBE = { key: 'led_strip', ov: { emissive: 0xf4f8ff, color: 0xf4f8ff, emissiveIntensity: 1.25 } };
    const fix = (x, z, lx, lz) => {
      B.box('ceiling_plaster', [x - lx / 2 - 0.03, yb - 0.035, z - lz / 2 - 0.03], [x + lx / 2 + 0.03, yb + 0.001, z + lz / 2 + 0.03], { skip: { py: true } });
      B.box(TUBE, [x - lx / 2, yb - 0.042, z - lz / 2], [x + lx / 2, yb - 0.035, z + lz / 2], { skip: { py: true } });
      lights.push({ kind: 'downlight', room: r.id, level: r.level, pos: V(x, yb - 0.05, z), color: 0xf2f6ff });
    };
    if (alongX) { const zc = (q.z0 + q.z1) / 2 + 0.55; for (let x = q.x0 + 1.5; x < q.x1 - 0.6; x += 3.0) fix(x, zc, 1.25, 0.16); }
    else for (const fz of [0.22, 0.5, 0.78]) for (const fx of [0.25, 0.75]) fix(q.x0 + (q.x1 - q.x0) * fx, q.z0 + (q.z1 - q.z0) * fz, 1.25, 0.16);
  };
  if (!VILLA) {
    for (const r of ROOMS) {
      const yb = r.level === 0 ? CEIL.ground : CEIL.upper, yt = r.level === 0 ? SLAB_BOT : CEIL.roof;
      const base = rectInset(rr(r), 0.05);
      for (const q of rectSubAll([base], r.level === 0 ? [{ x0: HOLE.x0 - 0.05, x1: HOLE.x1 + 0.05, z0: HOLE.z0 - 0.4, z1: HOLE.z1 + 0.05 }] : [])) B.box('ceiling_plaster', [q.x0, yb, q.z0], [q.x1, yt, q.z1], { skip: { py: true } });
      tubes(r, yb);
      ceilY[r.id] = yb;
    }
  }
  for (const r of VILLA ? ROOMS : []) {
    if (r.id === 'living') continue;
    const yb = r.level === 0 ? CEIL.ground : CEIL.upper, yt = r.level === 0 ? SLAB_BOT : CEIL.roof;
    let base = rectInset(rr(r), 0.27);
    if (r.id === 'gallery') base = { x0: r.x0 + 0.27, x1: r.x1 - 0.1, z0: r.z0 + 0.22, z1: r.z1 - 0.12 };
    const rects = rectSubAll([base], r.level === 0 ? [holeMargin] : []);
    for (const q of rects) {
      panel(q, yb, yt, r);
      if (q.x1 - q.x0 > 1.2 && q.z1 - q.z0 > 1.2) slotsAndDownlights(q, yb, r, { slots: ['kitchen', 'den', 'master', 'study', 'foyer', 'kids', 'guestBed'].includes(r.id) });
    }
    ceilY[r.id] = yb;
  }
  // living: timber ceiling at the roof (6.8) with long diffuser slots; under-gallery soffit gets downlights
  if (VILLA) slotsAndDownlights({ x0: -11.2, x1: -1.0, z0: 0.2, z1: 7.2 }, CEIL.roof, ROOMS.find((r) => r.id === 'living'), { spacing: 2.4 });
  if (VILLA) slotsAndDownlights({ x0: -11.3, x1: -0.4, z0: -1.75, z1: -1.15 }, SLAB_BOT, ROOMS.find((r) => r.id === 'living'), { slots: false, spacing: 1.6 });

  // ---------------------------------------------------------------- roof slab with overhangs
  if (VILLA) {
    const R = { x0: -13.1, x1: 12.8, z0: -8.8, z1: 10.0 };
    const yR0 = CEIL.roof, yR1 = CEIL.roofTop;
    B.box('wall_plaster', [R.x0, yR0, R.z0], [R.x1, yR1, R.z1], { skip: { ny: true, py: true } });
    B.box('wall_concrete', [R.x0 + 0.05, yR1, R.z0 + 0.05], [R.x1 - 0.05, yR1 + 0.04, R.z1 - 0.05], { skip: { ny: true } }); // membrane/gravel deck
    const foot = { x0: -12, x1: 12, z0: -8, z1: 8 };
    for (const q of rectSubAll([R], [foot])) face(B, 'ceiling_wood', 'y', -1, yR0, q.x0, q.x1, q.z0, q.z1);
    const voidR = { x0: -12, x1: 0, z0: -0.8, z1: 8 };
    face(B, 'ceiling_wood', 'y', -1, yR0, voidR.x0, voidR.x1, voidR.z0, voidR.z1);
    for (const q of rectSubAll([foot], [voidR])) face(B, 'ceiling_plaster', 'y', -1, yR0, q.x0, q.x1, q.z0, q.z1);
    colliders.push(boxCollider([-12, yR0, -8], [12, yR1, 8]));
    // overhang soffit downlights (south + west) — tiny warm dots
    if (detail >= 0.3) {
      for (let x = -12.4; x <= 12.0; x += 2.4) { B.box('bulb_warm', [x - 0.035, yR0 - 0.004, 9.2 - 0.035], [x + 0.035, yR0, 9.2 + 0.035], { skip: { py: true } }); lights.push({ kind: 'soffit', room: null, level: 1, pos: V(x, yR0 - 0.01, 9.2) }); }
    }

    // ---------------------------------------------------------------- balcony (master), entrance canopy
    const BAL = { x0: 0.5, x1: 7.5, z0: 8.15, z1: 9.8 };
    B.box((f) => (f === 'py' ? null : f === 'ny' ? 'ceiling_wood' : 'wall_plaster'), [BAL.x0, SLAB_BOT, BAL.z0], [BAL.x1, FLOOR_Y[1] - 0.04, BAL.z1]);
    B.box('deck_teak', [BAL.x0 + 0.02, FLOOR_Y[1] - 0.04, BAL.z0], [BAL.x1 - 0.02, FLOOR_Y[1] - 0.01, BAL.z1 - 0.02], { skip: { ny: true } });
    for (let x = BAL.x0 + 0.8; x < BAL.x1; x += 2.0) { B.box('bulb_warm', [x - 0.03, SLAB_BOT - 0.004, 9.0 - 0.03], [x + 0.03, SLAB_BOT, 9.0 + 0.03], { skip: { py: true } }); }
  } else {
    // school: a plain flat roof with a low parapet, a small overhang all round
    const R = { x0: FOOT.x0 - 0.45, x1: FOOT.x1 + 0.45, z0: FOOT.z0 - 0.45, z1: FOOT.z1 + 0.45 };
    const yR0 = CEIL.roof, yR1 = CEIL.roofTop;
    B.box('wall_plaster', [R.x0, yR0, R.z0], [R.x1, yR1 + 0.35, R.z1], { skip: { ny: true, py: true } });
    B.box('wall_concrete', [R.x0, yR1 + 0.35, R.z0], [R.x1, yR1 + 0.39, R.z1], { skip: { ny: true } });
    for (const q of rectSubAll([R], [FOOT])) face(B, 'wall_plaster', 'y', -1, yR0, q.x0, q.x1, q.z0, q.z1);
    face(B, 'ceiling_plaster', 'y', -1, yR0, FOOT.x0, FOOT.x1, FOOT.z0, FOOT.z1);
    colliders.push(boxCollider([FOOT.x0, yR0, FOOT.z0], [FOOT.x1, yR1, FOOT.z1]));
  }
  B.box((f) => (f === 'ny' ? (VILLA ? 'ceiling_wood' : 'ceiling_plaster') : 'wall_plaster'), [-2.6, 2.95, -9.9], [2.6, 3.15, -8.15]);
  for (const x of [-1.6, 1.6]) { B.box('bulb_warm', [x - 0.03, 2.946, -9.1 - 0.03], [x + 0.03, 2.95, -9.1 + 0.03], { skip: { py: true } }); lights.push({ kind: 'soffit', room: null, level: 0, pos: V(x, 2.94, -9.1) }); }
}
