// 뿅! 한글빌라 — 포무의 뱃속 글자 틀.  [belly]
// 삼킨 글자가 포무의 투명한 몸 안에 떠서 보인다. 한글의 조합을 눈으로 보여 주는 이 게임의 핵심 장면이다.
//
//   createBelly({ anchor, getRadius }) ->
//     { openSingle(ch), openFrame(syllable), openWord(text), fill(key) -> bool, complete(), clear(), update(dt, camera),
//       filled, total, mode }
//
//   openSingle('ㅏ')    글자 하나가 들어갈 자리. fill(0)
//   openFrame('가')     글자 틀: 자음과 모음의 자리가 흐린 칸으로 보인다. fill('cho' | 'jung' | 'jong') 하면 그 자리에 자모가 붙는다.
//                       자모는 완성된 글자 안에서의 제 모양과 제자리 그대로 놓이므로, 다 차면 저절로 그 글자가 된다.
//   openWord('나무')    낱말: 음절 칸이 나란히. fill(0), fill(1) …
//   complete()          다 찼을 때: 하나로 합쳐지며(주황색) 번쩍 커졌다가 사라진다.
//
// 그리는 순서: 포무의 몸은 10(뒤쪽 색), 11(앞쪽 색), 12(겉면과 얼굴) 순서로 그려진다. 뱃속 글자는 11.5 에 그려서
// 몸 색에 물들지 않고(글자색이 그대로 보인다) 반짝이는 겉면 아래에 놓인다.
import * as THREE from '../../lib/three/build/three.module.js';
import { strokesGeometry } from '../letters/letterMesh.js';
import { glyphParts, frameBoxes } from '../hangul/strokes.js';
import { isSyllable, isVowel } from '../hangul/hangul.js';

const ORDER = 11.5;
// 포무의 몸이 분홍이라 뱃속에서는 밝은 색을 쓴다 (진한 분홍 모음은 몸 색에 묻힌다). 자음 = 밝은 하늘, 모음 = 흰 분홍, 받침 = 밝은 연두.
const COLORS = { cho: 0x9fd2ff, jung: 0xffe6ef, jong: 0xbdf3c9, cons: 0x9fd2ff, vowel: 0xffe6ef, syl: 0xffe45c, done: 0xffe45c };
const SIDE = 1.08;           // 글자 틀 한 변 = 포무 반지름의 몇 배 (몸 안에 들어가는 크기)

function slotGeometry(w, h, r) {
  const s = new THREE.Shape(), x = -w / 2, y = -h / 2;
  r = Math.min(r, w / 2, h / 2);
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  return new THREE.ShapeGeometry(s, 4);
}

