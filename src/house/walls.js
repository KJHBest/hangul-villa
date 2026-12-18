// Walls from layout.WALLS: real thickness, two-layer exterior walls (inner finish + outer cladding, so reveals / niches read
// right), returns at every opening, door linings + casings + OPEN door leaves with handles, slim black window frames with
// mullions, full-height glazing with thin frames, stone sills, skirting boards. Emits colliders (walls incl. jambs, glass,
// sills, door leaves) and door metadata.
import * as THREE from '../../lib/three/build/three.module.js';
import { FLOOR_Y, WALL_T, WALLS, ROOMS, roomAt, roomById } from '../layout.js';
import { boxCollider, intervalSub, V } from './builder.js';
import { STAGE } from '../stage.js';

const EPS = 1e-5;
const SCHOOL = STAGE === 'school';
// school finishes: painted dado (lower 1.05 m) in the room's colour under off-white walls, red-brick facade, white window frames
const DADO_H = 1.05;
const paint = (color) => ({ key: 'wall_plaster', ov: { color } });
const DADO = { classroom: paint(0x9ccbb0), corridor: paint(0xa7c6df), cafeteria: paint(0xf2c79c), lab: paint(0xa9b9d6), library: paint(0xd8c08f) };
const BRICK = { key: 'wall_stone', ov: { color: 0xb86a50 } };
const FRAME = SCHOOL ? { key: 'frame_black', ov: { color: 0xe4e8e7, roughness: 0.45 } } : 'frame_black';

/** Room at a point, honoring the double-height living room above the slab line. */
export function roomFor(x, z, y) {
  const level = y >= FLOOR_Y[1] - 0.01 ? 1 : 0;
  let r = roomAt(x, z, level);
  if (!r && level === 1) { const r0 = roomAt(x, z, 0); if (r0 && r0.doubleHeight) r = r0; }
  return r;
}
export function roomWallMat(room) {
  if (!room) return 'wall_plaster';
  if (room.type === 'bath') return 'wall_tile_bath';
  if (room.type === 'kids' || room.type === 'classroom' || room.type === 'library') return 'wall_plaster_warm';
  return 'wall_plaster';
}
export const outerMat = (y) => (SCHOOL ? BRICK : y < FLOOR_Y[1] - 0.01 ? 'wall_stone' : 'wall_plaster');

// ---------------------------------------------------------------- axis-aligned face helper
// nAxis 'x': a = z-range, b = y-range ; 'y': a = x, b = z ; 'z': a = x, b = y
export function face(B, m, nAxis, sign, c, a0, a1, b0, b1) {
  if (a1 - a0 < EPS || b1 - b0 < EPS) return;
  if (nAxis === 'x') {
    if (sign > 0) B.quad(m, [c, b0, a1], [0, 0, -(a1 - a0)], [0, b1 - b0, 0]); else B.quad(m, [c, b0, a0], [0, 0, a1 - a0], [0, b1 - b0, 0]);
  } else if (nAxis === 'y') {
    if (sign > 0) B.quad(m, [a0, c, b0], [0, 0, b1 - b0], [a1 - a0, 0, 0]); else B.quad(m, [a0, c, b0], [a1 - a0, 0, 0], [0, 0, b1 - b0]);
  } else {
    if (sign > 0) B.quad(m, [a0, b0, c], [a1 - a0, 0, 0], [0, b1 - b0, 0]); else B.quad(m, [a0, b0, c], [0, b1 - b0, 0], [a1 - a0, 0, 0]);
  }
}

// ---------------------------------------------------------------- generic layered wall
/** Wall-local frame: t along `axis` (world u = u0 + sgn*t), w = the perpendicular world coordinate, y up. */
export function frame(spec) {
  const { axis, u0, sgn } = spec;
  const U = (t) => u0 + sgn * t;
  return {
    U,
    pt(t, y, w) { return axis === 'x' ? [U(t), y, w] : [w, y, U(t)]; },
    box(ta, tb, y0, y1, w0, w1) {
      const ua = Math.min(U(ta), U(tb)), ub = Math.max(U(ta), U(tb));
      return axis === 'x' ? [[ua, y0, w0], [ub, y1, w1]] : [[w0, y0, ua], [w1, y1, ub]];
    },
    /** unit vector along +t / +w in world */
    tVec: axis === 'x' ? [sgn, 0, 0] : [0, 0, sgn],
    wVec: axis === 'x' ? [0, 0, 1] : [1, 0, 0],
  };
}

