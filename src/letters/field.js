// 뿅! 한글빌라 — 방 안의 글자 젤리들.  [letters]
// 글자를 놓을 자리를 고르고(가구를 피해서, 서로 떨어뜨려서), 포무가 닿았는지 본다.
//
//   createField({ scene, world, room, floorY, envMap, Q, seed, size }) ->
//     { letters, set(chars, { avoid }) -> letters, clear(), onTouch(fn(letter)),
//       pick(sx, sy, camera, canvas) -> letter|null, spots(n, avoid, clear) -> [{ x, z }],
//       update(dt, pomu: { pos, radius }, camera), dispose() }
//
// world = 충돌 세계(player/collide.js). room = { x0, x1, z0, z1 }.
// 판이 바뀔 때마다 set() 으로 글자를 새로 놓는다. 자리는 매번 달라진다 (자리로 글자를 외우지 않게).
import * as THREE from '../../lib/three/build/three.module.js';
import { createLetter } from './letterMesh.js';

const SPACING = 1.15;        // 글자 사이의 최소 거리 (m): 실수로 옆 글자를 건드리지 않게
const WALL_INSET = 0.75;     // 벽에서 띄우는 거리
const STEP = 0.35;           // 후보 자리의 간격

function lcg(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

/** 방 안에서 반지름 clear 인 것이 들어갈 수 있는 빈 자리들 */
function freeSpots(world, room, floorY, clear) {
  const out = [];
  for (let x = room.x0 + WALL_INSET; x <= room.x1 - WALL_INSET + 1e-6; x += STEP) {
    for (let z = room.z0 + WALL_INSET; z <= room.z1 - WALL_INSET + 1e-6; z += STEP) {
      const y = world.supportY(x, floorY + clear + 0.02, z, clear);
      if (!Number.isFinite(y) || Math.abs(y - (floorY + clear)) > 0.03) continue;      // 바닥이 아니라 가구 위거나 구멍
      if (!world.isFree(x, y + 0.002, z, clear * 0.96, 0, clear)) continue;              // 가구에 걸림
      out.push({ x, z });
    }
  }
  return out;
}

/** 서로 가장 멀리 떨어지게 n 자리를 고른다 (먼 것부터 하나씩). avoid = [{ x, z, r }] 안쪽은 비운다. */
function pickSpread(spots, n, avoid, rnd, spacing = SPACING) {
  const picked = [];
  const pool = spots.filter((s) => avoid.every((a) => Math.hypot(s.x - a.x, s.z - a.z) >= a.r));
  while (picked.length < n && pool.length) {
    let best = -1, bestD = -1;
    for (let i = 0; i < pool.length; i++) {
      let d = Infinity;
      for (const p of picked) d = Math.min(d, Math.hypot(pool[i].x - p.x, pool[i].z - p.z));
      if (!picked.length) d = rnd();                 // 첫 자리는 아무 데나
      else d += rnd() * 0.25;                        // 줄 맞춰 서지 않게 조금 흔든다
      if (d > bestD) { bestD = d; best = i; }
    }
    if (picked.length && bestD < spacing) break;     // 더는 떨어뜨려 놓을 자리가 없다
    picked.push(pool[best]);
    pool.splice(best, 1);
  }
  return picked;
}

export function createField({ scene, world, room, floorY = 0, envMap = null, Q = {}, seed = 7, size = 0.36, keep = null } = {}) {
  // keep(x, z) = 여기에 놓아도 되나 (카메라 바로 밑처럼 화면에 잘 안 들어오는 곳을 뺀다)
  const rnd = lcg(seed);
  const group = new THREE.Group();
  scene.add(group);
  const probe = createLetter('ㅇ', { size, envMap, Q });
  const letterR = probe.radius, clear = letterR + 0.06;
  probe.dispose();
  const cache = new Map();          // 빈 자리 목록 (필요한 반지름별)
  const spotsFor = (c) => { const k = c.toFixed(2); if (!cache.has(k)) cache.set(k, freeSpots(world, room, floorY, c).filter((s) => !keep || keep(s.x, s.z))); return cache.get(k); };

  let letters = [];
  const dying = [];                 // 사라지는 중인 글자 (뿅 하고 줄어든다)
  const listeners = [];

  /** 빈 자리 n 곳 (글자가 아닌 것, 예: 낱말의 물건을 놓을 때도 쓴다) */
  function spots(n, avoid = [], c = clear, spacing = SPACING) { return pickSpread(spotsFor(c), n, avoid, rnd, spacing); }

  function clearAll() {
    for (const L of letters) { if (L.state === 'gone') L.dispose(); else { L.dieT = 0.22; dying.push(L); } }
    letters = [];
  }

  /** 글자들을 새로 놓는다. chars 의 순서와 자리는 상관없다 (섞어서 놓는다). */
  function set(chars, { avoid = [] } = {}) {
    clearAll();
    let place = spots(chars.length, avoid);
    if (place.length < chars.length) place = spots(chars.length, avoid.map((a) => ({ ...a, r: a.r * 0.6 })), clear, SPACING * 0.8);     // 좁으면 조금 붙여서라도
    if (place.length < chars.length) console.warn(`[field] 글자 ${chars.length}개 중 ${place.length}개만 놓을 자리가 있어요`);
    const order = place.map((_, i) => i);
    for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
    for (let i = 0; i < place.length; i++) {
      const L = createLetter(chars[i], { size, envMap, Q });
      const s = place[order[i]];
      L.object.position.set(s.x, floorY, s.z);
      L.home = { x: s.x, z: s.z };
      L.armed = true;
      L.appear(0.08 * i);
      group.add(L.object);
      letters.push(L);
    }
    return letters;
  }

  const v = new THREE.Vector3(), e = new THREE.Vector3(), right = new THREE.Vector3();
  /** 화면에서 누른 자리에 있는 글자 (글자 자체를 눌러도 그 글자로 가게 한다) */
  function pick(sx, sy, camera, canvas) {
    const r = canvas.getBoundingClientRect();
    let best = null, bestD = Infinity;
    right.set(1, 0, 0).applyQuaternion(camera.quaternion);
    for (const L of letters) {
      if (L.state !== 'idle') continue;
      L.body.getWorldPosition(v);
      e.copy(v).addScaledVector(right, L.radius);      // 판의 가장자리 (화면 오른쪽)
      v.project(camera); e.project(camera);
      if (v.z > 1) continue;
      const px = r.left + (v.x * 0.5 + 0.5) * r.width, py = r.top + (-v.y * 0.5 + 0.5) * r.height;
      const pr = Math.abs(e.x - v.x) * 0.5 * r.width;
      const d = Math.hypot(sx - px, sy - py);
      if (d < pr * 1.15 && d < bestD) { bestD = d; best = L; }
    }
    return best;
  }

  function update(dt, pomu, camera) {
    for (const L of letters) {
      if (pomu && L.state === 'idle') {
        const d = Math.hypot(pomu.pos.x - L.object.position.x, pomu.pos.z - L.object.position.z);
        const reach = pomu.radius + L.radius * 0.85;
        if (d < reach && L.armed) {
          L.armed = false;
          for (const fn of listeners) { try { fn(L); } catch (err) { console.error(err); } }
        } else if (d > reach + 0.35) L.armed = true;     // 한 번 떨어졌다가 다시 닿아야 또 반응한다
        L.setNear(d < reach + 0.12);
      }
      L.update(dt, camera);
    }
    for (let i = dying.length - 1; i >= 0; i--) {
      const L = dying[i];
      L.dieT -= dt;
      L.body.scale.multiplyScalar(Math.max(0, 1 - dt * 14));
      if (L.dieT <= 0) { L.dispose(); dying.splice(i, 1); }
    }
  }

  function dispose() { clearAll(); for (const L of dying) L.dispose(); dying.length = 0; scene.remove(group); }

  return {
    group, letterRadius: letterR,
    get letters() { return letters; },
    set, clear: clearAll, spots, pick, update, dispose,
    onTouch(fn) { listeners.push(fn); },
  };
}
