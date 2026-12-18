// The OLD TOWN stage ("유럽 마을"): a fairy-tale European old town on a river. 60 x 44 m, two levels, the biggest map.
// Meters, Y up, north = -Z, east = +X. The river runs west -> east through the middle (z -3.5 .. 3.5).
//
//   north bank, LOWER town (y = 0)                       | north bank, UPPER town (y = 3.4, x >= 10)
//     gate   = 성문 거리: clock-tower gate in the west wall, | church    = 성당 광장: little church with an onion
//              the gate street (players start here)        |             tower, a well, houses
//     square = 시청 광장: town hall with an arcade, the big | belvedere = 전망 테라스: the terrace over the river
//              fountain, market stalls, open to the river  |
//     fork   = 갈림길: the street forks round the crooked   | skybridge = 하늘다리: the high stone bridge (level 1)
//              house: the left way climbs (ramp) to the    |             from the terrace over quay + river
//              upper town, the right way stays low         |
//   nquay / squay = 강변길: the two quay promenades (pass under the sky bridge);  river = 강과 다리: the covered
//              wooden bridge (west) and the humped stone bridge (by the square)
//   south bank, LOWER (y = 0)                             | south bank, UPPER (y = 3.4, x >= 12)
//     alleys = 서쪽 골목, piazza = 골목 광장: narrow lanes   | garden    = 언덕 정원: hedges, a pavilion, a villa;
//              between colourful houses, a small piazza    |             a stair street cut into the hill leads down
//
// "Rooms" are zones (mess generator, HUD label, cleaned-area toasts work per room): rects that also cover the houses in
// them — houses, the river and the raised ground are colliders / holes, so only the streets carry mess.
// Geometry + colliders: src/house/oldtown.js; street furniture + everything that carries mess: src/furniture/oldtown.js.
export const OLDTOWN_FOOT = { x0: -30, x1: 30, z0: -22, z1: 22 };
export const UP = 3.4;                               // height of the upper town
export const OLDTOWN_FLOOR_Y = [0, UP];
export const RIVER = { z0: -3.5, z1: 3.5, waterY: -1.3, bedY: -2.6 };
export const NQ = -6.5, SQ = 6.5;                    // inner edges of the north / south quay promenades

// bridges of the lower level: a strip in x, spanning the river in z. hump = how far the deck rises in the middle
export const BRIDGES = [
  { id: 'covered', x0: -26.2, x1: -23.2, hump: 0 },                 // covered wooden bridge with flower boxes
  { id: 'stone', x0: -11, x1: -7, hump: 1.0, run: 2.5 },            // old stone bridge: up 2.5 m, flat 2 m, down 2.5 m
];
// the high bridge of the upper level (deck at UP), from the belvedere to the hill garden
export const SKYBRIDGE = { x0: 14, x1: 18, z0: NQ, z1: SQ };

// walkable slopes between the two levels (always climbable): the surface rises y0 -> y1 along `axis` in direction `dir`
export const TOWN_RAMPS = [
  { id: 'fork', axis: 'x', dir: 1, x0: 0, x1: 10, z0: -18, z1: -14, y0: 0, y1: UP, steps: false },      // the upper way of the fork: a sloping street
  { id: 'quay', axis: 'x', dir: 1, x0: 22, x1: 28, z0: NQ, z1: RIVER.z0, y0: 0, y1: UP, steps: true },  // stair from the north quay to the terrace
  { id: 'hill', axis: 'x', dir: 1, x0: 12, x1: 18.5, z0: 13, z1: 15.6, y0: 0, y1: UP, steps: true },    // stair street cut into the hill garden
];
export const QUAY_LANDING = { x0: 28, x1: 30, z0: NQ, z1: RIVER.z0 };   // top of the quay stair (level with the terrace)
export const HILL_CUT = { x0: 12, x1: 18.5, z0: 13, z1: 15.6 };     // the stair street's slot in the hill garden

// solid raised ground of the upper town (top at UP)
export const UPPER_BLOCKS = [
  { x0: 10, x1: 30, z0: -22, z1: NQ },                // north: church square + belvedere
  { x0: 12, x1: 30, z0: SQ, z1: HILL_CUT.z0 },        // south: the hill garden, around the stair street
  { x0: 12, x1: 30, z0: HILL_CUT.z1, z1: 22 },
  { x0: HILL_CUT.x1, x1: 30, z0: HILL_CUT.z0, z1: HILL_CUT.z1 },
];

