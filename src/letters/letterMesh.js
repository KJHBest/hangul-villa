// 뿅! 한글빌라 — 글자 젤리 하나.  [letters]
// 획 데이터(hangul/strokes.js)를 따라 둥근 튜브를 만들고, 밝은 젤리 과자(둥근 판) 위에 도드라지게 올린다.
//
//   createLetter(ch, { size, envMap, Q }) ->
//     { ch, kind, object, radius, state: 'idle'|'in'|'gone'|'out',
//       touch(), setNear(bool), setHint(bool), setFaded(bool), appear(delay),
//       swallow(getTarget(out: Vector3), onDone), spit(from: Vector3, onDone), update(dt, camera), dispose() }
//
// **글자는 항상 바로 선다.** ㅏ ㅓ ㅗ ㅜ 는 서로 돌린 모양이고 ㄱ 과 ㄴ 도 그렇다. 글자가 구르거나 뒤집혀 보이면 다른 글자가 된다.
// 그래서 글자 젤리는 물리로 굴리지 않고, 매 프레임 화면과 나란히 세운다 (기울거나, 좌우가 바뀌거나, 뒤집히는 일이 없다).
import * as THREE from '../../lib/three/build/three.module.js';
import { mergeGeometries } from '../../lib/three/addons/utils/BufferGeometryUtils.js';
import { glyphParts } from '../hangul/strokes.js';
import { isSyllable, isVowel } from '../hangul/hangul.js';

// 색은 보조 수단이다: 자음 = 파랑, 모음 = 분홍, 완성된 글자 = 주황. 색만으로 정답을 가르지 않는다.
export const PALETTE = {
  cons:  { glyph: 0x1f6fd8, puck: 0xdcebf8, rim: 0x8cc4ff },
  vowel: { glyph: 0xe23d73, puck: 0xf6e3ea, rim: 0xffa3c2 },
  syl:   { glyph: 0xe9781a, puck: 0xf6ecd4, rim: 0xffd27a },
};
export const kindOf = (ch) => (isSyllable(ch) ? 'syl' : isVowel(ch) ? 'vowel' : 'cons');

const UP = new THREE.Vector3(0, 1, 0);

/** 획의 목록 [[[x, y], …], …] (단위 상자) -> 둥근 튜브. 상자(size x size)의 가운데가 원점, 앞면이 +Z. */
export function strokesGeometry(strokes, { size = 0.36, weight = 0.06, radial = 10 } = {}) {
  const r = size * weight, geos = [];
  const a = new THREE.Vector3(), b = new THREE.Vector3(), dir = new THREE.Vector3(), q = new THREE.Quaternion();
  const at = (p, out) => out.set((p[0] - 0.5) * size, (p[1] - 0.5) * size, 0);
  for (const stroke of strokes) {
    for (let i = 0; i < stroke.length; i++) {
      at(stroke[i], a);
      const s = new THREE.SphereGeometry(r, radial, Math.max(6, radial - 2));       // 둥근 끝과 꺾이는 곳
      s.translate(a.x, a.y, a.z);
      geos.push(s);
      if (i + 1 >= stroke.length) continue;
      at(stroke[i + 1], b);
      const len = a.distanceTo(b);
      if (len < 1e-6) continue;
      const c = new THREE.CylinderGeometry(r, r, len, radial, 1, true);
      c.applyQuaternion(q.setFromUnitVectors(UP, dir.subVectors(b, a).normalize()));
      c.translate((a.x + b.x) / 2, (a.y + b.y) / 2, 0);
      geos.push(c);
    }
  }
  const g = mergeGeometries(geos, false);
  for (const x of geos) x.dispose();
  return g;
}

/** 글자(자모 또는 음절) 하나의 튜브 */
export function glyphGeometry(ch, opts) {
  const parts = glyphParts(ch);
  return parts ? strokesGeometry(parts.flatMap((p) => p.strokes), opts) : null;
}

/** 가장자리가 둥근 납작한 판 (젤리 과자). 축은 Z, 앞면이 +Z. */
export function puckGeometry(R, t, seg = 44) {
  const c = t, pts = [new THREE.Vector2(0, -t)];
  for (let i = 0; i <= 8; i++) { const an = -Math.PI / 2 + (i / 8) * Math.PI; pts.push(new THREE.Vector2(R - c + Math.cos(an) * c, Math.sin(an) * c)); }
  pts.push(new THREE.Vector2(0, t));
  const g = new THREE.LatheGeometry(pts, seg);
  g.rotateX(Math.PI / 2);
  return g;
}

