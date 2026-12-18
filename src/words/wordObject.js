// 뿅! 한글빌라 — 이름을 잃은 물건과 이름표.  [words]
// 이름을 잃은 물건은 색이 빠져 흐릿하다. 포무가 글자를 삼켜 이름을 만들면 이름표가 채워지고, 다 차면 뿅 하고 색을 되찾는다.
//
//   createWordObject(word: { text, model }, { envMap, showModel }) ->
//     { object, word, radius, height, fillTag(i), reveal(), leave(), update(dt, camera), dispose(), revealed }
//   showModel = true 면 이름표의 빈칸에 글자가 흐리게 비친다 ("따라 찾기": 모양을 보고 같은 글자를 찾는다).
import * as THREE from '../../lib/three/build/three.module.js';
import { buildModel, MODEL_SIZE } from './models.js';
import { glyphGeometry, puckGeometry, blobTexture, PALETTE } from '../letters/letterMesh.js';

const TAG = 0.27;            // 이름표 한 칸의 크기 (m)

export function createWordObject(word, { envMap = null, showModel = false } = {}) {
  const object = new THREE.Group();          // 놓인 자리 (바닥 위의 점)
  const geo = buildModel(word.model);
  geo.computeBoundingBox();
  const height = geo.boundingBox.max.y, size = MODEL_SIZE[word.model] || 0.6;
  const real = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0, envMap, envMapIntensity: 0.6 });
  const ghost = new THREE.MeshStandardMaterial({ color: 0xcfd3d8, roughness: 0.9, metalness: 0, transparent: true, opacity: 0.42, depthWrite: false });
  const model = new THREE.Mesh(geo, ghost);
  model.renderOrder = 1;
  const spin = new THREE.Group();            // 물건은 천천히 돈다 (어느 쪽에서 봐도 무엇인지 알게). 글자가 아니라서 돌아도 된다.
  spin.add(model); object.add(spin);

  const shadow = new THREE.Mesh(new THREE.CircleGeometry(size * 0.55, 24),
    new THREE.MeshBasicMaterial({ map: blobTexture(), transparent: true, depthWrite: false, toneMapped: false, opacity: 0.5 }));
  shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.012; shadow.renderOrder = 2;
  object.add(shadow);

  // 이름표: 물건 위에 뜬 칸들. 화면과 나란히 선다 (글자이므로 기울지 않는다).
  const tag = new THREE.Group();
  tag.position.y = height + 0.26;
  object.add(tag);
  const chars = [...word.text], n = chars.length, pal = PALETTE.syl;
  const slots = chars.map((ch, i) => {
    const puckMat = new THREE.MeshStandardMaterial({ color: 0xf4f1ea, roughness: 0.5, emissive: 0xffffff, emissiveIntensity: 0.12, transparent: true, opacity: 0.55, depthWrite: false });
    const puck = new THREE.Mesh(puckGeometry(TAG * 0.56, TAG * 0.1, 28), puckMat);
    const glyphMat = new THREE.MeshStandardMaterial({ color: pal.glyph, roughness: 0.35, emissive: pal.glyph, emissiveIntensity: 0.3, transparent: true, opacity: showModel ? 0.3 : 0, depthWrite: false });
    const glyph = new THREE.Mesh(glyphGeometry(ch, { size: TAG * 0.78, weight: 0.075, radial: 8 }), glyphMat);
    glyph.position.z = TAG * 0.09;
    const g = new THREE.Group();
    g.position.x = (i - (n - 1) / 2) * TAG * 1.22;
    g.add(puck, glyph); tag.add(g);
    puck.renderOrder = 3; glyph.renderOrder = 4;
    return { g, puck, glyph, puckMat, glyphMat, filled: false, pop: 1, popV: 0 };
  });

  const S = { t: Math.random() * 10, revealed: false, pop: 1, popV: 0, grow: 0, growV: 0, leaving: -1 };

  /** 이름표의 i 번째 칸이 채워진다 */
  function fillTag(i) {
    const s = slots[i];
    if (!s || s.filled) return;
    s.filled = true; s.popV = 8;
    s.puckMat.opacity = 1; s.puckMat.transparent = false; s.puckMat.depthWrite = true; s.puckMat.color.setHex(pal.puck); s.puckMat.needsUpdate = true;
    s.glyphMat.opacity = 1; s.glyphMat.transparent = false; s.glyphMat.depthWrite = true; s.glyphMat.needsUpdate = true;
  }
  /** 이름을 되찾았다: 색이 돌아오고 폴짝 뛴다 */
  function reveal() {
    if (S.revealed) return;
    S.revealed = true; S.popV = 9;
    model.material = real;
    for (let i = 0; i < slots.length; i++) fillTag(i);
  }
  /** 다음 문제로: 줄어들며 사라진다 */
  function leave() { if (S.leaving < 0) S.leaving = 0; }

  function update(dt, camera) {
    S.t += dt;
    S.growV += (-(S.grow - 1) * 120 - S.growV * 14) * dt; S.grow += S.growV * dt;          // 나타나기
    S.popV += (-(S.pop - 1) * 150 - S.popV * 9) * dt; S.pop += S.popV * dt;                // 되찾았을 때 폴짝
    let k = Math.max(0.001, S.grow) * S.pop;
    if (S.leaving >= 0) { S.leaving += dt; k *= Math.max(0, 1 - S.leaving / 0.25); }
    spin.scale.setScalar(Math.max(0.001, k));
    spin.rotation.y += dt * (S.revealed ? 1.1 : 0.45);
    spin.position.y = (S.revealed ? Math.abs(Math.sin(S.t * 3.2)) * 0.06 : Math.sin(S.t * 1.3) * 0.015 + 0.02);
    shadow.material.opacity = 0.5 * Math.min(1, k);
    tag.visible = k > 0.3 && S.leaving < 0;
    if (camera) tag.quaternion.copy(camera.quaternion);
    for (const s of slots) {
      s.popV += (-(s.pop - 1) * 200 - s.popV * 14) * dt; s.pop += s.popV * dt;
      s.g.scale.setScalar(Math.max(0.01, s.pop));
      if (!s.filled) s.puckMat.opacity = 0.5 + 0.12 * Math.sin(S.t * 3 + s.g.position.x * 9);
    }
  }

  function dispose() {
    geo.dispose(); real.dispose(); ghost.dispose(); shadow.geometry.dispose(); shadow.material.dispose();
    for (const s of slots) { s.puck.geometry.dispose(); s.glyph.geometry.dispose(); s.puckMat.dispose(); s.glyphMat.dispose(); }
    if (object.parent) object.parent.remove(object);
  }

  return {
    object, word, radius: size * 0.5, height, fillTag, reveal, leave, update, dispose,
    get revealed() { return S.revealed; },
    get gone() { return S.leaving > 0.3; },
  };
}