/**
 * spec: { axis, u0, sgn, tStart, tEnd, baseY, topY, layers:[{w0,w1,baseY?,openings:[{t0,t1,y0,y1,kind,...}]}],
 *         extraBreaks?, ySplits?, hideTop?, hideBottom?, hideEnds?, faceMat(info)->m|null, onFace?(info,m) }
 */
export function buildLayeredWall(B, spec) {
  const F = frame(spec);
  const { layers, tStart, tEnd, topY } = spec;
  const ySplits = spec.ySplits || [];
  const brk = [tStart, tEnd, ...(spec.extraBreaks || [])];
  for (const L of layers) for (const o of L.openings) brk.push(o.t0, o.t1);
  const ts = [...new Set(brk.filter((t) => t >= tStart - EPS && t <= tEnd + EPS).map((t) => Math.round(t * 1e4) / 1e4))].sort((a, b) => a - b);
  const iv = [];
  for (let i = 0; i < ts.length - 1; i++) if (ts[i + 1] - ts[i] > EPS) iv.push([ts[i], ts[i + 1]]);
  const cover = layers.map((L) => iv.map(([ta, tb]) => L.openings.filter((o) => o.t0 <= ta + EPS && o.t1 >= tb - EPS)));
  const solids = layers.map((L, li) => iv.map((_, i) => intervalSub(L.baseY ?? spec.baseY, topY, cover[li][i].map((o) => [o.y0, o.y1]))));
  const openingAt = (li, i, y) => cover[li][i].find((o) => y > o.y0 - 1e-3 && y < o.y1 + 1e-3) || null;
  const nAxisT = spec.axis, nAxisW = spec.axis === 'x' ? 'z' : 'x';
  const emitSide = (m, sideW, w, ta, tb, y0, y1) => {
    const ua = Math.min(F.U(ta), F.U(tb)), ub = Math.max(F.U(ta), F.U(tb));
    face(B, m, nAxisW, sideW, w, ua, ub, y0, y1);
  };
  const emitEnd = (m, sideT, t, w0, w1, y0, y1) => face(B, m, nAxisT, sideT * spec.sgn, F.U(t), w0, w1, y0, y1);
  const emitHoriz = (m, up, y, ta, tb, w0, w1) => {
    const ua = Math.min(F.U(ta), F.U(tb)), ub = Math.max(F.U(ta), F.U(tb));
    if (spec.axis === 'x') face(B, m, 'y', up, y, ua, ub, w0, w1); else face(B, m, 'y', up, y, w0, w1, ua, ub);
  };

  layers.forEach((L, li) => {
    const lBase = L.baseY ?? spec.baseY;
    iv.forEach(([ta, tb], i) => {
      for (const [ya, yb] of solids[li][i]) {
        // sides
        for (const sideW of [-1, 1]) {
          const w = sideW < 0 ? L.w0 : L.w1;
          const nbIdx = li + sideW;
          const nb = layers[nbIdx];
          const touching = nb && Math.abs((sideW < 0 ? nb.w1 : nb.w0) - w) < EPS;
          const exposed = touching ? intervalSub(ya, yb, solids[nbIdx][i]) : [[ya, yb]];
          for (const [e0, e1] of exposed) {
            const cuts = [e0, ...ySplits.filter((y) => y > e0 + EPS && y < e1 - EPS), e1];
            for (let k = 0; k < cuts.length - 1; k++) {
              const info = { type: 'side', layer: li, L, side: sideW, w, ta, tb, y0: cuts[k], y1: cuts[k + 1], interface: !!touching,
                baseY: lBase, F, opening: touching ? openingAt(nbIdx, i, (cuts[k] + cuts[k + 1]) / 2) : null };
              const m = spec.faceMat(info);
              if (m) { emitSide(m, sideW, w, ta, tb, info.y0, info.y1); if (spec.onFace) spec.onFace(info, m); }
            }
          }
        }
        // ends / reveals
        for (const sideT of [-1, 1]) {
          const j = i + sideT, t = sideT < 0 ? ta : tb;
          if (j < 0 || j >= iv.length) {
            if (spec.hideEnds) continue;
            const info = { type: 'end', layer: li, L, side: sideT, t, y0: ya, y1: yb, F };
            const m = spec.faceMat(info); if (m) emitEnd(m, sideT, t, L.w0, L.w1, ya, yb);
            continue;
          }
          for (const [e0, e1] of intervalSub(ya, yb, solids[li][j])) {
            const info = { type: 'reveal', layer: li, L, side: sideT, t, y0: e0, y1: e1, F, opening: openingAt(li, j, (e0 + e1) / 2) };
            const m = spec.faceMat(info); if (m) emitEnd(m, sideT, t, L.w0, L.w1, e0, e1);
          }
        }
        // top / bottom
        if (yb < topY - EPS) {
          const info = { type: 'sill', layer: li, L, ta, tb, y: yb, F, opening: openingAt(li, i, yb + 2e-3) };
          const m = spec.faceMat(info); if (m) emitHoriz(m, 1, yb, ta, tb, L.w0, L.w1);
        } else if (!spec.hideTop) { const m = spec.faceMat({ type: 'top', layer: li, L, ta, tb, y: yb, F }); if (m) emitHoriz(m, 1, yb, ta, tb, L.w0, L.w1); }
        if (ya > lBase + EPS) {
          const info = { type: 'head', layer: li, L, ta, tb, y: ya, F, opening: openingAt(li, i, ya - 2e-3) };
          const m = spec.faceMat(info); if (m) emitHoriz(m, -1, ya, ta, tb, L.w0, L.w1);
        } else if (!spec.hideBottom) { const m = spec.faceMat({ type: 'bottom', layer: li, L, ta, tb, y: ya, F }); if (m) emitHoriz(m, -1, ya, ta, tb, L.w0, L.w1); }
      }
    });
  });
  return { iv, solids, F };
}

