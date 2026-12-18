// 뿅! 클린빌라 — Pomu player: soft-body slime physics, growth, eating, camera, remote interpolation.  [player]
//
// export function createPlayer({ scene, Q, colliders, items, camera, input, color, name, local=true,
//                                spawn?, id?, house?, peers?, remoteDelay? }) ->
//   remoteDelay (s, default 0.13): interpolation delay for remote players. Use ~0.04 when the states fed to setRemoteState
//   are already smoothed per frame (net client's onState) so the delays don't stack.
//   { object, state: { pos, vel, radius, mass, size, grounded, floorLevel, eatenCount, score, combo, lastEatTime, ... },
//     update(dt), setRemoteState(netState), getNetState(), cameraRig?: { update(dt) },
//     // extras: pomu, eater, world, on(evt, fn), off(evt, fn), setPeers(list), respawn(pos?), undoEat(id), gulp(ratio),
//     //         setColliders(list), dispose() }
// export { createPomuMesh } from './pomu.js'
//
// Physics: a sphere (radius r) with momentum; camera-relative acceleration, friction, gravity (sticky on slopes: the slime
// clings), landing bounce, jump hop, dash. Resolution against box/obb/ramp/cyl colliders with adaptive substeps
// (≤ 0.3·core radius of travel per substep -> no tunnelling). Floors are hard; walls/ceilings are SOFT down to a core radius
// (min(0.86 r, max(0.47, 0.5 r))): big Pomu squishes into walls and squeezes through 1 m doorways (the mesh flattens against
// the contact planes). Stuck detection (e.g. after growing under a table) pushes out to the nearest free spot.
// Stairs ('ramp' colliders) are a smooth slope only when r >= GAME.stairRadius, else risers (walls).
import * as THREE from '../../lib/three/build/three.module.js';
import { GAME, ITEM_TIERS } from '../config.js';
import { levelAt } from '../layout.js';
import { createCollisionWorld } from './collide.js';
import { createPomuMesh } from './pomu.js';
import { createCameraRig } from './camera.js';
import { createGuide } from './guide.js';
import { popDelay } from '../items/timing.js';

export { createPomuMesh };

const GRAVITY = 13.0;
const MAX_FALL = 14;
const DASH_COOLDOWN = GAME.dashCooldown ?? 1.1;
const DASH_TIME = 0.42;
const INTERP_DELAY = 0.13;        // remote interpolation delay (s) — ~2 net ticks at 15 Hz
const coreOf = (r) => Math.min(r * 0.86, Math.max(0.47, r * 0.5));
const fin = (v) => Number.isFinite(v);
const r3 = (v) => Math.round(v * 1000) / 1000;
const r2 = (v) => Math.round(v * 100) / 100;

let serial = 0;