const zone = (id, level, x0, x1, z0, z1, extra) => ({ id, type: 'street', level, x0, x1, z0, z1, ceil: 8, ...(extra || {}) });
export const OLDTOWN_ROOMS = [
  zone('gate', 0, -30, -16, -22, NQ),
  zone('square', 0, -16, -2, -22, NQ),
  zone('fork', 0, -2, 10, -22, NQ),
  zone('nquay', 0, -30, 30, NQ, RIVER.z0),
  zone('river', 0, -30, 30, RIVER.z0, RIVER.z1, { noPickups: true }),      // only the bridge decks are ground here
  zone('squay', 0, -30, 30, RIVER.z1, SQ),
  zone('alleys', 0, -30, -11, SQ, 22),
  zone('piazza', 0, -11, 12, SQ, 22),
  zone('church', 1, 10, 30, -22, -10),
  zone('belvedere', 1, 10, 30, -10, NQ),
  zone('skybridge', 1, SKYBRIDGE.x0, SKYBRIDGE.x1, SKYBRIDGE.z0, SKYBRIDGE.z1),
  zone('garden', 1, 12, 30, SQ, 22),
];
export const OLDTOWN_WALLS = [];

// where a level has NO ground inside its zones: the water between the bridges (level 0), the stair slot (level 1)
const riverGaps = [];
{
  let x = OLDTOWN_FOOT.x0;
  for (const b of [...BRIDGES].sort((p, q) => p.x0 - q.x0)) { if (b.x0 > x) riverGaps.push([x, b.x0]); x = b.x1; }
  if (x < OLDTOWN_FOOT.x1) riverGaps.push([x, OLDTOWN_FOOT.x1]);
}
export const OLDTOWN_HOLES = [
  ...riverGaps.map(([x0, x1]) => ({ level: 0, x0, x1, z0: RIVER.z0, z1: RIVER.z1 })),
  { level: 1, ...HILL_CUT },
];

// ---------------------------------------------------------------- the houses
// One entry = one block of houses (solid). The block is cut into narrow houses along `along` ('x' | 'z'), each with its
// own colour, height and roof. base = ground it stands on (0 | UP); faces = sides that look onto a street ('n','s','w','e':
// they get windows, doors, timber); style: 'fach' = half-timbered (north bank), 'med' = painted stucco (south bank).
// n = number of houses in the block, floors = storeys of the lowest house (some are one higher).
const blk = (id, x0, x1, z0, z1, o) => ({ id, x0, x1, z0, z1, base: 0, style: 'fach', along: 'x', n: 1, floors: 3, faces: 'nsew', ...o });
export const TOWN_BLOCKS = [
  // ---- north bank, lower town
  blk('n1', -30, -16, -22, -15, { n: 3, faces: 'se', floors: 3 }),                         // north side of the gate street
  blk('w1', -30, -25.9, -11, NQ, { n: 1, faces: 'nse', floors: 2 }),                       // between the gate street and the quay
  blk('w2', -23.5, -16, -11, NQ, { n: 2, faces: 'nswe', floors: 2 }),
  blk('f1', -2, 10, -22, -18, { n: 3, faces: 'sw', floors: 3, step: true }),               // along the sloping street (stepping up)
  blk('crooked', 0.5, 7, -14, -9.5, { n: 1, faces: 'snwe', floors: 3, crooked: true, ridge: 'x' }),    // the crooked house in the fork (gable toward the square)
  // ---- north bank, upper town
  blk('u1', 10, 20, -22, -18.4, { n: 2, base: UP, faces: 'sw', floors: 2 }),
  blk('u2', 10, 13, -10, NQ, { n: 1, base: UP, faces: 'nse', floors: 2 }),
  // ---- south bank, lower: the alley quarter (painted stucco)
  blk('s1', -30, -21, SQ, 13, { n: 3, style: 'med', faces: 'nse', floors: 3 }),
  blk('s2', -18.4, -11, SQ, 13, { n: 2, style: 'med', faces: 'nswe', floors: 3 }),
  blk('s3', -7, 2, SQ, 13, { n: 3, style: 'med', faces: 'nswe', floors: 3 }),
  blk('s4', 4.6, 12, SQ, 13, { n: 2, style: 'med', faces: 'nsw', floors: 3 }),
  blk('s5', -30, -21, 15.6, 22, { n: 3, style: 'med', faces: 'ne', floors: 3 }),
  blk('s6', -18.4, -14, 15.6, 22, { n: 1, style: 'med', faces: 'nwe', floors: 3 }),
  blk('s7', -4, 12, 15.6, 22, { n: 4, style: 'med', faces: 'nw', floors: 3 }),
  // ---- south bank, upper: villas round the hill garden
  blk('g1', 26, 30, SQ, 17, { n: 2, base: UP, style: 'med', along: 'z', faces: 'wn', floors: 2 }),
  blk('g2', 20, 30, 19, 22, { n: 2, base: UP, style: 'med', faces: 'nw', floors: 2 }),
];
// special buildings (built one by one in src/house/oldtown.js)
export const TOWN_HALL = { x0: -16, x1: -2, z0: -22, z1: -18, arcade: 2.2 };     // arcade depth on its south side
export const GATE_TOWER = { x0: -32.4, x1: -29, z0: -15.4, z1: -10.6, pass: [-14.6, -11.4], h: 15 };   // passage along x
export const CHURCH = { x0: 23.5, x1: 30, z0: -21, z1: -12, tower: { x0: 20.6, x1: 23.5, z0: -18, z1: -15 } };

