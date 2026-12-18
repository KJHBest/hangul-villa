// 뿅! 한글빌라 — 낱말의 물건 모델.  [words]
// 모두 절차 생성이다 (items/geo.js 의 Parts 와 기본 도형). 장난감처럼 단순하고 둥글게, 멀리서도 무엇인지 알아보게.
// 앞이 +x, 위가 +y. 단위는 아무거나: Parts.build(size) 가 가장 긴 쪽(경계 구의 지름)을 size 로 맞추고 바닥을 y = 0 에 놓는다.
//
//   buildModel(name) -> BufferGeometry (바닥이 y = 0, 색은 꼭짓점 색)    MODEL_SIZE[name]    MODEL_NAMES
//
// 모델은 세 가지에서 온다:
//   1) 기존 게임의 물건 70종 (items/catalog.js): CATALOG_MODELS — 색을 정해 굽고, 납작한 것은 세워서 보여 준다
//   2) 동물·과일·채소 틀 (models-living.js)
//   3) 여기서 하나씩 만든 것 (BUILD)
import * as THREE from '../../lib/three/build/three.module.js';
import { Parts, sph, cyl, cone, capsule, torus, tube, lathe, rbox, box, extrude, deform, flatBottom, fbm, makeRng, hashStr } from '../items/geo.js';
import { CATALOG_BY_KEY, buildGeometry, setFullDetail } from '../items/catalog.js';
import { LIVING, ell } from './models-living.js';

const H = Math.PI / 2, TAU = Math.PI * 2;
const BLACK = 0x2b2626, WHITE = 0xffffff, WOOD = 0xb8844e, GOLD = 0xf2c23a, METAL = 0xc8ccd4;

/** 평면 모양을 두께 d 로 (앞이 +x 를 보게 세운다: 모양의 x -> 세계 z, y -> y) */
function plate(pts, d, bevel = 0) { const g = extrude(pts, d, bevel, 8); g.rotateY(H); return g; }
/** 원 둘레의 점들 */
const circle = (r, n = 32, cx = 0, cy = 0) => Array.from({ length: n }, (_, i) => [cx + Math.cos((i / n) * TAU) * r, cy + Math.sin((i / n) * TAU) * r]);
/** 바퀴 (z 축으로 선 원판 + 타이어) */
function wheel(P, x, y, z, r, tire = BLACK, hub = METAL) {
  P.add(torus(r * 0.78, r * 0.22, 10, 22), { pos: [x, y, z], color: tire, rough: 0.8 });
  P.add(cyl(r * 0.6, r * 0.6, r * 0.25, 16), { pos: [x, y, z], rot: [H, 0, 0], color: hub, rough: 0.4 });
}

