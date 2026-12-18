// The villa floor plan as data. Meters, Y up, north = -Z, east = +X.
// Footprint x -12..12, z -8..8. Pool terrace + infinity pool outside the south glass (z > 8).
// Ground floor top y = 0 (ceiling 3.4). Upper floor top y = 3.4 (ceiling 6.6). Living room is double height (to 6.8).
// house/ turns this into geometry + colliders; furniture/ and items/ use rooms; nothing else should hard-code coordinates.

import { tr } from './i18n.js';
import { STAGE } from './stage.js';
import { SCHOOL_ROOMS, SCHOOL_WALLS, SCHOOL_FOOT, SCHOOL_UPPER_SLAB, SCHOOL_RAILINGS } from './layout-school.js';
import { PLAYGROUND_ROOMS, PLAYGROUND_WALLS, PLAYGROUND_FOOT } from './layout-playground.js';
import { MALL_ROOMS, MALL_WALLS, MALL_FOOT, MALL_FLOOR_Y, MALL_HOLES } from './layout-mall.js';
import { OLDTOWN_ROOMS, OLDTOWN_WALLS, OLDTOWN_FOOT, OLDTOWN_FLOOR_Y, OLDTOWN_HOLES } from './layout-oldtown.js';
const SCHOOL = STAGE === 'school', PLAYGROUND = STAGE === 'playground', MALL = STAGE === 'mall', OLDTOWN = STAGE === 'oldtown';
/** false on stages without the stair / an upper floor (the playground) */
/** rects of a level without a floor (voids, stair openings, the river): [{ level, x0, x1, z0, z1 }] — the mall, the old town */
export const FLOOR_HOLES = MALL ? MALL_HOLES : OLDTOWN ? OLDTOWN_HOLES : [];
export const HAS_STAIRS = !PLAYGROUND && !MALL && !OLDTOWN;      // (the mall + the old town have their own ramps)
/** exterior footprint of this stage's building (wall centre lines) */
export const FOOT = OLDTOWN ? OLDTOWN_FOOT : MALL ? MALL_FOOT : PLAYGROUND ? PLAYGROUND_FOOT : SCHOOL ? SCHOOL_FOOT : { x0: -12, x1: 12, z0: -8, z1: 8 };

export const FLOOR_Y = MALL ? MALL_FLOOR_Y : OLDTOWN ? OLDTOWN_FLOOR_Y : [0, 3.4];      // floor heights per level (the mall has three)
/** level whose floor is at or just below world height y */
export function levelAt(y, slack = 0.5) { let L = 0; for (let k = 1; k < FLOOR_Y.length; k++) if (y >= FLOOR_Y[k] - slack) L = k; return L; }
export const CEIL_Y = [3.4, 6.6];
export const SLAB = 0.25;          // upper slab thickness (underside at 3.15)
export const WALL_T = { exterior: 0.3, interior: 0.14 };
export const DOOR_H = 2.35;        // interior doorway height (all interior doors are OPEN: leaf swung against the wall)