/** Colliders for a wall: full thickness [w0,w1], only `holes` (t0,t1,y0,y1) are open; adjacent equal columns merged. */
export function wallColliders(spec, w0, w1, holes, baseY, out) {
  const F = frame(spec);
  const ts = [...new Set([spec.tStart, spec.tEnd, ...holes.flatMap((o) => [o.t0, o.t1])].map((t) => Math.round(t * 1e4) / 1e4))]
    .filter((t) => t >= spec.tStart - EPS && t <= spec.tEnd + EPS).sort((a, b) => a - b);
  let run = null;
  const flush = () => { if (!run) return; for (const [ya, yb] of run.segs) { const [mn, mx] = F.box(run.ta, run.tb, ya, yb, w0, w1); out.push(boxCollider(mn, mx)); } run = null; };
  for (let i = 0; i < ts.length - 1; i++) {
    const ta = ts[i], tb = ts[i + 1]; if (tb - ta < EPS) continue;
    const cov = holes.filter((o) => o.t0 <= ta + EPS && o.t1 >= tb - EPS);
    const segs = intervalSub(baseY, spec.topY, cov.map((o) => [o.y0, o.y1]));
    const sig = JSON.stringify(segs);
    if (run && run.sig === sig) run.tb = tb; else { flush(); run = { ta, tb, segs, sig }; }
  }
  flush();
}

// ---------------------------------------------------------------- the villa walls
/** Vanity alcoves cut into the inner layer of exterior walls. (Guest bath uses a build-out, see features.js.) */
export const EXT_NICHES = STAGE !== 'villa' ? [] : [
  { id: 'masterBathVanity', room: 'masterBath', level: 1, axis: 'z', c: 12, z0: 5.35, z1: 7.55, y0: 0, y1: 2.45 },
];

// Explicit swing overrides (keeps the small guest bath free of two leaves): sorted room pair -> room the leaf swings into
const DOOR_SWING = { 'guestBath|stairHall': 'stairHall', 'guestBath|guestBed': 'guestBed' };

function swingPriority(room) {
  if (!room) return -1;
  return { bath: 5, bedroom: 4, master: 4, kids: 4, study: 4, den: 4, kitchen: 1, living: 1, hall: 0, foyer: 0,
    classroom: 4, lab: 4, library: 4, office: 4, nurse: 4, gym: 1, cafeteria: 1, corridor: 0, entrance: 0 }[room.type] ?? 1;
}

