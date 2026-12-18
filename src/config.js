// Shared constants: sun, quality tiers, gameplay tuning, item tiers. (lead-owned; ask before changing)
import * as THREE from '../lib/three/build/three.module.js';
import { STAGE } from './stage.js';

// ---------------------------------------------------------------- golden hour
function sunDir(elevDeg, azDeg) {   // compass bearing: 0 = north (-Z), 90 = east (+X)
  const el = THREE.MathUtils.degToRad(elevDeg), az = THREE.MathUtils.degToRad(azDeg);
  return new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)).normalize();
}
const VILLA_SUN = {
  elevationDeg: 11, azimuthDeg: 248,              // low, west-south-west: rakes through the living room's west + south glass
  direction: sunDir(11, 248),                      // toward the sun
  color: new THREE.Color(1.0, 0.70, 0.45),         // linear
  intensity: 4.2,
};
const VILLA_SKY = {
  zenith: new THREE.Color(0.20, 0.34, 0.62), horizon: new THREE.Color(1.0, 0.72, 0.50),
  ocean: new THREE.Color(0.05, 0.16, 0.24),
};
// the school: a clear early afternoon, sun high in the south-south-west over the schoolyard (classroom windows face it)
const SCHOOL_SUN = {
  elevationDeg: 38, azimuthDeg: 203,
  direction: sunDir(38, 203),
  color: new THREE.Color(1.0, 0.95, 0.86),
  intensity: 2.6,
};
const SCHOOL_SKY = {
  zenith: new THREE.Color(0.16, 0.38, 0.82), horizon: new THREE.Color(0.72, 0.84, 0.96),
  ocean: new THREE.Color(0.34, 0.42, 0.34),      // below the horizon: hazy far hills instead of the sea
};
// the playground: a bright late morning, sun from the south-east
const PLAYGROUND_SUN = { elevationDeg: 46, azimuthDeg: 140, direction: sunDir(46, 140), color: new THREE.Color(1.0, 0.96, 0.88), intensity: 2.7 };
const PLAYGROUND_SKY = { zenith: new THREE.Color(0.14, 0.40, 0.86), horizon: new THREE.Color(0.74, 0.86, 0.97), ocean: new THREE.Color(0.36, 0.46, 0.36) };
// the mall: a winter evening outside the glass roof; inside it is all warm lamps
const MALL_SUN = { elevationDeg: 55, azimuthDeg: 200, direction: sunDir(55, 200), color: new THREE.Color(0.72, 0.8, 1.0), intensity: 1.3 };
const MALL_SKY = { zenith: new THREE.Color(0.03, 0.06, 0.18), horizon: new THREE.Color(0.2, 0.22, 0.4), ocean: new THREE.Color(0.08, 0.09, 0.14) };
// the old town: the golden hour of a sunset. The sun hangs low in the west, almost in line with the river: it sets over the
// water, the west-facing gables, the towers and the north quay glow orange, the lanes lie in long warm shade where the
// lanterns, the lit windows and the fairy lights take over
const OLDTOWN_SUN = { elevationDeg: 15, azimuthDeg: 262, direction: sunDir(15, 262), color: new THREE.Color(1.0, 0.64, 0.38), intensity: 3.9 };
const OLDTOWN_SKY = { zenith: new THREE.Color(0.2, 0.33, 0.62), horizon: new THREE.Color(1.0, 0.7, 0.46), ocean: new THREE.Color(0.16, 0.2, 0.26) };
export const SUN = STAGE === 'oldtown' ? OLDTOWN_SUN : STAGE === 'mall' ? MALL_SUN : STAGE === 'playground' ? PLAYGROUND_SUN : STAGE === 'school' ? SCHOOL_SUN : VILLA_SUN;
export const SKY = STAGE === 'oldtown' ? OLDTOWN_SKY : STAGE === 'mall' ? MALL_SKY : STAGE === 'playground' ? PLAYGROUND_SKY : STAGE === 'school' ? SCHOOL_SKY : VILLA_SKY;

// ---------------------------------------------------------------- quality tiers
export const QUALITY = {
  high: {
    name: 'high', pixelRatioMax: 2.0, minPixelRatio: 0.8,
    shadows: true, shadowMapSize: 4096, ao: true, bloom: true, smaa: true, ssr: false, dof: true,
    envProbes: true, probeSize: 256, physicalMaterials: true, textureSize: 1024,
    itemDensity: 0.92, decorDetail: 1.0, particles: 1.0, maxPlayers: 4,
  },
  medium: {
    name: 'medium', pixelRatioMax: 1.5, minPixelRatio: 0.65,
    shadows: true, shadowMapSize: 2048, ao: false, bloom: true, smaa: false, ssr: false, dof: false,
    envProbes: true, probeSize: 128, physicalMaterials: true, textureSize: 512,
    itemDensity: 0.42, decorDetail: 0.7, particles: 0.6, maxPlayers: 4,
  },
  low: {
    name: 'low', pixelRatioMax: 1.0, minPixelRatio: 0.55,
    shadows: true, shadowMapSize: 1024, ao: false, bloom: true, smaa: false, ssr: false, dof: false,
    envProbes: false, probeSize: 64, physicalMaterials: false, textureSize: 256,
    itemDensity: 0.16, decorDetail: 0.4, particles: 0.35, maxPlayers: 4,
  },
};