// Rooms: axis-aligned rects. `type` drives furniture + mess. `ceil` = ceiling height above that floor's top.
const VILLA_ROOMS = [
  // ---------------- ground floor (level 0)
  { id: 'living',   type: 'living',   level: 0, x0: -12, x1: 0,  z0: -2, z1: 8, ceil: 6.8, doubleHeight: true },
  { id: 'kitchen',  type: 'kitchen',  level: 0, x0: 0,   x1: 8,  z0: -2, z1: 8, ceil: 3.4 },
  { id: 'guestBed', type: 'bedroom',  level: 0, x0: 8,   x1: 12, z0: 1,  z1: 8, ceil: 3.4 },
  { id: 'guestBath',type: 'bath',     level: 0, x0: 8,   x1: 12, z0: -2, z1: 1, ceil: 3.4 },
  { id: 'den',      type: 'den',      level: 0, x0: -12, x1: -4, z0: -8, z1: -2, ceil: 3.4 },
  { id: 'foyer',    type: 'foyer',    level: 0, x0: -4,  x1: 4,  z0: -8, z1: -2, ceil: 3.4 },
  { id: 'stairHall',type: 'hall',     level: 0, x0: 4,   x1: 12, z0: -8, z1: -2, ceil: 3.4 },
  // ---------------- upper floor (level 1)
  { id: 'kids',     type: 'kids',     level: 1, x0: -12, x1: -4, z0: -8, z1: -2, ceil: 3.2 },
  { id: 'study',    type: 'study',    level: 1, x0: -4,  x1: 4,  z0: -8, z1: -2, ceil: 3.2 },
  { id: 'landing',  type: 'hall',     level: 1, x0: 4,   x1: 12, z0: -8, z1: -2, ceil: 3.2 },
  { id: 'gallery',  type: 'hall',     level: 1, x0: -12, x1: 0,  z0: -2, z1: -0.8, ceil: 3.2 },
  { id: 'corridor', type: 'hall',     level: 1, x0: 0,   x1: 12, z0: -2, z1: 1, ceil: 3.2 },
  { id: 'master',   type: 'master',   level: 1, x0: 0,   x1: 8,  z0: 1,  z1: 8, ceil: 3.2 },
  { id: 'masterBath',type: 'bath',     level: 1, x0: 8,   x1: 12, z0: 1,  z1: 8, ceil: 3.2 },
];
// The stage of this page load (src/stage.js) picks the room + wall set; everything else below is shared by all stages
// (same shell: footprint, floor heights, stair, upper slab, the double-height hall).
export const ROOMS = OLDTOWN ? OLDTOWN_ROOMS : MALL ? MALL_ROOMS : PLAYGROUND ? PLAYGROUND_ROOMS : SCHOOL ? SCHOOL_ROOMS : VILLA_ROOMS;
// room.name = localized display name (src/i18n: place.<id>, or place.<stage>.<id> on the other stages), read on demand so the
// locale may still change after import
const PLACE = STAGE === 'villa' ? 'place.' : `place.${STAGE}.`;
for (const r of ROOMS) Object.defineProperty(r, 'name', { enumerable: true, get: () => tr(PLACE + r.id) });

// Upper-floor slab: where level 1 has a floor. (The living room below the gallery rail is an open double-height void.)
const VILLA_UPPER_SLAB = [
  { x0: -12, x1: 12, z0: -8, z1: -2 },      // north strip (kids, study, landing) — minus the stairwell hole
  { x0: -12, x1: 0,  z0: -2, z1: -0.8 },    // gallery walkway overlooking the living room
  { x0: 0,   x1: 12, z0: -2, z1: 8 },       // corridor + master + master bath
];
export const UPPER_SLAB = SCHOOL ? SCHOOL_UPPER_SLAB : VILLA_UPPER_SLAB;
export const STAIRWELL_HOLE = { x0: 4.2, x1: 8.6, z0: -7.8, z1: -6.2 };   // opening in the upper slab above the stairs

// Straight stair along +x from the stair hall (level 0) up to the landing (level 1). 17 risers × 0.2 m, tread 0.26 m.
export const STAIRS = {
  x0: 4.2, x1: 8.62, z0: -7.7, z1: -6.3, y0: 0, y1: 3.4, risers: 17, axis: 'x', dir: +1,
  // collision is a 'ramp' over the same box; climbing it needs radius >= GAME.stairRadius (player rule)
};

// Railings (glass with a thin metal cap). Height 1.1 m above the floor at `level`.
const VILLA_RAILINGS = [
  { level: 1, a: [-12, -0.8], b: [0, -0.8], kind: 'glass' },          // gallery over the living void
  { level: 1, a: [0, -0.8], b: [0, 1], kind: 'glass' },               // corridor's west edge over the living void (z -0.8..1)
  { level: 1, a: [4.2, -6.2], b: [8.6, -6.2], kind: 'glass' },        // stairwell hole, south side
  { level: 1, a: [4.2, -7.8], b: [4.2, -6.2], kind: 'glass' },        // stairwell hole, west end (the stair arrives at the east end)
];

export const RAILINGS = PLAYGROUND || MALL || OLDTOWN ? [] : SCHOOL ? SCHOOL_RAILINGS : VILLA_RAILINGS;