export function buildWalls(ctx) {
  const { B, colliders, Q } = ctx;
  const doors = [];
  const detail = Q ? Q.decorDetail : 1;

  WALLS.forEach((W, wi) => {
    const axis = W.a[1] === W.b[1] ? 'x' : 'z';
    const u0 = axis === 'x' ? W.a[0] : W.a[1], u1 = axis === 'x' ? W.b[0] : W.b[1];
    const sgn = Math.sign(u1 - u0) || 1, Lw = Math.abs(u1 - u0);
    const c = axis === 'x' ? W.a[1] : W.a[0];
    const ext = W.kind === 'exterior';
    const T = WALL_T[ext ? 'exterior' : 'interior'], half = T / 2;
    const baseY = FLOOR_Y[W.level];
    const topY = W.level === 0 ? Math.max(FLOOR_Y[1], baseY + (W.height || 0)) : 6.8;
    let tStart = 0, tEnd = Lw;
    if (ext && axis === 'x') {
      if (Math.abs(Math.abs(u0) - 12) < EPS) tStart = -half;
      if (Math.abs(Math.abs(u1) - 12) < EPS) tEnd = Lw + half;
    }
    const outward = ext ? (c < 0 ? -1 : 1) : 0;
    const openings = W.openings.map((o, oi) => ({ ...o, id: `w${wi}o${oi}`, wall: wi, y0: baseY + o.y0, y1: baseY + o.y1, ry0: o.y0, ry1: o.y1 }));
    // room boundaries along the wall -> breaks so every face cell faces exactly one room
    const extraBreaks = [];
    for (const r of ROOMS) for (const v of axis === 'x' ? [r.x0, r.x1] : [r.z0, r.z1]) {
      const t = (v - u0) * sgn; if (t > tStart + EPS && t < tEnd - EPS) extraBreaks.push(t);
    }
    const spec = { axis, u0, sgn, tStart, tEnd, baseY, topY, extraBreaks, ySplits: SCHOOL ? [FLOOR_Y[1], baseY + DADO_H] : [FLOOR_Y[1]], hideTop: true, hideBottom: true };
    const F = frame(spec);
    let layers, inner, outer;
    if (ext) {
      const nich = EXT_NICHES.filter((n) => n.level === W.level && n.axis === axis && Math.abs(n.c - c) < EPS)
        .map((n) => ({ t0: (n.z0 - u0) * sgn, t1: (n.z1 - u0) * sgn, y0: baseY + n.y0, y1: baseY + n.y1, kind: 'niche', niche: n }))
        .map((o) => (o.t0 > o.t1 ? { ...o, t0: o.t1, t1: o.t0 } : o));
      inner = { w0: outward > 0 ? c - half : c, w1: outward > 0 ? c : c + half, openings: [...openings, ...nich], role: 'inner' };
      outer = { w0: outward > 0 ? c : c - half, w1: outward > 0 ? c + half : c, openings, role: 'outer', baseY: W.level === 0 ? -0.15 : baseY };
      layers = outward > 0 ? [inner, outer] : [outer, inner];
    } else {
      inner = { w0: c - half, w1: c + half, openings, role: 'int' };
      layers = [inner];
    }
    spec.layers = layers;

    // per-opening room context
    const sample = (t, y, wOff) => { const p = F.pt(t, y, c + wOff); return roomFor(p[0], p[2], y); };
    for (const o of openings) {
      const tm = (o.t0 + o.t1) / 2, ym = Math.min(o.y0 + 1.0, (o.y0 + o.y1) / 2);
      o.roomNeg = sample(tm, ym, -0.5); o.roomPos = sample(tm, ym, 0.5);
    }
    const insideSign = ext ? -outward : 0;
    const roomMatAt = (info) => {
      const tm = (info.ta + info.tb) / 2, ym = (info.y0 + info.y1) / 2;
      const p = F.pt(tm, ym, info.w + info.side * 0.25);
      return roomFor(p[0], p[2], ym);
    };
    const revealRoom = (o) => (ext ? (insideSign < 0 ? o.roomNeg : o.roomPos) : (o.roomNeg && o.roomNeg.type === 'bath' ? o.roomNeg : o.roomPos));

    spec.faceMat = (info) => {
      const L = info.L, role = L.role;
      if (info.type === 'side') {
        if (role === 'outer' && !info.interface) return outerMat((info.y0 + info.y1) / 2);
        if (info.interface) {
          // a niche back (outer layer seen through an inner-layer opening)
          const r = roomMatAt(info);
          return r ? roomWallMat(r) : 'wall_plaster';
        }
        const r = roomMatAt(info);
        if (!r) return ext ? outerMat((info.y0 + info.y1) / 2) : 'wall_plaster';
        if (SCHOOL) return info.y1 <= FLOOR_Y[r.level] + DADO_H + 1e-3 ? (DADO[r.type] || DADO.corridor) : 'wall_plaster';
        return roomWallMat(r);
      }
      const o = info.opening;
      if (info.type === 'end') return role === 'outer' ? outerMat((info.y0 + info.y1) / 2) : 'wall_plaster';
      if (!o) return 'wall_plaster';
      const yMid = info.type === 'reveal' ? (info.y0 + info.y1) / 2 : info.y;
      if (o.kind === 'door') return 'door_wood';
      if (o.kind === 'frontdoor') return 'frame_black';
      if (o.kind === 'niche') return roomWallMat(roomById(o.niche.room));
      if (info.type === 'sill' && (o.kind === 'window' || o.kind === 'glass')) return 'stone_travertine';
      if (role === 'outer') return outerMat(yMid);
      if (o.kind === 'open') { const r = revealRoom(o); return r && r.type === 'bath' ? 'wall_tile_bath' : 'wall_plaster'; }
      return roomWallMat(revealRoom(o));
    };
    // skirting boards along room-facing faces that start at a floor
    spec.onFace = (info, m) => {
      if (info.type !== 'side' || info.interface) return;
      if (info.L.role === 'outer') return;
      if (Math.abs(info.y0 - FLOOR_Y[0]) > 1e-3 && Math.abs(info.y0 - FLOOR_Y[1]) > 1e-3) return;
      if (m === 'wall_tile_bath') return;
      const r = roomMatAt(info); if (!r) return;
      if (Math.abs(info.y0 - FLOOR_Y[1]) < 1e-3 && r.level !== 1) return; // no skirting floating over the living void
      const w0 = info.side > 0 ? info.w : info.w - 0.012, w1 = info.side > 0 ? info.w + 0.012 : info.w;
      const [mn, mx] = F.box(info.ta, info.tb, info.y0, info.y0 + 0.075, w0, w1);
      B.box('skirting', mn, mx, { skip: { ny: true } });
    };

    buildLayeredWall(B, spec);

    // colliders: full thickness, doors / cased openings open; glazing gets thin boxes at the glass plane
    const holes = openings.filter((o) => o.kind === 'door' || o.kind === 'open' || o.kind === 'glass');
    wallColliders(spec, c - half, c + half, holes, W.level === 0 ? -0.3 : baseY - 0.25, colliders);
    for (const o of openings.filter((q) => q.kind === 'glass')) {
      const [mn, mx] = F.box(o.t0, o.t1, o.y0, o.y1, c - 0.05, c + 0.05); colliders.push(boxCollider(mn, mx));
    }

    // ---------------- opening details
    for (const o of openings) {
      if (o.kind === 'window' || o.kind === 'glass') glazing(ctx, F, o, c, ext, outward, half, baseY, detail);
      else if (o.kind === 'door') doors.push(doorDetails(ctx, F, o, W, wi, c, half, baseY, Lw, axis, u0, sgn));
      else if (o.kind === 'open') casing(B, F, o, c, half, baseY, 'skirting', 0.05);
      else if (o.kind === 'frontdoor') frontDoor(ctx, F, o, c, half, outward);
    }
    // niche LED strip under each niche head
    for (const n of (inner.openings || []).filter((q) => q.kind === 'niche')) {
      const wf = insideSign < 0 ? inner.w0 : inner.w1; // room-facing face of the inner layer
      const wl = wf - insideSign * 0.04;
      const [mn, mx] = F.box(n.t0 + 0.02, n.t1 - 0.02, n.y1 - 0.02, n.y1 - 0.004, Math.min(wl, wl - insideSign * 0.015), Math.max(wl, wl - insideSign * 0.015));
      B.box('led_strip', mn, mx);
      const [nmn, nmx] = F.box(n.t0, n.t1, n.y0, n.y1, Math.min(inner.w0, inner.w1), Math.max(inner.w0, inner.w1));
      ctx.niches.push({ id: n.niche.id, room: n.niche.room, kind: 'vanity', min: V(...nmn), max: V(...nmx), normal: V(...(axis === 'x' ? [0, 0, insideSign] : [insideSign, 0, 0])) });
    }
  });
  return doors;
}

