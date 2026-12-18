// 뿅! 클린빌라 — third-person camera rig for Pomu.  [player]
// Orbit (yaw/pitch) around the slime; distance + height scale with its radius (tiny = low/close/macro, big = high/far);
// look input orbits, auto-follows behind the motion after a moment without look input; padded segment casts against the
// static colliders keep it out of walls/ceilings (pull in instantly, ease back out; raise when squeezed); springs on the
// target; FOV kick on dash; shake on bumps.
import * as THREE from '../../lib/three/build/three.module.js';

const TAU = Math.PI * 2;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const smooth01 = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };

export function createCameraRig({ camera, world, input, Q } = {}) {
  const S = {
    yaw: 0, pitch: 0.22, dist: 1, distCur: 1, zoom: 1, zoomIdx: 0,
    lastLook: -10, time: 0, fovKick: 0, fovKickV: 0, shake: 0,
    target: new THREE.Vector3(), targetVel: new THREE.Vector3(), init: false,
    pitchBias: 0, enabled: true, rSm: 0.05,
  };
  const ZOOMS = [1, 1.45, 0.72];
  const tmpT = new THREE.Vector3(), tmpC = new THREE.Vector3(), look = new THREE.Vector3();

  function forward(out) { return out.set(-Math.sin(S.yaw), 0, -Math.cos(S.yaw)); }
  function right(out) { return out.set(Math.cos(S.yaw), 0, -Math.sin(S.yaw)); }

  function snapBehind(heading) { S.yaw = wrap(heading + Math.PI); }

  function kick(amount = 1) { S.fovKickV += 38 * amount; }
  function addShake(a) { S.shake = Math.min(0.06, S.shake + a); }

  /** update(dt, subject: { pos: Vector3, radius, vel: Vector3, dashing? }) */
  function update(dt, subject) {
    if (!S.enabled || !subject) return;
    dt = Math.min(0.05, Math.max(0, dt));
    S.time += dt;
    const r = subject.radius;
    S.rSm += (r - S.rSm) * (1 - Math.exp(-dt * 3));
    const rs = S.rSm;
    const g = smooth01((rs - 0.05) / 0.7);          // 0 tiny .. 1 big

    // ---- input
    if (input) {
      const lk = input.look || {};
      const dx = lk.dx || 0, dy = lk.dy || 0;
      if (Math.abs(dx) + Math.abs(dy) > 1e-5) S.lastLook = S.time;
      S.yaw = wrap(S.yaw - dx);
      S.pitch = THREE.MathUtils.clamp(S.pitch - dy, -0.32, 1.25);
      if (input.pressed && input.pressed.camera) { S.zoomIdx = (S.zoomIdx + 1) % ZOOMS.length; S.wheel = 1; }
      if (lk.zoom) S.wheel = THREE.MathUtils.clamp((S.wheel || 1) * Math.pow(1.12, lk.zoom), 0.6, 1.8);
    }
    S.zoom += (ZOOMS[S.zoomIdx] * (S.wheel || 1) - S.zoom) * (1 - Math.exp(-dt * 4));

    // ---- auto-follow behind the motion
    const v = subject.vel;
    const sp = Math.hypot(v.x, v.z);
    const sinceLook = S.time - S.lastLook;
    if (sinceLook > 1.1 && sp > Math.max(0.12, rs * 1.2)) {
      const want = Math.atan2(-v.x, -v.z);                 // camera offset opposite the velocity
      const diff = wrap(want - S.yaw);
      if (Math.abs(diff) < 2.3) {                          // don't swing around when walking toward the camera
        // touch players steer with one thumb: follow a bit more eagerly so they rarely need to drag the view
        const rate = (input && input.isTouch ? 2.2 : 1.6) * smooth01((sp / Math.max(0.3, rs * 7)) * 1.3) * smooth01((sinceLook - 1.1) / 0.8);
        S.yaw = wrap(S.yaw + diff * (1 - Math.exp(-dt * rate)));
      }
    }
    const pitchDefault = THREE.MathUtils.lerp(0.13, 0.36, g) + S.pitchBias;
    if (sinceLook > 2.2) S.pitch += (pitchDefault - S.pitch) * (1 - Math.exp(-dt * 0.9));

    // ---- target (critically damped springs; stiffer horizontally)
    const p = subject.pos;
    tmpT.set(p.x, p.y + rs * 0.55 + 0.015, p.z);
    if (!S.init) { S.target.copy(tmpT); S.targetVel.set(0, 0, 0); S.init = true; S.distCur = (0.32 + 5.1 * rs) * S.zoom; }
    const wxz = 16, wy = 9;
    for (const [k, w] of [['x', wxz], ['y', wy], ['z', wxz]]) {
      const x = S.target[k] - tmpT[k];
      const a = -w * w * x - 2 * w * S.targetVel[k];
      S.targetVel[k] += a * dt;
      S.target[k] += S.targetVel[k] * dt;
      const lag = Math.max(0.6, rs * 3);                       // never trail too far (fast dashes)
      if (Math.abs(S.target[k] - tmpT[k]) > lag) S.target[k] = tmpT[k] + Math.sign(S.target[k] - tmpT[k]) * lag;
    }
    // keep the look target out of ceilings / table undersides: cast up from the body centre
    let T = S.target;
    if (world) {
      const pad0 = Math.min(0.04, rs * 0.4);
      const t0 = world.segmentCast(p.x, p.y, p.z, T.x, T.y, T.z, pad0);
      if (t0 < 1) T = tmpC.set(p.x + (T.x - p.x) * t0 * 0.9, p.y + (T.y - p.y) * t0 * 0.9, p.z + (T.z - p.z) * t0 * 0.9);
    }

    // ---- desired camera
    const dist = (0.32 + 5.1 * rs) * S.zoom;
    S.dist = dist;
    const cp = Math.cos(S.pitch), spch = Math.sin(S.pitch);
    const ox = Math.sin(S.yaw) * cp, oy = spch, oz = Math.cos(S.yaw) * cp;
    let allowed = dist;
    if (world) {
      const pad = THREE.MathUtils.clamp(0.025 + rs * 0.22, 0.03, 0.16);
      const t = world.segmentCast(T.x, T.y, T.z, T.x + ox * dist, T.y + oy * dist, T.z + oz * dist, pad);
      if (t < 1) allowed = Math.max(Math.min(dist, rs * 1.25 + 0.05), t * dist - 0.02);
      allowed = Math.max(0.06, Math.min(allowed, t * dist));
    }
    if (allowed < S.distCur) S.distCur = allowed;                      // pull in immediately
    else S.distCur += (allowed - S.distCur) * (1 - Math.exp(-dt * 2.2));   // ease back out
    // squeezed hard -> raise the view a little to look from above
    const squeezed = allowed < dist * 0.55 ? 1 : 0;
    S.pitchBias += ((squeezed ? 0.22 : 0) - S.pitchBias) * (1 - Math.exp(-dt * 1.5));

    let cx = T.x + ox * S.distCur, cy = T.y + oy * S.distCur, cz = T.z + oz * S.distCur;
    // shake
    if (S.shake > 1e-4) {
      const t = S.time * 43;
      cx += Math.sin(t * 1.1) * S.shake * (0.4 + rs); cy += Math.sin(t * 1.7 + 1.3) * S.shake * (0.4 + rs); cz += Math.sin(t * 0.9 + 2.1) * S.shake * (0.4 + rs);
      S.shake *= Math.exp(-dt * 9);
    }
    camera.position.set(cx, cy, cz);
    // look slightly ahead of the motion
    const lead = Math.min(0.35, 0.12 * Math.min(1, sp / Math.max(0.2, rs * 6)));
    look.set(T.x + (sp > 1e-3 ? v.x / sp : 0) * lead * rs * 2, T.y, T.z + (sp > 1e-3 ? v.z / sp : 0) * lead * rs * 2);
    camera.lookAt(look);

    // ---- FOV: tiny = a bit wider (macro), big = tighter; dash kick spring
    S.fovKickV += (-S.fovKick * 60 - S.fovKickV * 11) * dt;
    S.fovKick += S.fovKickV * dt;
    const fov = THREE.MathUtils.lerp(64, 56, g) + S.fovKick;
    if (Math.abs(camera.fov - fov) > 0.01) { camera.fov = fov; camera.updateProjectionMatrix(); }
    const near = THREE.MathUtils.clamp(rs * 0.25, 0.01, 0.08);
    if (Math.abs(camera.near - near) > 1e-4) { camera.near = near; camera.updateProjectionMatrix(); }
  }

  return {
    state: S, update, forward, right, snapBehind, kick, addShake,
    get yaw() { return S.yaw; }, set yaw(v) { S.yaw = wrap(v); },
    get enabled() { return S.enabled; }, set enabled(v) { S.enabled = !!v; },
    reset() { S.init = false; },
  };
}
export { TAU };