export function createPlayer({ scene, Q = {}, colliders = [], items = null, camera = null, input = null, color = '#ff8fb1',
  name = 'Pomu', local = true, spawn = null, id = null, house = null, peers = null, remoteDelay = INTERP_DELAY, useRig = true } = {}) {
  const pid = id ?? `p${serial++}`;
  const world = createCollisionWorld(colliders, { stairRadius: GAME.stairRadius });
  const rideInfo = { dt: 0, landed: false, impact: 0, player: null };
  const pomu = createPomuMesh({ color, Q });
  if (scene) scene.add(pomu.object);

  const spawnPos = new THREE.Vector3();
  if (spawn) spawnPos.copy(spawn);
  else if (house && house.spawnPoints && house.spawnPoints.length) spawnPos.copy(house.spawnPoints[0]);
  else spawnPos.set(-3, 0, 3);

  const state = {
    id: pid, name, color, local,
    pos: new THREE.Vector3(), vel: new THREE.Vector3(),
    radius: GAME.startRadius, targetRadius: GAME.startRadius, mass: 1, size: GAME.startRadius * 2,
    grounded: false, floorLevel: 0, eatenCount: 0, score: 0, combo: 1, streak: 0, lastEatTime: -100, eatRate: 0,
    speed: 0, dashReady: 1, dashing: false, groundY: 0, squeeze: 0,
  };
  state.pos.copy(spawnPos); state.pos.y = Math.max(spawnPos.y, 0) + state.radius + 0.01;

  const listeners = new Map();
  const emit = (type, e) => { const a = listeners.get(type); if (a) for (const f of a) { try { f(e); } catch (err) { console.error(err); } } };
  const on = (type, fn) => { if (!listeners.has(type)) listeners.set(type, new Set()); listeners.get(type).add(fn); return () => off(type, fn); };
  const off = (type, fn) => { const a = listeners.get(type); if (a) a.delete(fn); };

  // 한글빌라: useRig = false 면 카메라를 직접 몰지 않는다 (kidCamera.js 가 몬다). 입력은 그 카메라의 방향 기준으로 풀린다.
  const rig = local && camera && useRig ? createCameraRig({ camera, world, input, Q }) : null;
  const guide = local && camera && scene && items ? createGuide({ scene, items, Q }) : null;
  const eater = { object: pomu.object, radius: state.radius, absorbAnchor: pomu.absorbAnchor, playerId: pid, tint: color, pomu };
  if (items && items.registerEater) { try { items.registerEater(pid, eater); } catch (e) { /* optional */ } }

  // ---- internals
  let clock = 0, rigDone = false;
  let dashCd = 0, dashT = 0, prevDash = false, prevJump = false, coyote = 0, jumpLock = 0;
  let groundN = new THREE.Vector3(0, 1, 0);
  let stuckT = 0, bumpCd = 0, landCd = 0, eatHeat = 0;
  let peerList = peers || [];
  const lastGood = state.pos.clone();
  const C = [];                         // contact scratch
  const vis = [];                       // contacts for the mesh (last substep)
  let visCount = 0;
  const pending = [];                   // delayed growth {t, vol, id}
  const records = new Map();            // id -> {pts, vol, applied} (co-op: until the server confirmed the claim)
  let trackEats = false;
  const obstacleCd = new Map();
  const tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3(), mv = new THREE.Vector3(), fwd = new THREE.Vector3(), rgt = new THREE.Vector3();
  const tierPoints = (t) => (ITEM_TIERS[t] ? ITEM_TIERS[t].points : 1);

  let sizeT = 0, sizeK = 1, slowT = 0, slowK = 1, magT = 0, magK = 1;      // power-ups: giant / shrunk, slowed (ice), wide vacuum
  let boostT = 0, boostK = 1, stunT = 0;      // power-ups: speed boost / dazed by a bomb
  function topSpeed(r) {
    return THREE.MathUtils.clamp((GAME.baseSpeed ?? 0) + GAME.maxSpeedPerRadius * r, GAME.minTopSpeed, GAME.maxTopSpeed) * (boostT > 0 ? boostK : 1) * (slowT > 0 ? slowK : 1);
  }
  const GRIP = GAME.turnGrip || [5, 5];
  function gripOf(r) { const g = THREE.MathUtils.smoothstep(r, GAME.startRadius, 0.6); return GRIP[0] + (GRIP[1] - GRIP[0]) * g; }
  function accelOf(r) { return GAME.moveAccel * Math.sqrt(Math.max(r, GAME.startRadius) / GAME.startRadius) * (boostT > 0 ? boostK : 1) * (slowT > 0 ? slowK : 1); }

  // ------------------------------------------------------------------ physics substep
  let impact = 0, bump = 0; const bumpN = new THREE.Vector3();
  function substep(h, moveX, moveZ, moveMag, last) {
    const r = state.radius, core = coreOf(r), v = state.vel, p = state.pos;
    const grounded = state.grounded;
    // gravity (sticky on slopes)
    if (grounded && groundN.y > 0.55 && jumpLock <= 0) {
      const gn = -GRAVITY * groundN.y;
      v.x += (groundN.x * gn - groundN.x * gn * 0.3) * h;       // tangential part scaled to 30 %
      v.z += (groundN.z * gn - groundN.z * gn * 0.3) * h;
      v.y += (groundN.y * gn + (-GRAVITY - groundN.y * gn) * 0.3) * h;
    } else v.y -= GRAVITY * h;
    if (v.y < -MAX_FALL) v.y = -MAX_FALL;
    // drive
    const top = topSpeed(r) * (dashT > 0 ? GAME.dashBoost : 1);
    const sp0 = Math.hypot(v.x, v.z);
    if (moveMag > 0.01) {
      // acceleration curve: a launch kick from standstill that fades toward top speed (snappy start, soft arrival),
      // and a strong brake when the stick points against the motion (quick, readable reversals)
      const along0 = v.x * moveX + v.z * moveZ;
      const u = THREE.MathUtils.clamp(along0 / Math.max(0.05, topSpeed(r)), -1, 1);
      const curve = u < 0 ? 1.9 : 1 + (GAME.launchBoost ?? 0) * (1 - u) * (1 - u);
      const a = accelOf(r) * (grounded ? 1 : 0.4) * curve;
      v.x += moveX * a * moveMag * h; v.z += moveZ * a * moveMag * h;
      // bleed the sideways component so turns bite (but keep a little slosh; big Pomu carries more momentum)
      const along = v.x * moveX + v.z * moveZ;
      const lx = v.x - moveX * along, lz = v.z - moveZ * along;
      const k = 1 - Math.exp(-h * (grounded ? gripOf(r) : 1));
      v.x -= lx * k; v.z -= lz * k;
    } else {
      const k = Math.exp(-h * (grounded ? 6.5 : 0.4));
      v.x *= k; v.z *= k;
    }
    const sp = Math.hypot(v.x, v.z);
    const lim = dashT > 0 ? top : top * (moveMag > 0.01 ? Math.max(0.3, moveMag) : 1);
    if (sp > lim) {
      // input never pushes past the limit; extra speed (dash, falls) bleeds off smoothly
      const ns = Math.max(lim, Math.min(sp, sp0 * Math.exp(-h * (grounded ? 4 : 1.0))));
      v.x *= ns / sp; v.z *= ns / sp;
    }
    p.x += v.x * h; p.y += v.y * h; p.z += v.z * h;

    // collisions
    let gnd = false; let bestNy = -2;
    for (let it = 0; it < 3; it++) {
      const n = world.sphereContacts(p.x, p.y, p.z, r, C);
      if (!n) break;
      let dX = 0, dY = 0, dZ = 0, any = false;
      for (let i = 0; i < n; i++) {
        const c = C[i];
        const sd = c.sd + dX * c.nx + dY * c.ny + dZ * c.nz;
        if (sd >= r) continue;
        any = true;
        if (c.ny > 0.6) {                             // walkable: hard at full radius
          const depth = r - sd;
          p.x += c.nx * depth; p.y += c.ny * depth; p.z += c.nz * depth; dX += c.nx * depth; dY += c.ny * depth; dZ += c.nz * depth;
          const vn = v.x * c.nx + v.y * c.ny + v.z * c.nz;
          if (vn < 0) {
            if (-vn > impact) impact = -vn;
            const minBounce = Math.max(1.6, 5 * r);
            const e = c.ny > 0.85 && -v.y > minBounce ? 0.3 : 0;   // jelly bounce on hard landings only
            v.x -= c.nx * vn * (1 + e); v.y -= c.ny * vn * (1 + e); v.z -= c.nz * vn * (1 + e);
          }
          gnd = true;
          if (c.ny > bestNy) { bestNy = c.ny; groundN.set(c.nx, c.ny, c.nz); }
        } else {                                      // wall / ceiling: soft shell, hard core
          const vn0 = v.x * c.nx + v.y * c.ny + v.z * c.nz;
          if (it === 0 && -vn0 > bump && sd < r * 0.995) { bump = -vn0; bumpN.set(c.nx, c.ny, c.nz); }
          if (sd < core) {
            const depth = core - sd;
            p.x += c.nx * depth; p.y += c.ny * depth; p.z += c.nz * depth; dX += c.nx * depth; dY += c.ny * depth; dZ += c.nz * depth;
            const vn = v.x * c.nx + v.y * c.ny + v.z * c.nz;
            if (vn < 0) { v.x -= c.nx * vn * 1.2; v.y -= c.ny * vn * 1.2; v.z -= c.nz * vn * 1.2; }
          }
          if (it === 0) {
            const shell = Math.max(1e-4, r - core);
            const depth = Math.min(shell, r - Math.max(sd, core));
            const f = 1.15 * accelOf(r) * (depth / shell) + (c.ny < -0.6 ? GRAVITY * 0.0 : 0);
            v.x += c.nx * f * h; v.y += c.ny * f * h; v.z += c.nz * f * h;
            const vn = v.x * c.nx + v.y * c.ny + v.z * c.nz;
            if (vn < 0) { const k = 1 - Math.exp(-h * 10); v.x -= c.nx * vn * k; v.y -= c.ny * vn * k; v.z -= c.nz * vn * k; }
          }
        }
      }
      if (!any) break;
    }
    if (last) {
      // keep the contact set (re-evaluated at the final position) for the mesh's squish planes
      const n = world.sphereContacts(p.x, p.y, p.z, r, C);
      visCount = 0;
      let sq = 0;
      for (let i = 0; i < n && visCount < 8; i++) {
        const c = C[i];
        if (c.sd >= r) continue;
        let o = vis[visCount]; if (!o) o = vis[visCount] = { nx: 0, ny: 0, nz: 0, sd: 0 };
        o.nx = c.nx; o.ny = c.ny; o.nz = c.nz; o.sd = c.sd; visCount++;
        if (c.ny <= 0.6) sq = Math.max(sq, (r - c.sd) / r);
      }
      state.squeeze = sq;
    }
    state.grounded = gnd;
    if (gnd) coyote = 0.12;
  }

  // ------------------------------------------------------------------ helpers
  function escapeStuck() {
    const r = state.radius, core = coreOf(r), p = state.pos;
    const rings = [0.3, 0.6, 1, 1.6, 2.5, 4];
    // pass 0: stay at (or below) the current level, nearest first; pass 1: allow climbing on top of things
    for (let pass = 0; pass < 2; pass++) {
      for (const k of rings) {
        for (let i = 0; i < 16; i++) {
          const a = (i / 16) * Math.PI * 2 + k;
          const rk = Math.max(r * k, 0.16 * k);          // tiny Pomu inside a big solid (e.g. a sofa base) still finds a way out
          const x = p.x + Math.cos(a) * rk, z = p.z + Math.sin(a) * rk;
          const y = pass === 0 ? world.supportY(x, p.y + 0.01, z, r) : world.supportY(x, p.y + r * 2.5, z, r);
          if (!fin(y)) continue;
          if (world.isFree(x, y + 0.002, z, core * 0.97, 0, r)) {
            p.set(x, y + 0.002, z); state.vel.multiplyScalar(0.2);
            return true;
          }
        }
      }
    }
    return false;
  }

  function respawn(pos) {
    if (pos) spawnPos.copy(pos);
    state.pos.copy(spawnPos); state.pos.y = Math.max(spawnPos.y, 0) + state.radius + 0.05;
    state.vel.set(0, 0, 0);
    if (rig) rig.reset();
  }

  let growthScale = 1;          // co-op: the shared set is split between the players (main sets > 1)
  function applyGrowth(vol) {
    const t = state.targetRadius;
    state.targetRadius = Math.min(GAME.maxRadius, Math.cbrt(t * t * t + GAME.growth * growthScale * vol));
  }

  function itemVolume(it) {
    if (fin(it.volumeLike)) return it.volumeLike;
    const s = it.size || 0.02;
    return Math.pow(s * 0.5, 3);
  }

  // ------------------------------------------------------------------ eating + item obstacles
  const itemPos = new THREE.Vector3();
  const queryOut = [];
  // vacuum reach: small stuff is slurped from magnet(r) away (relatively wider for tiny Pomu, at least magnetMin)
  function magnetOf(r) {
    const M = GAME.magnet;
    if (!Array.isArray(M)) return r * (M ?? 1);
    const R = GAME.magnetR || [0.05, 0.6];
    const k = THREE.MathUtils.smoothstep(r, R[0], R[1]);
    return Math.max((GAME.magnetMin || 0) * magnetMinK, r * (M[0] + (M[1] - M[0]) * k));
  }
  // thinner item sets (phones, co-op) spread the starter candy wider apart: tiny Pomu's vacuum reach grows to match, so the
  // first seconds slurp just as steadily (keyed on the SET's density, not the device: co-op players all get the same reach)
  const dens = items && Number.isFinite(items.density) ? items.density : 1;
  const magnetMinK = THREE.MathUtils.clamp(Math.sqrt((GAME.magnetRefDensity || 0.45) / Math.max(0.01, dens)), 1, 1.6);
  const CAND_MAX = 512;
  const candId = new Int32Array(CAND_MAX), candD = new Float32Array(CAND_MAX);
  let eatOn = true;
  function eatAndBump(dt) {
    if (!items || !items.query || !eatOn) return;
    const r = state.radius, p = state.pos;
    const travel = state.vel.length() * dt;
    let list;
    const wide = magT > 0;
    const touch = r * 1.04 + travel * 0.5, mag = Math.max(touch, (wide ? magnetOf(r) * magK + Math.min(0.6, 2 * r) : magnetOf(r)) + travel * 0.5);
    try { list = items.query(p, mag, queryOut); } catch (e) { return; }
    if (!list || !list.length) return;
    if (list !== queryOut) { queryOut.length = 0; for (const x of list) queryOut.push(x); list = queryOut; }
    const canEat = GAME.eatRatio * 2 * r, smallMax = wide ? canEat : canEat * (GAME.magnetFrac ?? 0);
    let nc = 0;
    for (const iid of list) {
      const it = items.getItem ? items.getItem(iid) : null;
      if (!it || it.eaten) continue;
      let d2 = 0;
      if (it.center) {
        const dx = it.center.x - p.x, dy = it.center.y - p.y, dz = it.center.z - p.z;
        d2 = dx * dx + dy * dy + dz * dz;
        if (mag > touch && !((it.size || 0) <= smallMax)) {
          // outside the touch sphere: only small stuff is slurped from a distance (the vacuum "슈욱")
          const ir = it.radius || (it.size || 0) * 0.5;
          if (d2 >= (touch + ir) * (touch + ir)) continue;
        }
      }
      if ((it.size || 0) <= canEat) { if (nc < CAND_MAX) { candId[nc] = iid; candD[nc] = d2; nc++; } }
      else obstacle(iid, it, dt);
    }
    if (!nc) return;
    // engulf the nearest ones first; at most eatsPerFrame per frame -> a big Pomu pulls a pile in as a steady stream
    // (whatever is left is still in reach next frame), and the per-frame engulf / FX / settle work stays bounded
    const cap = Math.min(nc, GAME.eatsPerFrame || 64);
    if (nc > cap) {
      for (let k = 0; k < cap; k++) {
        let m = k;
        for (let j = k + 1; j < nc; j++) if (candD[j] < candD[m]) m = j;
        if (m !== k) { const ti = candId[k]; candId[k] = candId[m]; candId[m] = ti; const td = candD[k]; candD[k] = candD[m]; candD[m] = td; }
      }
    }
    eater.radius = r;
    for (let k = 0; k < cap; k++) {
      const iid = candId[k], it = items.getItem(iid);
      let ok = false;
      try { ok = items.beginEat(iid, eater); } catch (e) { console.error('[player] beginEat failed', e); }
      if (ok) ate(iid, it);
    }
  }

  // streak -> multiplier (GAME.comboSteps: eats in a row for ×2, ×3, …)
  function comboOf(streak) {
    const steps = GAME.comboSteps;
    if (!steps) return Math.min(GAME.comboMax, streak);
    let c = 1;
    for (let i = 0; i < steps.length; i++) if (streak >= steps[i]) c = i + 2;
    return Math.min(GAME.comboMax, c);
  }
  let lastGulp = -1;
  function ate(iid, it) {
    const t = clock;
    state.streak = t - state.lastEatTime <= GAME.comboWindow ? state.streak + 1 : 1;
    state.combo = comboOf(state.streak);
    state.lastEatTime = t;
    eatHeat += 1;
    const pts = (fin(it.points) ? it.points : tierPoints(it.tier)) * state.combo;
    state.score += pts;
    state.eatenCount++;
    const vol = itemVolume(it);
    pending.push({ t: t + popDelay(it.tier || 0), vol, id: iid });     // growth lands with the "뿅" (pop + score + boing in one beat)
    records.set(iid, { pts, vol, applied: false });
    // gulp toward the item
    let dir = null;
    if (items.itemWorldPosition) { try { items.itemWorldPosition(iid, itemPos); dir = tmp2.subVectors(itemPos, state.pos); } catch (e) { dir = null; } }
    const ratio = (it.size || 0.02) / (2 * state.radius);
    // a stream of crumbs must not shake the jelly to pieces: small gulps are throttled (and softer) while slurping fast
    if (ratio > 0.25 || t - lastGulp > 0.07 + Math.min(0.15, state.eatRate * 0.004)) {
      pomu.gulp(state.eatRate > 12 && ratio <= 0.25 ? ratio * 0.6 : ratio, dir);
      lastGulp = t;
    }
    if (rig && ratio > 0.3) rig.kick(-Math.min(0.3, ratio * 0.35));        // a little "gulp" zoom-punch for chunky items
    emit('eat', { id: iid, item: it, points: pts, combo: state.combo, player: api });
  }

  // Too-big item: a soft obstacle. Uses the item's footprint cylinder (center/footRadius/baseY/height from items/) when
  // available, else its bounding sphere (0.4·size).
  let softF = 1;   // this frame's speed factor from the soft things Pomu is oozing through (1 = none)
  function obstacle(iid, it, dt) {
    const r = state.radius, p = state.pos, v = state.vel;
    let nx, ny, nz, depth;
    if (it.center && fin(it.footRadius) && fin(it.height) && fin(it.baseY)) {
      const R = Math.max(0.01, it.footRadius), y0 = it.baseY, y1 = it.baseY + Math.max(0.01, it.height);
      const dx = p.x - it.center.x, dz = p.z - it.center.z;
      const rho = Math.hypot(dx, dz);
      const k = rho > R ? R / rho : 1;
      const qx = it.center.x + dx * k, qz = it.center.z + dz * k, qy = Math.min(Math.max(p.y, y0), y1);
      let ex = p.x - qx, ey = p.y - qy, ez = p.z - qz;
      let d = Math.hypot(ex, ey, ez);
      if (d < 1e-6) {           // centre inside the footprint: push out sideways (or up if above most of it)
        if (rho < 1e-6) { ex = 1; ez = 0; } else { ex = dx / rho; ez = dz / rho; }
        ey = 0; d = 0; nx = ex; ny = 0; nz = ez; depth = r * 0.92 + (R - rho);
      } else { nx = ex / d; ny = ey / d; nz = ez / d; depth = r * 0.92 - d; }
      if (depth <= 0) return;
    } else {
      if (!items.itemWorldPosition) return;
      try { items.itemWorldPosition(iid, itemPos); } catch (e) { return; }
      const ri = 0.4 * (it.size || 0.3);
      const dx = p.x - itemPos.x, dy = p.y - itemPos.y, dz = p.z - itemPos.z;
      const d = Math.hypot(dx, dy, dz);
      const minD = r * 0.92 + ri;
      if (d >= minD || d < 1e-6) return;
      nx = dx / d; ny = dy / d; nz = dz / d; depth = minD - d;
    }
    // Pomu is jelly: a thing that is too big to swallow but not much bigger than Pomu itself (size <= softRatio x diameter)
    // does not stop it. Coming at it from the side, Pomu oozes THROUGH it, only slowed down (the bigger the thing, the
    // slower: softSpeed[0]..[1] of the top speed). Low things are still rolled over (contact normal mostly up), and things
    // far bigger than Pomu stay solid, without a bounce, so Pomu slides along them.
    const ratio = (it.size || 0) / (2 * r);
    const softMax = GAME.softRatio ?? 0;
    if (ny <= 0.5 && ratio <= softMax) {
      const S = GAME.softSpeed || [0.75, 0.3];
      const t = THREE.MathUtils.clamp((ratio - GAME.eatRatio) / Math.max(1e-3, softMax - GAME.eatRatio), 0, 1);
      const w = Math.min(1, depth / (r * 0.6));                 // barely touching = barely slowed
      const f = 1 - (1 - (S[0] + (S[1] - S[0]) * t)) * w;
      if (f < softF) softF = f;
      const cd = obstacleCd.get(iid) || 0;
      if (clock > cd && w > 0.5) {                               // a soft "squish" the moment Pomu pushes into it
        obstacleCd.set(iid, clock + 0.9);
        pomu.jiggle(0.3 + 0.3 * t, tmp.set(-nx, 0, -nz));
        emit('bump', { strength: 0.18 + 0.2 * t, item: it, id: iid, soft: true, player: api });
      }
      if (obstacleCd.size > 256) obstacleCd.clear();
      return;
    }
    p.x += nx * depth * 0.6; p.z += nz * depth * 0.6; if (ny > 0) p.y += ny * depth * 0.6;
    const vn = v.x * nx + v.y * ny + v.z * nz;
    if (vn < 0) {
      v.x -= nx * vn; v.z -= nz * vn; if (ny > 0) v.y -= ny * vn * 1.5;
      const cd = obstacleCd.get(iid) || 0;
      // rolling up onto a low thing (the buried-floor carpet of clothes / bags / boxes: contact normal mostly up) is not a bump
      if (clock > cd && ny < 0.5 && -vn > Math.max(0.15, r * 1.5)) {
        obstacleCd.set(iid, clock + 0.45);
        const s = Math.min(1.2, -vn / Math.max(0.5, topSpeed(r)));
        pomu.jiggle(0.4 + s, tmp.set(-nx, 0, -nz));
        pomu.setExpression('surprised', 0.55);
        if (rig) rig.addShake(0.006 + 0.01 * s);
        emit('bump', { strength: s, item: it, id: iid, player: api });
      }
    }
    if (obstacleCd.size > 256) obstacleCd.clear();
  }

  function collidePeers() {
    if (!peerList || !peerList.length) return;
    const r = state.radius, p = state.pos, v = state.vel;
    for (const q of peerList) {
      const qs = q && (q.state || q);
      if (!qs || qs === state || !qs.pos) continue;
      const rq = qs.radius || 0.05;
      const dx = p.x - qs.pos.x, dy = p.y - qs.pos.y, dz = p.z - qs.pos.z;
      const d = Math.hypot(dx, dy, dz);
      const minD = (r + rq) * 0.88;
      if (d >= minD || d < 1e-6) continue;
      const nx = dx / d, ny = dy / d, nz = dz / d;
      const m1 = r * r * r, m2 = rq * rq * rq;
      const share = m2 / (m1 + m2);
      const depth = (minD - d) * share;
      p.x += nx * depth; p.z += nz * depth; if (ny > 0) p.y += ny * depth;
      const qv = qs.vel || tmp.set(0, 0, 0);
      const rel = (v.x - qv.x) * nx + (v.y - qv.y) * ny + (v.z - qv.z) * nz;
      if (rel < 0) {
        const j = -rel * 1.4 * share;
        v.x += nx * j; v.z += nz * j;
        if (j > 0.2) { pomu.jiggle(Math.min(1.2, j / Math.max(0.4, topSpeed(r))), tmp.set(-nx, 0, -nz)); emit('bump', { strength: j, peer: q, player: api }); }
      }
    }
  }

  // ------------------------------------------------------------------ local update
  function updateLocal(dt) {
    const r0 = state.radius;
    world.refreshDynamic();      // moving equipment (playground): this frame's pose
    // grow toward target (pending growth lands after the item dissolves)
    for (let i = pending.length - 1; i >= 0; i--) {
      if (clock >= pending[i].t) {
        const g = pending[i]; pending.splice(i, 1);
        const rec = records.get(g.id); if (rec) rec.applied = true;
        if (rec && !trackEats) records.delete(g.id);        // solo: nothing can be undone any more
        const before = state.targetRadius;
        applyGrowth(g.vol);
        // the "boing" when an item finishes dissolving: a little pulse that scales with how much it added
        const gain = state.targetRadius / Math.max(1e-4, before) - 1;
        if (gain > 0.004) pomu.jiggle(Math.min(0.9, 0.12 + gain * 9));
        emit('grow', { radius: state.targetRadius, player: api });
      }
    }
    sizeT = Math.max(0, sizeT - dt); slowT = Math.max(0, slowT - dt); magT = Math.max(0, magT - dt);
    state.sizeK = sizeT > 0 ? sizeK : 1; state.slow = slowT; state.magnet = magT; state.sizeT = sizeT;
    const rNew = state.radius + (state.targetRadius * state.sizeK - state.radius) * (1 - Math.exp(-dt * 4.5));
    if (rNew > state.radius) {
      // growing: lift so we don't sink into the floor
      state.pos.y += (rNew - state.radius);
    }
    state.radius = rNew;
    if (state.streak > 0 && clock - state.lastEatTime > GAME.comboWindow) { state.combo = 1; state.streak = 0; }
    // eats per second (EMA over ~0.5 s): audio / HUD / gulp throttling read state.eatRate
    eatHeat *= Math.exp(-dt * 2); state.eatRate = eatHeat * 2;

    // input -> camera-relative move
    let mx = 0, my = 0, dashBtn = false, jumpBtn = false;
    if (input) {
      mx = (input.axes && input.axes.moveX) || 0; my = (input.axes && input.axes.moveY) || 0;
      const b = input.buttons || {}, pr = input.pressed || {};
      dashBtn = !!(b.dash || pr.dash); jumpBtn = !!(b.jump || pr.jump);
    }
    if (!fin(mx)) mx = 0; if (!fin(my)) my = 0;
    boostT = Math.max(0, boostT - dt); state.boost = boostT;
    if (stunT > 0) { stunT = Math.max(0, stunT - dt); mx = 0; my = 0; dashBtn = false; jumpBtn = false; }      // dazed: no control
    state.stun = stunT;
    if (rig) { rig.forward(fwd); rig.right(rgt); }
    else if (camera) { camera.getWorldDirection(fwd); fwd.y = 0; if (fwd.lengthSq() < 1e-6) fwd.set(0, 0, -1); fwd.normalize(); rgt.set(-fwd.z, 0, fwd.x); }
    else { fwd.set(0, 0, -1); rgt.set(1, 0, 0); }
    mv.set(fwd.x * my + rgt.x * mx, 0, fwd.z * my + rgt.z * mx);
    let mag = Math.min(1, mv.length());
    if (mag > 1e-4) mv.normalize(); else { mv.set(0, 0, 0); mag = 0; }

    // dash
    dashCd = Math.max(0, dashCd - dt); dashT = Math.max(0, dashT - dt);
    if (dashBtn && !prevDash && dashCd <= 0) {
      const d = mag > 0.1 ? mv : tmp.set(Math.sin(pomu.heading), 0, Math.cos(pomu.heading));
      const top = topSpeed(state.radius) * GAME.dashBoost;
      const along = state.vel.x * d.x + state.vel.z * d.z;
      const add = Math.max(0, top - Math.max(0, along));
      state.vel.x += d.x * add; state.vel.z += d.z * add;
      dashT = DASH_TIME; dashCd = DASH_COOLDOWN;
      pomu.jiggle(0.6, tmp2.set(-d.x, 0, -d.z)); pomu.setExpression('determined', DASH_TIME + 0.1);
      if (rig) rig.kick(1);
      emit('dash', { player: api });
    }
    prevDash = dashBtn;
    state.dashing = dashT > 0; state.dashReady = 1 - dashCd / DASH_COOLDOWN;
    // jump (hop)
    coyote = Math.max(0, coyote - dt); jumpLock = Math.max(0, jumpLock - dt);
    if (jumpBtn && !prevJump && (state.grounded || coyote > 0)) {
      state.vel.y = Math.sqrt(2 * GRAVITY * (0.1 + 0.7 * state.radius));
      state.grounded = false; coyote = 0; jumpLock = 0.15;
      pomu.jiggle(0.5); emit('jump', { player: api });
    }
    prevJump = jumpBtn;

    // substeps
    const wasGrounded = state.grounded;
    impact = 0; bump = 0;
    const core = coreOf(state.radius);
    const travel = (state.vel.length() + accelOf(state.radius) * dt + GRAVITY * dt) * dt;
    const n = Math.min(32, Math.max(1, Math.ceil(travel / (0.3 * core))));
    const h = dt / n;
    for (let i = 0; i < n; i++) substep(h, mv.x, mv.z, mag, i === n - 1);

    // stick to the ground when walking down slopes / small steps
    const sup = world.supportY(state.pos.x, state.pos.y + 1e-3, state.pos.z, state.radius);
    if (!state.grounded && wasGrounded && jumpLock <= 0 && state.vel.y <= 0.6 && fin(sup) && state.pos.y - sup < 0.3 * state.radius + 0.015) {
      state.pos.y = sup; state.grounded = true; if (state.vel.y > 0) state.vel.y = 0;
    }
    state.groundY = fin(sup) ? sup - state.radius : -10;
    // equipment under us: a collider with ride(state, info) carries / slides / bounces whoever stands on it
    if (state.grounded && fin(sup) && state.pos.y - sup < 0.02) {
      const g = world.supportSrc();
      if (g && g.ride) { rideInfo.dt = dt; rideInfo.landed = !wasGrounded; rideInfo.impact = impact; rideInfo.player = api; g.ride(state, rideInfo); if (!state.grounded) jumpLock = 0.15; }
    }

    // events from the physics
    bumpCd = Math.max(0, bumpCd - dt); landCd = Math.max(0, landCd - dt);
    if (impact > Math.max(0.9, 3 * state.radius) && !wasGrounded && landCd <= 0) {
      pomu.land(impact); landCd = 0.12;
      if (rig && impact > 3) rig.addShake(Math.min(0.02, impact * 0.002));
      emit('land', { strength: impact, player: api });
    }
    const bumpMin = Math.max(0.45, topSpeed(state.radius) * 0.45);
    if (bump > bumpMin && bumpCd <= 0) {
      const s = Math.min(1.5, bump / Math.max(0.5, topSpeed(state.radius)));
      pomu.jiggle(0.4 + s, tmp.set(-bumpN.x, -bumpN.y, -bumpN.z));
      if (s > 0.55) pomu.setExpression('surprised', 0.5);
      if (rig) rig.addShake(0.004 + 0.012 * s);
      bumpCd = 0.25;
      emit('bump', { strength: s, normal: bumpN.clone(), player: api });
    }

    softF = 1;
    eatAndBump(dt);
    if (softF < 1) {   // oozing through something: ease the horizontal speed down to softF x top speed
      const vmax = topSpeed(state.radius) * softF, sp = Math.hypot(state.vel.x, state.vel.z);
      if (sp > vmax) { const k = 1 + (vmax / sp - 1) * Math.min(1, dt * 14); state.vel.x *= k; state.vel.z *= k; }
    }
    collidePeers();

    // stuck? (core overlapping something after growth / squeeze)
    if (!world.isFree(state.pos.x, state.pos.y, state.pos.z, coreOf(state.radius) * 0.9, 0, state.radius)) {
      stuckT += dt;
      if (stuckT > 0.15) { escapeStuck(); stuckT = 0; }
    } else stuckT = 0;

    // sanity
    const p = state.pos;
    if (!fin(p.x) || !fin(p.y) || !fin(p.z) || !fin(state.vel.x) || !fin(state.vel.y) || !fin(state.vel.z)) {
      p.copy(lastGood); state.vel.set(0, 0, 0);
    } else if (p.y < -6) respawn();
    else lastGood.copy(p);
  }

  // ------------------------------------------------------------------ remote interpolation
  const snaps = [];               // {t, p:Vector3, v:Vector3, r, h, g, n}
  let remoteEaten = -1, clockOffset = null;
  const hp = new THREE.Vector3();
  function setRemoteState(ns) {
    if (!ns) return;
    const pa = ns.p || (ns.pos && [ns.pos.x, ns.pos.y, ns.pos.z]);
    if (!pa || !pa.every(fin)) return;
    const va = ns.v || [0, 0, 0];
    // map the sender's clock onto ours (lowest observed latency wins; slow upward drift) -> jitter-free timestamps
    let ts = clock;
    if (fin(ns.t)) {
      const est = clock - ns.t;
      if (clockOffset === null || est < clockOffset) clockOffset = est; else clockOffset += (est - clockOffset) * 0.01;
      ts = ns.t + clockOffset;
    }
    const s = {
      t: ts, p: new THREE.Vector3(pa[0], pa[1], pa[2]), v: new THREE.Vector3(va[0] || 0, va[1] || 0, va[2] || 0),
      r: fin(ns.r) ? ns.r : state.radius, h: fin(ns.h) ? ns.h : null, g: ns.g !== undefined ? !!ns.g : true,
      n: fin(ns.n) ? ns.n : state.eatenCount,
    };
    const last = snaps[snaps.length - 1];
    if (last && s.t <= last.t + 1e-4) { if (s.t < last.t - 1e-4) return; snaps[snaps.length - 1] = s; } else snaps.push(s);
    while (snaps.length > 12) snaps.shift();
    if (fin(ns.s)) state.score = ns.s;
    if (fin(ns.c)) state.combo = ns.c;
    if (fin(ns.f)) state.floorLevel = ns.f;
    if (ns.e && ns.e !== pomu.expression && ns.e !== 'idle') pomu.setExpression(ns.e);
    if (remoteEaten < 0) remoteEaten = s.n;
    else if (s.n > remoteEaten) { pomu.gulp(0.3, null); remoteEaten = s.n; }
    state.eatenCount = s.n;
    if (snaps.length === 1 || state.pos.distanceTo(s.p) > 4) {     // first / teleport: snap
      state.pos.copy(s.p); state.vel.copy(s.v); state.radius = state.targetRadius = s.r;
      snaps.length = 0; snaps.push(s);
    }
  }
  function hermite(a, b, t, out) {
    const dtS = Math.max(1e-3, b.t - a.t);
    const u = THREE.MathUtils.clamp((t - a.t) / dtS, 0, 1);
    const u2 = u * u, u3 = u2 * u;
    const h00 = 2 * u3 - 3 * u2 + 1, h10 = u3 - 2 * u2 + u, h01 = -2 * u3 + 3 * u2, h11 = u3 - u2;
    out.set(
      h00 * a.p.x + h10 * dtS * a.v.x + h01 * b.p.x + h11 * dtS * b.v.x,
      h00 * a.p.y + h10 * dtS * a.v.y + h01 * b.p.y + h11 * dtS * b.v.y,
      h00 * a.p.z + h10 * dtS * a.v.z + h01 * b.p.z + h11 * dtS * b.v.z);
    return u;
  }
  const rv = new THREE.Vector3(), prevRemotePos = new THREE.Vector3();
  let remoteInit = false;
  function updateRemote(dt) {
    if (!snaps.length) return;
    const t = clock - remoteDelay;
    prevRemotePos.copy(state.pos);
    let a = snaps[0], b = null;
    for (let i = 0; i < snaps.length - 1; i++) if (snaps[i].t <= t && snaps[i + 1].t >= t) { a = snaps[i]; b = snaps[i + 1]; break; }
    let rTarget = a.r, g = a.g;
    if (b) {
      const u = hermite(a, b, t, hp);
      rv.lerpVectors(a.v, b.v, u);
      rTarget = a.r + (b.r - a.r) * u; g = u < 0.5 ? a.g : b.g;
    } else {
      const L = snaps[snaps.length - 1];
      if (t < snaps[0].t) { hp.copy(snaps[0].p); rv.copy(snaps[0].v); }
      else {
        const ex = Math.min(0.25, t - L.t);              // short extrapolation, then hold
        hp.copy(L.p).addScaledVector(L.v, ex);
        rv.copy(L.v).multiplyScalar(ex < 0.25 ? 1 : 0.5);
      }
      rTarget = L.r; g = L.g;
    }
    // smooth residual error (no jitter)
    if (!remoteInit) { state.pos.copy(hp); remoteInit = true; }
    else state.pos.lerp(hp, 1 - Math.exp(-dt * 25));
    state.vel.copy(rv);
    state.radius += (rTarget - state.radius) * (1 - Math.exp(-dt * 6));
    state.targetRadius = rTarget;
    state.grounded = g;
    const sup = world.supportY(state.pos.x, state.pos.y + 1e-3, state.pos.z, state.radius);
    state.groundY = fin(sup) ? sup - state.radius : state.pos.y - state.radius;
    // drop very old snapshots
    while (snaps.length > 2 && snaps[1].t < t - 0.5) snaps.shift();
  }

  // ------------------------------------------------------------------ frame
  function update(dt) {
    dt = Math.min(0.05, Math.max(0, dt || 0));
    clock += dt;
    if (local) updateLocal(dt); else updateRemote(dt);
    const r = state.radius;
    state.size = 2 * r;
    state.mass = (r / GAME.startRadius) ** 3;
    state.speed = Math.hypot(state.vel.x, state.vel.z);
    if (local) state.floorLevel = levelAt(state.pos.y - r, 1.7);
    eater.radius = r;
    // mesh
    pomu.object.position.copy(state.pos);
    pomu.setRadius(r);
    pomu.update(dt, state.vel, {
      grounded: state.grounded, groundY: state.groundY,
      contacts: local ? vis : null, count: local ? visCount : 0,
      faceTarget: local && camera ? camera.position : null,
    });
    if (rig) { rig.update(dt, { pos: state.pos, radius: r, vel: state.vel, dashing: state.dashing }); rigDone = true; }
    if (guide) guide.update(dt, state, clock, input && input.axes ? Math.hypot(input.axes.moveX || 0, input.axes.moveY || 0) : 0);
  }

  function getNetState() {
    const p = state.pos, v = state.vel;
    return {
      t: r3(clock), p: [r3(p.x), r3(p.y), r3(p.z)], v: [r2(v.x), r2(v.y), r2(v.z)], r: Math.round(state.radius * 10000) / 10000,
      h: r3(pomu.heading), g: state.grounded ? 1 : 0, e: pomu.expression, n: state.eatenCount, s: state.score,
      c: state.combo, f: state.floorLevel,
      ...(sizeT > 0 ? { rt: Math.round(state.targetRadius * 10000) / 10000 } : null),
    };
  }

  // server rejected an eat (co-op race): take back points + growth
  function undoEat(iid) {
    const rec = records.get(iid);
    if (!rec) return false;
    records.delete(iid);
    state.score = Math.max(0, state.score - rec.pts);
    state.eatenCount = Math.max(0, state.eatenCount - 1);
    // a lost race does not extend the streak: the loser of a contested pile must not climb to ×5 on items it never got
    state.streak = Math.max(0, state.streak - 1); state.combo = comboOf(state.streak);
    const i = pending.findIndex((g) => g.id === iid);
    if (i >= 0) pending.splice(i, 1);
    else if (rec.applied) {
      const t = state.targetRadius;
      state.targetRadius = Math.max(GAME.startRadius, Math.cbrt(Math.max(0, t * t * t - GAME.growth * growthScale * rec.vol)));
    }
    return true;
  }

  const api = {
    id: pid, name, local, object: pomu.object, state, pomu, eater, world,
    // player.update() already drives the rig; calling cameraRig.update(dt) right after it in the same frame is a no-op
    cameraRig: rig ? { update: (dt) => { if (rigDone) { rigDone = false; return; } rig.update(dt, { pos: state.pos, radius: state.radius, vel: state.vel }); }, rig } : undefined,
    update, setRemoteState, getNetState, on, off, respawn, undoEat,
    /** co-op: keep eat records until commitEat(id) (server confirmed) so undoEat works after the growth landed */
    setTrackEats(v) { trackEats = !!v; if (!trackEats) for (const [k, rec] of records) if (rec.applied) records.delete(k); },
    commitEat(id) { records.delete(id); },
    /** main gates eating off during the 3-2-1 countdown (the spawn sits in a candy carpet) */
    setEating(v) { eatOn = !!v; },
    /** power-up: `k` x top speed + acceleration for `sec` seconds */
    boost(sec, k = 1.6) { boostT = Math.max(boostT, sec); boostK = k; pomu.setExpression('determined', Math.min(sec, 1.2)); pomu.jiggle(0.6); },
    /** power-ups: temporary size factor (giant > 1, shrunk < 1), slow-down (ice breath), wide vacuum */
    resize(k, sec) { sizeK = k; sizeT = sec; pomu.setExpression(k > 1 ? 'determined' : 'surprised', 1.2); pomu.jiggle(1.2); },
    slow(sec, k = 0.5) { slowT = Math.max(slowT, sec); slowK = k; pomu.setExpression('surprised', 1); pomu.jiggle(0.5); },
    magnet(sec, k = 1.8) { magT = Math.max(magT, sec); magK = k; pomu.jiggle(0.6); },
    clearFx() { sizeT = slowT = magT = boostT = stunT = 0; },
    /** hit by somebody's bomb: knocked away, no control for `sec` seconds */
    stun(sec, vx = 0, vz = 0) { stunT = Math.max(stunT, sec); state.vel.x = vx; state.vel.z = vz; state.vel.y = Math.max(state.vel.y, 3.2); state.grounded = false; pomu.setExpression('surprised', sec); pomu.jiggle(1.2); },
    /** bomb: gulp everything up to twice the usual edible size within `radius` of `center` (at most `cap` things) -> count */
    blast(center, radius, cap = 150) {
      if (!items || !items.query || !eatOn) return 0;
      let list; try { list = items.query(center, radius, []); } catch (e) { return 0; }
      const maxSize = Math.max(0.3, GAME.eatRatio * 2 * state.radius * 2);
      eater.radius = state.radius;
      let n = 0;
      for (const iid of list || []) {
        if (n >= cap) break;
        const it = items.getItem ? items.getItem(iid) : null;
        if (!it || it.eaten || (it.size || 0) > maxSize) continue;
        let ok = false; try { ok = items.beginEat(iid, eater); } catch (e) { /* skip */ }
        if (ok) { ate(iid, it); n++; }
      }
      return n;
    },
    setGrowthScale(k) { growthScale = Number.isFinite(k) && k > 0 ? k : 1; },
    setPeers(list) { peerList = list || []; },
    setColliders(list) { world.setColliders(list); },
    setDynamic(list) { world.setDynamic(list); },
    gulp(ratio = 0.3, dir = null) { pomu.gulp(ratio, dir); },
    setRadius(r) { state.radius = state.targetRadius = Math.min(GAME.maxRadius, Math.max(0.01, r)); },
    dispose() { if (scene) scene.remove(pomu.object); pomu.dispose(); if (guide) guide.dispose(); },
    guide,
  };
  return api;
}