// ---------------------------------------------------------------- casings (architraves) around a doorway, both faces
function casing(B, F, o, c, half, baseY, m, wdt, proud = 0.016) {
  for (const s of [-1, 1]) {
    const wA = c + s * half, wB = c + s * (half + proud);
    const w0 = Math.min(wA, wB), w1 = Math.max(wA, wB);
    const legs = [[o.t0 - wdt, o.t0], [o.t1, o.t1 + wdt]];
    for (const [ta, tb] of legs) { const [mn, mx] = F.box(ta, tb, baseY, o.y1 + wdt, w0, w1); B.box(m, mn, mx, { skip: { ny: true } }); }
    const [mn, mx] = F.box(o.t0, o.t1, o.y1, o.y1 + wdt, w0, w1); B.box(m, mn, mx);
  }
}

// ---------------------------------------------------------------- glazing: windows + glass walls
function glazing(ctx, F, o, c, ext, outward, half, baseY, detail) {
  const { B, colliders } = ctx;
  const isGlass = o.kind === 'glass';
  const fw = isGlass ? 0.05 : 0.055, fd = isGlass ? 0.1 : 0.075, mw = isGlass ? 0.05 : 0.04;
  const w0 = c - fd / 2, w1 = c + fd / 2;
  const fb = (ta, tb, ya, yb, a = w0, b = w1) => { const [mn, mx] = F.box(ta, tb, ya, yb, a, b); B.box(FRAME, mn, mx); };
  const W = o.t1 - o.t0, H = o.y1 - o.y0;
  // perimeter
  fb(o.t0, o.t1, o.y1 - fw, o.y1);
  fb(o.t0, o.t1, o.y0, o.y0 + (o.ry0 < 0.05 ? 0.035 : fw));
  fb(o.t0, o.t0 + fw, o.y0, o.y1); fb(o.t1 - fw, o.t1, o.y0, o.y1);
  // mullions
  const maxPane = isGlass ? 2.0 : 1.3;
  const n = Math.max(1, Math.ceil((W - 0.02) / maxPane));
  for (let k = 1; k < n; k++) { const tm = o.t0 + (k * W) / n; fb(tm - mw / 2, tm + mw / 2, o.y0, o.y1); }
  // transoms / spandrel at the slab line
  if (isGlass && o.y1 > FLOOR_Y[1] + 0.5 && o.y0 < FLOOR_Y[1] - 0.5) fb(o.t0, o.t1, FLOOR_Y[1] - 0.26, FLOOR_Y[1] + 0.03, c - 0.07, c + 0.07);
  else if (!isGlass && H > 2.2) { const yt = o.y0 + H * 0.7; fb(o.t0, o.t1, yt - 0.02, yt + 0.02); }
  // glass pane (one thin slab; frames cover the joints)
  { const [mn, mx] = F.box(o.t0 + 0.01, o.t1 - 0.01, o.y0 + 0.01, o.y1 - 0.01, c - 0.006, c + 0.006); B.box('glass_clear', mn, mx); }
  // sliding-door pulls on ground-floor glass walls (one per pane, alternating)
  if (isGlass && o.ry0 < 0.05 && o.y1 < FLOOR_Y[1] + 0.1 && detail > 0.3) {
    for (let k = 0; k < n; k++) {
      const tp = o.t0 + ((k + (k % 2 ? 0.12 : 0.88)) * W) / n;
      for (const s of [-1, 1]) { const wa = c + s * 0.012, wb = c + s * 0.04; fb(tp - 0.012, tp + 0.012, o.y0 + 0.85, o.y0 + 1.65, Math.min(wa, wb), Math.max(wa, wb)); }
    }
  }
  // sills (windows above the floor): interior board with ears + exterior drip
  if (!isGlass && o.ry0 > 0.3) {
    const inNiche = ctx.inNiche && ctx.inNiche(F, o);
    const inS = -outward; // interior direction along w
    const wIn = c + inS * half;
    if (!inNiche) {
      const a = c + inS * (fd / 2), b = wIn + inS * 0.035;
      const [mn, mx] = F.box(o.t0 - 0.035, o.t1 + 0.035, o.y0 - 0.03, o.y0 + 0.006, Math.min(a, b), Math.max(a, b));
      B.box('stone_travertine', mn, mx);
      colliders.push(boxCollider(mn, mx));
    }
    if (ext) {
      const wOut = c + outward * half, a = c + outward * (fd / 2), b = wOut + outward * 0.045;
      const [mn, mx] = F.box(o.t0 - 0.03, o.t1 + 0.03, o.y0 - 0.045, o.y0 + 0.006, Math.min(a, b), Math.max(a, b));
      B.box('stone_travertine', mn, mx);
    }
  }
  ctx.glazing.push({ id: o.id, kind: o.kind, min: V(...F.box(o.t0, o.t1, o.y0, o.y1, c, c)[0]), max: V(...F.box(o.t0, o.t1, o.y0, o.y1, c, c)[1]) });
}

