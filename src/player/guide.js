// 뿅! 클린빌라 — "길잡이" floor chevrons for the local Pomu.  [player]
// When Pomu has had nothing to eat for a few seconds (late game, eaten-out rooms, a big empty hallway), three soft glowing
// chevrons ripple across the floor in front of it toward the most worthwhile edible mess nearby (same room preferred,
// same floor only). If this floor has nothing edible left (or Pomu just became big enough for the stairs and the lower floor
// is thin), they point to the stairs. They fade out the moment Pomu eats again. 1 draw call (InstancedMesh, additive).
//   createGuide({ scene, items, Q }) -> { update(dt, state, clock, stickMag), target: Vector3|null, mode, dispose() }
import * as THREE from '../../lib/three/build/three.module.js';
import { GAME } from '../config.js';
import { FLOOR_Y, STAIRS, HAS_STAIRS, roomAt } from '../layout.js';

const N = 3;
const IDLE_SHOW = 3.2;           // seconds without eating before the guide appears
const SCAN_EVERY = 0.45;

function chevronGeometry() {
  // a rounded "V" pointing +Z, 1 unit wide, lying in the XZ plane
  const s = new THREE.Shape();
  s.moveTo(-0.5, -0.18); s.lineTo(0, 0.22); s.lineTo(0.5, -0.18); s.lineTo(0.5, 0.06); s.lineTo(0, 0.46); s.lineTo(-0.5, 0.06); s.closePath();
  const g = new THREE.ShapeGeometry(s, 1);
  g.rotateX(-Math.PI / 2);         // shape +Y -> world -Z ... flip so the tip points +Z
  g.scale(1, 1, -1);
  g.translate(0, 0, -0.14);
  return g;
}

export function createGuide({ scene, items, Q = {} }) {
  const geo = chevronGeometry();
  const material = new THREE.MeshBasicMaterial({
    color: 0xffffff, transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false,
    side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, toneMapped: false,
  });
  const mesh = new THREE.InstancedMesh(geo, material, N);
  mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(N * 3), 3);
  mesh.frustumCulled = false; mesh.renderOrder = 6; mesh.visible = false; mesh.name = 'pomu-guide';
  scene.add(mesh);

  const target = new THREE.Vector3();
  const G = { stickT: 99, has: false, mode: 'none', scanT: 0, alpha: 0, phase: 0, lastEat: -1, idle: 0, eaten: -1, yaw: 0, init: false };
  const tint = new THREE.Color('#ffc65a'), tintStairs = new THREE.Color('#6fd6ff');
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), pos = new THREE.Vector3(), scl = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  const col = new THREE.Color();

  function scan(state) {
    const p = state.pos, r = state.radius, level = state.floorLevel | 0, fy = FLOOR_Y[level] ?? 0;
    const canEat = GAME.eatRatio * 2 * r;
    const room = roomAt(p.x, p.z, level);
    const list = items.items || [];
    let best = -1, bestU = 0, edibleHere = 0;
    for (let i = 0; i < list.length; i++) {
      const it = list[i];
      if (it.eaten || it.floorLevel !== level || it.size > canEat) continue;
      if (items.isEating && items.isEating(it.id)) continue;
      if (it.center.y - fy > r * 1.7 + (it.radius || 0) + 0.05) continue;      // up on furniture, out of reach
      edibleHere++;
      const dx = it.center.x - p.x, dz = it.center.z - p.z;
      const d = Math.hypot(dx, dz);
      if (d < r * 1.5) continue;
      let u = Math.pow(it.points || 1, 0.8) / (d + 1.5);
      if (room && it.room === room.id) u *= 1.7;
      if (u > bestU) { bestU = u; best = i; }
    }
    const canClimb = HAS_STAIRS && r >= GAME.stairRadius;
    const midZ = (STAIRS.z0 + STAIRS.z1) / 2;
    if (level === 0 && canClimb && (best < 0 || edibleHere < 6)) {
      target.set(STAIRS.x0 - Math.max(0.4, r * 1.5), fy, midZ); G.mode = 'stairs'; return true;
    }
    if (HAS_STAIRS && level === 1 && best < 0) { target.set(STAIRS.x1 + Math.max(0.5, r * 1.5), fy, midZ); G.mode = 'stairs'; return true; }
    if (best < 0) { G.mode = 'none'; return false; }
    target.copy(list[best].center); target.y = fy; G.mode = 'item';
    return true;
  }

  function update(dt, state, clock, stickMag = 1) {
    if (!state) return;
    // idle timer: reset on every eat
    // (counts slowly while the stick is idle: the countdown / a player looking around doesn't summon it)
    if (state.eatenCount !== G.eaten) { G.eaten = state.eatenCount; G.idle = 0; }
    else G.idle += dt * (stickMag > 0.15 ? 1 : 0.3);
    G.stickT = stickMag > 0.1 ? 0 : G.stickT + dt;        // nobody at the controls (results screen, menus): stay hidden
    G.scanT -= dt;
    if (G.idle > IDLE_SHOW * 0.6 && G.scanT <= 0) { G.scanT = SCAN_EVERY; G.has = scan(state); }
    const p = state.pos, r = state.radius;
    const far = G.has && Math.hypot(target.x - p.x, target.z - p.z) > Math.max(1.0, r * 5);
    const want = G.has && far && G.idle > IDLE_SHOW && G.stickT < 3 && state.grounded !== false ? 1 : 0;
    G.alpha += (want - G.alpha) * (1 - Math.exp(-dt * (want ? 3 : 8)));
    if (G.alpha < 0.01) { mesh.visible = false; G.init = false; return; }
    mesh.visible = true;
    const yawT = Math.atan2(target.x - p.x, target.z - p.z);
    if (!G.init) { G.yaw = yawT; G.init = true; }
    let dy = yawT - G.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    G.yaw += dy * (1 - Math.exp(-dt * 6));
    G.phase += dt * 1.6;
    const fy = Number.isFinite(state.groundY) && state.groundY > -5 ? state.groundY : p.y - r;
    const sx = Math.sin(G.yaw), sz = Math.cos(G.yaw);
    const w = Math.max(0.08, r * 1.1);
    q.setFromAxisAngle(up, G.yaw);
    const base = G.mode === 'stairs' ? tintStairs : tint;
    for (let i = 0; i < N; i++) {
      const d = r * 1.45 + w * (0.55 + i * 0.62);
      pos.set(p.x + sx * d, fy + 0.006 + r * 0.01, p.z + sz * d);
      // a wave travelling outward
      const wave = 0.5 + 0.5 * Math.sin(G.phase * Math.PI * 2 - i * 1.25);
      const k = (0.4 + 0.6 * wave) * G.alpha * (1 - i * 0.18);
      const s = w * (0.85 + 0.15 * wave);
      scl.set(s, 1, s);
      m4.compose(pos, q, scl);
      mesh.setMatrixAt(i, m4);
      col.copy(base).multiplyScalar(0.95 * k);
      mesh.setColorAt(i, col);
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.instanceColor.needsUpdate = true;
  }

  return {
    update, target,
    get mode() { return G.mode; }, get visible() { return mesh.visible; }, get alpha() { return G.alpha; }, mesh,
    dispose() { scene.remove(mesh); geo.dispose(); material.dispose(); },
  };
}
