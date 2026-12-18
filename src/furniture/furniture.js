// Furniture + decor for every room of layout.js. createFurniture({ scene, Q, house }) -> { group, colliders, surfaces, update, lamps, stats }
// All placement is in world coordinates derived from the layout (room rects, wall faces). Geometry is merged per material;
// repeated pieces (dining chairs, bar stools, books) are instanced.
import * as THREE from '../../lib/three/build/three.module.js';
import { ROOMS, FLOOR_Y, CEIL_Y, WALL_T, OUTSIDE, roomById } from '../layout.js';
import { createBuilder } from './builder.js';
import { STAGE } from '../stage.js';
import { createSchoolFurniture } from './school.js';
import { createPlaygroundFurniture } from './playground.js';
import { createMallFurniture } from './mall.js';
import { createOldTownFurniture } from './oldtown.js';
import { buildContactShadows } from './contact.js';
import { rbox, cyl, sphere, ART_PALETTES } from './shapes.js';
import {
  initPieces, K, COL, sofa, loungeChair, diningChairGeom, barStoolGeom, benchUph, benchWood, coffeeTable, sideTable, diningTable,
  daybed, tableLamp, floorLampArc, floorLampPaper, pendantGlobe, linearPendant, shelving, credenza, tv, soundbar, gameConsole, rug, art,
  mirrorRound, figTree, olive, paddlePlant, bladePlant, smallPlant, vase, bowl, branches, bookStack, sculptureSmall, candle,
} from './pieces.js';
import {
  baseRun, tallUnit, rangeHood, floatingShelf, island, bed, nightstand, wardrobe, dresser, desk, deskChair, ottoman,
  bunkBed, toyShelf, teepee, kidsTable, vanity, tub, shower, toilet, towelLadder, towelRail, stoolSmall,
  lounger, umbrella, planter, outdoorTable,
} from './pieces2.js';

const S = 0, N = Math.PI, E = Math.PI / 2, W = -Math.PI / 2;   // facing directions (local +Z -> world)
const EXT = WALL_T.exterior / 2, INT = WALL_T.interior / 2;

// small local pieces -------------------------------------------------------
function consoleTable(f, o = {}) {
  const w = o.w ?? 1.6, d = o.d ?? 0.4, h = o.h ?? 0.8;
  f.add(rbox(w, 0.05, d, 0.012, { rs: 2 }).translate(0, h - 0.025, 0), o.top ?? 'stone_travertine', 0xd9c8ac);
  for (const sx of [-1, 1]) f.add(rbox(0.1, h - 0.05, d - 0.08, 0.03, { rs: 2, taper: 0.8 }).translate(sx * (w / 2 - 0.16), (h - 0.05) / 2, 0), o.leg ?? 'stone_travertine', 0xcdb99a);
  f.add(rbox(w - 0.36, 0.03, d - 0.1, 0.01).translate(0, 0.18, 0), o.leg ?? 'stone_travertine', 0xcdb99a);
  f.box(-w / 2, 0, -d / 2, w / 2, h, d / 2);
  f.surf('table', -w / 2 + 0.05, -d / 2 + 0.04, w / 2 - 0.05, d / 2 - 0.04, h);
  if (K.q > 0.25) {
    if (o.lamp !== false) tableLamp(f.at(-w / 2 + 0.3, h, -0.02), { h: 0.55, tint: 0x3c3a36 });
    vase(f, w / 2 - 0.3, h, -0.02, 0.36, 'ceramic_glaze', COL.cream, 0); branches(f, w / 2 - 0.3, h + 0.32, -0.02, 0.55, 77);
    bookStack(f, 0.05, 0.02, h, 3, 0.22, 0.28);
    if (K.q > 0.6) sculptureSmall(f, 0.05, h + 0.1, 0.02, 0.12, 1);
  }
}
function toyChest(f) {   // painted toy chest with a few toys peeking out
  f.add(rbox(0.9, 0.45, 0.45, 0.02, { rs: 2 }).translate(0, 0.05 + 0.225, 0), 'wood_painted_white', 0xf0e6d6);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) f.add(cyl(0.02, 0.02, 0.05, 8).translate(sx * 0.38, 0, sz * 0.17), 'wood_oak');
  f.add(rbox(0.92, 0.04, 0.47, 0.012, { rs: 2 }).translate(0, 0.52, 0), 'wood_painted_white', COL.sky);
  f.add(sphere(0.07, 14, 10).translate(0.25, 0.6, 0.02), 'plastic_glossy', COL.coral);
  f.add(rbox(0.08, 0.08, 0.08, 0.008).rotateY(0.4).translate(-0.2, 0.58, 0.05), 'plastic', COL.lemon);
  f.box(-0.46, 0, -0.235, 0.46, 0.54, 0.235);
  f.surf('shelf', -0.4, -0.18, 0.4, 0.18, 0.54);
}
function plinthSculpture(f, o = {}) {
  const h = o.h ?? 0.9;
  f.add(rbox(0.45, h, 0.45, 0.01).translate(0, h / 2, 0), 'stone_travertine', 0xe0d2bb);
  const k = new THREE.TorusKnotGeometry(0.17, 0.04, K.q >= 0.9 ? 160 : 80, K.q >= 0.9 ? 14 : 8, 2, 3);
  f.add(k.translate(0, h + 0.25, 0), 'metal_brass');
  f.box(-0.225, 0, -0.225, 0.225, h + 0.45, 0.225);
}

