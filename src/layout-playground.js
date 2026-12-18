// The PLAYGROUND stage ("모험 놀이터"): no building at all — a fenced adventure playground, 46 x 28 m, one level.
// "Rooms" are just zones of the ground (the mess generator, the HUD and the ranking of cleaned areas work per room):
//   slides  = 모험 놀이대 (three towers, bridges, tube slides)   rides  = 뺑뺑이 · 트램펄린 · 터널
//   sandpit = 모래 놀이터 (sand box, spring riders)              swings = 그네 · 균형 놀이
//   plaza   = 가운데 마당 (seesaws; players start here)           picnic = 쉼터 (picnic tables, bins)
// The equipment (and everything that MOVES) lives in src/furniture/playground.js; the ground, fence and surroundings in
// src/house/playground.js. No walls, no stair, no upper floor.
export const PLAYGROUND_FOOT = { x0: -23, x1: 23, z0: -14, z1: 14 };
export const PLAYGROUND_ROOMS = [
  { id: 'slides',  type: 'yard', level: 0, x0: -23, x1: -3, z0: -14, z1: 1,  ceil: 6 },
  { id: 'rides',   type: 'yard', level: 0, x0: -3,  x1: 7,  z0: -14, z1: 1,  ceil: 6 },
  { id: 'swings',  type: 'yard', level: 0, x0: 7,   x1: 23, z0: -14, z1: 1,  ceil: 6 },
  { id: 'sandpit', type: 'yard', level: 0, x0: -23, x1: -6, z0: 1,   z1: 14, ceil: 6 },
  { id: 'plaza',   type: 'yard', level: 0, x0: -6,  x1: 6,  z0: 1,   z1: 14, ceil: 6 },
  { id: 'picnic',  type: 'yard', level: 0, x0: 6,   x1: 23, z0: 1,   z1: 14, ceil: 6 },
];
export const PLAYGROUND_WALLS = [];
