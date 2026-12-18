// 뿅! 클린빌라 — the villa architecture, built procedurally from layout.js.
// createHouse({ scene, Q }) -> { group, colliders, rooms, surfaces, glass, spawnPoints, update(dt, camera), ...extras }
// All static geometry is merged into one mesh per material (see builder.js); only the pool water and the fire are dynamic.
import * as THREE from '../../lib/three/build/three.module.js';
import { ROOMS, FLOOR_Y } from '../layout.js';
import { STAGE } from '../stage.js';
import { Builder, V } from './builder.js';
import { buildWalls } from './walls.js';
import { buildFloors, innerRect, CEIL, ceilY as CEIL_BY_ROOM } from './floors.js';
import { buildFeatures, FIRE, FEATURE_WALL, HEARTH, SLATS } from './features.js';
import { buildStairs } from './stairs.js';
import { buildOutside } from './outside.js';
import { buildSchoolyard } from './schoolyard.js';
import { createPlaygroundGround } from './playground.js';
import { createMall } from './mall.js';
import { createOldTown } from './oldtown.js';

export function createHouse({ scene, Q } = {}) {
  if (STAGE === 'playground') return createPlaygroundGround({ scene, Q });      // no building at all
  if (STAGE === 'mall') return createMall({ scene, Q });
  if (STAGE === 'oldtown') return createOldTown({ scene, Q });
  const t0 = performance.now();
  const group = new THREE.Group(); group.name = 'house';
  const dynamicGroup = new THREE.Group(); dynamicGroup.name = 'house:dynamic';
  const B = new Builder();
  B.foldVariants = !!(Q && Q.name !== 'high');
  const ctx = {
    B, Q: Q || { name: 'high', decorDetail: 1 }, colliders: [], surfaces: [], lights: [], niches: [], glazing: [], features: {}, dynamicGroup,
  };

  const doors = buildWalls(ctx);
  // keep floor surfaces clear of open door leaves
  ctx.features.leafHoles = doors.map((d) => {
    const c = d.leaf.center, h = d.leaf.half, cs = Math.abs(Math.cos(d.leaf.rotY)), sn = Math.abs(Math.sin(d.leaf.rotY));
    const ex = h.x * cs + h.z * sn + 0.06, ez = h.x * sn + h.z * cs + 0.06;
    return { x0: c.x - ex, x1: c.x + ex, z0: c.z - ez, z1: c.z + ez };
  });
  // the fireplace wall, the slat wall and the vanity build-out belong to the villa; other stages keep the bare shell
  const villa = STAGE === 'villa';
  const feat = villa ? buildFeatures(ctx) : { update() {} };
  const fx = ctx.features;
  const surfBefore = ctx.surfaces.length;
  buildFloors(ctx);
  // keep floor surfaces clear of the open door leaves
  ctx.surfaces = [...ctx.surfaces.slice(0, surfBefore), ...subtractLeaves(ctx.surfaces.slice(surfBefore), fx.leafHoles)];
  buildStairs(ctx);
  const outside = villa ? buildOutside(ctx) : buildSchoolyard(ctx);

  const stats = B.build(group);
  group.add(dynamicGroup);
  if (scene) scene.add(group);

  // glass meshes (for lighting / probes)
  const glass = [];
  group.traverse((o) => { if (o.isMesh && o.material && (o.userData.materialKey === 'glass_clear' || o.userData.materialKey === 'glass_frosted')) glass.push(o); });

  // rooms: layout data + derived bounds
  const rooms = ROOMS.map((r) => {
    const ir = innerRect(r, 0);
    const floorY = FLOOR_Y[r.level];
    const ceilY = CEIL_BY_ROOM[r.id] ?? (r.level ? CEIL.upper : CEIL.ground);
    return {
      ...r, floorY, ceilY,
      bounds: { min: V(ir.x0, floorY, ir.z0), max: V(ir.x1, ceilY, ir.z1) },
      center: V((ir.x0 + ir.x1) / 2, floorY, (ir.z0 + ir.z1) / 2),
      doors: doors.filter((d) => d.rooms.includes(r.id)).map((d) => d.id),
      lights: ctx.lights.filter((l) => l.room === r.id && (l.kind === 'downlight' || l.kind === 'cove')).length,
    };
  });

  // 4 spawn spots on the living room floor (circulation zone near the foyer opening, under the gallery)
  const spawnPoints = villa ? [V(-2.7, 0, -0.9), V(-1.5, 0, -0.9), V(-2.7, 0, 0.3), V(-1.5, 0, 0.3)]
    : [V(-0.6, 0, -6.85), V(0.6, 0, -6.85), V(-0.6, 0, -5.95), V(0.6, 0, -5.95)];     // school: the corridor just inside the main entrance

  const info = {
    tris: stats.tris, drawCalls: stats.calls + dynamicGroup.children.length, meshes: stats.calls,
    colliders: ctx.colliders.length, surfaces: ctx.surfaces.length, buildMs: Math.round(performance.now() - t0),
  };

  return {
    group, colliders: ctx.colliders, rooms, surfaces: ctx.surfaces, glass, spawnPoints,
    // extras (not in the contract, useful to furniture / lighting / items)
    doors, niches: ctx.niches, lights: ctx.lights, glazing: ctx.glazing, frontDoor: ctx.frontDoor,
    features: !villa ? {} : {
      fireplace: { ...FIRE, center: V((FIRE.x0 + FIRE.x1) / 2, (FIRE.y0 + FIRE.y1) / 2, (FIRE.z0 + FIRE.z1) / 2), normal: V(-1, 0, 0) },
      featureWall: FEATURE_WALL, hearth: HEARTH, slatWall: SLATS,
    },
    water: outside.water ? outside.water.mesh : null, info,
    update(dt) {
      feat.update(dt);
      outside.update(dt);
    },
  };
}

function subtractLeaves(surfs, holes) {
  const out = [];
  for (const s of surfs) {
    if (s.kind !== 'floor') { out.push(s); continue; }
    let rects = [{ x0: s.min.x, x1: s.max.x, z0: s.min.z, z1: s.max.z }];
    for (const h of holes) {
      const nx = [];
      for (const r of rects) {
        if (h.x1 <= r.x0 || h.x0 >= r.x1 || h.z1 <= r.z0 || h.z0 >= r.z1) { nx.push(r); continue; }
        const hx0 = Math.max(r.x0, h.x0), hx1 = Math.min(r.x1, h.x1), hz0 = Math.max(r.z0, h.z0), hz1 = Math.min(r.z1, h.z1);
        if (hz0 > r.z0) nx.push({ ...r, z1: hz0 });
        if (hz1 < r.z1) nx.push({ ...r, z0: hz1 });
        if (hx0 > r.x0) nx.push({ ...r, x1: hx0, z0: hz0, z1: hz1 });
        if (hx1 < r.x1) nx.push({ ...r, x0: hx1, z0: hz0, z1: hz1 });
      }
      rects = nx;
    }
    for (const r of rects) {
      if (r.x1 - r.x0 < 0.3 || r.z1 - r.z0 < 0.3) continue;
      out.push({ ...s, min: V(r.x0, s.min.y, r.z0), max: V(r.x1, s.max.y, r.z1) });
    }
  }
  return out;
}