// ---------------------------------------------------------------- interior doors: lining (reveal faces), casings, open leaf
function doorDetails(ctx, F, o, W, wi, c, half, baseY, Lw, axis, u0, sgn) {
  const { B, colliders } = ctx;
  casing(B, F, o, c, half, baseY, 'door_wood', 0.045);
  // which side does the leaf swing into?
  const pN = swingPriority(o.roomNeg), pP = swingPriority(o.roomPos);
  let s = pP > pN ? 1 : pP < pN ? -1 : 1;
  const pref = DOOR_SWING[[o.roomNeg && o.roomNeg.id, o.roomPos && o.roomPos.id].sort().join('|')];
  if (pref) s = o.roomPos && o.roomPos.id === pref ? 1 : -1;
  const into = s > 0 ? o.roomPos : o.roomNeg;
  // hinge end: the end with more free wall on the swing side (perpendicular walls meeting this wall count as obstacles)
  const free = (end) => {
    const tH = end < 0 ? o.t0 : o.t1;
    let lim = end < 0 ? 0 : Lw;
    for (const X of WALLS) {
      if (X.level !== W.level || X === W) continue;
      const xa = X.a[1] === X.b[1] ? 'x' : 'z'; if (xa === axis) continue;
      const pc = axis === 'x' ? X.a[0] : X.a[1]; // X's coordinate along this wall's axis
      const span = axis === 'x' ? [Math.min(X.a[1], X.b[1]), Math.max(X.a[1], X.b[1])] : [Math.min(X.a[0], X.b[0]), Math.max(X.a[0], X.b[0])];
      // does X extend from this wall's line into the swing side?
      const reaches = s > 0 ? span[1] > c + 0.05 && span[0] <= c + 0.05 : span[0] < c - 0.05 && span[1] >= c - 0.05;
      if (!reaches) continue;
      const tx = (pc - u0) * sgn;
      if (end < 0 && tx < tH && tx > lim) lim = tx;
      if (end > 0 && tx > tH && tx < lim) lim = tx;
    }
    return Math.abs(lim - tH);
  };
  const end = free(1) >= free(-1) ? 1 : -1;
  const tH = end < 0 ? o.t0 : o.t1;
  const away = end < 0 ? -1 : 1; // along +t
  const deg = THREE.MathUtils.degToRad(95 - 90);
  const tv = F.tVec, wv = F.wVec;
  const hingeP = F.pt(tH, baseY, c + s * (half + 0.004));
  // leaf direction d (from hinge to free edge) and thickness dir p
  const d = [0, 1, 2].map((k) => wv[k] * s * Math.cos(deg) + tv[k] * away * Math.sin(deg));
  const p = [0, 1, 2].map((k) => tv[k] * away * Math.cos(deg) - wv[k] * s * Math.sin(deg));
  const wl = o.t1 - o.t0 - 0.006, th = 0.042, hl = (o.y1 - baseY) - 0.014;
  const center = [0, 1, 2].map((k) => hingeP[k] + d[k] * (wl / 2 + 0.003) + p[k] * (th / 2));
  center[1] = baseY + 0.008 + hl / 2;
  const rotY = Math.atan2(-d[2], d[0]);
  const half3 = [wl / 2, hl / 2, th / 2];
  const mtx = B.obb('door_wood', center, half3, rotY);
  // handle: lever + rose on both faces near the free edge (local +x end), hinges on the hinge edge
  const lx = wl / 2 - 0.075, ly = -hl / 2 + (1.0 - 0.008);
  for (const sz of [-1, 1]) {
    const z0 = sz * th / 2, z1 = sz * (th / 2 + 0.012);
    B.box('metal_black', [lx - 0.028, ly - 0.028, Math.min(z0, z1)], [lx + 0.028, ly + 0.028, Math.max(z0, z1)], { matrix: mtx });
    const z2 = sz * (th / 2 + 0.05), z3 = sz * (th / 2 + 0.07);
    B.box('metal_black', [lx - 0.009, ly - 0.009, Math.min(z1, z2)], [lx + 0.009, ly + 0.009, Math.max(z1, z2)], { matrix: mtx });
    B.box('metal_black', [lx - 0.14, ly - 0.01, Math.min(z2, z3)], [lx + 0.01, ly + 0.01, Math.max(z2, z3)], { matrix: mtx });
  }
  for (const hy of [-hl / 2 + 0.25, 0.1, hl / 2 - 0.25]) B.box('metal_black', [-wl / 2 - 0.004, hy - 0.05, -th / 2 - 0.002], [-wl / 2 + 0.006, hy + 0.05, th / 2 + 0.002], { matrix: mtx });
  // door stop (floor) at the free edge
  {
    const fx = wl / 2 - 0.03;
    B.box('metal_black', [fx - 0.02, -hl / 2 - 0.008, th / 2 + 0.002], [fx + 0.02, -hl / 2 + 0.03, th / 2 + 0.05], { matrix: mtx });
  }
  const leaf = { kind: 'obb', center: V(...center), half: V(...half3), rotY };
  colliders.push(leaf);
  const a = F.pt(o.t0, baseY, c), b = F.pt(o.t1, baseY, c);
  const rooms = [o.roomNeg && o.roomNeg.id, o.roomPos && o.roomPos.id];
  return {
    id: o.id, wall: wi, level: W.level, rooms, into: into && into.id,
    center: V((a[0] + b[0]) / 2, baseY, (a[2] + b[2]) / 2), width: o.t1 - o.t0, clearWidth: o.t1 - o.t0, height: o.y1 - baseY,
    normal: V(...F.wVec), thickness: 2 * half, axis, leaf,
  };
}