// Walls: axis-aligned segments a -> b at `level`. Openings are measured along the segment from `a` (t0..t1, meters),
// with sill y0 and head y1 relative to that level's floor. kind: 'door' (open doorway; exterior front door is a closed leaf),
// 'window' (glazed, with frame), 'glass' (full-height glazing), 'open' (no wall, just a cased opening).
// height: wall height above that floor (defaults to the room ceiling); 'void' walls of the living room run 0..6.8.
const VILLA_WALLS = [
  // ===================== level 0, exterior
  { level: 0, kind: 'exterior', a: [-12, -8], b: [12, -8], height: 3.4, openings: [
    { t0: 2, t1: 6, y0: 0.9, y1: 2.4, kind: 'window' },        // den
    { t0: 11, t1: 13, y0: 0, y1: 2.7, kind: 'frontdoor' },      // front door (closed, pivot door)
    { t0: 18, t1: 23, y0: 0.5, y1: 3.0, kind: 'window' },       // stair hall tall window
  ] },
  { level: 0, kind: 'exterior', a: [-12, -8], b: [-12, -2], height: 3.4, openings: [
    { t0: 2, t1: 4, y0: 0.9, y1: 2.4, kind: 'window' },         // den west window
  ] },
  { level: 0, kind: 'exterior', a: [-12, -2], b: [-12, 8], height: 6.8, openings: [
    { t0: 0.3, t1: 9.7, y0: 0, y1: 6.6, kind: 'glass' },        // living west glass wall (sunset side)
  ] },
  { level: 0, kind: 'exterior', a: [-12, 8], b: [0, 8], height: 6.8, openings: [
    { t0: 0.3, t1: 11.7, y0: 0, y1: 6.6, kind: 'glass' },       // living south glass wall (pool view)
  ] },
  { level: 0, kind: 'exterior', a: [0, 8], b: [8, 8], height: 3.4, openings: [
    { t0: 0.3, t1: 7.7, y0: 0, y1: 3.1, kind: 'glass' },        // dining glass (sliders, closed)
  ] },
  { level: 0, kind: 'exterior', a: [8, 8], b: [12, 8], height: 3.4, openings: [
    { t0: 1, t1: 3, y0: 0.9, y1: 2.4, kind: 'window' },         // guest bedroom
  ] },
  { level: 0, kind: 'exterior', a: [12, -8], b: [12, 8], height: 3.4, openings: [
    { t0: 7, t1: 8, y0: 1.6, y1: 2.2, kind: 'window' },         // guest bath (high window)
    { t0: 11, t1: 14, y0: 0.9, y1: 2.4, kind: 'window' },       // guest bedroom east
  ] },
  // ===================== level 0, interior
  { level: 0, kind: 'interior', a: [-12, -2], b: [-4, -2], openings: [
    { t0: 3, t1: 4.2, y0: 0, y1: 2.35, kind: 'door' },          // den -> living
  ] },
  { level: 0, kind: 'interior', a: [-4, -2], b: [0, -2], openings: [
    { t0: 0.6, t1: 3.4, y0: 0, y1: 2.8, kind: 'open' },         // foyer -> living (wide cased opening)
  ] },
  { level: 0, kind: 'interior', a: [0, -2], b: [8, -2], openings: [
    { t0: 0.8, t1: 3.2, y0: 0, y1: 2.8, kind: 'open' },         // foyer -> kitchen
    { t0: 5, t1: 7, y0: 0, y1: 2.8, kind: 'open' },             // stair hall -> kitchen
  ] },
  { level: 0, kind: 'interior', a: [8, -2], b: [12, -2], openings: [
    { t0: 2, t1: 3, y0: 0, y1: 2.35, kind: 'door' },            // stair hall -> guest bath
  ] },
  { level: 0, kind: 'interior', a: [-4, -8], b: [-4, -2], openings: [
    { t0: 2, t1: 3.1, y0: 0, y1: 2.35, kind: 'door' },          // den <-> foyer
  ] },
  { level: 0, kind: 'interior', a: [8, -2], b: [8, 8], openings: [
    { t0: 4, t1: 5, y0: 0, y1: 2.35, kind: 'door' },            // kitchen -> guest bedroom
  ] },
  { level: 0, kind: 'interior', a: [8, 1], b: [12, 1], openings: [
    { t0: 1, t1: 2, y0: 0, y1: 2.35, kind: 'door' },            // guest bedroom <-> guest bath (ensuite)
  ] },
  // (no wall between living and kitchen: open plan; no wall between foyer and stair hall: open)

  // ===================== level 1, exterior
  { level: 1, kind: 'exterior', a: [-12, -8], b: [12, -8], height: 3.2, openings: [
    { t0: 2, t1: 5, y0: 0.9, y1: 2.4, kind: 'window' },         // kids
    { t0: 10, t1: 14, y0: 0.9, y1: 2.4, kind: 'window' },       // study
    { t0: 21, t1: 23, y0: 0.9, y1: 2.4, kind: 'window' },       // landing
  ] },
  { level: 1, kind: 'exterior', a: [-12, -8], b: [-12, -2], height: 3.2, openings: [
    { t0: 1, t1: 4, y0: 0.9, y1: 2.4, kind: 'window' },         // kids west
  ] },
  { level: 1, kind: 'exterior', a: [0, 8], b: [8, 8], height: 3.2, openings: [
    { t0: 0.4, t1: 7.6, y0: 0, y1: 2.9, kind: 'glass' },        // master bedroom glass (balcony beyond)
  ] },
  { level: 1, kind: 'exterior', a: [8, 8], b: [12, 8], height: 3.2, openings: [
    { t0: 1.5, t1: 3.5, y0: 1.2, y1: 2.4, kind: 'window' },     // master bath
  ] },
  { level: 1, kind: 'exterior', a: [12, -8], b: [12, 8], height: 3.2, openings: [
    { t0: 2, t1: 4, y0: 0.9, y1: 2.4, kind: 'window' },         // landing east
    { t0: 11, t1: 13, y0: 1.2, y1: 2.4, kind: 'window' },       // master bath east
  ] },
  // ===================== level 1, interior
  { level: 1, kind: 'interior', a: [-12, -2], b: [-4, -2], openings: [
    { t0: 5, t1: 6.1, y0: 0, y1: 2.35, kind: 'door' },          // kids -> gallery
  ] },
  { level: 1, kind: 'interior', a: [-4, -2], b: [4, -2], openings: [
    { t0: 2.6, t1: 3.7, y0: 0, y1: 2.35, kind: 'door' },        // study -> gallery
  ] },
  { level: 1, kind: 'interior', a: [-4, -8], b: [-4, -2], openings: [] },          // kids | study
  { level: 1, kind: 'interior', a: [4, -8], b: [4, -2], openings: [
    { t0: 4, t1: 5.1, y0: 0, y1: 2.35, kind: 'door' },          // study <-> landing
  ] },
  { level: 1, kind: 'interior', a: [0, 1], b: [12, 1], openings: [
    { t0: 2, t1: 3.2, y0: 0, y1: 2.35, kind: 'door' },          // corridor -> master
    { t0: 9, t1: 10, y0: 0, y1: 2.35, kind: 'door' },           // corridor -> master bath
  ] },
  { level: 1, kind: 'interior', a: [0, 1], b: [0, 8], openings: [] },              // master | living void (solid art wall)
  { level: 1, kind: 'interior', a: [8, 1], b: [8, 8], openings: [
    { t0: 3, t1: 4, y0: 0, y1: 2.35, kind: 'door' },            // master <-> master bath
  ] },
  // (landing <-> corridor and gallery <-> corridor are open)
];
export const WALLS = OLDTOWN ? OLDTOWN_WALLS : MALL ? MALL_WALLS : PLAYGROUND ? PLAYGROUND_WALLS : SCHOOL ? SCHOOL_WALLS : VILLA_WALLS;

// Outside (seen through the glass; reachable only visually): terrace, pool, garden, ocean.
export const OUTSIDE = {
  terrace: { x0: -14, x1: 14, z0: 8, z1: 18, y: -0.05 },
  pool: { x0: -12, x1: 6, z0: 10, z1: 15.5, depth: 1.4, infinityEdge: 'south' },
  balcony: { level: 1, x0: 0.5, x1: 7.5, z0: 8, z1: 9.8 },
  oceanBeyond: true,    // horizon to the south/west; sun sets over the sea
};

export function roomById(id) { return ROOMS.find((r) => r.id === id); }
export function roomAt(x, z, level) {
  return ROOMS.find((r) => r.level === level && x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1) || null;
}