let shadowTex = null;
export function blobTexture() {
  if (shadowTex) return shadowTex;
  const cv = document.createElement('canvas'); cv.width = cv.height = 64;
  const x = cv.getContext('2d'), g = x.createRadialGradient(32, 32, 2, 32, 32, 31);
  g.addColorStop(0, 'rgba(0,0,0,0.42)'); g.addColorStop(0.6, 'rgba(0,0,0,0.16)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  shadowTex = new THREE.CanvasTexture(cv);
  return shadowTex;
}

const SWALLOW_T = 0.3, SPIT_T = 0.6, SMALL = 0.22;      // 삼켜지는 시간, 뱉어져 돌아가는 시간, 포무 안에서의 크기

export function createLetter(ch, { size = 0.36, envMap = null, Q = {} } = {}) {
  const kind = kindOf(ch), pal = PALETTE[kind];
  const R = size * 0.72, T = size * 0.13;
  const Mat = Q.physicalMaterials === false ? THREE.MeshStandardMaterial : THREE.MeshPhysicalMaterial;
  const clear = Mat === THREE.MeshPhysicalMaterial ? { clearcoat: 0.7, clearcoatRoughness: 0.25 } : {};
  const puckMat = new Mat({ color: pal.puck, roughness: 0.38, metalness: 0, emissive: pal.rim, emissiveIntensity: 0.04, envMap, envMapIntensity: 0.6, ...clear });
  const glyphMat = new Mat({ color: pal.glyph, roughness: 0.3, metalness: 0, emissive: pal.glyph, emissiveIntensity: 0.22, envMap, envMapIntensity: 0.8, ...clear });

  const object = new THREE.Group();         // 놓인 자리 (바닥 위의 점)
  const body = new THREE.Group();           // 화면과 나란히 서는 몸 + 통통 튀기
  object.add(body);
  const puck = new THREE.Mesh(puckGeometry(R, T), puckMat);
  const glyphGeo = glyphGeometry(ch, { size: size * (kind === 'syl' ? 0.98 : 0.9), weight: kind === 'syl' ? 0.058 : 0.074 });
  const glyph = new THREE.Mesh(glyphGeo, glyphMat);
  glyph.position.z = T * 0.92;              // 튜브가 판 앞면에 반쯤 묻혀 도드라져 보인다
  puck.receiveShadow = glyph.receiveShadow = false;
  body.add(puck, glyph);

  const shadow = new THREE.Mesh(new THREE.CircleGeometry(R * 1.05, 24),
    new THREE.MeshBasicMaterial({ map: blobTexture(), transparent: true, depthWrite: false, toneMapped: false }));
  shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.012; shadow.renderOrder = 2;
  object.add(shadow);

  const REST = R + 0.09;                    // 쉴 때 판 가운데의 높이
  const S = { lift: 0, liftV: 0, near: false, glow: 0, t: Math.random() * 10, squash: 0, squashV: 0, hint: false, faded: false, grow: 1, growV: 0, delay: 0 };
  let state = 'idle', flyT = 0, flyDone = null, flyTarget = null;
  const from = new THREE.Vector3(), to = new THREE.Vector3(), tmp = new THREE.Vector3();

  /** 포무가 닿았다: 폴짝 뛰고 반짝인다 */
  function touch() { S.liftV = Math.max(S.liftV, 3.2); S.glow = 1; S.squashV += 5; }
  /** 포무가 바로 곁(아래)에 있는 동안은 위에 떠서 자리를 비켜 준다 */
  function setNear(on) { S.near = !!on; }
  /** 힌트: 통통 뛰며 반짝인다 */
  function setHint(on) { S.hint = !!on; }
  /** 흐리게 (힌트가 깊어지면 정답이 아닌 글자를 흐린다) */
  function setFaded(on) {
    S.faded = !!on;
    for (const m of [puckMat, glyphMat]) { m.transparent = S.faded; m.opacity = S.faded ? 0.28 : 1; m.depthWrite = !S.faded; m.needsUpdate = true; }
  }
  /** 뿅 하고 나타난다 */
  function appear(delay = 0) { S.grow = 0; S.growV = 0; S.delay = delay; body.scale.setScalar(0.001); }

  /** 삼켜진다: getTarget(out) 이 주는 자리(포무의 뱃속)로 줄어들며 빨려 들어간다 */
  function swallow(getTarget, onDone) {
    if (state !== 'idle') return false;
    state = 'in'; flyT = 0; flyTarget = getTarget; flyDone = onDone || null;
    from.set(0, body.position.y, 0);
    return true;
  }
  /** 뱉어진다: from(포무의 자리)에서 제자리로 포물선을 그리며 돌아온다 */
  function spit(fromWorld, onDone) {
    state = 'out'; flyT = 0; flyDone = onDone || null;
    from.copy(fromWorld).sub(object.position);
    object.visible = true; S.lift = 0; S.liftV = 0;
  }

  function update(dt, camera) {
    S.t += dt;
    if (camera) body.quaternion.copy(camera.quaternion);       // 화면과 나란히 (기울지 않는다)
    if (state === 'gone') return;
    if (state === 'in') {
      flyT += dt / SWALLOW_T;
      const k = Math.min(1, flyT), e = k * k;
      flyTarget(tmp).sub(object.position);
      body.position.lerpVectors(from, tmp, e);
      body.scale.setScalar(1 + (SMALL - 1) * e);
      shadow.material.opacity = 1 - k;
      if (k >= 1) { state = 'gone'; object.visible = false; const f = flyDone; flyDone = null; if (f) f(); }
      return;
    }
    if (state === 'out') {
      flyT += dt / SPIT_T;
      const k = Math.min(1, flyT), e = 1 - (1 - k) * (1 - k);
      to.set(0, REST, 0);
      body.position.lerpVectors(from, to, e);
      body.position.y += Math.sin(Math.PI * k) * 0.55;
      body.scale.setScalar(SMALL + (1 - SMALL) * e);
      shadow.material.opacity = k; shadow.scale.setScalar(0.6 + 0.4 * k);
      if (k >= 1) { state = 'idle'; S.squashV += 6; const f = flyDone; flyDone = null; if (f) f(); }
      return;
    }
    // 나타나기
    if (S.delay > 0) { S.delay -= dt; return; }
    if (S.grow < 0.999 || Math.abs(S.growV) > 0.01) { S.growV += (-(S.grow - 1) * 180 - S.growV * 14) * dt; S.grow += S.growV * dt; } else S.grow = 1;
    // 통통: 스프링 (뛰어올랐다가 제자리로, 포무가 곁에 있으면 위에서 기다림)
    const target = S.near ? 0.5 : 0;
    S.liftV += (-(S.lift - target) * 70 - S.liftV * 9) * dt; S.lift += S.liftV * dt;
    if (S.lift < -0.03) { S.lift = -0.03; S.liftV = Math.abs(S.liftV) * 0.3; }
    S.squashV += (-S.squash * 160 - S.squashV * 11) * dt; S.squash += S.squashV * dt;
    S.glow = Math.max(0, S.glow - dt * 1.6);
    const hop = S.hint ? Math.abs(Math.sin(S.t * 5.2)) * 0.16 : 0;
    body.position.set(0, REST + S.lift + hop + Math.sin(S.t * 1.7) * 0.018, 0);
    const sq = THREE.MathUtils.clamp(S.squash, -0.3, 0.3), g = Math.max(0.001, S.grow);
    body.scale.set((1 - sq * 0.5) * g, (1 + sq) * g, g);
    const glow = S.glow + (S.hint ? 0.35 + 0.35 * Math.sin(S.t * 10.4) : 0);
    glyphMat.emissiveIntensity = 0.22 + glow * 0.9;
    puckMat.emissiveIntensity = 0.04 + glow * 0.5;
    const k = THREE.MathUtils.clamp(1 - (S.lift + hop) / 0.9, 0.35, 1) * (S.faded ? 0.4 : 1) * Math.min(1, S.grow);
    shadow.scale.setScalar(0.75 + 0.25 * k); shadow.material.opacity = k;
  }

  function dispose() {
    puck.geometry.dispose(); glyphGeo.dispose(); puckMat.dispose(); glyphMat.dispose(); shadow.geometry.dispose(); shadow.material.dispose();
    if (object.parent) object.parent.remove(object);
  }

  return {
    ch, kind, object, body, radius: R, restHeight: REST, materials: [puckMat, glyphMat],
    touch, setNear, setHint, setFaded, appear, swallow, spit, update, dispose,
    get state() { return state; }, get lift() { return S.lift; }, get faded() { return S.faded; }, get hint() { return S.hint; },
  };
}