// ---------------------------------------------------------------- front door: closed walnut pivot door
function frontDoor(ctx, F, o, c, half, outward) {
  const { B, colliders } = ctx;
  const th = 0.075;
  const [mn, mx] = F.box(o.t0 + 0.012, o.t1 - 0.012, o.y0 + 0.01, o.y1 - 0.01, c - th / 2, c + th / 2);
  B.box('wood_walnut', mn, mx);
  colliders.push(boxCollider(mn, mx));
  const Wd = o.t1 - o.t0;
  // vertical shadow grooves on both faces
  for (let k = 1; k < 6; k++) {
    const tg = o.t0 + (k * Wd) / 6;
    for (const s of [-1, 1]) {
      const a = c + s * th / 2, b = c + s * (th / 2 + 0.0015);
      const [gmn, gmx] = F.box(tg - 0.004, tg + 0.004, o.y0 + 0.05, o.y1 - 0.05, Math.min(a, b), Math.max(a, b));
      B.box('wood_black', gmn, gmx);
    }
  }
  // long pull bars both sides, near the free edge (t1 side), with standoffs
  const tp = o.t1 - 0.22;
  for (const s of [-1, 1]) {
    const a = c + s * (th / 2 + 0.06), b = c + s * (th / 2 + 0.095);
    const [pmn, pmx] = F.box(tp - 0.0175, tp + 0.0175, o.y0 + 0.5, o.y0 + 2.2, Math.min(a, b), Math.max(a, b)); B.box('metal_black', pmn, pmx);
    for (const yy of [o.y0 + 0.7, o.y0 + 2.0]) {
      const a2 = c + s * th / 2, b2 = c + s * (th / 2 + 0.06);
      const [smn, smx] = F.box(tp - 0.008, tp + 0.008, yy - 0.008, yy + 0.008, Math.min(a2, b2), Math.max(a2, b2)); B.box('metal_black', smn, smx);
    }
  }
  ctx.frontDoor = { min: V(...mn), max: V(...mx), outward: V(...F.wVec.map((v) => v * outward)) };
}