const BUILD = {
  // ---------------------------------------------------------------- 처음부터 있던 8개
  tree() {
    const P = new Parts();
    P.add(cyl(0.05, 0.075, 0.34, 10), { pos: [0, 0.17, 0], color: 0x8a5a3a, rough: 0.9 });
    P.add(sph(0.21, 14, 10), { pos: [0, 0.50, 0], color: 0x4caf50, rough: 0.8 });
    P.add(sph(0.15, 12, 9), { pos: [-0.15, 0.40, 0.03], color: 0x43a047, rough: 0.8 });
    P.add(sph(0.15, 12, 9), { pos: [0.16, 0.42, -0.02], color: 0x66bb6a, rough: 0.8 });
    P.add(sph(0.11, 10, 8), { pos: [0.02, 0.66, 0.02], color: 0x66bb6a, rough: 0.8 });
    return P;
  },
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
  cucumber() {
    const P = new Parts();
    const g = capsule(0.07, 0.42, 5, 12); deform(g, (v) => { v.x += 0.06 * (v.y / 0.28) * (v.y / 0.28); });
    P.add(g, { rot: [0, 0, H], pos: [0, 0.07, 0], colorFn: (p) => (Math.abs(p.y) > 0.2 ? 0x6fae4a : 0x3f8f3a), rough: 0.5 });
    for (let i = 0; i < 9; i++) P.add(sph(0.012, 5, 4), { pos: [-0.2 + i * 0.05, 0.135 - 0.012 * Math.abs(i - 4), (i % 2 ? 0.02 : -0.02)], color: 0x2f7a2c, rough: 0.6 });
    return P;
  },
  sweetPotato() {
    const P = new Parts();
    const g = sph(0.14, 14, 10); deform(g, (v) => { const k = 1 - Math.pow(Math.abs(v.x) / 0.14, 2) * 0.25; v.x *= 1.75; v.y *= 0.72 * k; v.z *= 0.78 * k; v.y += 0.02 * Math.sin(v.x * 14); });
    P.add(g, { pos: [0, 0.1, 0], color: 0x9b3b6a, rough: 0.75 });
    P.add(cone(0.02, 0.07, 6), { pos: [0.255, 0.1, 0], rot: [0, 0, -H], color: 0x7a2c52, rough: 0.8 });
    return P;
  },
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
  meat() {
    const P = new Parts();
    const g = sph(0.15, 14, 10); deform(g, (v) => { v.x *= 1.35; v.y *= 0.85; v.z *= 0.9; });
    P.add(g, { pos: [0, 0.14, 0], colorFn: (p) => (p.y > 0.06 ? 0xc0603a : 0xa8482c), rough: 0.55 });
    P.add(cyl(0.028, 0.028, 0.52, 8), { rot: [0, 0, H], pos: [0, 0.14, 0], color: 0xf6efe0, rough: 0.5 });
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) P.add(sph(0.042, 8, 6), { pos: [0.27 * sx, 0.14 + 0.03 * sy, 0], color: 0xf6efe0, rough: 0.5 });
    return P;
  },
  shoe() {
    const P = new Parts();
    P.add(rbox(0.42, 0.035, 0.15, 0.015), { pos: [0, 0.05, 0], color: 0x2a1c14, rough: 0.6 });
    P.add(rbox(0.1, 0.05, 0.13, 0.012), { pos: [-0.15, 0.025, 0], color: 0x2a1c14, rough: 0.6 });
    const toe = sph(0.085, 12, 9); deform(toe, (v) => { v.x *= 1.5; v.y *= 0.7; v.z *= 0.86; }); flatBottom(toe, -0.02);
    P.add(toe, { pos: [0.09, 0.085, 0], color: 0x7a4a2a, rough: 0.22 });
    const back = cyl(0.074, 0.07, 0.14, 12); deform(back, (v) => { v.x *= 1.25; });
    P.add(back, { pos: [-0.1, 0.135, 0], color: 0x7a4a2a, rough: 0.22 });
    P.add(torus(0.062, 0.014, 6, 14), { pos: [-0.1, 0.205, 0], rot: [H, 0, 0], scale: [1.25, 1, 1], color: 0x5a341c, rough: 0.3 });
    return P;
  },

  // ---------------------------------------------------------------- 먹을 것
  pizza() {
    const P = new Parts();
    P.add(extrude([[0, 0], [0.95, -0.38], [0.95, 0.38]], 0.08, 0.02), { pos: [-0.45, 0.06, 0], rot: [H, 0, 0], color: 0xffc53a, rough: 0.6 });
    P.add(cyl(0.07, 0.07, 0.8, 12), { pos: [0.52, 0.08, 0], rot: [H, 0, 0], color: 0xd8903a, rough: 0.7 });
    for (const [x, z] of [[0.2, 0], [0.32, 0.18], [0.36, -0.17], [0.02, 0.05]]) P.add(cyl(0.07, 0.07, 0.02, 14), { pos: [x, 0.115, z], color: 0xc8302a, rough: 0.5 });
    for (const [x, z] of [[0.12, -0.08], [0.25, 0.06], [-0.1, 0]]) P.add(ell(0.03, 0.012, 0.03), { pos: [x, 0.112, z], color: 0x3f8a3a });
    return P;
  },
  cheese() {
    const P = new Parts();
    const holes = [[0.15, 0.15, 0.18], [-0.12, 0.25, -0.1], [0.3, 0.3, -0.05], [0.0, 0.12, 0.08], [-0.25, 0.1, 0.15]];
    P.add(extrude([[-0.5, 0], [0.5, 0], [-0.5, 0.55]], 0.6, 0.03), { pos: [0, 0, 0], color: 0xffd43a, rough: 0.5,
      colorFn: (v) => (holes.some(([x, y, z]) => Math.hypot(v.x - x, v.y - y) < 0.07 || Math.hypot(v.x - x, v.z - z) < 0.06) ? 0xe8a81a : null) });
    return P;
  },
  tofu() {
    const P = new Parts();
    P.add(rbox(0.7, 0.42, 0.55, 0.07, 3), { pos: [0, 0.21, 0], color: 0xfbf6e6, rough: 0.7 });
    return P;
  },
  rice() {
    const P = new Parts();
    P.add(lathe([[0, 0], [0.18, 0], [0.2, 0.04], [0.36, 0.22], [0.4, 0.36], [0.37, 0.37], [0.33, 0.26], [0.18, 0.1], [0, 0.08]], 28), { color: WHITE, rough: 0.2,
      colorFn: (v) => (v.y > 0.2 && v.y < 0.27 && Math.hypot(v.x, v.z) > 0.3 ? 0x4a7ad8 : null) });
    const r = sph(0.36, 22, 12); deform(r, (v) => { v.y = Math.max(v.y, 0) * 0.6; });
    P.add(r, { pos: [0, 0.32, 0], color: 0xfffdf6, rough: 0.9, colorFn: (v) => (Math.sin(v.x * 90) * Math.sin(v.z * 90) > 0.7 ? 0xece6d8 : null) });
    return P;
  },
  dumpling() {
    const P = new Parts();
    const g = sph(0.5, 24, 14); deform(g, (v) => { v.z *= 0.55; if (v.y < 0) v.y *= 0.3; else { v.y *= 0.9; v.x *= 1 - v.y * 0.25; } v.y += 0.04 * Math.cos(v.x * 30) * Math.max(0, v.y / 0.45) ** 4; });
    P.add(g, { pos: [0, 0.15, 0], rot: [0, H, 0], color: 0xfaf2de, rough: 0.6 });
    return P;
  },
  egg() {
    const P = new Parts();
    const g = sph(0.3, 22, 16); deform(g, (v) => { v.y *= 1.3; if (v.y > 0) { const k = 1 - v.y * 0.35; v.x *= k; v.z *= k; } });
    P.add(g, { pos: [0, 0.39, 0], color: 0xf6e6cc, rough: 0.4 });
    return P;
  },
  donut() {
    const P = new Parts();
    P.add(torus(0.3, 0.16, 14, 28), { pos: [0, 0.16, 0], rot: [H, 0, 0], color: 0xd8a05a, rough: 0.6 });
    const ic = torus(0.3, 0.165, 14, 28); deform(ic, (v) => { if (v.z < 0) v.z *= 0.1; else v.z += 0.012; });
    P.add(ic, { pos: [0, 0.16, 0], rot: [-H, 0, 0], color: 0xff8ab4, rough: 0.3 });
    const rnd = makeRng(7);
    for (let i = 0; i < 22; i++) { const a = rnd() * TAU, rr = 0.2 + rnd() * 0.2; P.add(capsule(0.012, 0.04, 2, 5), { pos: [Math.cos(a) * rr, 0.32, Math.sin(a) * rr], rot: [H, a, 0], color: [0xffffff, 0x5ac8ff, 0xffe14a, 0x8be36b][i % 4] }); }
    return P;
  },
  bread() {
    const P = new Parts();
    const g = rbox(0.8, 0.36, 0.42, 0.12, 3); deform(g, (v) => { if (v.y > 0) v.y += 0.12 * (1 - (v.x / 0.4) ** 2) * (1 - (v.z / 0.21) ** 2); });
    P.add(g, { pos: [0, 0.18, 0], color: 0xd8903a, rough: 0.7, colorFn: (v) => (v.y < -0.08 ? 0xf2d0a0 : Math.abs(Math.sin(v.x * 16)) < 0.12 && v.y > 0.15 ? 0xf2d0a0 : null) });
    return P;
  },
  cake() {
    const P = new Parts();
    P.add(cyl(0.42, 0.42, 0.3, 32), { pos: [0, 0.15, 0], color: 0xffe9f0, rough: 0.5, colorFn: (v) => (v.y > 0.05 && v.y < 0.09 ? 0xff8ab4 : null) });
    P.add(cyl(0.3, 0.3, 0.24, 28), { pos: [0, 0.42, 0], color: 0xfff6ea, rough: 0.5 });
    for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; P.add(sph(0.055, 8, 6), { pos: [Math.cos(a) * 0.4, 0.3, Math.sin(a) * 0.4], color: WHITE, rough: 0.6 }); }
    for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU + 0.3; P.add(ell(0.05, 0.06, 0.05), { pos: [Math.cos(a) * 0.2, 0.58, Math.sin(a) * 0.2], color: 0xe8202c, rough: 0.35 }); }
    P.add(cyl(0.025, 0.025, 0.2, 8), { pos: [0, 0.64, 0], color: 0x5ac8ff, colorFn: (v) => (Math.sin(v.y * 60) > 0 ? 0xffffff : null) });
    P.add(ell(0.035, 0.06, 0.035), { pos: [0, 0.79, 0], color: 0xffb02a, rough: 0.2 });
    return P;
  },

  // ---------------------------------------------------------------- 하늘·자연
  moon() {
    const P = new Parts(), R = 0.5, r = 0.42, ox = 0.22, oy = 0.08;
    const outer = [], inner = [];
    for (let i = 0; i < 96; i++) { const t = (i / 96) * TAU, x = Math.cos(t) * R, y = Math.sin(t) * R; if (Math.hypot(x - ox, y - oy) > r) outer.push([t, x, y]); }
    for (let i = 0; i < 96; i++) { const t = (i / 96) * TAU, x = ox + Math.cos(t) * r, y = oy + Math.sin(t) * r; if (Math.hypot(x, y) < R) inner.push([t, x, y]); }
    outer.sort((p, q) => p[0] - q[0]); inner.sort((p, q) => q[0] - p[0]);
    const pts = [...outer, ...inner].map(([, x, y]) => [x, y]);
    P.add(plate(pts, 0.14, 0.03), { pos: [0, 0.5, 0], color: 0xffe066, rough: 0.4 });
    return P;
  },
  star() {
    const P = new Parts();
    const pts = Array.from({ length: 10 }, (_, i) => { const r = i % 2 ? 0.21 : 0.5, a = H + (i / 10) * TAU; return [Math.cos(a) * r, Math.sin(a) * r]; });
    P.add(plate(pts, 0.14, 0.04), { pos: [0, 0.48, 0], color: 0xffd23a, rough: 0.35 });
    return P;
  },
  sun() {
    const P = new Parts();
    P.add(sph(0.34, 22, 16), { pos: [0, 0.6, 0], color: 0xffc81e, rough: 0.4 });
    for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; P.add(cone(0.07, 0.2, 8), { pos: [0, 0.6 + Math.sin(a) * 0.47, Math.cos(a) * 0.47], rot: [-(a - H) + 0, 0, 0], color: 0xff9a1a, rough: 0.4 }); }
    for (const s of [-1, 1]) P.add(sph(0.04, 8, 6), { pos: [0.32, 0.66, s * 0.1], color: BLACK });
    P.add(torus(0.1, 0.018, 6, 14, Math.PI), { pos: [0.33, 0.56, 0], rot: [H, 0, Math.PI], color: 0xc8501a });
    return P;
  },
  cloud() {
    const P = new Parts();
    for (const [x, y, z, r] of [[0, 0.32, 0, 0.3], [0.3, 0.24, 0.05, 0.22], [-0.3, 0.24, -0.02, 0.24], [0.12, 0.48, -0.05, 0.22], [-0.14, 0.42, 0.08, 0.2], [0.05, 0.2, 0.2, 0.2], [0, 0.2, -0.2, 0.2]]) P.add(sph(r, 16, 12), { pos: [x, y, z], color: 0xf8fbff, rough: 0.9 });
    return P;
  },
  rain() {
    const P = BUILD.cloud();
    for (const [x, z] of [[0.2, 0.1], [-0.1, -0.1], [0.05, 0.2], [-0.25, 0.1], [0.28, -0.15]]) {
      const d = sph(0.06, 10, 8); deform(d, (v) => { if (v.y > 0) { v.x *= 1 - v.y / 0.08; v.z *= 1 - v.y / 0.08; v.y *= 2; } });
      P.add(d, { pos: [x, -0.18 - Math.abs(x) * 0.4, z], color: 0x5ab4ff, rough: 0.1 });
    }
    return P;
  },
  mountain() {
    const P = new Parts();
    for (const [x, z, r, h] of [[0.1, 0, 0.55, 0.85], [-0.35, 0.15, 0.4, 0.55]]) {
      const g = cone(r, h, 22, 6); deform(g, (v) => { v.x += 0.03 * Math.sin(v.y * 9 + v.z * 7); });
      P.add(g, { pos: [x, h / 2, z], color: 0x5fae4a, rough: 0.8, colorFn: (v) => (v.y > h * 0.2 ? WHITE : v.y > -h * 0.05 ? 0x8a7a6a : null) });
    }
    return P;
  },
  rock() {
    const P = new Parts();
    const g = sph(0.4, 10, 8); deform(g, (v) => { v.x *= 1.3; v.y *= 0.75; v.x += 0.06 * Math.sin(v.y * 9); v.z *= 1 + 0.1 * Math.sin(v.x * 7); });
    flatBottom(g, -0.2);
    P.add(g, { pos: [0, 0.2, 0], color: 0x9a948c, rough: 0.9, flat: true });
    return P;
  },
  leaf() {
    const P = new Parts();
    const pts = []; for (let i = 0; i <= 24; i++) { const t = i / 24, a = t * Math.PI; pts.push([Math.cos(a) * 0.5, Math.sin(a) * 0.26 * (1 + 0.2 * Math.sin(t * Math.PI))]); }
    for (let i = 1; i < 24; i++) { const [x, y] = pts[24 - i]; pts.push([x, -y]); }
    const g = plate(pts, 0.03, 0.01); deform(g, (v) => { v.x += 0.06 * (v.z * v.z) * 4; });
    P.add(g, { pos: [0, 0.55, 0], rot: [H, 0, 0.9], color: 0x4cb83a, rough: 0.6, colorFn: (v) => (Math.abs(v.y) < 0.012 || (Math.abs(Math.abs(v.y) - Math.abs(v.z - 0.0) * 0.5) < 0.01) ? 0x2f8a2a : null) });
    P.add(cyl(0.02, 0.025, 0.3, 6), { pos: [0, 0.12, -0.32], rot: [0.9, 0, 0], color: 0x5a7a2a });
    return P;
  },
  flower(o = {}) {
    const P = new Parts(), n = o.n ?? 6, petal = o.petal ?? 0xff7ab0, R = o.r ?? 0.12, h = o.h ?? 0.8;
    P.add(tube([[0, 0, 0], [0.04, h * 0.5, 0], [0.02, h, 0]], 0.025, 10, 6), { color: 0x3f9b3a, rough: 0.6 });
    for (const s of [-1, 1]) P.add(ell(0.16 * (o.leafK ?? 1), 0.025, 0.07 * (o.leafK ?? 1)), { pos: [0.02, h * 0.35, s * 0.1], rot: [s * 0.6, 0, 0.4 * s], color: 0x4cb83a, rough: 0.6 });
    const cx = 0.06, cy = h + R * 0.5;
    P.add(ell(R * 0.4, R, R), { pos: [cx, cy, 0], color: o.center ?? 0xffd23a, rough: 0.6, colorFn: o.centerFn });
    for (let i = 0; i < n; i++) { const a = (i / n) * TAU; P.add(ell(0.03, R * (o.len ?? 1.1), R * 0.55), { pos: [cx - 0.02, cy + Math.sin(a) * R * 1.6, Math.cos(a) * R * 1.6], rot: [-(a - H), 0, 0], color: petal, rough: 0.5 }); }
    return P;
  },
  sunflower() {
    return BUILD.flower({ n: 16, petal: 0xffd21a, center: 0x6a3e1a, r: 0.2, h: 1.0, len: 1.0, leafK: 1.6, centerFn: (v) => (Math.sin(v.y * 70) * Math.sin(v.z * 70) > 0.3 ? 0x4a2a10 : null) });
  },
  rainbow() {
    const P = new Parts(), cols = [0xff4a4a, 0xff9a2a, 0xffe03a, 0x5ac84a, 0x3a9aff, 0x7a5ad8];
    cols.forEach((c, i) => P.add(torus(0.6 - i * 0.075, 0.04, 8, 32, Math.PI), { pos: [0, 0, 0], rot: [0, H, 0], color: c, rough: 0.5 }));
    for (const s of [-1, 1]) for (const [dx, dy, r] of [[0, 0.08, 0.14], [0.1, 0.04, 0.1], [-0.1, 0.04, 0.1], [0, 0.0, 0.11]]) P.add(sph(r, 12, 9), { pos: [dx * 0.6, dy, s * 0.42 + dx], color: WHITE, rough: 0.9 });
    return P;
  },
  globe() {
    const P = new Parts();
    P.add(sph(0.38, 28, 20), { pos: [0, 0.62, 0], color: 0x3a8ae8, rough: 0.35,
      colorFn: (v) => (Math.abs(v.y) > 0.33 ? WHITE : fbm(v.x * 4 + 3, v.y * 4, v.z * 4) > 0.55 ? 0x5cbf4a : null) });
    P.add(torus(0.44, 0.02, 6, 32, Math.PI * 1.1), { pos: [0, 0.62, 0], rot: [0, 0, H * 0.6], color: GOLD, rough: 0.3 });
    P.add(cyl(0.04, 0.05, 0.16, 8), { pos: [0, 0.1, 0], color: GOLD, rough: 0.3 });
    P.add(cyl(0.2, 0.24, 0.05, 20), { pos: [0, 0.025, 0], color: 0x7a4a2a, rough: 0.5 });
    return P;
  },

  // ---------------------------------------------------------------- 탈것
  train() {
    const P = new Parts();
    P.add(rbox(0.75, 0.16, 0.42, 0.04), { pos: [0, 0.2, 0], color: 0x3a3a46, rough: 0.6 });
    P.add(cyl(0.18, 0.18, 0.5, 20), { pos: [0.12, 0.45, 0], rot: [0, 0, H], color: 0xe0302a, rough: 0.35 });
    P.add(rbox(0.3, 0.42, 0.42, 0.04), { pos: [-0.24, 0.5, 0], color: 0x2a6ad8, rough: 0.35 });
    P.add(rbox(0.36, 0.05, 0.48, 0.02), { pos: [-0.24, 0.74, 0], color: 0xe0302a, rough: 0.35 });
    for (const s of [-1, 1]) P.add(rbox(0.16, 0.14, 0.02, 0.02), { pos: [-0.24, 0.56, s * 0.215], color: 0xbfe6ff, rough: 0.1 });
    P.add(cyl(0.06, 0.08, 0.2, 12), { pos: [0.26, 0.72, 0], color: BLACK, rough: 0.5 });
    P.add(cyl(0.09, 0.09, 0.04, 12), { pos: [0.26, 0.83, 0], color: BLACK, rough: 0.5 });
    P.add(cone(0.15, 0.16, 4), { pos: [0.42, 0.14, 0], rot: [0, Math.PI / 4, -H], color: GOLD, rough: 0.4 });
    for (const x of [-0.24, 0, 0.24]) for (const s of [-1, 1]) wheel(P, x, 0.12, s * 0.22, 0.12, BLACK, 0xffd23a);
    return P;
  },
  truck() {
    const P = new Parts();
    P.add(rbox(0.55, 0.36, 0.44, 0.04), { pos: [-0.15, 0.36, 0], color: 0xffb21a, rough: 0.5 });
    P.add(rbox(0.3, 0.36, 0.42, 0.05), { pos: [0.3, 0.34, 0], color: 0x2a7ad8, rough: 0.35 });
    P.add(rbox(0.04, 0.14, 0.34, 0.02), { pos: [0.45, 0.42, 0], color: 0xbfe6ff, rough: 0.1 });
    for (const s of [-1, 1]) P.add(rbox(0.12, 0.12, 0.02, 0.02), { pos: [0.32, 0.43, s * 0.21], color: 0xbfe6ff, rough: 0.1 });
    for (const x of [-0.3, -0.08, 0.3]) for (const s of [-1, 1]) wheel(P, x, 0.11, s * 0.22, 0.11);
    for (const s of [-1, 1]) P.add(sph(0.03, 8, 6), { pos: [0.46, 0.24, s * 0.14], color: 0xfff2a0, rough: 0.2 });
    return P;
  },
  boat() {
    const P = new Parts();
    const hull = sph(0.5, 24, 12); deform(hull, (v) => { v.y = Math.min(v.y, 0) * 0.5; v.z *= 0.45; if (v.x > 0.2) v.z *= 1 - (v.x - 0.2) * 1.2; });
    P.add(hull, { pos: [0, 0.25, 0], color: 0xe0302a, rough: 0.4, colorFn: (v) => (v.y > -0.04 ? WHITE : null) });
    P.add(cyl(0.02, 0.02, 0.7, 8), { pos: [-0.02, 0.6, 0], color: WOOD });
    P.add(plate([[0, 0], [0, 0.58], [0.38, 0.02]], 0.015), { pos: [0, 0.3, 0.0], rot: [0, -H, 0], color: WHITE, rough: 0.7 });
    P.add(plate([[0, 0], [0, 0.12], [0.18, 0.06]], 0.01), { pos: [-0.02, 0.9, 0], rot: [0, -H, 0], color: 0xffd23a });
    return P;
  },
  airplane() {
    const P = new Parts();
    P.add(capsule(0.13, 0.75, 6, 16), { pos: [0, 0.32, 0], rot: [0, 0, H], color: WHITE, rough: 0.3, colorFn: (v) => (Math.abs(v.x) < 0.04 && v.y > 0 && v.y < 0.3 ? 0x2a7ad8 : null) });
    P.add(ell(0.12, 0.02, 0.62), { pos: [0.02, 0.3, 0], color: 0x2a7ad8, rough: 0.4 });
    P.add(ell(0.07, 0.015, 0.22), { pos: [-0.42, 0.35, 0], color: 0x2a7ad8, rough: 0.4 });
    P.add(plate([[0, 0], [0.14, 0], [0.04, 0.22]], 0.02), { pos: [-0.4, 0.38, 0], rot: [0, -H, 0], color: 0xe0302a });
    for (let i = 0; i < 5; i++) for (const s of [-1, 1]) P.add(sph(0.028, 8, 6), { pos: [0.24 - i * 0.12, 0.38, s * 0.12], color: 0x7ac8ff, rough: 0.1 });
    P.add(cone(0.06, 0.06, 10), { pos: [0.55, 0.32, 0], rot: [0, 0, -H], color: 0xe0302a });
    for (const s of [-1, 1]) P.add(cyl(0.012, 0.012, 0.13, 6), { pos: [0.06, 0.18, s * 0.18], color: BLACK });
    for (const s of [-1, 1]) P.add(cyl(0.05, 0.05, 0.03, 10), { pos: [0.06, 0.1, s * 0.18], rot: [H, 0, 0], color: BLACK });
    return P;
  },
  rocket() {
    const P = new Parts();
    P.add(lathe([[0, 0], [0.18, 0.02], [0.2, 0.3], [0.17, 0.7], [0.1, 0.9], [0, 1.0]], 24), { pos: [0, 0.2, 0], color: WHITE, rough: 0.3, colorFn: (v) => (v.y > 0.75 ? 0xe0302a : null) });
    P.add(cyl(0.07, 0.07, 0.03, 16), { pos: [0.18, 0.78, 0], rot: [0, 0, H], color: 0x5ab4ff, rough: 0.1 });
    P.add(torus(0.075, 0.015, 6, 16), { pos: [0.19, 0.78, 0], rot: [0, H, 0], color: METAL });
    for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU; P.add(plate([[0, 0], [0.18, 0], [0, 0.28]], 0.03), { pos: [Math.cos(a) * 0.15, 0.2, Math.sin(a) * 0.15], rot: [0, -a - H, 0], color: 0xe0302a }); }
    P.add(cone(0.12, 0.22, 12), { pos: [0, 0.1, 0], rot: [Math.PI, 0, 0], color: 0xffa21a, rough: 0.2 });
    return P;
  },
  bicycle() {
    const P = new Parts(), F = 0xe0302a;
    for (const x of [-0.35, 0.35]) { P.add(torus(0.22, 0.03, 8, 28), { pos: [x, 0.25, 0], color: BLACK, rough: 0.7 }); P.add(cyl(0.03, 0.03, 0.08, 8), { pos: [x, 0.25, 0], rot: [H, 0, 0], color: METAL }); }
    const t = (a, b, r = 0.022, c = F) => P.add(tube([a, b], r, 2, 8), { color: c, rough: 0.35 });
    t([-0.35, 0.25, 0], [0, 0.25, 0]); t([0, 0.25, 0], [-0.08, 0.55, 0]); t([-0.35, 0.25, 0], [-0.08, 0.55, 0]); t([-0.08, 0.55, 0], [0.26, 0.55, 0]); t([0, 0.25, 0], [0.26, 0.55, 0]); t([0.35, 0.25, 0], [0.24, 0.65, 0]);
    t([0.24, 0.65, -0.16], [0.24, 0.65, 0.16], 0.02, METAL);
    P.add(ell(0.1, 0.035, 0.06), { pos: [-0.1, 0.6, 0], color: BLACK, rough: 0.6 });
    P.add(cyl(0.05, 0.05, 0.04, 12), { pos: [0, 0.25, 0.04], rot: [H, 0, 0], color: METAL });
    return P;
  },
  motorbike() {
    const P = new Parts();
    for (const x of [-0.36, 0.36]) wheel(P, x, 0.2, 0, 0.2);
    P.add(capsule(0.13, 0.4, 4, 14), { pos: [0, 0.42, 0], rot: [0, 0, H], color: 0xe0302a, rough: 0.3 });
    P.add(ell(0.2, 0.06, 0.11), { pos: [-0.16, 0.56, 0], color: BLACK, rough: 0.6 });
    P.add(tube([[0.3, 0.45, 0], [0.36, 0.2, 0]], 0.025, 2, 8), { color: METAL });
    P.add(tube([[0.26, 0.5, 0], [0.32, 0.7, 0]], 0.025, 2, 8), { color: METAL });
    P.add(tube([[0.32, 0.7, -0.17], [0.32, 0.7, 0.17]], 0.022, 2, 8), { color: BLACK });
    P.add(sph(0.07, 12, 9), { pos: [0.4, 0.6, 0], color: 0xfff2a0, rough: 0.2 });
    P.add(tube([[-0.25, 0.3, 0.1], [-0.45, 0.32, 0.12]], 0.03, 2, 8), { color: METAL });
    return P;
  },

  // ---------------------------------------------------------------- 집과 놀이
  piano() {
    const P = new Parts(), K = 0x2a2226;
    P.add(rbox(0.36, 0.7, 0.95, 0.03), { pos: [-0.08, 0.45, 0], color: K, rough: 0.25 });
    P.add(rbox(0.26, 0.06, 0.95, 0.02), { pos: [0.2, 0.42, 0], color: WHITE, rough: 0.3, colorFn: (v) => (Math.abs(Math.sin(v.z * 52)) < 0.08 ? 0x999999 : null) });
    for (let i = 0; i < 14; i++) { if ([2, 6, 9, 13].includes(i)) continue; P.add(box(0.13, 0.04, 0.035), { pos: [0.16, 0.47, -0.44 + i * 0.064 + 0.03], color: K }); }
    for (const s of [-1, 1]) P.add(box(0.05, 0.4, 0.05), { pos: [0.22, 0.2, s * 0.42], color: K });
    return P;
  },
  guitar() {
    const P = new Parts(), C = 0xe8963a;
    const bodyAt = (y, r) => { const g = cyl(r, r, 0.12, 28); P.add(g, { pos: [0, y, 0], rot: [0, 0, H], color: C, rough: 0.35 }); };
    bodyAt(0.28, 0.27); bodyAt(0.6, 0.2);
    P.add(cyl(0.08, 0.08, 0.13, 20), { pos: [0.01, 0.44, 0], rot: [0, 0, H], color: 0x3a2618 });
    P.add(box(0.06, 0.62, 0.08), { pos: [0, 1.05, 0], color: 0x6a3e1e, rough: 0.5 });
    P.add(rbox(0.07, 0.18, 0.14, 0.02), { pos: [0, 1.44, 0], color: 0x3a2618 });
    P.add(box(0.05, 0.04, 0.2), { pos: [0.06, 0.2, 0], color: 0x3a2618 });
    for (let i = 0; i < 4; i++) P.add(cyl(0.004, 0.004, 1.15, 4), { pos: [0.075, 0.8, -0.03 + i * 0.02], color: 0xe8e8e8 });
    return P;
  },
  ladder() {
    const P = new Parts();
    for (const s of [-1, 1]) P.add(box(0.07, 1.3, 0.07), { pos: [0, 0.65, s * 0.25], color: WOOD, rough: 0.7 });
    for (let i = 0; i < 6; i++) P.add(cyl(0.03, 0.03, 0.5, 8), { pos: [0, 0.15 + i * 0.2, 0], rot: [H, 0, 0], color: 0xd8a868, rough: 0.7 });
    return P;
  },
  soap() {
    const P = new Parts();
    P.add(rbox(0.6, 0.22, 0.38, 0.09, 3), { pos: [0, 0.11, 0], color: 0xff9ac0, rough: 0.3 });
    for (const [x, y, z, r] of [[0.1, 0.3, 0.05, 0.09], [-0.12, 0.33, -0.06, 0.07], [0.02, 0.45, -0.02, 0.06], [-0.2, 0.26, 0.1, 0.05], [0.22, 0.28, -0.1, 0.05]]) P.add(sph(r, 12, 9), { pos: [x, y, z], color: 0xeaf6ff, rough: 0.05 });
    return P;
  },
  fork() {
    const P = new Parts();
    P.add(rbox(0.04, 0.55, 0.09, 0.02), { pos: [0, 0.27, 0], color: METAL, rough: 0.2 });
    P.add(rbox(0.04, 0.12, 0.2, 0.02), { pos: [0, 0.6, 0], color: METAL, rough: 0.2 });
    for (let i = 0; i < 4; i++) P.add(capsule(0.016, 0.22, 2, 6), { pos: [0, 0.78, -0.075 + i * 0.05], color: METAL, rough: 0.2 });
    return P;
  },
  skirt() {
    const P = new Parts();
    const g = lathe([[0.22, 0.6], [0.24, 0.5], [0.34, 0.25], [0.46, 0.02], [0.47, 0]], 32); deform(g, (v) => { const a = Math.atan2(v.z, v.x); const k = 1 + 0.06 * Math.cos(a * 12) * (0.6 - v.y); v.x *= k; v.z *= k; });
    P.add(g, { color: 0xff7ab0, rough: 0.6, colorFn: (v) => (Math.sin(Math.atan2(v.z, v.x) * 12) * Math.sin(v.y * 30) > 0.7 ? WHITE : null) });
    P.add(cyl(0.23, 0.23, 0.07, 28), { pos: [0, 0.6, 0], color: 0xd84a8a, rough: 0.5 });
    return P;
  },
  yoyo() {
    const P = new Parts();
    for (const s of [-1, 1]) P.add(cyl(0.3, 0.3, 0.12, 28), { pos: [0, 0.3, s * 0.08], rot: [H, 0, 0], color: s > 0 ? 0xff4a5a : 0x3a9aff, rough: 0.3 });
    P.add(cyl(0.06, 0.06, 0.06, 12), { pos: [0, 0.3, 0], rot: [H, 0, 0], color: WHITE });
    P.add(tube([[0, 0.36, 0], [0.02, 0.55, 0], [-0.02, 0.75, 0], [0, 0.9, 0]], 0.008, 12, 5), { color: WHITE });
    P.add(torus(0.04, 0.01, 6, 12), { pos: [0, 0.93, 0], color: WHITE });
    return P;
  },
  pencil() {
    const P = new Parts();
    P.add(cyl(0.08, 0.08, 0.8, 6), { pos: [0, 0.5, 0], color: 0xffc81a, rough: 0.4 });
    P.add(cone(0.08, 0.16, 6), { pos: [0, 0.98, 0], color: 0xf2d0a0, rough: 0.7, colorFn: (v) => (v.y > 0.03 ? 0x3a3a3a : null) });
    P.add(cyl(0.083, 0.083, 0.06, 12), { pos: [0, 0.07, 0], color: METAL, rough: 0.3 });
    P.add(cyl(0.08, 0.08, 0.06, 12), { pos: [0, 0.02, 0], color: 0xff8aa0, rough: 0.7 });
    return P;
  },
  umbrella() {
    const P = new Parts();
    const g = sph(0.55, 32, 10); deform(g, (v) => { v.y = Math.max(v.y, 0) * 0.55; const a = Math.atan2(v.z, v.x); v.y -= 0.04 * Math.abs(Math.sin(a * 4)) * (1 - v.y / 0.3); });
    P.add(g, { pos: [0, 0.75, 0], color: 0xff5a6a, rough: 0.5, colorFn: (v) => (Math.sin(Math.atan2(v.z, v.x) * 4) > 0 ? 0xffd23a : null) });
    P.add(cyl(0.02, 0.02, 0.8, 8), { pos: [0, 0.5, 0], color: 0x6a4a3a });
    P.add(torus(0.08, 0.02, 6, 12, Math.PI), { pos: [0.08, 0.12, 0], rot: [H, 0, Math.PI], color: 0x6a4a3a });
    P.add(sph(0.03, 8, 6), { pos: [0, 1.06, 0], color: 0x6a4a3a });
    return P;
  },
  mirror() {
    const P = new Parts();
    P.add(cyl(0.3, 0.3, 0.03, 32), { pos: [0, 0.65, 0], rot: [0, 0, H], scale: [1.25, 1, 1], color: 0xcfe8f6, rough: 0.05, colorFn: (v) => (v.y > 0.1 && v.z < -0.05 ? WHITE : null) });
    P.add(torus(0.3, 0.035, 8, 32), { pos: [0, 0.65, 0], rot: [0, H, 0], scale: [1, 1.25, 1], color: 0xff8ab4, rough: 0.4 });
    P.add(cyl(0.03, 0.04, 0.28, 8), { pos: [0, 0.16, 0], color: 0xff8ab4 });
    P.add(cyl(0.18, 0.2, 0.05, 20), { pos: [0, 0.025, 0], color: 0xff8ab4 });
    return P;
  },
  balloon() {
    const P = new Parts();
    const g = sph(0.32, 22, 16); deform(g, (v) => { v.y *= 1.18; if (v.y < 0) { const k = 1 + v.y * 0.4; v.x *= k; v.z *= k; } });
    P.add(g, { pos: [0, 0.82, 0], color: 0xff3a4a, rough: 0.15, colorFn: (v) => (v.y > 0.15 && v.x > 0.1 && v.z < 0 ? 0xff8a90 : null) });
    P.add(cone(0.04, 0.06, 8), { pos: [0, 0.43, 0], rot: [Math.PI, 0, 0], color: 0xd82a3a });
    P.add(tube([[0, 0.4, 0], [0.04, 0.28, 0], [-0.03, 0.15, 0], [0.02, 0, 0]], 0.008, 14, 5), { color: 0xeeeeee });
    return P;
  },
  drum() {
    const P = new Parts();
    P.add(cyl(0.36, 0.36, 0.42, 32), { pos: [0, 0.21, 0], color: 0xe0302a, rough: 0.4, colorFn: (v) => (Math.abs(v.y - 0.12 * Math.sign(Math.sin(Math.atan2(v.z, v.x) * 6)) ) < 0.025 ? GOLD : null) });
    for (const y of [0.02, 0.4]) P.add(torus(0.36, 0.025, 6, 32), { pos: [0, y, 0], rot: [H, 0, 0], color: WHITE });
    P.add(cyl(0.35, 0.35, 0.01, 32), { pos: [0, 0.425, 0], color: 0xfff6e6, rough: 0.7 });
    for (const s of [-1, 1]) { P.add(cyl(0.015, 0.015, 0.5, 6), { pos: [0.05 * s, 0.52, 0.06 * s], rot: [0.3 * s, 0, 1.2 * s], color: WOOD }); }
    return P;
  },
  bell() {
    const P = new Parts();
    P.add(lathe([[0, 0.75], [0.1, 0.74], [0.17, 0.62], [0.2, 0.4], [0.27, 0.18], [0.36, 0.08], [0.36, 0.05], [0.3, 0.07]], 28), { color: GOLD, rough: 0.25 });
    P.add(sph(0.07, 10, 8), { pos: [0, 0.07, 0], color: 0xc8901a });
    P.add(torus(0.07, 0.02, 6, 12), { pos: [0, 0.82, 0], color: GOLD, rough: 0.25 });
    P.add(ell(0.04, 0.12, 0.12), { pos: [0.18, 0.72, 0], rot: [0.5, 0, 0], color: 0xe0302a, rough: 0.6 });
    return P;
  },
  glasses() {
    const P = new Parts(), F = 0xe0302a;
    for (const s of [-1, 1]) {
      P.add(torus(0.17, 0.03, 8, 28), { pos: [0, 0.32, s * 0.22], rot: [0, H, 0], color: F, rough: 0.3 });
      P.add(cyl(0.16, 0.16, 0.01, 24), { pos: [0, 0.32, s * 0.22], rot: [0, 0, H], color: 0xcfeaff, rough: 0.05 });
      P.add(tube([[0, 0.38, s * 0.39], [-0.35, 0.38, s * 0.4], [-0.45, 0.28, s * 0.4]], 0.018, 8, 5), { color: F });
    }
    P.add(torus(0.06, 0.02, 6, 12, Math.PI), { pos: [0, 0.38, 0], rot: [0, H, 0], color: F });
    return P;
  },
  ring() {
    const P = new Parts();
    P.add(torus(0.3, 0.05, 10, 32), { pos: [0, 0.35, 0], rot: [0, H, 0], color: GOLD, rough: 0.2 });
    const gem = new THREE.OctahedronGeometry(0.12, 0); gem.scale(1, 1.2, 1);
    P.add(gem, { pos: [0, 0.75, 0], color: 0x7ad8ff, rough: 0.05, flat: true });
    P.add(cyl(0.07, 0.09, 0.06, 8), { pos: [0, 0.65, 0], color: GOLD, rough: 0.2 });
    return P;
  },
  kite() {
    const P = new Parts();
    const cols = [0xff4a5a, 0xffd23a, 0x3a9aff, 0x5ac84a];
    const q = [[[0, 0.5], [0.32, 0], [0, 0]], [[0, 0.5], [-0.32, 0], [0, 0]], [[0, -0.7], [0.32, 0], [0, 0]], [[0, -0.7], [-0.32, 0], [0, 0]]];
    q.forEach((t, i) => P.add(plate(t, 0.02), { pos: [0, 0.95, 0], color: cols[i], rough: 0.6 }));
    P.add(tube([[0, 0.25, 0], [0, 0.15, 0.08], [0, 0.05, -0.04], [0, -0.05, 0.05]], 0.008, 14, 4), { color: 0x6a4a3a });
    for (const [y, z] of [[0.18, 0.04], [0.06, -0.02]]) for (const s of [-1, 1]) P.add(ell(0.01, 0.03, 0.05), { pos: [0, y, z + s * 0.04], rot: [s * 0.6, 0, 0], color: 0xff4a5a });
    return P;
  },
  robot() {
    const P = new Parts(), C = 0x8ab4d8;
    P.add(rbox(0.36, 0.42, 0.48, 0.05), { pos: [0, 0.47, 0], color: C, rough: 0.3 });
    P.add(rbox(0.32, 0.3, 0.38, 0.06), { pos: [0, 0.86, 0], color: C, rough: 0.3 });
    for (const s of [-1, 1]) {
      P.add(sph(0.05, 10, 8), { pos: [0.16, 0.9, s * 0.09], color: 0x3affd8, rough: 0.1 });
      P.add(rbox(0.12, 0.24, 0.1, 0.04), { pos: [0, 0.14, s * 0.13], color: 0x5a7a98, rough: 0.4 });
      P.add(capsule(0.05, 0.25, 3, 8), { pos: [0, 0.5, s * 0.31], rot: [s * 0.2, 0, 0], color: 0x5a7a98 });
    }
    P.add(rbox(0.02, 0.04, 0.18, 0.01), { pos: [0.17, 0.79, 0], color: 0x3a4a5a });
    for (const [z, c] of [[-0.12, 0xff4a5a], [0, 0xffd23a], [0.12, 0x5ac84a]]) P.add(cyl(0.035, 0.035, 0.03, 10), { pos: [0.18, 0.52, z], rot: [0, 0, H], color: c });
    P.add(cyl(0.012, 0.012, 0.16, 6), { pos: [0, 1.08, 0], color: 0x5a7a98 });
    P.add(sph(0.04, 8, 6), { pos: [0, 1.17, 0], color: 0xff4a5a });
    return P;
  },
  door() {
    const P = new Parts();
    P.add(box(0.1, 1.3, 0.7), { pos: [0, 0.65, 0], color: 0xb87a46, rough: 0.6, colorFn: (v) => ((Math.abs(Math.abs(v.z) - 0.17) < 0.02 && Math.abs(v.y) < 0.55) || (Math.abs(v.y - 0.1) < 0.02 || Math.abs(v.y + 0.55) < 0.02 || Math.abs(v.y - 0.6) < 0.02) && Math.abs(v.z) < 0.3 ? 0x8a5a2e : null) });
    for (const s of [-1, 1]) P.add(box(0.12, 1.38, 0.06), { pos: [0, 0.69, s * 0.38], color: WHITE, rough: 0.5 });
    P.add(box(0.12, 0.06, 0.82), { pos: [0, 1.36, 0], color: WHITE, rough: 0.5 });
    P.add(sph(0.04, 10, 8), { pos: [0.07, 0.62, 0.24], color: GOLD, rough: 0.2 });
    return P;
  },
  chair() {
    const P = new Parts(), C = 0x3fb8a0;
    P.add(rbox(0.5, 0.07, 0.5, 0.03), { pos: [0, 0.45, 0], color: C, rough: 0.5 });
    P.add(rbox(0.07, 0.48, 0.5, 0.03), { pos: [-0.22, 0.72, 0], color: C, rough: 0.5 });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) P.add(cyl(0.03, 0.03, 0.45, 8), { pos: [sx * 0.2, 0.22, sz * 0.2], color: WOOD });
    return P;
  },
  bed() {
    const P = new Parts();
    P.add(rbox(1.1, 0.18, 0.62, 0.03), { pos: [0, 0.2, 0], color: WOOD, rough: 0.6 });
    P.add(rbox(1.04, 0.14, 0.58, 0.05), { pos: [0, 0.35, 0], color: WHITE, rough: 0.8 });
    P.add(rbox(0.7, 0.08, 0.6, 0.04), { pos: [0.18, 0.44, 0], color: 0x5aa0ff, rough: 0.8 });
    P.add(rbox(0.25, 0.1, 0.42, 0.05), { pos: [-0.37, 0.47, 0], color: 0xfffaf0, rough: 0.9 });
    P.add(rbox(0.06, 0.6, 0.62, 0.03), { pos: [-0.55, 0.42, 0], color: WOOD, rough: 0.6 });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) P.add(box(0.06, 0.12, 0.06), { pos: [sx * 0.5, 0.06, sz * 0.27], color: 0x8a5a2e });
    return P;
  },
  clock() {
    const P = new Parts();
    P.add(cyl(0.34, 0.34, 0.16, 32), { pos: [0, 0.44, 0], rot: [0, 0, H], color: 0xe0302a, rough: 0.3 });
    P.add(cyl(0.29, 0.29, 0.02, 32), { pos: [0.08, 0.44, 0], rot: [0, 0, H], color: WHITE, rough: 0.5, colorFn: (v) => { const a = Math.atan2(v.x, v.z), r = Math.hypot(v.x, v.z); return r > 0.22 && Math.abs(Math.sin(a * 6)) < 0.12 ? BLACK : null; } });
    P.add(box(0.02, 0.15, 0.03), { pos: [0.1, 0.5, 0], color: BLACK });
    P.add(box(0.02, 0.03, 0.2), { pos: [0.1, 0.44, 0.08], color: BLACK });
    for (const s of [-1, 1]) { P.add(sph(0.11, 14, 8), { pos: [0, 0.8, s * 0.2], scale: [1, 0.7, 1], color: GOLD, rough: 0.25 }); P.add(cyl(0.025, 0.04, 0.14, 8), { pos: [0, 0.08, s * 0.2], rot: [s * 0.3, 0, 0], color: BLACK }); }
    return P;
  },
  scissors() {
    const P = new Parts();
    for (const s of [-1, 1]) {
      const blade = ell(0.3, 0.018, 0.05); deform(blade, (v) => { if (v.x > 0) v.z *= 1 - v.x / 0.34; });
      P.add(blade, { pos: [0.22, 0.05 + (s > 0 ? 0.02 : 0), s * 0.03], rot: [0, s * 0.22, 0], color: METAL, rough: 0.2 });
      P.add(torus(0.1, 0.03, 8, 20), { pos: [-0.16, 0.04, s * 0.12], rot: [H, 0, 0], color: s > 0 ? 0xff4a5a : 0x3a9aff, rough: 0.4 });
      P.add(box(0.12, 0.03, 0.04), { pos: [-0.04, 0.05, s * 0.05], rot: [0, -s * 0.5, 0], color: s > 0 ? 0xff4a5a : 0x3a9aff });
    }
    P.add(cyl(0.03, 0.03, 0.08, 10), { pos: [0.02, 0.06, 0], color: METAL });
    return P;
  },
  crown() {
    const P = new Parts();
    P.add(lathe([[0.36, 0], [0.42, 0], [0.42, 0.22], [0.36, 0.22], [0.36, 0]], 32), { color: GOLD, rough: 0.2 });
    for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; P.add(cone(0.1, 0.32, 8), { pos: [Math.cos(a) * 0.37, 0.35, Math.sin(a) * 0.37], color: GOLD, rough: 0.2 }); P.add(sph(0.045, 8, 6), { pos: [Math.cos(a) * 0.37, 0.53, Math.sin(a) * 0.37], color: WHITE, rough: 0.1 }); }
    for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + 0.52; P.add(sph(0.06, 10, 8), { pos: [Math.cos(a) * 0.4, 0.1, Math.sin(a) * 0.4], color: [0xff3a5a, 0x3a9aff, 0x5ac84a][i % 3], rough: 0.1 }); }
    return P;
  },
  top() {
    const P = new Parts();
    P.add(cone(0.36, 0.42, 28), { pos: [0, 0.25, 0], rot: [Math.PI, 0, 0], color: 0xffd23a, rough: 0.35, colorFn: (v) => [0xff4a5a, 0xffd23a, 0x3a9aff, 0x5ac84a][Math.floor((v.y + 0.21) * 9) % 4] });
    P.add(cyl(0.38, 0.36, 0.08, 28), { pos: [0, 0.5, 0], color: 0xff4a5a, rough: 0.35 });
    P.add(cyl(0.04, 0.04, 0.22, 10), { pos: [0, 0.64, 0], color: WOOD });
    return P;
  },

  // ---------------------------------------------------------------- 옷과 물건 (기존 게임의 납작한 물건 대신 서 있는 장난감 모양으로)
  jeans() {
    const P = new Parts(), C = 0x3a6ab8, S = 0xf2c23a;
    for (const s of [-1, 1]) P.add(rbox(0.2, 0.72, 0.21, 0.06), { pos: [0, 0.36, s * 0.12], rot: [s * 0.06, 0, 0], color: C, rough: 0.8, colorFn: (v) => (v.y < -0.3 ? 0x2a5aa0 : null) });
    P.add(rbox(0.22, 0.28, 0.48, 0.06), { pos: [0, 0.8, 0], color: C, rough: 0.8 });
    P.add(rbox(0.23, 0.07, 0.5, 0.03), { pos: [0, 0.96, 0], color: 0x2a5aa0, rough: 0.8 });
    P.add(cyl(0.025, 0.025, 0.02, 10), { pos: [0.12, 0.96, 0], rot: [0, 0, H], color: S, rough: 0.2 });
    for (const s of [-1, 1]) P.add(torus(0.07, 0.008, 4, 10, Math.PI), { pos: [0.11, 0.86, s * 0.14], rot: [0, H, Math.PI], color: S });
    return P;
  },
  tissue() {
    const P = new Parts();
    P.add(cyl(0.3, 0.3, 0.45, 32), { pos: [0, 0.225, 0], color: WHITE, rough: 0.9, colorFn: (v) => (Math.sin(Math.atan2(v.z, v.x) * 24) * Math.sin(v.y * 40) > 0.85 ? 0xeef2f6 : null) });
    P.add(cyl(0.09, 0.09, 0.455, 16), { pos: [0, 0.225, 0], color: 0xc8a878, rough: 0.8 });
    P.add(cyl(0.07, 0.07, 0.46, 12), { pos: [0, 0.226, 0], color: 0x6a5a4a });
    P.add(rbox(0.012, 0.42, 0.28, 0.004), { pos: [0.305, 0.2, 0], color: WHITE, rough: 0.9, colorFn: (v) => (Math.abs(v.y) < 0.01 ? 0xdde2e8 : null) });
    return P;
  },
  tshirt() {
    const P = new Parts();
    const out = [[-0.26, 0], [0.26, 0], [0.26, 0.46], [0.42, 0.38], [0.54, 0.56], [0.3, 0.72], [0.12, 0.72], [0, 0.64], [-0.12, 0.72], [-0.3, 0.72], [-0.54, 0.56], [-0.42, 0.38], [-0.26, 0.46]];
    P.add(plate(out, 0.07, 0.02), { pos: [0, 0.02, 0], color: 0x5ac84a, rough: 0.8 });
    P.add(torus(0.12, 0.022, 6, 16, Math.PI), { pos: [0.05, 0.72, 0], rot: [0, H, Math.PI], color: WHITE });
    const st = Array.from({ length: 10 }, (_, i) => { const r = i % 2 ? 0.05 : 0.12, a = H + (i / 10) * TAU; return [Math.cos(a) * r, Math.sin(a) * r]; });
    P.add(plate(st, 0.02), { pos: [0.06, 0.38, 0], color: 0xffd23a });
    return P;
  },
  sock() {
    const P = new Parts(), C = 0x5aa0ff;
    P.add(tube([[0, 0.8, 0], [0, 0.4, 0], [0.04, 0.16, 0], [0.18, 0.11, 0], [0.38, 0.11, 0]], 0.12, 24, 14), { color: C, rough: 0.9, colorFn: (v) => (v.y > 0.35 && Math.sin(v.y * 30) > 0.3 ? WHITE : null) });
    P.add(cyl(0.13, 0.13, 0.1, 18), { pos: [0, 0.82, 0], color: WHITE, rough: 0.9 });
    P.add(sph(0.12, 12, 9), { pos: [0.39, 0.11, 0], color: 0xff7a9a, rough: 0.9 });
    P.add(sph(0.12, 12, 9), { pos: [0.0, 0.15, 0], color: 0xff7a9a, rough: 0.9 });
    return P;
  },
  towel() {
    const P = new Parts();
    [[0xff9ac0, 0.07], [0x7ac0ff, 0.2], [0xffd86a, 0.33]].forEach(([c, y], i) => P.add(rbox(0.62, 0.12, 0.42, 0.055, 3), { pos: [(i - 1) * 0.02, y, 0], color: c, rough: 0.95, colorFn: (v) => (Math.abs(v.x) > 0.2 && Math.abs(v.x) < 0.25 ? WHITE : null) }));
    return P;
  },
  paper() {
    const P = new Parts();
    const sheet = box(0.02, 0.84, 0.62, 1, 48, 36);      // 그림이 보이게 잘게 나눈 판 (꼭짓점마다 색을 칠한다)
    P.add(sheet, { pos: [0, 0.48, 0], rot: [0, 0, 0.18], color: WHITE, rough: 0.9, colorFn: (v) => {
      if (Math.hypot(v.y - 0.24, v.z - 0.17) < 0.09) return 0xffd23a;                    // 해
      if (v.y < -0.28) return 0x6ac85a;                                                     // 풀
      if (v.y < -0.02 && v.y > -0.28 && Math.abs(v.z + 0.08) < 0.14) return 0xff7a5a;      // 집
      if (v.y >= -0.02 && v.y < 0.12 && Math.abs(v.z + 0.08) < 0.18 - (v.y + 0.02) * 1.3) return 0x8a5ad8;   // 지붕
      return null; } });
    P.add(box(0.05, 0.5, 0.05), { pos: [-0.12, 0.25, 0], rot: [0, 0, -0.35], color: WOOD });
    P.add(box(0.06, 0.04, 0.7), { pos: [0.06, 0.04, 0], color: WOOD });
    return P;
  },
  ramen() {
    const P = new Parts();
    P.add(lathe([[0, 0], [0.18, 0], [0.2, 0.04], [0.38, 0.2], [0.44, 0.34], [0.41, 0.35], [0.36, 0.24], [0.18, 0.1], [0, 0.08]], 28), { color: 0xe8463c, rough: 0.3, colorFn: (v) => (v.y > 0.22 && v.y < 0.27 && Math.hypot(v.x, v.z) > 0.36 ? WHITE : null) });
    P.add(cyl(0.4, 0.4, 0.04, 28), { pos: [0, 0.28, 0], color: 0xd8902a, rough: 0.5 });
    for (let i = 0; i < 7; i++) { const g = torus(0.05 + (i % 3) * 0.02, 0.018, 6, 14); P.add(g, { pos: [Math.cos(i * 2.3) * 0.2, 0.31, Math.sin(i * 2.3) * 0.2], rot: [H + 0.3 * Math.sin(i), 0, i], color: 0xffe08a, rough: 0.5 }); }
    P.add(ell(0.11, 0.05, 0.09), { pos: [0.12, 0.33, -0.1], color: WHITE });
    P.add(ell(0.05, 0.04, 0.045), { pos: [0.12, 0.37, -0.1], color: 0xffb21a });
    for (const s of [-1, 1]) P.add(cyl(0.012, 0.012, 0.9, 6), { pos: [-0.05, 0.42, s * 0.04], rot: [0, 0, 1.25], color: WOOD });
    for (let i = 0; i < 6; i++) P.add(cyl(0.02, 0.02, 0.015, 8), { pos: [-0.15 + i * 0.05, 0.31, 0.12 - (i % 2) * 0.05], color: 0x4cb83a });
    return P;
  },
  newspaper() {
    const P = new Parts();
    P.add(box(0.03, 0.62, 0.8, 1, 60, 48), { pos: [0, 0.4, 0], rot: [0, 0, 0.25], color: 0xf4f1ea, rough: 0.9, colorFn: (v) => {
      if (v.y > 0.2) return Math.abs(v.z) < 0.34 && v.y < 0.27 ? 0x2a2a2a : null;
      if (v.y > -0.05 && v.y < 0.15 && v.z > 0.02 && v.z < 0.34) return 0x8aa8c8;
      return Math.sin(v.y * 90) > 0.6 && Math.abs(v.z) < 0.35 && !(v.z > 0 && v.y > -0.07) ? 0x9a9a9a : null; } });
    P.add(box(0.05, 0.5, 0.05), { pos: [-0.14, 0.25, 0], rot: [0, 0, -0.35], color: WOOD });
    P.add(box(0.06, 0.04, 0.85), { pos: [0.06, 0.04, 0], color: WOOD });
    return P;
  },
  chocolate() {
    const P = new Parts();
    P.add(box(0.5, 0.08, 0.9, 24, 1, 44), { pos: [0, 0.06, 0], color: 0x5a3018, rough: 0.35, colorFn: (v) => (v.y > 0.02 && (Math.abs(Math.sin(v.x * Math.PI * 4)) < 0.15 || Math.abs(Math.sin(v.z * Math.PI * 4.4)) < 0.15) ? 0x3a1e0e : null) });
    P.add(rbox(0.54, 0.12, 0.42, 0.02), { pos: [0, 0.06, 0.26], color: 0xe0302a, rough: 0.4, colorFn: (v) => (Math.abs(v.z + 0.17) < 0.03 ? GOLD : null) });
    return P;
  },
  remote() {
    const P = new Parts();
    P.add(rbox(0.1, 0.8, 0.26, 0.05), { pos: [0, 0.4, 0], color: 0x3a3a42, rough: 0.4 });
    P.add(cyl(0.035, 0.035, 0.02, 12), { pos: [0.055, 0.7, 0], rot: [0, 0, H], color: 0xff3a3a });
    for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) P.add(rbox(0.02, 0.05, 0.05, 0.01), { pos: [0.055, 0.55 - r * 0.09, (c - 1) * 0.07], color: [0xffffff, 0x5ab4ff, 0xffd23a, 0x5ac84a][r], rough: 0.4 });
    return P;
  },
  button() {
    const P = new Parts(), C = 0x4a8af0;
    P.add(cyl(0.4, 0.4, 0.1, 32), { pos: [0, 0.42, 0], rot: [0, 0, H], color: C, rough: 0.3 });
    P.add(torus(0.36, 0.04, 8, 32), { pos: [0.04, 0.42, 0], rot: [0, H, 0], color: 0x3a6ad0, rough: 0.3 });
    for (const [y, z] of [[0.08, 0.08], [0.08, -0.08], [-0.08, 0.08], [-0.08, -0.08]]) P.add(cyl(0.045, 0.045, 0.11, 12), { pos: [0.005, 0.42 + y, z], rot: [0, 0, H], color: 0x1e2a50 });
    return P;
  },
  bowl() {
    const P = new Parts();
    P.add(lathe([[0, 0], [0.18, 0], [0.2, 0.04], [0.38, 0.22], [0.42, 0.38], [0.39, 0.39], [0.35, 0.26], [0.18, 0.1], [0, 0.08]], 30), { color: WHITE, rough: 0.2,
      colorFn: (v) => (v.y > 0.2 && v.y < 0.3 && Math.hypot(v.x, v.z) > 0.33 && Math.sin(Math.atan2(v.z, v.x) * 10) > -0.2 ? 0x3a7ad8 : null) });
    return P;
  },
  book() {
    const P = new Parts(), C = 0x2c6ad0;
    for (const s of [-1, 1]) {
      P.add(rbox(0.03, 0.62, 0.42, 0.01), { pos: [0, 0.31, s * 0.2], rot: [-s * 0.5, 0, 0], color: C, rough: 0.5 });
      P.add(rbox(0.05, 0.56, 0.38, 0.01), { pos: [0.02, 0.31, s * 0.18], rot: [-s * 0.45, 0, 0], color: 0xfffaf0, rough: 0.9, colorFn: (v) => (v.x > 0.01 && Math.sin(v.y * 70) > 0.75 && Math.abs(v.z) < 0.15 ? 0xb0b0b0 : null) });
    }
    P.add(cyl(0.03, 0.03, 0.62, 8), { pos: [-0.03, 0.31, 0], color: C });
    return P;
  },
  snack() {
    const P = new Parts();
    const bag = rbox(0.24, 0.8, 0.56, 0.1, 3); deform(bag, (v) => { const k = 1 - (v.y / 0.4) ** 4; v.x *= 0.5 + 0.7 * k; });
    P.add(bag, { pos: [0, 0.42, 0], color: 0xff8a1a, rough: 0.3, colorFn: (v) => (Math.hypot(v.y - 0.02, v.z) < 0.16 && v.x > 0 ? 0xffe03a : v.y > 0.32 || v.y < -0.32 ? 0xe0302a : null) });
    for (const y of [0.04, 0.8]) P.add(rbox(0.04, 0.06, 0.58, 0.01), { pos: [0, y, 0], color: 0xe0302a, colorFn: (v) => (Math.sin(v.z * 120) > 0 ? 0xc8201a : null) });
    for (const [x, z, r] of [[0.32, 0.12, 0.3], [0.35, -0.16, 1.1], [0.42, 0.0, 2.0]]) P.add(ell(0.08, 0.012, 0.06), { pos: [x, 0.015, z], rot: [0, r, 0.1], color: 0xffd86a, rough: 0.5 });
    return P;
  },
  crayon() {
    const P = new Parts();
    [[0xe8302c, -0.16, 0.1], [0x2a7ae8, 0, 0], [0xffc81a, 0.16, -0.1]].forEach(([c, z, tilt]) => {
      P.add(cyl(0.07, 0.07, 0.6, 12), { pos: [0, 0.3, z], rot: [tilt, 0, 0], color: c, rough: 0.6, colorFn: (v) => (v.y > -0.2 && v.y < 0.18 ? (Math.abs(v.y) < 0.02 ? c : WHITE) : null) });
      P.add(cone(0.07, 0.14, 12), { pos: [0, 0.67, z + Math.sin(tilt) * -0.37], rot: [tilt, 0, 0], color: c, rough: 0.6 });
    });
    return P;
  },
};

