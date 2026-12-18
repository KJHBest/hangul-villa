// The SHOPPING MALL stage ("크리스마스 쇼핑몰"): three storeys around a central atrium with a giant Christmas tree.
// Footprint x -12..12, z -8..8. Per floor: the concourse ring (x -8..8) around the atrium void (x -4..4, z -4..4) and two
// shops on the west + two on the east side. Stairs / escalators hug the void: two from the ground to the first floor
// (west + east), two from the first to the second (north + south). One cleaning robot patrols the ground concourse.
// Geometry + colliders: src/house/mall.js; shop fittings: src/furniture/mall.js.
export const MALL_FOOT = { x0: -12, x1: 12, z0: -8, z1: 8 };
export const MALL_FLOOR_Y = [0, 3.4, 6.8];
export const MALL_ROOF_Y = 10.2;
export const MALL_VOID = { x0: -4, x1: 4, z0: -4, z1: 4 };
// ramps (always climbable slopes): w = the strip they occupy, lo -> hi along `axis`; esc = escalator (carries you up)
export const MALL_RAMPS = [
  { id: 'A', from: 0, axis: 'z', dir: -1, x0: -5.4, x1: -4.05, z0: -2.6, z1: 2.6, esc: true },    // west: up toward the north
  { id: 'B', from: 0, axis: 'z', dir: 1,  x0: 4.05, x1: 5.4,  z0: -2.6, z1: 2.6, esc: false },    // east: up toward the south
  { id: 'C', from: 1, axis: 'x', dir: 1,  x0: -2.6, x1: 2.6,  z0: -5.4, z1: -4.05, esc: true },   // north: up toward the east
  { id: 'D', from: 1, axis: 'x', dir: -1, x0: -2.6, x1: 2.6,  z0: 4.05, z1: 5.4,  esc: false },   // south: up toward the west
];
const shop = (id, type, level, west, north) => ({ id, type, level, x0: west ? -12 : 8, x1: west ? -8 : 12, z0: north ? -8 : 0, z1: north ? 0 : 8, ceil: 3.4 });
export const MALL_ROOMS = [
  { id: 'g0', type: 'concourse', level: 0, x0: -8, x1: 8, z0: -8, z1: 8, ceil: 3.4 },
  shop('toys', 'shop', 0, true, true), shop('bakery', 'shop', 0, true, false), shop('market', 'shop', 0, false, true), shop('fashion', 'shop', 0, false, false),
  { id: 'g1', type: 'concourse', level: 1, x0: -8, x1: 8, z0: -8, z1: 8, ceil: 3.4 },
  shop('books', 'shop', 1, true, true), shop('gadgets', 'shop', 1, true, false), shop('shoes', 'shop', 1, false, true), shop('arcade', 'shop', 1, false, false),
  { id: 'g2', type: 'concourse', level: 2, x0: -8, x1: 8, z0: -8, z1: 8, ceil: 3.4 },
  shop('food', 'shop', 2, true, true), shop('gifts', 'shop', 2, true, false), shop('cinema', 'shop', 2, false, true), shop('cafe', 'shop', 2, false, false),
];
export const MALL_WALLS = [];
// where an upper floor has NO floor: the atrium void and the openings over the stairs coming up from below
export const MALL_HOLES = [1, 2].flatMap((level) => [
  { level, ...MALL_VOID },
  ...MALL_RAMPS.filter((r) => r.from === level - 1).map((r) => ({ level, x0: r.x0, x1: r.x1, z0: r.z0, z1: r.z1 })),
]);
