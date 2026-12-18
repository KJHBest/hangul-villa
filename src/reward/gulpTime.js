// 뿅! 한글빌라 — 꿀꺽 타임 (한 판이 끝난 뒤의 보상).  [reward]
// 사탕이 방 안에 쏟아지고, 포무가 가까이 가면 빨려 들어온다. 배우는 것 없이 그냥 신나는 10초다.
//
//   createGulpTime({ scene, floorY, randomPoint() -> { x, z }, Q }) ->
//     { start(count), stop(), update(dt, pomu: { pos, radius }) -> 이번 프레임에 먹은 수, active, eaten, left,
//       onEat(fn(x, y, z, color)) }
import * as THREE from '../../lib/three/build/three.module.js';

const COLORS = [0xff5c7a, 0xffb43a, 0x5cc8ff, 0x8be36b, 0xc38bff, 0xff8fd0, 0xffe14a];
const R = 0.07, GRAVITY = 9, PULL = 0.62;        // 사탕 반지름, 떨어지는 빠르기, 빨려 드는 거리(포무 겉에서)

export function createGulpTime({ scene, floorY = 0, randomPoint, Q = {}, max = 160 } = {}) {
  const geo = new THREE.IcosahedronGeometry(R, 1);
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.25, metalness: 0, emissive: 0x332211, emissiveIntensity: 0.4 });
  const mesh = new THREE.InstancedMesh(geo, mat, max);
  mesh.count = 0; mesh.frustumCulled = false; mesh.visible = false;
  scene.add(mesh);
  // state: 0 없음, 1 기다림(아직 안 떨어짐), 2 떨어지는 중, 3 바닥에 있음, 4 빨려 드는 중
  const st = new Uint8Array(max), px = new Float32Array(max), py = new Float32Array(max), pz = new Float32Array(max);
  const vy = new Float32Array(max), delay = new Float32Array(max), spin = new Float32Array(max), col = new Uint8Array(max);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3(), p = new THREE.Vector3(), c = new THREE.Color();
  let n = 0, eaten = 0, active = false, clock = 0;
  const listeners = [];

  function start(count = 110) {
    n = Math.min(max, Math.round(count * (Q.particles ? Math.max(0.6, Q.particles) : 1)));
    eaten = 0; active = true; clock = 0;
    for (let i = 0; i < n; i++) {
      const s = randomPoint();
      px[i] = s.x + (Math.random() - 0.5) * 0.25; pz[i] = s.z + (Math.random() - 0.5) * 0.25;
      py[i] = floorY + 2.3 + Math.random() * 0.6; vy[i] = 0;
      delay[i] = Math.random() * 1.6; st[i] = 1; spin[i] = Math.random() * 6.28; col[i] = i % COLORS.length;
      mesh.setColorAt(i, c.setHex(COLORS[col[i]]));
    }
    mesh.count = n; mesh.visible = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }
  function stop() { active = false; mesh.visible = false; mesh.count = 0; }

  function update(dt, pomu) {
    if (!active) return 0;
    clock += dt;
    let ate = 0;
    for (let i = 0; i < n; i++) {
      let s = 1;
      if (st[i] === 0) { s = 0; }
      else if (st[i] === 1) { delay[i] -= dt; s = 0; if (delay[i] <= 0) st[i] = 2; }
      else if (st[i] === 2) {
        vy[i] -= GRAVITY * dt; py[i] += vy[i] * dt;
        if (py[i] <= floorY + R) { py[i] = floorY + R; if (vy[i] < -1.2) vy[i] = -vy[i] * 0.35; else { vy[i] = 0; st[i] = 3; } }
      }
      if (pomu && (st[i] === 2 || st[i] === 3 || st[i] === 4)) {
        const dx = pomu.pos.x - px[i], dy = pomu.pos.y - py[i], dz = pomu.pos.z - pz[i];
        const d = Math.hypot(dx, dz), d3 = Math.hypot(dx, dy, dz);
        if (st[i] !== 4 && d < pomu.radius + PULL && py[i] < floorY + 1.0) st[i] = 4;
        if (st[i] === 4) {
          const sp = 5.5 * dt / Math.max(1e-4, d3);
          px[i] += dx * Math.min(1, sp); py[i] += dy * Math.min(1, sp); pz[i] += dz * Math.min(1, sp);
          s = Math.min(1, d3 / (pomu.radius + PULL)) * 0.8 + 0.2;
          if (d3 < pomu.radius * 0.6) {
            st[i] = 0; s = 0; eaten++; ate++;
            for (const fn of listeners) fn(px[i], py[i], pz[i], COLORS[col[i]]);
          }
        }
      }
      spin[i] += dt * 2.2;
      e.set(spin[i] * 0.7, spin[i], 0); q.setFromEuler(e);
      m4.compose(p.set(px[i], py[i], pz[i]), q, sc.setScalar(Math.max(1e-4, s)));
      mesh.setMatrixAt(i, m4);
    }
    mesh.instanceMatrix.needsUpdate = true;
    return ate;
  }

  return {
    start, stop, update,
    onEat(fn) { listeners.push(fn); },
    get active() { return active; },
    get eaten() { return eaten; },
    get total() { return n; },
    get left() { let k = 0; for (let i = 0; i < n; i++) if (st[i]) k++; return k; },
    dispose() { scene.remove(mesh); geo.dispose(); mat.dispose(); },
  };
}