// ---------------------------------------------------------------- 기존 게임의 물건 (items/catalog.js)
// 키 -> { cat: 카탈로그 키, color: 색칠할 색 (카탈로그 물건은 흰 바탕에 색을 곱한다), tilt: 세우기 (x 축 회전, 라디안) }
const CATALOG_MODELS = {
  banana: { cat: 'banana', color: '#ffd84a' },
  cap: { cat: 'cap', color: '#e8463c' },
  milk: { cat: 'carton', color: '#5aa0ff' },
  cookie: { cat: 'cookie', color: '#e8c08a' },
  basket: { cat: 'basket', color: '#e8c890' },
  ball: { cat: 'ball', color: '#ffffff' },
  mug: { cat: 'mug', color: '#ff8fb1' },
  backpack: { cat: 'backpack', color: '#f2c624' },
  candy: { cat: 'candy', color: '#ff5c7a' },
  coin: { cat: 'coin', color: '#e6c065', tilt: -1.2 },
  sneaker: { cat: 'sneaker', color: '#e8463c' },
  blanket: { cat: 'blanket', color: '#f2d06b', tilt: -0.9 },
  box: { cat: 'cardbox', color: '#e8c89a' },
  bucket: { cat: 'bucket', color: '#2f86d6' },
  brick: { cat: 'brick', color: '#d8262c' },
  battery: { cat: 'battery', color: '#1e5fc6' },
  toycar: { cat: 'toycar', color: '#d8262c' },
  toothpaste: { cat: 'tube', color: '#2a7ad8', tilt: -0.9 },
  gummy: { cat: 'gummy', color: '#ff4a5a' },
  dice: { cat: 'dice', color: '#ffffff' },
  popcorn: { cat: 'popcorn', color: '#fff3d6' },
};

