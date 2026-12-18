// Floating cantilever oak stair (per layout.STAIRS) with a frameless glass balustrade, wall step-lights, and the glass
// railings of layout.RAILINGS (+ the master balcony). Colliders: one 'ramp' (floor-to-floor, seamless), stepped side guards,
// railing boxes. Surfaces: every tread ('stairs').
import { FLOOR_Y, STAIRS, RAILINGS, UPPER_SLAB, STAIRWELL_HOLE } from '../layout.js';
import { boxCollider, rectSubAll, V } from './builder.js';
import { STAGE } from '../stage.js';

const WALL_FACE_Z = -8 + 0.15; // inner face of the north exterior wall

export function buildStairs(ctx) {
  const { B, colliders, surfaces, lights } = ctx;
  const S = STAIRS;
  const n = S.risers, rise = (S.y1 - S.y0) / n, run = (S.x1 - S.x0) / n;
  const tTh = 0.085;
  const zc = (S.z0 + S.z1) / 2;
  // mono-stringer: black steel spine under the treads, its top line through every tread's back-bottom corner
  const spine = (x) => S.y0 + ((x - S.x0) / run) * rise - tTh;
  {
    const sd = 0.26, xs0 = S.x0 + (tTh / rise) * run, xs1 = xs0 + (sd / rise) * run, xe = STAIRWELL_HOLE.x1;
    B.prism('metal_black', [[xs0, 0], [xs1, 0], [xe, spine(xe) - sd], [xe, spine(xe)]], 'x', zc - 0.08, zc + 0.08);
  }
  const zW = WALL_FACE_Z, zO = S.z1;
  const zT = S.z0;                   // treads float 15 cm off the wall (the tall stair-hall window sits behind them)
  const xTop = STAIRWELL_HOLE.x1;    // the ramp / stair meets the landing slab edge here
  for (let i = 1; i <= n; i++) {
    const xa = S.x0 + (i - 1) * run - (i > 1 ? 0.02 : 0), xb = Math.min(S.x0 + i * run, STAIRWELL_HOLE.x1);
    const yt = S.y0 + i * rise;
    B.box('wood_oak', [xa, yt - tTh, zT], [xb, yt, zO]);
    // steel saddle on the mono-stringer
    const sx0 = S.x0 + (i - 1) * run + 0.04, sx1 = Math.min(S.x0 + i * run - 0.03, xTop - 0.01);
    if (sx1 > sx0) B.box('metal_black', [sx0, Math.max(0, spine(sx0) - 0.05), zc - 0.07], [sx1, yt - tTh, zc + 0.07], { skip: { py: true } });
    surfaces.push({ room: 'stairHall', kind: 'stairs', min: V(S.x0 + (i - 1) * run + 0.02, yt, S.z0 + 0.05), max: V(S.x0 + i * run - 0.02, yt, S.z1 - 0.05), floorLevel: i < n / 2 ? 0 : 1, step: i });
    // wall step light every other tread
    if (i % 2 === 1 && i < n && S.x0 + i * run < 5.9) {
      const xm = S.x0 + (i - 0.5) * run;
      B.box('led_strip', [xm - 0.09, yt + 0.12, zW], [xm + 0.09, yt + 0.16, zW + 0.008]);
      lights.push({ kind: 'step', room: 'stairHall', level: 0, pos: V(xm, yt + 0.14, zW + 0.02) });
    }
  }
  // ramp collider: the walkable slope from the hall floor (y0 at x0) to the landing (y1 at x1); widened to the wall face
  colliders.push({ kind: 'ramp', min: V(S.x0, S.y0, zW), max: V(xTop, S.y1, S.z1), axis: S.axis, dir: S.dir, y0: S.y0, y1: S.y1 });

  // glass balustrade on the open side, following the pitch (nosing line + 1.0 m), 3 panels
  const zg0 = S.z1 + 0.012, zg1 = S.z1 + 0.024;
  const nose = (x) => S.y0 + rise + (x - S.x0) * (rise / run);
  const xEnd = STAIRWELL_HOLE.x1;
  const panels = 3, gap = 0.012;
  for (let p = 0; p < panels; p++) {
    const xa = S.x0 + 0.03 + p * (xEnd - S.x0 - 0.03) / panels + (p ? gap / 2 : 0);
    const xb = S.x0 + 0.03 + (p + 1) * (xEnd - S.x0 - 0.03) / panels - (p < panels - 1 ? gap / 2 : 0);
    const bot = (x) => Math.max(0.02, Math.min(nose(x), S.y1) - 0.32);
    const top = (x) => Math.min(nose(x), S.y1) + 0.98;
    B.prism('glass_clear', [[xa, bot(xa)], [xb, bot(xb)], [xb, top(xb)], [xa, top(xa)]], 'x', zg0, zg1);
    // standoff pins into the tread edges
    for (const xp of [xa + 0.12, xb - 0.12]) {
      const yp = Math.min(nose(xp), S.y1) - 0.12;
      B.box('metal_steel', [xp - 0.025, yp - 0.025, S.z1], [xp + 0.025, yp + 0.025, zg1 + 0.012]);
    }
  }
  // sloped cap rail on top of the glass
  {
    const xa = S.x0 + 0.03, xb = xEnd, ya = nose(xa) + 0.98, yb = Math.min(nose(xb), S.y1) + 0.98;
    B.prism('metal_black', [[xa, ya - 0.005], [xb, yb - 0.005], [xb, yb + 0.025], [xa, ya + 0.025]], 'x', zg0 - 0.01, zg1 + 0.01);
  }
  // stepped side guards so a big Pomu can't roll off the open side
  const nG = 5;
  for (let k = 0; k < nG; k++) {
    const xa = S.x0 + (k * (S.x1 - S.x0)) / nG, xb = S.x0 + ((k + 1) * (S.x1 - S.x0)) / nG;
    colliders.push(boxCollider([xa, 0, S.z1], [xb, Math.min(nose(xb), S.y1) + 1.0, S.z1 + 0.06]));
  }

  // ---------------------------------------------------------------- railings
  for (const R of RAILINGS) railing(ctx, R.a, R.b, FLOOR_Y[R.level], { collide: true });
  if (STAGE !== 'villa') return;
  // master balcony (outside; visual only)
  const yb = FLOOR_Y[1] - 0.01;
  railing(ctx, [0.55, 9.75], [7.45, 9.75], yb, { inward: -1, noClip: true });
  railing(ctx, [0.55, 8.2], [0.55, 9.75], yb, { inward: 1, noClip: true });
  railing(ctx, [7.45, 8.2], [7.45, 9.75], yb, { inward: -1, noClip: true });
}

