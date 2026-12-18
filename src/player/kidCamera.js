// 뿅! 한글빌라 — 어린이용 자동 카메라.  [player]
// 방의 한쪽 벽(북쪽 또는 남쪽) 위쪽에서 방 안을 내려다본다. 방향은 고정이고 아이가 돌릴 수 없다:
// 화면의 위쪽은 언제나 방의 안쪽이다. 포무를 따라 좌우로 조금 움직이고 시선만 따라간다.
// 어느 벽에 달지, 좌우로 어디까지 갈지는 방마다 정한다 (열린 문짝이나 이층 침대처럼 키 큰 것이 시야를 가리지 않는 쪽).
//
//   createKidCamera({ camera, room: { x0, x1, z0, z1, ceil }, floorY, side: 'north'|'south', xMin, xMax })
//     -> { update(dt, pomuPos, snap?, focus?: [{ x, z }]), resize() }
//   focus = 지금 봐야 할 것들(남은 글자, 이름을 잃은 물건). 포무만 따라가면 포무가 구석에 있을 때 찾을 글자가 화면 밖으로 나간다.
//   그래서 포무와 focus 가 모두 들어오도록 좌우 자리를 잡고, 그래도 모자라면 화각을 넓힌다 (가까이 모여 있으면 다시 좁힌다).
//   글자는 화면과 나란히 서 있으므로 화각이 넓어져도 모양이 찌그러지지 않는다.
import * as THREE from '../../lib/three/build/three.module.js';

const TAN_MIN = Math.tan(THREE.MathUtils.degToRad(36));      // 가로 화각의 절반: 가장 좁게 (72도)
const TAN_MAX = Math.tan(THREE.MathUtils.degToRad(44));      // 가장 넓게 (88도). 더 넓히면 가장자리의 가구가 크게 휘어 보인다: 못 담는 글자는 화면 가장자리의 방울이 맡는다
const VFOV_MAX = 86, VFOV_MIN = 48;
const LOOK_AHEAD = 2.3;      // m: 시선은 카메라 앞으로 적어도 이만큼 (발밑을 내려다보지 않는다)
const MARGIN = 0.5;          // m: 화면 가장자리에 걸치지 않게 두는 여유

export function createKidCamera({ camera, room, floorY = 0, side = 'north', xMin = room.x0 + 0.7, xMax = room.x1 - 0.7 } = {}) {
  const cx = (room.x0 + room.x1) / 2, cz = (room.z0 + room.z1) / 2;
  const height = Math.min((room.ceil || 3) - 0.5, 2.65);
  const camZ = side === 'north' ? room.z0 + 0.5 : room.z1 - 0.42;      // 벽 바로 안쪽
  const into = side === 'north' ? 1 : -1;                               // 방 안쪽을 보는 방향 (z)
  const pos = new THREE.Vector3(cx, floorY + height, camZ);
  const look = new THREE.Vector3(cx, floorY + 0.25, cz);
  const wantPos = new THREE.Vector3(), wantLook = new THREE.Vector3();
  let init = false, tanH = TAN_MIN, wantTan = TAN_MIN;
  const depth = (z) => Math.max(0.5, (z - camZ) * into);

  function applyFov() {
    const aspect = camera.aspect || 1;
    camera.fov = THREE.MathUtils.clamp(THREE.MathUtils.radToDeg(2 * Math.atan(tanH / aspect)), VFOV_MIN, VFOV_MAX);
    camera.near = 0.08; camera.far = 400;
    camera.updateProjectionMatrix();
  }
  function resize() { applyFov(); }

  function update(dt, p, snap = false, focus = null) {
    // 봐야 할 것들의 좌우 범위와 가운데
    let minX = p.x, maxX = p.x, fz = cz, n = 0;
    if (focus && focus.length) { fz = 0; for (const f of focus) { minX = Math.min(minX, f.x); maxX = Math.max(maxX, f.x); fz += f.z; n++; } fz /= n; }
    // 좌우 자리: 범위의 가운데. 단 포무가 화면에서 벗어나지 않을 만큼만 (포무가 카메라 가까이 있으면 그쪽으로 더 붙는다).
    let x = n ? (minX + maxX) / 2 : cx + (p.x - cx) * 0.7;
    const reach = Math.max(0.3, depth(p.z) * TAN_MAX - MARGIN);
    x = THREE.MathUtils.clamp(THREE.MathUtils.clamp(x, p.x - reach, p.x + reach), xMin, xMax);
    wantPos.set(x, floorY + height, camZ);
    // 화각: 포무와 focus 가 모두 들어올 만큼
    let need = (Math.abs(p.x - x) + MARGIN) / depth(p.z);
    if (n) for (const f of focus) need = Math.max(need, (Math.abs(f.x - x) + MARGIN) / depth(f.z));
    wantTan = THREE.MathUtils.clamp(need, TAN_MIN, TAN_MAX);
    // 시선: 포무와 focus 사이, 카메라 앞으로 LOOK_AHEAD 는 띄운다
    const lz = p.z + (fz - p.z) * 0.4;
    wantLook.set(x, floorY + 0.25, into > 0 ? Math.max(lz, camZ + LOOK_AHEAD) : Math.min(lz, camZ - LOOK_AHEAD));
    if (!init || snap) { pos.copy(wantPos); look.copy(wantLook); tanH = wantTan; init = true; }
    else {
      const k = 1 - Math.exp(-dt * 3.2);
      pos.lerp(wantPos, k); look.lerp(wantLook, k);
      tanH += (wantTan - tanH) * (1 - Math.exp(-dt * 2.2));
    }
    applyFov();
    camera.position.copy(pos);
    camera.up.set(0, 1, 0);
    camera.lookAt(look);
  }

  applyFov();
  return { update, resize, pos, look, get fovH() { return THREE.MathUtils.radToDeg(2 * Math.atan(tanH)); } };
}