function catalogGeometry(spec) {
  const def = CATALOG_BY_KEY[spec.cat];
  if (!def) throw new Error(`카탈로그에 없어요: ${spec.cat}`);
  setFullDetail(true);
  let g;
  try { g = buildGeometry(def, makeRng(hashStr(spec.cat))); } finally { setFullDetail(false); }
  // 색 굽기: 카탈로그 물건은 tint 가 1 인 부분에 물건마다 다른 색을 곱한다 (게임에서는 셰이더가). 여기서는 정해 둔 색으로 굽는다.
  const c = new THREE.Color(spec.color || def.palette[0]);
  const col = g.attributes.color, surf = g.attributes.aSurf;
  for (let i = 0; i < col.count; i++) {
    const t = surf ? surf.getX(i) : 1;
    if (t > 0) col.setXYZ(i, col.getX(i) * (1 - t + t * c.r), col.getY(i) * (1 - t + t * c.g), col.getZ(i) * (1 - t + t * c.b));
  }
  if (spec.tilt) g.rotateX(spec.tilt);
  return g;
}

// ---------------------------------------------------------------- 크기와 만들기
const LIVING_NAMES = new Set(Object.keys(LIVING));
/** 화면에 놓이는 크기 (m, 가장 긴 쪽). 실제 크기가 아니라 알아보기 좋은 크기다. */
export const MODEL_SIZE = {
  tree: 0.85, giraffe: 1.0, ostrich: 0.9, elephant: 0.85, horse: 0.8, camel: 0.85, cow: 0.75, hippo: 0.75, lion: 0.72,
  ladder: 0.9, sunflower: 0.95, door: 0.9, mountain: 0.85, rainbow: 0.9, bed: 0.85, piano: 0.8, train: 0.8, truck: 0.78, airplane: 0.85,
  rocket: 0.85, boat: 0.8, bicycle: 0.8, motorbike: 0.8, guitar: 0.85, umbrella: 0.8, globe: 0.72, whale: 0.8, shark: 0.8,
  ring: 0.5, coin: 0.48, button: 0.48, candy: 0.5, gummy: 0.5, dice: 0.48, battery: 0.5, brick: 0.5, egg: 0.5, popcorn: 0.5,
};
const DEFAULT_SIZE = 0.62;
export const MODEL_NAMES = [...Object.keys(BUILD), ...LIVING_NAMES, ...Object.keys(CATALOG_MODELS)];

export function hasModel(name) { return !!(BUILD[name] || LIVING[name] || CATALOG_MODELS[name]); }

export function buildModel(name) {
  const size = MODEL_SIZE[name] || DEFAULT_SIZE;
  let g;
  if (CATALOG_MODELS[name]) g = catalogGeometry(CATALOG_MODELS[name]);
  else {
    const f = BUILD[name] || LIVING[name];
    if (!f) throw new Error(`모델이 없어요: ${name}`);
    g = f().build(size);
  }
  if (g.attributes.aSurf) g.deleteAttribute('aSurf');
  // 바닥을 y = 0 에, 가운데를 x = z = 0 에, 가장 긴 쪽(경계 구의 지름)을 size 로 (카탈로그 물건과 세운 물건도 같게)
  g.computeBoundingBox();
  const bb = g.boundingBox, c = bb.getCenter(new THREE.Vector3());
  g.translate(-c.x, -bb.min.y, -c.z);
  g.computeBoundingSphere();
  const k = size / (g.boundingSphere.radius * 2);
  g.scale(k, k, k);
  g.computeBoundingBox(); g.computeBoundingSphere();
  return g;
}