const slabRects = rectSubAll(UPPER_SLAB.map((r) => ({ ...r })), [STAIRWELL_HOLE]);
const inSlab = (x, z) => slabRects.some((q) => x > q.x0 && x < q.x1 && z > q.z0 && z < q.z1);

/** Frameless glass railing along a->b at floor height y: black floor shoe, glass in panels, thin black cap. */
export function railing(ctx, a, b, y, opts = {}) {
  const { B, colliders } = ctx;
  const axis = a[1] === b[1] ? 'x' : 'z';
  let u0 = axis === 'x' ? Math.min(a[0], b[0]) : Math.min(a[1], b[1]);
  let u1 = axis === 'x' ? Math.max(a[0], b[0]) : Math.max(a[1], b[1]);
  const c = axis === 'x' ? a[1] : a[0];
  // keep clear of exterior walls and the fireplace wall
  if (!opts.noClip) {
    if (axis === 'x') { u0 = Math.max(u0, -11.85); u1 = Math.min(u1, 11.85); } else { u0 = Math.max(u0, -7.85); u1 = Math.min(u1, 7.85); }
    if (axis === 'z' && Math.abs(c) < 0.05) u1 = Math.min(u1, 0.9);
  }
  // inward = side where the slab is
  let inward = opts.inward;
  if (!inward) {
    const um = (u0 + u1) / 2;
    const p = (s) => (axis === 'x' ? [um, c + s * 0.2] : [c + s * 0.2, um]);
    inward = inSlab(...p(1)) ? 1 : -1;
  }
  const gc = c + inward * 0.026; // glass plane (close to the slab edge: keeps walkways as wide as possible)
  const H = 1.1;
  const P = (ua, ub, ya, yb, w0, w1) => (axis === 'x' ? [[ua, ya, Math.min(w0, w1)], [ub, yb, Math.max(w0, w1)]] : [[Math.min(w0, w1), ya, ua], [Math.max(w0, w1), yb, ub]]);
  // shoe
  { const [mn, mx] = P(u0, u1, y, y + 0.06, gc - 0.03, gc + 0.03); B.box('metal_black', mn, mx, { skip: { ny: true } }); }
  // panels
  const len = u1 - u0, np = Math.max(1, Math.round(len / 1.5)), gap = 0.01;
  for (let k = 0; k < np; k++) {
    const ua = u0 + (k * len) / np + (k ? gap / 2 : 0), ub = u0 + ((k + 1) * len) / np - (k < np - 1 ? gap / 2 : 0);
    const [mn, mx] = P(ua, ub, y + 0.06, y + H - 0.02, gc - 0.008, gc + 0.008); B.box('glass_clear', mn, mx);
  }
  // cap
  { const [mn, mx] = P(u0, u1, y + H - 0.02, y + H + 0.008, gc - 0.016, gc + 0.016); B.box('metal_black', mn, mx); }
  if (opts.collide) { const [mn, mx] = P(u0 - 0.02, u1 + 0.02, y, y + H + 0.05, gc - 0.024, gc + 0.024); colliders.push(boxCollider(mn, mx)); }
}
