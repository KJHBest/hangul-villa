// 뿅! 한글빌라 — 한 손가락 조작.  [ui]
// 아이가 쓸 수 있는 조작은 두 가지뿐이다:
//   1) 끌기: 화면 아무 데나 누르고 끌면 그쪽으로 굴러간다 (누른 자리가 조이스틱의 가운데가 된다)
//   2) 톡 누르기: 바닥을 누르면 거기까지 굴러간다 (가구는 돌아서 간다: player/pathGrid.js)
// 카메라 조작, 대시는 없다. 키보드(화살표 / WASD, 스페이스 = 폴짝)는 PC 에서 확인하는 용도.
//
//   createKidInput({ canvas, root, floorY, pathFinder }) ->
//     { axes: { moveX, moveY }, buttons: { jump, dash }, pressed: {}, target: Vector3|null, bot,
//       update(dt, pomu: { pos, radius }, camera), goTo(point, pomu), setEnabled(bool), dispose() }
// axes 는 카메라 기준이다 (moveX = 화면 오른쪽, moveY = 화면 위쪽). player.js 가 카메라 방향으로 풀어 쓴다.
import * as THREE from '../../lib/three/build/three.module.js';

const DEAD = 14;          // px: 이만큼 움직이기 전에는 "누르기"로 본다
const FULL = 78;          // px: 이만큼 끌면 가장 빠르게
const TAP_MS = 400;       // 이보다 짧게 눌렀다 떼면 톡 누르기
const ARRIVE = 0.14;      // m: 목표에 이만큼 가까워지면 도착
const GIVE_UP = 14;        // s: 목표까지 가는 데 이보다 오래 걸리면 그만둔다
const WAYPOINT = 0.24;     // m: 길의 꺾이는 점에 이만큼 가까워지면 다음 점으로

