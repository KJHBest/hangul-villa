// 뿅! 한글빌라 — 낱말의 물건 모델.  [words]
// 기존 게임의 물건처럼 절차 생성이다 (items/geo.js 의 Parts 와 기본 도형). 장난감처럼 단순하고 둥글게, 멀리서도 무엇인지 알아보게.
//   buildModel(name) -> BufferGeometry (바닥이 y = 0, 색은 꼭짓점 색)   |   MODEL_SIZE[name] = 크기 (m, 가장 긴 쪽)
import * as THREE from '../../lib/three/build/three.module.js';
import { Parts, sph, cyl, cone, capsule, torus, tube, lathe, rbox, deform, flatBottom } from '../items/geo.js';

const H = Math.PI / 2;

const BUILD = {
  /** 나무: 갈색 줄기 + 둥근 초록 잎 세 덩이 */
  tree() {
    const P = new Parts();
    P.add(cyl(0.05, 0.075, 0.34, 10), { pos: [0, 0.17, 0], color: 0x8a5a3a, rough: 0.9 });
    P.add(sph(0.21, 14, 10), { pos: [0, 0.50, 0], color: 0x4caf50, rough: 0.8 });
    P.add(sph(0.15, 12, 9), { pos: [-0.15, 0.40, 0.03], color: 0x43a047, rough: 0.8 });
    P.add(sph(0.15, 12, 9), { pos: [0.16, 0.42, -0.02], color: 0x66bb6a, rough: 0.8 });
    P.add(sph(0.11, 10, 8), { pos: [0.02, 0.66, 0.02], color: 0x66bb6a, rough: 0.8 });
    return P;
  },
  /** 오리: 노란 몸과 머리, 주황 부리, 까만 눈 */
  duck() {
    const P = new Parts();
    const body = sph(0.17, 14, 10); deform(body, (v) => { v.x *= 1.25; v.y *= 0.8; if (v.x < -0.1) v.y += (-v.x - 0.1) * 0.9; }); flatBottom(body, -0.1);
    P.add(body, { pos: [0, 0.1, 0], color: 0xffd12a, rough: 0.35 });
    P.add(sph(0.11, 12, 9), { pos: [0.12, 0.29, 0], color: 0xffd12a, rough: 0.35 });
    const beak = sph(0.055, 9, 6); deform(beak, (v) => { v.x *= 1.5; v.y *= 0.5; });
    P.add(beak, { pos: [0.23, 0.27, 0], color: 0xff7a1a, rough: 0.4 });
    for (const s of [-1, 1]) {
      P.add(sph(0.018, 7, 5), { pos: [0.19, 0.32, 0.06 * s], color: 0x1a1a1a, rough: 0.2 });
      const wing = sph(0.09, 9, 6); deform(wing, (v) => { v.z *= 0.35; v.y *= 0.7; });
      P.add(wing, { pos: [-0.02, 0.13, 0.15 * s], color: 0xf5c21b, rough: 0.4 });
    }
    return P;
  },
  /** 무: 위는 연두, 아래는 흰 통통한 뿌리 + 잎 */
  radish() {
    const P = new Parts();
    const root = lathe([[0, 0], [0.05, 0.03], [0.11, 0.14], [0.125, 0.30], [0.11, 0.42], [0.06, 0.48], [0, 0.49]], 16);
    P.add(root, { colorFn: (p) => (p.y > 0.36 ? 0xbfe08a : 0xfbfaf2), rough: 0.5 });
    for (const [a, len] of [[0, 0.28], [2.1, 0.24], [4.2, 0.25], [1.0, 0.2]]) {
      const leaf = sph(0.06, 8, 6); deform(leaf, (v) => { v.y *= len / 0.12; v.z *= 0.35; });
      P.add(leaf, { pos: [Math.cos(a) * 0.05, 0.48 + len * 0.45, Math.sin(a) * 0.05], rot: [Math.sin(a) * 0.35, a, -Math.cos(a) * 0.35], color: 0x3f9b3a, rough: 0.7 });
    }
    return P;
  },
  /** 오이: 길쭉한 초록 + 오돌토돌한 점 */
  cucumber() {
    const P = new Parts();
    const g = capsule(0.07, 0.42, 5, 12); deform(g, (v) => { v.x += 0.06 * (v.y / 0.28) * (v.y / 0.28); });      // 살짝 굽은
    P.add(g, { rot: [0, 0, H], pos: [0, 0.07, 0], colorFn: (p) => (Math.abs(p.y) > 0.2 ? 0x6fae4a : 0x3f8f3a), rough: 0.5 });
    for (let i = 0; i < 9; i++) P.add(sph(0.012, 5, 4), { pos: [-0.2 + i * 0.05, 0.135 - 0.012 * Math.abs(i - 4), (i % 2 ? 0.02 : -0.02)], color: 0x2f7a2c, rough: 0.6 });
    return P;
  },
  /** 고구마: 양끝이 뾰족한 자줏빛 덩이 */
  sweetPotato() {
    const P = new Parts();
    const g = sph(0.14, 14, 10); deform(g, (v) => { const k = 1 - Math.pow(Math.abs(v.x) / 0.14, 2) * 0.25; v.x *= 1.75; v.y *= 0.72 * k; v.z *= 0.78 * k; v.y += 0.02 * Math.sin(v.x * 14); });
    P.add(g, { pos: [0, 0.1, 0], color: 0x9b3b6a, rough: 0.75 });
    P.add(cone(0.02, 0.07, 6), { pos: [0.255, 0.1, 0], rot: [0, 0, -H], color: 0x7a2c52, rough: 0.8 });
    return P;
  },
  /** 거미: 둥근 까만 몸, 작은 머리, 다리 여덟, 큰 눈 */
  spider() {
    const P = new Parts();
    P.add(sph(0.13, 12, 9), { pos: [-0.05, 0.19, 0], color: 0x3a3a4a, rough: 0.5 });
    P.add(sph(0.085, 10, 8), { pos: [0.11, 0.17, 0], color: 0x3a3a4a, rough: 0.5 });
    for (const s of [-1, 1]) {
      P.add(sph(0.032, 8, 6), { pos: [0.17, 0.2, 0.04 * s], color: 0xffffff, rough: 0.2 });
      P.add(sph(0.016, 6, 5), { pos: [0.195, 0.2, 0.045 * s], color: 0x111111, rough: 0.2 });
      for (let i = 0; i < 4; i++) {
        const a = (-0.9 + i * 0.6), ox = Math.sin(a) * 0.26, oz = Math.cos(a) * 0.26 * s;
        P.add(tube([[0.02, 0.19, 0.06 * s], [0.02 + ox * 0.55, 0.3, oz * 0.6], [0.02 + ox, 0.01, oz]], 0.014, 8, 6), { color: 0x2a2a36, rough: 0.6 });
      }
    }
    return P;
  },
  /** 고기: 만화에 나오는 뼈 달린 고기 */
  meat() {
    const P = new Parts();
    const g = sph(0.15, 14, 10); deform(g, (v) => { v.x *= 1.35; v.y *= 0.85; v.z *= 0.9; });
    P.add(g, { pos: [0, 0.14, 0], colorFn: (p) => (p.y > 0.06 ? 0xc0603a : 0xa8482c), rough: 0.55 });
    P.add(cyl(0.028, 0.028, 0.52, 8), { rot: [0, 0, H], pos: [0, 0.14, 0], color: 0xf6efe0, rough: 0.5 });
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) P.add(sph(0.042, 8, 6), { pos: [0.27 * sx, 0.14 + 0.03 * sy, 0], color: 0xf6efe0, rough: 0.5 });
    return P;
  },
  /** 구두: 반짝이는 갈색 신 한 짝 + 굽 */
  shoe() {
    const P = new Parts();
    const sole = rbox(0.42, 0.035, 0.15, 0.015); P.add(sole, { pos: [0, 0.05, 0], color: 0x2a1c14, rough: 0.6 });
    P.add(rbox(0.1, 0.05, 0.13, 0.012), { pos: [-0.15, 0.025, 0], color: 0x2a1c14, rough: 0.6 });
    const toe = sph(0.085, 12, 9); deform(toe, (v) => { v.x *= 1.5; v.y *= 0.7; v.z *= 0.86; }); flatBottom(toe, -0.02);
    P.add(toe, { pos: [0.09, 0.085, 0], color: 0x7a4a2a, rough: 0.22 });
    const back = cyl(0.074, 0.07, 0.14, 12); deform(back, (v) => { v.x *= 1.25; });
    P.add(back, { pos: [-0.1, 0.135, 0], color: 0x7a4a2a, rough: 0.22 });
    P.add(torus(0.062, 0.014, 6, 14), { pos: [-0.1, 0.205, 0], rot: [H, 0, 0], scale: [1.25, 1, 1], color: 0x5a341c, rough: 0.3 });
    return P;
  },
};

/** 화면에 놓이는 크기 (m, 가장 긴 쪽). 실제 크기가 아니라 알아보기 좋은 크기다. */
export const MODEL_SIZE = { tree: 0.85, duck: 0.6, radish: 0.75, cucumber: 0.62, sweetPotato: 0.6, spider: 0.62, meat: 0.62, shoe: 0.6 };

export function buildModel(name) {
  const f = BUILD[name];
  if (!f) throw new Error(`모델이 없어요: ${name}`);
  const g = f().build(MODEL_SIZE[name] || 0.6);
  g.deleteAttribute('aSurf');
  return g;
}
export const MODEL_NAMES = Object.keys(BUILD);
