// The SCHOOL stage ("방과 후 학교"): a Korean-style school block, NOT the villa. Single-loaded corridor (편복도) along
// the north side with the stair in it, three 8 x 8 m rooms in a row on the south side facing the schoolyard, two full
// storeys (no double-height hall), daylight. Footprint x -12..12, z -8..3; the yard is south of it (z > 3).
//   ground: stairHall = 1층 복도 + 현관 | class11 = 1학년 1반 | class12 = 1학년 2반 | cafeteria = 급식실
//   upper : landing   = 2층 복도        | class21 = 2학년 1반 | lab = 과학실        | library = 도서실
// ('stairHall' keeps its id: the stair, its floor hole and the mess generator key on it.)
// Shared with the villa: floor heights, the stair + stairwell hole (layout.js STAIRS / STAIRWELL_HOLE), wall conventions.

export const SCHOOL_FOOT = { x0: -12, x1: 12, z0: -8, z1: 3 };
const CZ = -5;      // corridor / classroom wall line

export const SCHOOL_ROOMS = [
  // ---------------- ground floor (level 0)
  { id: 'stairHall', type: 'corridor',  level: 0, x0: -12, x1: 12, z0: -8, z1: CZ, ceil: 3.4 },
  { id: 'class11',   type: 'classroom', level: 0, x0: -12, x1: -4, z0: CZ, z1: 3, ceil: 3.4 },
  { id: 'class12',   type: 'classroom', level: 0, x0: -4,  x1: 4,  z0: CZ, z1: 3, ceil: 3.4 },
  { id: 'cafeteria', type: 'cafeteria', level: 0, x0: 4,   x1: 12, z0: CZ, z1: 3, ceil: 3.4 },
  // ---------------- upper floor (level 1)
  { id: 'landing',   type: 'corridor',  level: 1, x0: -12, x1: 12, z0: -8, z1: CZ, ceil: 3.2 },
  { id: 'class21',   type: 'classroom', level: 1, x0: -12, x1: -4, z0: CZ, z1: 3, ceil: 3.2 },
  { id: 'lab',       type: 'lab',       level: 1, x0: -4,  x1: 4,  z0: CZ, z1: 3, ceil: 3.2 },
  { id: 'library',   type: 'library',   level: 1, x0: 4,   x1: 12, z0: CZ, z1: 3, ceil: 3.2 },
];

export const SCHOOL_UPPER_SLAB = [{ x0: -12, x1: 12, z0: -8, z1: 3 }];
// glass rails around the stairwell hole in the upper corridor (south side + west end; the stair arrives at the east end)
export const SCHOOL_RAILINGS = [
  { level: 1, a: [4.2, -6.2], b: [8.6, -6.2], kind: 'glass' },
  { level: 1, a: [4.2, -7.8], b: [4.2, -6.2], kind: 'glass' },
];

const WIN = (t0, t1, y0 = 0.9, y1 = 2.5) => ({ t0, t1, y0, y1, kind: 'window' });
const DOOR = (t0, t1 = t0 + 1.1) => ({ t0, t1, y0: 0, y1: 2.35, kind: 'door' });
const OPEN = (t0, t1, y1 = 2.6) => ({ t0, t1, y0: 0, y1, kind: 'open' });
// south facade: two wide windows per classroom bay (the classic row of classroom windows over the yard)
const SOUTH = () => [0, 8, 16].flatMap((b) => [WIN(b + 0.7, b + 3.7, 0.85, 2.6), WIN(b + 4.3, b + 7.3, 0.85, 2.6)]);
// corridor wall of a classroom bay starting at t = b: front + back sliding doors and a high window band between them
const BAY = (b) => [DOOR(b + 0.7), WIN(b + 2.6, b + 5.4, 1.25, 2.25), DOOR(b + 6.2)];

// Same conventions as layout.js WALLS (openings measured along a -> b).
export const SCHOOL_WALLS = [
  // ===================== level 0, exterior
  { level: 0, kind: 'exterior', a: [-12, -8], b: [12, -8], height: 3.4, openings: [
    WIN(1.2, 4.6), WIN(5.8, 9.2),                                // corridor windows (north)
    { t0: 11, t1: 13, y0: 0, y1: 2.7, kind: 'frontdoor' },       // main entrance, into the corridor
    WIN(16.6, 20.2, 0.5, 3.0),                                   // tall window behind the stair
    WIN(21.4, 23.2),
  ] },
  { level: 0, kind: 'exterior', a: [-12, -8], b: [-12, 3], height: 3.4, openings: [WIN(0.8, 2.2)] },      // corridor end (west)
  { level: 0, kind: 'exterior', a: [-12, 3], b: [12, 3], height: 3.4, openings: SOUTH() },
  { level: 0, kind: 'exterior', a: [12, -8], b: [12, 3], height: 3.4, openings: [WIN(0.8, 2.2), WIN(5, 9)] },   // corridor end, cafeteria east
  // ===================== level 0, interior
  { level: 0, kind: 'interior', a: [-12, CZ], b: [12, CZ], openings: [
    ...BAY(0), ...BAY(8),
    OPEN(16.7, 19.1), WIN(19.9, 21.7, 1.25, 2.25), DOOR(22.3),   // cafeteria: wide serving-hour opening + a side door
  ] },
  { level: 0, kind: 'interior', a: [-4, CZ], b: [-4, 3], openings: [] },       // class 1-1 | class 1-2 (blackboard wall)
  { level: 0, kind: 'interior', a: [4, CZ], b: [4, 3], openings: [] },         // class 1-2 | cafeteria

  // ===================== level 1, exterior
  { level: 1, kind: 'exterior', a: [-12, -8], b: [12, -8], height: 3.2, openings: [
    WIN(1.2, 4.6), WIN(5.8, 9.2), WIN(10.6, 13.4), WIN(21.4, 23.2),
  ] },
  { level: 1, kind: 'exterior', a: [-12, -8], b: [-12, 3], height: 3.2, openings: [WIN(0.8, 2.2)] },
  { level: 1, kind: 'exterior', a: [-12, 3], b: [12, 3], height: 3.2, openings: SOUTH() },
  { level: 1, kind: 'exterior', a: [12, -8], b: [12, 3], height: 3.2, openings: [WIN(0.8, 2.2), WIN(5, 9)] },
  // ===================== level 1, interior
  { level: 1, kind: 'interior', a: [-12, CZ], b: [12, CZ], openings: [
    ...BAY(0), ...BAY(8),
    OPEN(16.7, 19.1), WIN(19.9, 21.7, 1.25, 2.25), DOOR(22.3),   // library: open reading-room entrance + a side door
  ] },
  { level: 1, kind: 'interior', a: [-4, CZ], b: [-4, 3], openings: [] },       // class 2-1 | lab
  { level: 1, kind: 'interior', a: [4, CZ], b: [4, 3], openings: [] },         // lab | library
];