export function createKidInput({ canvas, root = document.body, floorY = 0, pathFinder = null } = {}) {
  const api = {
    axes: { moveX: 0, moveY: 0 }, buttons: { jump: false, dash: false }, pressed: {},
    target: null, bot: null, enabled: true, pathFinder,
    pickPoint: null,          // (sx, sy) -> 바닥의 점 | null: 화면에서 무언가(글자)를 눌렀을 때 갈 자리. 없으면 누른 바닥으로.
    avoid: null,              // (goal) -> [{ x, z, r }]: 가는 길에 건드리지 않을 것들
  };
  const keys = new Set();
  let ptr = null;           // { id, x0, y0, x, y, t0, drag }
  let tapAt = null;         // 화면 좌표: 다음 update 에서 바닥의 점으로 바꾼다
  let goT = 0, stallT = 0, path = null, wp = 0;
  const lastPos = new THREE.Vector3();

  // 끄는 동안 보이는 조이스틱 (누른 자리에 나타난다)
  const stick = document.createElement('div'); stick.className = 'kid-stick'; stick.hidden = true;
  const knob = document.createElement('div'); knob.className = 'kid-knob'; stick.appendChild(knob);
  root.appendChild(stick);

  function down(e) {
    if (!api.enabled || ptr) return;
    ptr = { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, t0: performance.now(), drag: false };
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* 일부 브라우저 */ }
    e.preventDefault();
  }
  function move(e) {
    if (!ptr || e.pointerId !== ptr.id) return;
    ptr.x = e.clientX; ptr.y = e.clientY;
    if (!ptr.drag && Math.hypot(ptr.x - ptr.x0, ptr.y - ptr.y0) > DEAD) {
      ptr.drag = true; api.target = null; path = null;      // 끌기 시작: 가던 길은 잊는다
      stick.hidden = false; stick.style.left = `${ptr.x0}px`; stick.style.top = `${ptr.y0}px`;
    }
    if (ptr.drag) {
      let dx = ptr.x - ptr.x0, dy = ptr.y - ptr.y0;
      const d = Math.hypot(dx, dy);
      if (d > FULL) { dx *= FULL / d; dy *= FULL / d; }
      knob.style.transform = `translate(${dx}px, ${dy}px)`;
    }
  }
  function up(e) {
    if (!ptr || e.pointerId !== ptr.id) return;
    if (!ptr.drag && performance.now() - ptr.t0 < TAP_MS && e.type !== 'pointercancel') tapAt = { x: ptr.x, y: ptr.y };
    ptr = null; stick.hidden = true; knob.style.transform = '';
  }
  const kd = (e) => { keys.add(e.code); if (e.code === 'Space') e.preventDefault(); };
  const ku = (e) => keys.delete(e.code);
  const blur = () => { keys.clear(); ptr = null; stick.hidden = true; };
  canvas.addEventListener('pointerdown', down);
  canvas.addEventListener('pointermove', move);
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  window.addEventListener('keydown', kd); window.addEventListener('keyup', ku); window.addEventListener('blur', blur);

  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const hit = new THREE.Vector3(), fwd = new THREE.Vector3();

  /** 화면의 점 -> 바닥의 점 (바닥을 벗어났으면 null) */
  function floorPoint(sx, sy, camera, out) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((sx - r.left) / r.width) * 2 - 1, -(((sy - r.top) / r.height) * 2 - 1));
    ray.setFromCamera(ndc, camera);
    plane.constant = -floorY;
    return ray.ray.intersectPlane(plane, out);
  }

  function update(dt, pomu, camera) {
    const ax = api.axes;
    ax.moveX = 0; ax.moveY = 0; api.buttons.jump = false;
    if (!api.enabled) { api.target = null; tapAt = null; return; }
    if (api.bot) { ax.moveX = api.bot.moveX || 0; ax.moveY = api.bot.moveY || 0; api.buttons.jump = !!api.bot.jump; return; }

    if (tapAt && camera) {
      const picked = api.pickPoint ? api.pickPoint(tapAt.x, tapAt.y) : null;
      if (picked) goTo(picked, pomu);
      else if (floorPoint(tapAt.x, tapAt.y, camera, hit)) goTo(hit, pomu);
      tapAt = null;
    }
    // 키보드
    let kx = 0, ky = 0;
    if (keys.has('ArrowLeft') || keys.has('KeyA')) kx -= 1;
    if (keys.has('ArrowRight') || keys.has('KeyD')) kx += 1;
    if (keys.has('ArrowUp') || keys.has('KeyW')) ky += 1;
    if (keys.has('ArrowDown') || keys.has('KeyS')) ky -= 1;
    api.buttons.jump = keys.has('Space');

    if (ptr && ptr.drag) {
      const dx = ptr.x - ptr.x0, dy = ptr.y - ptr.y0, d = Math.hypot(dx, dy);
      const m = Math.min(1, Math.max(0, (d - DEAD) / (FULL - DEAD)));
      if (d > 1e-3) { ax.moveX = (dx / d) * m; ax.moveY = (-dy / d) * m; }
    } else if (kx || ky) {
      const d = Math.hypot(kx, ky); ax.moveX = kx / d; ax.moveY = ky / d; api.target = null; path = null;
    } else if (api.target && pomu && camera) {
      // 길이 있으면 꺾이는 점을 차례로, 없으면 곧장
      if (path) while (wp < path.length - 1 && Math.hypot(path[wp].x - pomu.pos.x, path[wp].z - pomu.pos.z) < WAYPOINT) wp++;
      const aim = path ? path[wp] : api.target, last = !path || wp === path.length - 1;
      const wx = aim.x - pomu.pos.x, wz = aim.z - pomu.pos.z, d = Math.hypot(wx, wz);
      const dEnd = Math.hypot(api.target.x - pomu.pos.x, api.target.z - pomu.pos.z);
      goT += dt;
      // 거의 움직이지 못하고 있나 (막혔나)
      const moved = Math.hypot(pomu.pos.x - lastPos.x, pomu.pos.z - lastPos.z);
      lastPos.copy(pomu.pos);
      stallT = goT > 0.5 && dt > 0 && moved / dt < 0.12 ? stallT + dt : 0;
      if (dEnd < ARRIVE || goT > GIVE_UP || stallT > 1.2 || d < 1e-4) { api.target = null; path = null; }
      else {
        // 바닥의 방향을 카메라 기준 축으로 바꾼다 (player.js 가 다시 카메라 방향으로 푼다)
        camera.getWorldDirection(fwd); fwd.y = 0;
        if (fwd.lengthSq() < 1e-6) fwd.set(0, 0, -1);
        fwd.normalize();
        const m = last ? Math.min(1, Math.max(0.3, dEnd / 0.7)) : 1;        // 다 와 가면 천천히
        ax.moveY = ((wx * fwd.x + wz * fwd.z) / d) * m;
        ax.moveX = ((wx * -fwd.z + wz * fwd.x) / d) * m;
      }
    }
  }

  /** 바닥의 한 점으로 굴러가게 한다 (톡 누르기와 같다). 가구 위를 가리키면 가장 가까운 빈 자리까지 간다. */
  function goTo(point, pomu) {
    path = null;
    if (api.pathFinder && pomu) {
      const av = api.avoid ? api.avoid(point) : null;
      path = (av && av.length ? api.pathFinder.find(pomu.pos, point, av) : null) || api.pathFinder.find(pomu.pos, point);
    }
    if (path && !path.length) path = null;
    const end = path ? path[path.length - 1] : point;
    api.target = (api.target || new THREE.Vector3()).set(end.x, floorY, end.z);
    wp = 0; goT = 0; stallT = 0;
    if (pomu) lastPos.copy(pomu.pos);
  }

  function setEnabled(on) { api.enabled = !!on; if (!on) { ptr = null; stick.hidden = true; api.target = null; path = null; } }
  function dispose() {
    canvas.removeEventListener('pointerdown', down); canvas.removeEventListener('pointermove', move);
    canvas.removeEventListener('pointerup', up); canvas.removeEventListener('pointercancel', up);
    window.removeEventListener('keydown', kd); window.removeEventListener('keyup', ku); window.removeEventListener('blur', blur);
    stick.remove();
  }

  Object.defineProperty(api, 'path', { get: () => path });      // 지금 따라가는 길 (확인용)
  return Object.assign(api, { update, goTo, setEnabled, dispose, floorPoint });
}