// ---------------------------------------------------------------- gameplay
export const GAME = {
  duration: 300,             // seconds per round
  startRadius: 0.05,         // Pomu radius at start (m)
  maxRadius: 0.95,
  eatRatio: 0.72,            // can eat items with size <= eatRatio * diameter
  softRatio: 3.2,            // too big to eat but size <= softRatio * diameter: Pomu (jelly) oozes through it, slowed down;
                             // bigger things are solid. 0 = everything too big is solid (the old behaviour)
  softSpeed: [0.78, 0.34],   // speed while oozing through, as a share of top speed: just-too-big .. softRatio-sized
  growth: 0.25,              // volume gain factor per eaten item (see GAME.md "Tuning"; 0.22 before the buried-floor pile layer, 0.45 before the mega mess)
  coopGrowth: [1.0, 1.45, 1.8, 2.15],  // co-op growth factor by player count 1..4 (one shared set, split between the players ~N^0.6)
  stairRadius: 0.17,         // radius needed to climb the stairs (ramp collider)
  comboWindow: 1.2,          // seconds between eats to keep the STREAK alive (any eat refreshes it)
  comboMax: 5,
  comboSteps: [4, 15, 40, 100],   // streak length (eats in a row) for ×2 ×3 ×4 ×5: in a buried house every eat chains, so the
                                  // multiplier rewards KEEPING the slurp going (big Pomu reaches ×5 in ~2 s, tiny Pomu in ~12 s)
  moveAccel: 9.0,            // base rolling acceleration at start size (scaled with sqrt(radius))
  launchBoost: 0.9,          // extra acceleration from standstill (fades out toward top speed): snappy starts, soft top
  turnGrip: [8.5, 4.2],      // sideways-velocity bleed rate (1/s) tiny -> big: small Pomu darts, big Pomu carries momentum
  baseSpeed: 0.78,           // top speed = baseSpeed + maxSpeedPerRadius * radius, clamped
  maxSpeedPerRadius: 6.4,
  minTopSpeed: 1.0, maxTopSpeed: 6.5,
  dashBoost: 1.8,            // dash multiplier
  dashCooldown: 1.0,
  magnet: [2.3, 1.7],        // small items (size <= magnetFrac * edible size) get slurped from magnet(r) * radius away:
                             // [tiny, big] multiplier, smoothstep over magnetR; tiny Pomu also gets at least magnetMin (m)
  magnetR: [0.05, 0.6],
  magnetMin: 0.15,           // × clamp(sqrt(magnetRefDensity / item-set density), 1, 1.6): 0.15 high, 0.20 co-op, 0.24 low
  magnetRefDensity: 0.45,
  magnetFrac: 0.55,
  eatsPerFrame: 14,          // cap on engulfs started per frame (nearest first; the rest stream in over the next frames)
  netRate: 15,               // state messages per second
};

// Mess tiers (size = bounding diameter in meters). items/ builds the concrete catalog inside these ranges.
// "Mega mess" (items/heap.js): itemDensity 0.92 / 0.42 / 0.16 -> ~24.2k / ~15.2k / ~9.0k items INCLUDING the buried-floor pile
// layer (classic set ~12.2k / ~6.3k / ~2.8k + the dense starter field), co-op 0.18 -> ~9.6k (GAME.md items).
export const ITEM_TIERS = [
  { tier: 0, name: 'crumbs',   size: [0.012, 0.035], points: 1,   examples: 'crumbs, cereal, coins, bottle caps, buttons, candy, popcorn, gummies' },
  { tier: 1, name: 'small',    size: [0.04, 0.09],   points: 3,   examples: 'wrappers, toy bricks, crayons, batteries, keys, dice, chocolate bars, fruit, tubes, cookies' },
  { tier: 2, name: 'handheld', size: [0.10, 0.20],   points: 8,   examples: 'socks, cups, cans, PET bottles, cartons, cup noodles, snack bags/boxes, ramen packs, flyers, lotion' },
  { tier: 3, name: 'medium',   size: [0.22, 0.38],   points: 20,  examples: 'books, shoes, plush toys, cereal boxes, T-shirts, towels, magazines, controllers, caps' },
  { tier: 4, name: 'large',    size: [0.40, 0.65],   points: 50,  examples: 'cushions, pizza boxes, backpacks, laundry piles, jeans, drink 6-packs, toolboxes, buckets' },
  { tier: 5, name: 'huge',     size: [0.70, 1.10],   points: 120, examples: 'trash bags, cardboard boxes, beanbag, suitcase, laundry basket, skateboard' },
];

// ---------------------------------------------------------------- multiplayer
export const NET = {
  // Same-origin by default (the Worker serves the game). Override with ?server=wss://host for testing.
  path: '/ws',
  maxPlayers: 4,
  colors: ['#ff8fb1', '#7fd4ff', '#ffd166', '#9be38b'],   // Pomu fur colors per slot
};