/** create a frame at world (x, z) on the room's floor, facing `rot` */
function makePut(B) {
  return (room, x, z, rot = 0) => {
    if (room === 'outside') return B.root('outside', 0).at(x, OUTSIDE.terrace.y, z, rot);
    const R = roomById(room);
    return B.root(room, R.level).at(x, FLOOR_Y[R.level], z, rot);
  };
}
// wall inner-face coordinate for a room side ('n','s','w','e')
function face(room, side) {
  const R = roomById(room);
  const ext = (v, lim) => Math.abs(Math.abs(v) - lim) < 1e-6;
  if (side === 'n') return R.z0 + (ext(R.z0, 8) ? EXT : INT);
  if (side === 's') return R.z1 - (ext(R.z1, 8) ? EXT : INT);
  if (side === 'w') return R.x0 + (ext(R.x0, 12) ? EXT : INT);
  return R.x1 - (ext(R.x1, 12) ? EXT : INT);
}

export function createFurniture({ scene, Q, house } = {}) {
  if (STAGE === 'school') return createSchoolFurniture({ scene, Q, house });
  if (STAGE === 'playground') return createPlaygroundFurniture({ scene, Q, house });
  if (STAGE === 'mall') return createMallFurniture({ scene, Q, house });
  if (STAGE === 'oldtown') return createOldTownFurniture({ scene, Q, house });
  const t0 = performance.now();
  const B = createBuilder(Q);
  initPieces(B, 20261212);
  const put = makePut(B);
  const q = B.detail;
  const PAL = ART_PALETTES;
  // ceiling height per room: the real house has suspended ceilings (ground 3.0 m); fall back to the layout
  const ceil = (id) => { const hr = house && house.rooms && house.rooms.find((r) => r.id === id); const R = roomById(id); return hr && hr.ceilY ? hr.ceilY : (R.level ? CEIL_Y[1] : (R.doubleHeight ? 6.8 : FLOOR_Y[1] - 0.25)); };
  const niche = (id) => house && house.niches && house.niches.find((x) => x.id === id);
  // place a wall piece (front facing the niche normal) with its back on the niche's back face
  const inNiche = (nv, room, depth) => { const nx = nv.normal.x; const back = nx > 0 ? nv.min.x : nv.max.x; return put(room, back + nx * depth / 2, (nv.min.z + nv.max.z) / 2, nx > 0 ? E : W); };

  // ======================================================================= GROUND FLOOR
  // ---------------- living (double height, west + south glass)
  {
    const n = face('living', 'n'), w = face('living', 'w'), s = face('living', 's');
    // media wall in front of the house's walnut slat wall (if present)
    const slat = house && house.features && house.features.slatWall ? 0.05 : 0, nm = n + slat;
    credenza(put('living', -5.9, nm + 0.235, S), { w: 2.8, h: 0.5, d: 0.45 });
    tv(put('living', -5.9, nm, S).at(0, 1.45, 0), { w: 1.9 });
    soundbar(put('living', -5.9, nm + 0.2, S).at(0, 0.5, 0), 1.0);
    if (q > 0.3) { const c = put('living', -5.9, nm + 0.235, S); vase(c, -1.1, 0.5, 0, 0.32, 'ceramic_glaze', COL.terracotta, 0); bookStack(c, 0.9, 0, 0.5, 3, 0.24, 0.3); smallPlant(c, 1.15, 0.5, 0.02, 0.25, 13); }
    paddlePlant(put('living', -4.05, n + 0.42), { h: 2.0, seed: 31 });
    shelving(put('living', -10.5, n + 0.2, S), { w: 2.5, h: 2.7, d: 0.38, cols: 3, rows: 6, key: 'wood_walnut', led: true });
    figTree(put('living', w + 0.45, n + 0.95), { h: 2.4, seed: 17 });
    // conversation group
    rug(put('living', -6.1, 1.35), 4.6, 3.8, [0xd8cfbf, 0xb7a68e, 0x9d8f7e], 'border', 5);
    sofa(put('living', -5.9, 3.0, N), { w: 3.4, d: 1.05, arms: [true, false], pillows: [COL.terracotta, COL.oat, COL.olive, COL.sand], seed: 1 });
    sofa(put('living', -8.125, 2.675, E), { w: 1.75, d: 1.05, arms: [false, true], pillows: [COL.rust], seed: 2 });
    coffeeTable(put('living', -5.9, 1.2), { w: 1.6, d: 0.95, seed: 3 });
    sideTable(put('living', -3.85, 2.55), { r: 0.24, h: 0.5, key: 'stone_travertine', tint: 0xcdb99a, lamp: true });
    floorLampArc(put('living', -3.75, 3.65, 0).at(0, 0, 0, 2.5), { reach: 1.7 });
    // sunset lounge chairs by the west glass
    loungeChair(put('living', w + 1.25, 0.9, W + 0.35));
    loungeChair(put('living', w + 1.25, 2.9, W - 0.35));
    sideTable(put('living', w + 0.8, 1.9), { r: 0.22, h: 0.46 });
    // daybed + reading corner near the pool glass
    daybed(put('living', -6.4, s - 0.9, S), { w: 2.2, d: 0.85 });
    floorLampPaper(put('living', -4.6, s - 0.6), { h: 1.6 });
    sideTable(put('living', -4.85, s - 1.3), { r: 0.2, h: 0.45, key: 'wood_walnut' });
    olive(put('living', w + 0.6, s - 0.65), { h: 2.8, seed: 21 });
    figTree(put('living', -1.45, s - 0.6), { h: 2.2, seed: 18, potTint: 0x3c3a36 });
    if (!(house && house.features && house.features.featureWall)) {   // (the real house has a concrete fireplace wall here)
      art(B.root('living', 0).at(-INT, 5.0, 4.6, W), 3.2, 2.0, { frame: 'none', style: 'field', pal: PAL[0], seed: 101, depth: 0.05 });
    }
  }
  // ---------------- kitchen + dining
  {
    const e = face('kitchen', 'e'), s = face('kitchen', 's'), n = face('kitchen', 'n');
    tallUnit(put('kitchen', e - 0.32, n + 0.45, W), { w: 0.9, kind: 'fridge' });
    tallUnit(put('kitchen', e - 0.32, n + 1.275, W), { w: 0.75, kind: 'oven' });
    const runZ0 = n + 1.65, runZ1 = 1.75, runW = runZ1 - runZ0, rc = (runZ0 + runZ1) / 2;
    baseRun(put('kitchen', e - 0.31, rc, W), { w: runW, sink: -0.55, cook: 0.55 });
    rangeHood(put('kitchen', e, rc + 0.55, W).at(0, 1.62, 0), { w: 0.9, h: 3.4 - 1.62, d: 0.5 });
    floatingShelf(put('kitchen', e, rc - 0.55, W).at(0, 1.5, 0), 1.0);
    island(put('kitchen', 4.9, 1.0, W), { w: 3.0, d: 1.15 });
    const stool = B.proto('barStool', barStoolGeom, { cols: [[-0.21, 0, -0.21, 0.21, 0.68, 0.21]] });
    for (const z of [0.1, 1.0, 1.9]) put('kitchen', 3.95, z, E).proto(stool);
    const kc = ceil('kitchen');
    for (const z of [0.1, 1.0, 1.9]) pendantGlobe(B.root('kitchen', 0).at(4.9, kc, z), kc - 2.15, 0.15);
    // dining
    diningTable(put('kitchen', 3.6, 5.2), { w: 3.0, d: 1.1 });
    const chair = B.proto('diningChair', diningChairGeom, { cols: [[-0.25, 0, -0.26, 0.25, 0.48, 0.26], [-0.25, 0, -0.26, 0.25, 0.85, -0.18]] });
    for (const x of [2.65, 3.6, 4.55]) { put('kitchen', x, 4.42, S).proto(chair); put('kitchen', x, 5.98, N).proto(chair); }
    put('kitchen', 1.78, 5.2, E).proto(chair); put('kitchen', 5.42, 5.2, W).proto(chair);
    linearPendant(B.root('kitchen', 0).at(3.6, kc, 5.2), kc - 1.95, 1.9);
    credenza(put('kitchen', e - 0.235, 5.3, W), { w: 2.6, h: 0.72, d: 0.45, key: 'wood_walnut', top: 'marble_white' });
    if (q > 0.3) { const c = put('kitchen', e - 0.235, 5.3, W); tableLamp(c.at(-0.9, 0.72, -0.02), { h: 0.55, tint: COL.cream }); bowl(c, 0.2, 0.72, 0, 0.18, 'ceramic_glaze', 0x3c3a36); vase(c, 0.85, 0.72, -0.04, 0.42, 'ceramic_glaze', COL.stone, 1); }
    art(B.root('kitchen', 0).at(e, 1.75, 5.3, W), 1.5, 1.0, { frame: 'wood_oak', style: 'horizon', pal: PAL[2], seed: 102 });
    olive(put('kitchen', e - 0.5, s - 0.55), { h: 2.3, seed: 23, potR: 0.3, potH: 0.5, potTint: 0xd9d0c2 });
    rug(put('kitchen', 3.6, 5.2), 4.2, 2.8, [0xcfc3ae, 0xa8967c, 0x8d7d68], 'stripe', 8);
  }
  // ---------------- foyer
  {
    const n = face('foyer', 'n'), w = face('foyer', 'w');
    consoleTable(put('foyer', w + 0.21, -3.6, E), { w: 1.6, d: 0.4 });
    mirrorRound(put('foyer', w, -3.6, E).at(0, 1.62, 0), 0.48);
    credenza(put('foyer', -2.75, n + 0.2, S), { w: 2.1, h: 0.85, d: 0.38, key: 'wood_white_oak', top: 'wood_white_oak' });
    if (q > 0.3) { const c = put('foyer', -2.75, n + 0.2, S); bowl(c, -0.6, 0.85, 0, 0.14, 'ceramic_glaze', 0x3c3a36); smallPlant(c, 0.7, 0.85, 0, 0.3, 5); }
    art(B.root('foyer', 0).at(-2.75, 1.8, n, S), 1.1, 0.75, { frame: 'wood_black', style: 'arcs', pal: PAL[3], seed: 103 });
    benchUph(put('foyer', 2.4, n + 0.24, S), { w: 1.4, d: 0.42, tint: COL.cocoa, fab: 'fabric_velvet' });
    art(B.root('foyer', 0).at(2.4, 1.7, n, S), 0.8, 1.0, { frame: 'wood_oak', style: 'blobs', pal: PAL[4], seed: 104 });
    figTree(put('foyer', 3.55, n + 0.45), { h: 2.2, seed: 19, potTint: 0xbfb2a0 });
    rug(put('foyer', 0, -5.0), 3.0, 3.0, [0xd6cbb8, 0x8a7a66, 0xc3b49c, 0xe2d8c6, 0x6b5a48], 'round', 11);
    pendantGlobe(B.root('foyer', 0).at(0, ceil('foyer'), -5.0), ceil('foyer') - 2.15, 0.3);
  }
  // ---------------- den (media room)
  {
    const s = face('den', 's'), w = face('den', 'w'), e = face('den', 'e'), n = face('den', 'n');
    credenza(put('den', -10.55, s - 0.235, N), { w: 2.3, h: 0.5, d: 0.45, key: 'wood_black', top: 'wood_walnut' });
    tv(put('den', -10.55, s, N).at(0, 1.38, 0), { w: 2.0 });
    gameConsole(put('den', -9.7, s - 0.24, N).at(0, 0.5, 0));
    soundbar(put('den', -10.7, s - 0.22, N).at(0, 0.5, 0), 0.9);
    sofa(put('den', -10.2, -5.6, S), { w: 3.2, d: 1.05, arms: [true, false], tint: COL.charcoal, fab: 'fabric_wool', pillows: [COL.mustard, COL.ink, COL.oat, COL.rust], seed: 7 });
    sofa(put('den', -8.075, -5.225, W), { w: 1.8, d: 1.05, arms: [false, true], tint: COL.charcoal, fab: 'fabric_wool', pillows: [COL.mustard], seed: 8 });
    rug(put('den', -9.9, -4.3), 4.2, 3.2, [0x6b6259, 0x4b4845, 0x8a8075], 'abstract', 14);
    ottoman(put('den', -10.2, -4.0), { r: 0.45, h: 0.38, tint: 0x8a5a3a, key: 'leather_cognac' });
    shelving(put('den', e - 0.18, n + 0.75, W), { w: 1.4, h: 2.2, d: 0.36, cols: 2, rows: 5, key: 'wood_black' });
    loungeChair(put('den', -5.0, -3.0, W - 0.25), { key: 'fabric_velvet', tint: COL.olive });
    floorLampPaper(put('den', -4.5, -2.5), { h: 1.4 });
    paddlePlant(put('den', w + 0.45, n + 0.45), { h: 1.7, seed: 33 });
    art(B.root('den', 0).at(e, 1.6, -3.5, W), 1.1, 0.85, { frame: 'wood_black', style: 'horizon', pal: PAL[1], seed: 105 });
  }
  // ---------------- stair hall
  {
    const s = face('stairHall', 's'), e = face('stairHall', 'e'), n = face('stairHall', 'n');
    plinthSculpture(put('stairHall', 10.9, -4.7));
    olive(put('stairHall', e - 0.5, n + 0.5), { h: 2.4, seed: 24, potR: 0.32 });
    benchWood(put('stairHall', 9.8, n + 0.22, S), { w: 1.5, d: 0.36, key: 'wood_walnut' });
    consoleTable(put('stairHall', 8.5, s - 0.21, N), { w: 1.6, d: 0.38, lamp: true });
    art(B.root('stairHall', 0).at(8.5, 1.75, s, N), 1.3, 0.9, { frame: 'wood_oak', style: 'field', pal: PAL[1], seed: 106 });
  }
  // ---------------- guest bedroom
  {
    const w = face('guestBed', 'w'), n = face('guestBed', 'n'), e = face('guestBed', 'e');
    rug(put('guestBed', 9.7, 5.5), 2.6, 3.0, [0xe0d6c6, 0xb9a991, 0xcdbfa9], 'border', 17);
    bed(put('guestBed', w + 0.16 + 1.0, 5.5, E), { w: 1.6, l: 2.0, duvet: 0xe9e2d4, pillows: [COL.white, COL.white, COL.sage, COL.sage], throwTint: COL.olive, seed: 6 });
    nightstand(put('guestBed', w + 0.25, 4.35, E), { lampTint: COL.sage });
    nightstand(put('guestBed', w + 0.25, 6.65, E), { lampTint: COL.sage });
    art(B.root('guestBed', 0).at(w, 1.7, 5.5, E), 1.3, 0.8, { frame: 'wood_oak', style: 'horizon', pal: PAL[1], seed: 107 });
    wardrobe(put('guestBed', 11.05, n + 0.3, S), { w: 1.6, h: 2.4 });
    dresser(put('guestBed', e - 0.24, 6.95, W), { w: 1.3 });
    bladePlant(put('guestBed', e - 0.35, 2.15), { h: 0.9, seed: 45, potR: 0.2, potH: 0.4, potTint: COL.cream });
  }
  // ---------------- guest bath
  {
    const w = face('guestBath', 'w'), n = face('guestBath', 'n'), e = face('guestBath', 'e');
    // vanity sits in the house's tiled alcove when it exists (niche 'guestBathVanity'), else against the west wall
    const nv = niche('guestBathVanity');
    if (nv) vanity(inNiche(nv, 'guestBath', 0.5), { w: Math.min(1.3, nv.max.z - nv.min.z - 0.12), sinks: 1, top: 'stone_travertine', sconces: false });
    else vanity(put('guestBath', w + 0.25, -0.1, E), { w: 1.0, sinks: 1, top: 'stone_travertine' });
    toilet(put('guestBath', 8.75, n, S));
    shower(put('guestBath', e - 0.55, 0.2, W), { w: 1.4, d: 1.1, cover: 0.65 });
    towelLadder(put('guestBath', 9.45, n, S), { t1: COL.white, t2: COL.oat });
  }

  // ======================================================================= UPPER FLOOR
  // ---------------- gallery walkway (1.2 m wide: wall art only + one plant at the dead end)
  {
    const n = face('gallery', 'n'), w = face('gallery', 'w');
    art(B.root('gallery', 1).at(-9.8, FLOOR_Y[1] + 1.6, n, S), 1.6, 1.1, { frame: 'wood_black', style: 'arcs', pal: PAL[0], seed: 108 });
    art(B.root('gallery', 1).at(-3.5, FLOOR_Y[1] + 1.6, n, S), 1.3, 1.0, { frame: 'wood_oak', style: 'blobs', pal: PAL[3], seed: 109 });
    bladePlant(put('gallery', w + 0.3, -1.45), { h: 1.0, seed: 46, potR: 0.18, potH: 0.4 });
  }
  // ---------------- kids room
  {
    const n = face('kids', 'n'), w = face('kids', 'w'), e = face('kids', 'e'), s = face('kids', 's');
    bunkBed(put('kids', e - 0.52, n + 1.05, W), { l: 2.05, w: 1.0, duvets: [COL.sky, COL.coral] });
    teepee(put('kids', w + 1.0, n + 0.95, 0.99), { r: 0.7, h: 1.65 });
    toyShelf(put('kids', -10.9, s - 0.19, N), { w: 1.6, seed: 0 });
    toyShelf(put('kids', w + 0.26, -4.8, E), { w: 1.6, seed: 1 });   // clear of the window stool
    rug(put('kids', -8.0, -4.8), 3.0, 3.0, [0xf3ead8, 0x9fc3d6, 0xf2d16b, 0xee8c6e, 0xa9d3bd], 'round', 19);
    kidsTable(put('kids', -8.0, -4.8));
    toyChest(put('kids', -6.0, n + 0.3, S));
    for (const [x, st, sd] of [[-11.35, 'arcs', 115], [-10.85, 'blobs', 116], [-10.35, 'horizon', 117]]) art(B.root('kids', 1).at(x, FLOOR_Y[1] + 1.45, s, N), 0.36, 0.46, { frame: 'wood_white_oak', fw: 0.018, style: st, pal: ['#fbf3e4', '#ee8c6e', '#9fc3d6', '#f2d16b', '#a9d3bd'], seed: sd });
    ottoman(put('kids', -9.6, -3.0), { r: 0.3, h: 0.3, key: 'fabric_cotton', tint: COL.mint });
    art(B.root('kids', 1).at(-4.85, FLOOR_Y[1] + 1.55, s, N), 0.7, 0.9, { frame: 'wood_white_oak', style: 'blobs', pal: ['#fbf3e4', '#ee8c6e', '#9fc3d6', '#f2d16b', '#a9d3bd'], seed: 110 });
    pendantGlobe(B.root('kids', 1).at(-8.0, ceil('kids'), -4.8), ceil('kids') - FLOOR_Y[1] - 2.3, 0.22);
  }
  // ---------------- study
  {
    const n = face('study', 'n'), w = face('study', 'w'), e = face('study', 'e'), s = face('study', 's');
    shelving(put('study', w + 0.2, -5.0, E), { w: 5.6, h: 2.85, d: 0.38, cols: 5, rows: 7, key: 'wood_walnut', books: true, fill: 0.95 });
    rug(put('study', 0.3, -5.3), 3.4, 2.6, [0x8d7d68, 0x5e5144, 0xa8967c], 'border', 21);
    desk(put('study', 0.3, -5.55, S), { w: 1.8, d: 0.8 });
    deskChair(put('study', 0.3, -6.35, S));
    loungeChair(put('study', 2.85, -6.75, -0.81), { key: 'fabric_velvet', tint: COL.terracotta });
    ottoman(put('study', 2.25, -5.95), { r: 0.26, h: 0.38, key: 'fabric_velvet', tint: COL.terracotta });
    floorLampArc(put('study', 3.45, -7.45, -2.32), { reach: 0.85 });
    sideTable(put('study', 3.55, -6.05), { r: 0.2, h: 0.48, key: 'wood_walnut' });
    art(B.root('study', 1).at(e, FLOOR_Y[1] + 1.65, -5.9, W), 1.1, 1.3, { frame: 'wood_black', style: 'field', pal: PAL[4], seed: 111 });
    credenza(put('study', 1.7, s - 0.235, N), { w: 1.8, h: 0.6, d: 0.45, key: 'wood_walnut' });
    if (q > 0.3) { const c = put('study', 1.7, s - 0.235, N); smallPlant(c, -0.5, 0.6, 0, 0.3, 61); bookStack(c, 0.3, 0, 0.6, 4, 0.24, 0.3); }
    paddlePlant(put('study', e - 0.5, s - 0.5), { h: 1.6, seed: 34, potTint: COL.cream, potKey: 'ceramic_glaze' });
  }
  // ---------------- landing
  {
    const n = face('landing', 'n'), e = face('landing', 'e'), w = face('landing', 'w');
    olive(put('landing', e - 0.5, n + 0.5), { h: 2.2, seed: 25, potR: 0.3 });
    // reading nook by the east window (circulation from the stair top runs west of it)
    rug(put('landing', 10.25, -4.3), 2.7, 2.2, [0xd9cdb8, 0x8e9a84, 0xb7a68e], 'border', 29);
    loungeChair(put('landing', 11.05, -4.35, W + 0.2), { key: 'fabric_velvet', tint: COL.sage });
    loungeChair(put('landing', 9.45, -4.05, E - 0.2), { key: 'fabric_boucle', tint: COL.oat });
    sideTable(put('landing', 10.25, -5.05), { r: 0.22, h: 0.46, key: 'stone_travertine', tint: 0xcdb99a });
    floorLampPaper(put('landing', e - 0.35, -5.75), { h: 1.5 });
    consoleTable(put('landing', w + 0.2, -5.2, E), { w: 1.3, d: 0.38 });
    art(B.root('landing', 1).at(w, FLOOR_Y[1] + 1.7, -5.2, E), 1.0, 1.2, { frame: 'wood_oak', style: 'arcs', pal: PAL[2], seed: 112 });
  }
  // ---------------- corridor
  {
    const s = face('corridor', 's'), e = face('corridor', 'e');
    consoleTable(put('corridor', 5.9, s - 0.2, N), { w: 2.0, d: 0.38, top: 'wood_walnut', leg: 'wood_walnut' });
    art(B.root('corridor', 1).at(5.9, FLOOR_Y[1] + 1.7, s, N), 1.6, 0.9, { frame: 'wood_black', style: 'horizon', pal: PAL[0], seed: 113 });
    figTree(put('corridor', e - 0.45, s - 0.45), { h: 2.0, seed: 20 });
  }
  // ---------------- master bedroom
  {
    const w = face('master', 'w'), n = face('master', 'n'), e = face('master', 'e'), s = face('master', 's');
    rug(put('master', 2.2, 4.6), 3.2, 3.6, [0xe4dccd, 0xc2b39c, 0xd5c9b5], 'border', 23);
    bed(put('master', w + 0.16 + 1.075, 4.6, E), { w: 2.0, l: 2.15, duvet: 0xf1ece2, sheet2: COL.oat, pillows: [COL.white, COL.white, COL.oat, COL.terracotta], throwTint: COL.rust, seed: 8 });
    nightstand(put('master', w + 0.25, 3.0, E));
    nightstand(put('master', w + 0.25, 6.2, E));
    art(B.root('master', 1).at(w, FLOOR_Y[1] + 1.75, 4.6, E), 1.8, 0.9, { frame: 'wood_oak', style: 'field', pal: PAL[3], seed: 114 });
    benchUph(put('master', 2.72, 4.6, E), { w: 1.5, d: 0.42, tint: COL.oat, fab: 'fabric_linen' });
    wardrobe(put('master', 5.7, n + 0.3, S), { w: 4.2, h: 2.6 });
    desk(put('master', e - 0.33, 6.3, W), { w: 1.4, d: 0.6, drawer: true });
    deskChair(put('master', e - 0.95, 6.3, E), { key: 'leather_cognac' });
    loungeChair(put('master', 4.3, s - 0.9, -0.4), { key: 'fabric_boucle', tint: COL.cream });
    sideTable(put('master', 5.1, s - 0.55), { r: 0.2, h: 0.46, key: 'stone_travertine', tint: 0xcdb99a });
    figTree(put('master', 0.6, s - 0.55), { h: 2.0, seed: 22, potTint: 0xcfc4b3 });
  }
  // ---------------- master bath
  {
    const w = face('masterBath', 'w'), e = face('masterBath', 'e'), s = face('masterBath', 's');
    const mv = niche('masterBathVanity');
    if (mv) {   // double vanity in the house's east-wall niche; tub under the south window
      vanity(inNiche(mv, 'masterBath', 0.5), { w: Math.min(1.9, mv.max.z - mv.min.z - 0.15), sinks: 2, top: 'marble_white' });
      tub(put('masterBath', 9.85, s - 0.62), { l: 1.7, w: 0.8 });
      stoolSmall(put('masterBath', 11.0, s - 0.45), { key: 'wood_oak' });
      towelLadder(put('masterBath', w, 2.7, E), { t1: COL.white, t2: COL.sand });
      bladePlant(put('masterBath', w + 0.35, 3.45), { h: 0.8, seed: 47, potR: 0.17, potH: 0.32, potTint: COL.cream });
      rug(put('masterBath', (mv.min.x + mv.max.x) / 2 - 0.95, (mv.min.z + mv.max.z) / 2, E), 1.1, 0.65, [0xe9e2d6, 0xcfc4b3, 0xdcd3c4], 'stripe', 27);
    } else {
      vanity(put('masterBath', w + 0.25, 2.4, E), { w: 1.8, sinks: 2, top: 'marble_white' });
      tub(put('masterBath', 10.05, s - 0.7), { l: 1.7, w: 0.8 });
      towelLadder(put('masterBath', e, 5.3, W), { t1: COL.white, t2: COL.sand });
      stoolSmall(put('masterBath', e - 0.4, s - 1.25), { key: 'wood_oak' });
      bladePlant(put('masterBath', e - 0.3, s - 0.3), { h: 0.8, seed: 47, potR: 0.17, potH: 0.32, potTint: COL.cream });
      rug(put('masterBath', 9.05, 2.4), 0.7, 1.1, [0xe9e2d6, 0xcfc4b3, 0xdcd3c4], 'stripe', 27);
    }
    shower(put('masterBath', e - 0.6, 2.0, W), { w: 1.8, d: 1.2, cover: 0.6 });
    toilet(put('masterBath', w, 6.0, E));
  }

  // ======================================================================= OUTSIDE (visual only: no colliders)
  {
    for (let i = 0; i < 4; i++) lounger(put('outside', 9.0, 10.4 + i * 1.05, W), { tint: COL.cream, towel: i % 2 ? COL.sky : null });
    umbrella(put('outside', 10.55, 11.95), { r: 1.6 });
    sofa(put('outside', 10.2, 17.2, N), { w: 2.6, d: 0.95, fab: 'fabric_cotton', tint: 0xe3d8c4, pillows: [COL.terracotta, COL.sage], seed: 9 });
    outdoorTable(put('outside', 10.2, 16.05), { w: 1.2, d: 0.65 });
    loungeChair(put('outside', 8.3, 16.0, E + 0.3), { key: 'fabric_cotton', tint: 0xe3d8c4 });
    loungeChair(put('outside', 12.1, 16.0, W - 0.3), { key: 'fabric_cotton', tint: 0xe3d8c4 });
    for (const [x, z, w, d] of [[-13.3, 9.2, 0.6, 1.4], [13.3, 9.3, 0.6, 1.4], [13.3, 13.6, 0.6, 2.2], [7.0, 17.3, 1.6, 0.5], [-13.3, 13.0, 0.6, 2.0]]) planter(put('outside', x, z), { w, d, h: 0.55, seed: Math.round(x * 3 + z) });
    // balcony off the master bedroom
    const bal = (x, z, r) => B.root('outside', 1).at(x, FLOOR_Y[1], z, r);
    loungeChair(bal(2.6, 9.0, S - 0.25), { key: 'fabric_cotton', tint: COL.cream });
    loungeChair(bal(4.2, 9.0, S + 0.25), { key: 'fabric_cotton', tint: COL.cream });
    sideTable(bal(3.4, 9.15), { r: 0.2, h: 0.45, key: 'deck_teak' });
    planter(bal(6.7, 9.3), { w: 1.0, d: 0.45, h: 0.5, seed: 5 });
  }

  // ======================================================================= finalize
  const group = new THREE.Group(); group.name = 'furniture';
  const stats = B.finalize(group);
  const contact = buildContactShadows({ colliders: B.colliders, surfaces: B.surfaces, Q });
  if (contact) { group.add(contact); stats.meshes++; }
  group.updateMatrixWorld(true);
  if (scene) scene.add(group);
  stats.ms = Math.round(performance.now() - t0);
  stats.colliders = B.colliders.length; stats.surfaces = B.surfaces.length;
  return { group, colliders: B.colliders, surfaces: B.surfaces, lamps: B.lamps, stats, update() {} };

}