// Street lamps: [zone, x, z] — an iron post with a lantern TOWN_LAMP_H above that zone's ground. The furniture module draws
// them; src/look/lighting.js puts a real (pooled) light on the few nearest to the camera.
export const TOWN_LAMP_H = 3.2;
export const TOWN_LAMPS = [
  ['gate', -28.9, -14.55], ['gate', -22.2, -11.45], ['gate', -17.2, -14.55], ['gate', -25.75, -8.6],
  ['square', -15.2, -17.0], ['square', -2.8, -17.0], ['square', -15.2, -7.4], ['square', -2.8, -7.4],
  ['fork', -1.4, -9.0], ['fork', 7.6, -9.9], ['fork', 9.6, -11.2],
  ['nquay', -27.4, -3.72], ['nquay', -17.4, -3.72], ['nquay', -1.6, -3.72], ['nquay', 4.4, -3.72], ['nquay', 9.6, -3.72], ['nquay', 19.0, -3.72],
  ['squay', -22.0, 3.72], ['squay', -14.4, 3.72], ['squay', -2.6, 3.72], ['squay', 3.6, 3.72], ['squay', 8.9, 3.72], ['squay', 12.6, 3.72], ['squay', 24.4, 3.72],
  ['alleys', -13.7, 21.6], ['alleys', -22.6, 13.14], ['alleys', -18.54, 14.9], ['alleys', -20.86, 9.4], ['alleys', -18.54, 19.0], ['alleys', -27.2, 15.46],
  ['piazza', -4.3, 15.9], ['piazza', -2.6, 15.46], ['piazza', 8.6, 13.14], ['piazza', -10.86, 10.2], ['piazza', -7.14, 7.6], ['piazza', 2.14, 10.4], ['piazza', 4.2, 13.14],
  ['church', 10.8, -13.6], ['church', 21.6, -13.2], ['church', 20.6, -19.2], ['church', 14.8, -18.1],
  ['belvedere', 13.6, -7.2], ['belvedere', 29.6, -11.6], ['belvedere', 22.2, -7.1],
  ['skybridge', 14.55, -2.2], ['skybridge', 17.45, 2.2],
  ['garden', 20.85, 13.2], ['garden', 12.5, 12.5], ['garden', 26.1, 7.2], ['garden', 19.6, 21.5], ['garden', 18.0, 7.0],
];

/** players start on the gate street, just inside the gate, looking east toward the square */
export const TOWN_SPAWN = [[-26.4, -13.6], [-26.4, -12.4], [-27.5, -13.6], [-27.5, -12.4]];