export function createBelly({ anchor, getRadius = () => 0.26 } = {}) {
  const root = new THREE.Group();            // 화면과 나란히 선다
  anchor.add(root);
  let items = [];                            // { key, mesh, slot, shown, pop, popV }
  let mode = null, doneT = -1, pulse = 0;
  const q = new THREE.Quaternion();

  const glyphMat = (color) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.96, depthWrite: false });
  const slotMat = () => new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.2, depthWrite: false });

  function addItem(key, strokes, box, color, size, weight) {
    // box = 이 조각이 차지하는 칸 [x0, y0, x1, y1] (단위 상자). 획은 이미 그 칸 안의 좌표다.
    const mesh = new THREE.Mesh(strokesGeometry(strokes, { size, weight, radial: 8 }), glyphMat(color));
    mesh.renderOrder = ORDER; mesh.visible = false;
    const w = (box[2] - box[0]) * size, h = (box[3] - box[1]) * size;
    const slot = new THREE.Mesh(slotGeometry(w * 0.94, h * 0.94, size * 0.07), slotMat());
    slot.position.set(((box[0] + box[2]) / 2 - 0.5) * size, ((box[1] + box[3]) / 2 - 0.5) * size, -0.002);
    slot.renderOrder = ORDER - 0.05;
    root.add(slot, mesh);
    items.push({ key, mesh, slot, shown: false, pop: 0, popV: 0, cx: slot.position.x, cy: slot.position.y });
  }

  function clear() {
    for (const it of items) { root.remove(it.mesh, it.slot); it.mesh.geometry.dispose(); it.mesh.material.dispose(); it.slot.geometry.dispose(); it.slot.material.dispose(); }
    items = []; mode = null; doneT = -1; pulse = 0;
    root.scale.setScalar(1);
  }

  /** 글자 하나 (찾기) */
  function openSingle(ch) {
    clear(); mode = 'single';
    const parts = glyphParts(ch);
    const kind = isSyllable(ch) ? 'syl' : isVowel(ch) ? 'vowel' : 'cons';
    addItem(0, parts.flatMap((p) => p.strokes), [0.04, 0.04, 0.96, 0.96], COLORS[kind], SIDE * 0.92, 0.085);
    items[0].slot.visible = false;
  }

  /** 글자 틀 (합체): 자음과 모음이 제자리에 */
  function openFrame(syllable) {
    clear(); mode = 'frame';
    const parts = glyphParts(syllable), boxes = frameBoxes(syllable);
    for (const p of parts) addItem(p.part, p.strokes, boxes[p.part], COLORS[p.part], SIDE, 0.075);
  }

  /** 낱말 (이름): 음절 칸이 나란히 */
  function openWord(text) {
    clear(); mode = 'word';
    const chars = [...text], n = chars.length;
    const cell = Math.min(SIDE * 0.62, (SIDE * 1.5) / n);       // 한 음절의 크기 (세 음절이면 작아진다)
    chars.forEach((ch, i) => {
      const parts = glyphParts(ch);
      const mesh = new THREE.Mesh(strokesGeometry(parts.flatMap((p) => p.strokes), { size: cell * 0.9, weight: 0.085, radial: 8 }), glyphMat(COLORS.syl));
      mesh.renderOrder = ORDER; mesh.visible = false;
      const slot = new THREE.Mesh(slotGeometry(cell * 0.92, cell * 0.92, cell * 0.16), slotMat());
      const x = (i - (n - 1) / 2) * cell;
      mesh.position.x = x; slot.position.set(x, 0, -0.002); slot.renderOrder = ORDER - 0.05;
      root.add(slot, mesh);
      items.push({ key: i, mesh, slot, shown: false, pop: 0, popV: 0, cx: x, cy: 0, ox: x });
    });
  }

  /** 삼킨 조각이 제자리에 붙는다. 그런 자리가 없거나 이미 찼으면 false. */
  function fill(key) {
    const it = items.find((x) => x.key === key && !x.shown);
    if (!it) return false;
    it.shown = true; it.mesh.visible = true; it.pop = 0.2; it.popV = 9;
    it.slot.material.opacity = 0.1;
    return true;
  }

  /** 다 찼다: 하나로 합쳐진다 */
  function complete() {
    doneT = 0;
    for (const it of items) { it.mesh.material.color.setHex(COLORS.done); it.slot.visible = false; it.popV += 6; }
  }

  function update(dt, camera) {
    const R = getRadius();
    // 화면과 나란히: 포무의 몸(anchor 의 부모)이 어느 쪽을 보든 글자는 기울지 않는다
    if (camera) {
      anchor.getWorldQuaternion(q).invert();
      root.quaternion.copy(q).multiply(camera.quaternion);
    }
    let s = R;
    if (doneT >= 0) {
      doneT += dt;
      // 번쩍 커졌다가(0.35초) 잠깐 머물고(1.1초) 줄어들며 사라진다
      const grow = doneT < 0.35 ? 1 + 0.35 * Math.sin((doneT / 0.35) * Math.PI) : 1;
      const out = doneT > 1.45 ? Math.max(0, 1 - (doneT - 1.45) / 0.3) : 1;
      s = R * grow * out;
      if (out <= 0) { clear(); return; }
    }
    pulse += dt;
    root.scale.setScalar(Math.max(1e-4, s));
    root.position.set(0, -0.06 * R, 0);
    for (const it of items) {
      if (!it.shown) { it.slot.material.opacity = 0.16 + 0.07 * Math.sin(pulse * 3.2); continue; }
      it.popV += (-(it.pop - 1) * 220 - it.popV * 16) * dt; it.pop += it.popV * dt;
      const k = Math.max(0.01, it.pop);
      if (mode === 'word') it.mesh.scale.setScalar(k);
      else {
        // 제 칸의 가운데를 중심으로 커진다 (획의 좌표가 글자 전체 기준이라 그냥 키우면 자리가 밀린다)
        it.mesh.scale.setScalar(k);
        it.mesh.position.set(it.cx * (1 - k), it.cy * (1 - k), 0);
      }
    }
  }

  return {
    object: root, openSingle, openFrame, openWord, fill, complete, clear, update,
    get mode() { return mode; },
    get total() { return items.length; },
    get filled() { return items.filter((x) => x.shown).length; },
    get busy() { return doneT >= 0; },
  };
}
