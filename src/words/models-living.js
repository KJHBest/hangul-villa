// 뿅! 한글빌라 — 동물과 과일·채소 모델 (틀 몇 개로 여러 개를 찍어 낸다).  [words]
// 장난감처럼 둥글고 귀엽게, 멀리서도 무엇인지 알아보게. 앞이 +x, 위가 +y, 단위는 아무거나 (Parts.build 가 크기를 맞춘다).
//   LIVING = { 이름: () => Parts }
import { Parts, sph, cyl, cone, torus, tube, deform } from '../items/geo.js';

const H = Math.PI / 2;
const BLACK = 0x2b2020, WHITE = 0xffffff, PINK = 0xff9fb6, NOSE = 0x3a2a2a;

/** 타원체 */
export function ell(rx, ry, rz, ws = 18, hs = 13) { const g = sph(1, ws, hs); deform(g, (v) => { v.x *= rx; v.y *= ry; v.z *= rz; }); return g; }
/** 눈 두 개 (반짝이 포함). 머리 가운데 (hx, hy), 머리 반지름 R, 앞(+x)을 본다 */
export function eyes(P, hx, hy, R, { r = 0.13, up = 0.18, spread = 0.4, fwd = 0.86 } = {}) {
  for (const s of [-1, 1]) {
    P.add(sph(R * r, 12, 9), { pos: [hx + R * fwd, hy + R * up, s * R * spread], color: BLACK, rough: 0.15 });
    P.add(sph(R * r * 0.38, 8, 6), { pos: [hx + R * (fwd + r * 0.75), hy + R * (up + r * 0.45), s * R * spread + s * R * r * 0.2], color: WHITE, rough: 0.1 });
  }
}

// ---------------------------------------------------------------- 앉은 동물 (곰, 판다, 토끼, 고양이, 강아지, 너구리, 여우)
function sitter(o) {
  const P = new Parts(), c = o.color, c2 = o.belly ?? c, fur = { rough: 0.85 };
  P.add(ell(0.36, 0.42, 0.36), { ...fur, pos: [0, 0.42, 0], color: o.body ?? c });
  P.add(ell(0.2, 0.27, 0.25), { ...fur, pos: [0.19, 0.38, 0], color: c2 });
  for (const s of [-1, 1]) {
    P.add(ell(0.17, 0.1, 0.12), { ...fur, pos: [0.24, 0.08, 0.2 * s], color: o.feet ?? o.body ?? c });
    P.add(ell(0.09, 0.2, 0.09), { ...fur, pos: [0.2, 0.47, 0.29 * s], rot: [0.35 * s, 0, -0.35], color: o.arms ?? o.body ?? c });
  }
  const R = o.headR ?? 0.36, hy = 0.82 + R * 0.72, hx = 0.03;
  P.add(ell(R, R * 0.93, R * 1.02), { ...fur, pos: [hx, hy, 0], color: o.head ?? c });
  // 얼굴 무늬
  if (o.mask) P.add(ell(R * 0.3, R * 0.26, R * 0.82), { ...fur, pos: [hx + R * 0.62, hy + R * 0.12, 0], color: o.mask });
  if (o.patches) for (const s of [-1, 1]) P.add(ell(R * 0.16, R * 0.24, R * 0.2), { ...fur, pos: [hx + R * 0.8, hy + R * 0.16, s * R * 0.4], rot: [0.5 * s, 0, 0], color: o.patches });
  if (o.cheeks) for (const s of [-1, 1]) P.add(ell(R * 0.32, R * 0.3, R * 0.34), { ...fur, pos: [hx + R * 0.6, hy - R * 0.3, s * R * 0.36], color: o.cheeks });
  // 주둥이 + 코
  const mx = hx + R * (o.snout ? 0.95 : 0.82), my = hy - R * 0.25;
  if (o.muzzle !== false) P.add(ell(R * (o.snout ? 0.5 : 0.34), R * 0.27, R * 0.36), { ...fur, pos: [mx, my, 0], color: o.muzzle ?? c2 });
  P.add(ell(R * 0.12, R * 0.09, R * 0.14), { pos: [mx + R * (o.snout ? 0.48 : 0.32), my + R * 0.07, 0], color: o.nose ?? NOSE, rough: 0.25 });
  eyes(P, hx, hy, R, { up: 0.16 });
  // 귀
  const ear = o.ears;
  for (const s of [-1, 1]) {
    if (ear === 'round') {
      P.add(ell(R * 0.3, R * 0.3, R * 0.13), { ...fur, pos: [hx - R * 0.08, hy + R * 0.78, s * R * 0.62], rot: [s * 0.5, 0, 0], color: o.earColor ?? c });
      P.add(ell(R * 0.18, R * 0.18, R * 0.08), { ...fur, pos: [hx - R * 0.0, hy + R * 0.78, s * R * 0.62], rot: [s * 0.5, 0, 0], color: o.earIn ?? c2 });
    } else if (ear === 'pointy') {
      const g = cone(R * 0.27, R * 0.55, 12); P.add(g, { ...fur, pos: [hx - R * 0.05, hy + R * 0.95, s * R * 0.5], rot: [s * 0.35, 0, 0], color: o.earColor ?? c });
      P.add(cone(R * 0.15, R * 0.36, 10), { ...fur, pos: [hx + R * 0.06, hy + R * 0.92, s * R * 0.5], rot: [s * 0.35, 0, 0], color: o.earIn ?? PINK });
    } else if (ear === 'long') {
      P.add(ell(R * 0.2, R * 0.78, R * 0.12), { ...fur, pos: [hx - R * 0.15, hy + R * 1.45, s * R * 0.34], rot: [s * 0.18, 0, 0.12], color: o.earColor ?? c });
      P.add(ell(R * 0.11, R * 0.6, R * 0.07), { ...fur, pos: [hx - R * 0.05, hy + R * 1.45, s * R * 0.34], rot: [s * 0.18, 0, 0.12], color: o.earIn ?? PINK });
    } else if (ear === 'floppy') {
      P.add(ell(R * 0.22, R * 0.55, R * 0.12), { ...fur, pos: [hx - R * 0.05, hy + R * 0.05, s * R * 0.98], rot: [s * 0.25, 0, 0], color: o.earColor ?? c });
    }
  }
  // 꼬리 (뒤쪽 -x)
  const t = o.tail;
  if (t === 'nub') P.add(sph(0.08, 10, 8), { ...fur, pos: [-0.36, 0.25, 0], color: o.tailColor ?? c });
  else if (t === 'pom') P.add(sph(0.12, 12, 9), { ...fur, pos: [-0.38, 0.22, 0], color: WHITE });
  else if (t === 'long') P.add(tube([[-0.3, 0.2, 0], [-0.55, 0.25, 0.1], [-0.6, 0.55, 0.05], [-0.5, 0.75, 0]], 0.045, 16, 8), { ...fur, color: o.tailColor ?? c });
  else if (t === 'bushy' || t === 'ringed') {
    const g = ell(0.3, 0.14, 0.14); deform(g, (v) => { v.y += 0.35 * (v.x + 0.3) * (v.x + 0.3); });
    P.add(g, { ...fur, pos: [-0.55, 0.22, 0.12], rot: [0, -0.5, 0.25], color: c,
      colorFn: t === 'ringed' ? (v) => (Math.sin(v.x * 32) > 0.2 ? (o.ring ?? BLACK) : null) : (v) => (v.x < -0.18 ? (o.tailTip ?? WHITE) : null) });
  }
  return P;
}

// ---------------------------------------------------------------- 네 발로 선 동물 (사자, 하마, 소, 기린, 말, 양, 낙타, 돼지, 코끼리)
function quad(o) {
  const P = new Parts(), c = o.color, fur = { rough: 0.85 };
  const L = o.bodyL ?? 0.9, Hb = o.bodyH ?? 0.5, W = o.bodyW ?? 0.46, legH = o.legH ?? 0.32, legR = o.legR ?? 0.085;
  const by = legH + Hb * 0.42;
  P.add(ell(L / 2, Hb / 2, W / 2), { ...fur, pos: [0, by, 0], color: c, colorFn: o.bodyFn });
  if (o.belly) P.add(ell(L * 0.36, Hb * 0.3, W * 0.42), { ...fur, pos: [0, by - Hb * 0.16, 0], color: o.belly });
  if (o.fluffy) for (let i = 0; i < 16; i++) {      // 양: 몸에 복슬복슬한 덩이
    const a = (i / 16) * Math.PI * 2, b = (i % 3) * 0.5;
    P.add(sph(Hb * 0.26, 10, 8), { ...fur, pos: [Math.cos(a) * L * 0.38, by + Math.sin(b + a) * Hb * 0.25, Math.sin(a) * W * 0.42], color: c });
  }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    P.add(cyl(legR, legR * 1.05, legH + Hb * 0.2, 10), { ...fur, pos: [sx * L * 0.3, (legH + Hb * 0.2) / 2, sz * W * 0.28], color: o.legs ?? c, colorFn: o.legFn });
    if (o.hoof) P.add(cyl(legR * 1.12, legR * 1.15, 0.05, 10), { pos: [sx * L * 0.3, 0.025, sz * W * 0.28], color: o.hoof, rough: 0.5 });
  }
  if (o.hump) for (const [x, k] of o.hump) P.add(ell(L * 0.17, Hb * 0.38 * k, W * 0.3), { ...fur, pos: [x * L, by + Hb * 0.42, 0], color: c });
  // 목과 머리
  const nH = o.neckH ?? 0.12;
  const hx = L / 2 + (o.headX ?? 0.06), hy = by + Hb * 0.25 + nH + (o.headY ?? 0.1);
  if (nH > 0.14) P.add(tube([[L * 0.36, by + Hb * 0.2, 0], [hx - 0.05, hy - 0.12, 0]], o.neckR ?? 0.09, 8, 10), { ...fur, color: c, colorFn: o.neckFn });
  const R = o.headR ?? 0.24;
  P.add(ell(R * (o.headLong ?? 1.05), R * 0.92, R * 0.9), { ...fur, pos: [hx, hy, 0], color: o.head ?? c, colorFn: o.headFn });
  if (o.mane) {           // 사자 갈기, 말 갈기
    if (o.mane === 'lion') { const g = torus(R * 0.95, R * 0.42, 10, 22); P.add(g, { ...fur, pos: [hx - R * 0.15, hy, 0], rot: [0, H, 0], color: o.maneColor }); }
    else P.add(ell(R * 0.9, R * 0.22, R * 0.16), { ...fur, pos: [hx - R * 1.0, hy - R * 0.1, 0], rot: [0, 0, 0.7], color: o.maneColor });
  }
  const sn = o.snoutL ?? 0.55;
  if (sn > 0) {
    P.add(ell(R * sn, R * (o.snoutH ?? 0.5), R * (o.snoutW ?? 0.62)), { ...fur, pos: [hx + R * (0.6 + sn * 0.5), hy - R * 0.3, 0], color: o.snout ?? o.head ?? c });
    if (o.nostrils !== false) for (const s of [-1, 1]) P.add(sph(R * 0.07, 8, 6), { pos: [hx + R * (0.6 + sn * 1.45), hy - R * 0.18, s * R * 0.18], color: o.nostril ?? NOSE, rough: 0.3 });
  }
  if (o.pigNose) P.add(cyl(R * 0.3, R * 0.32, R * 0.25, 16), { pos: [hx + R * 1.0, hy - R * 0.12, 0], rot: [0, 0, H], color: o.pigNose, rough: 0.6 });
  eyes(P, hx, hy, R, { up: 0.25, spread: 0.45, fwd: 0.82 });
  for (const s of [-1, 1]) {
    if (o.ears === 'round') P.add(ell(R * 0.26, R * 0.26, R * 0.1), { ...fur, pos: [hx - R * 0.25, hy + R * 0.8, s * R * 0.55], rot: [s * 0.4, 0, 0], color: o.earColor ?? c });
    else if (o.ears === 'pointy') P.add(cone(R * 0.22, R * 0.5, 10), { ...fur, pos: [hx - R * 0.2, hy + R * 0.9, s * R * 0.45], rot: [s * 0.3, 0, -0.2], color: o.earColor ?? c });
    else if (o.ears === 'side') P.add(ell(R * 0.16, R * 0.38, R * 0.1), { ...fur, pos: [hx - R * 0.1, hy + R * 0.35, s * R * 0.95], rot: [s * 1.1, 0, 0], color: o.earColor ?? c });
    else if (o.ears === 'big') P.add(ell(R * 0.65, R * 0.85, R * 0.1), { ...fur, pos: [hx - R * 0.35, hy + R * 0.1, s * R * 0.95], rot: [s * 0.25, 0.35 * s, 0], color: o.earColor ?? c });
    else if (o.ears === 'flop') P.add(ell(R * 0.28, R * 0.32, R * 0.08), { ...fur, pos: [hx - R * 0.1, hy + R * 0.7, s * R * 0.55], rot: [s * 0.9, 0, 0.6], color: o.earColor ?? c });
    if (o.horns) P.add(tube([[hx - R * 0.2, hy + R * 0.7, s * R * 0.4], [hx - R * 0.2, hy + R * 1.05, s * R * 0.75], [hx + R * 0.05, hy + R * 1.25, s * R * 0.85]], R * 0.08, 10, 6), { color: o.horns, rough: 0.4 });
    if (o.ossicones) { P.add(cyl(R * 0.07, R * 0.07, R * 0.6, 8), { pos: [hx - R * 0.15, hy + R * 1.05, s * R * 0.25], color: o.ossicones }); P.add(sph(R * 0.12, 8, 6), { pos: [hx - R * 0.15, hy + R * 1.36, s * R * 0.25], color: o.ossiconeTip ?? o.ossicones }); }
  }
  if (o.trunk) P.add(tube([[hx + R * 0.8, hy - R * 0.1, 0], [hx + R * 1.3, hy - R * 0.5, 0], [hx + R * 1.35, hy - R * 1.2, 0], [hx + R * 1.6, hy - R * 1.6, 0]], R * 0.2, 18, 10), { ...fur, color: c });
  if (o.tusks) for (const s of [-1, 1]) P.add(tube([[hx + R * 0.75, hy - R * 0.45, s * R * 0.35], [hx + R * 1.1, hy - R * 0.75, s * R * 0.4], [hx + R * 1.35, hy - R * 0.6, s * R * 0.38]], R * 0.07, 10, 6), { color: 0xfff6e2, rough: 0.3 });
  if (o.beard) P.add(cone(R * 0.15, R * 0.5, 8), { ...fur, pos: [hx + R * 0.95, hy - R * 0.85, 0], rot: [Math.PI, 0, 0], color: o.beard });
  // 꼬리
  const tl = o.tail ?? 'thin';
  if (tl === 'thin' || tl === 'tuft') {
    P.add(tube([[-L / 2 + 0.02, by + Hb * 0.15, 0], [-L / 2 - 0.12, by - Hb * 0.1, 0], [-L / 2 - 0.15, by - Hb * 0.45, 0]], 0.025, 10, 6), { ...fur, color: o.tailColor ?? c });
    if (tl === 'tuft') P.add(ell(0.05, 0.09, 0.05), { ...fur, pos: [-L / 2 - 0.15, by - Hb * 0.52, 0], color: o.tuft ?? o.maneColor ?? BLACK });
  } else if (tl === 'curly') P.add(torus(0.06, 0.022, 8, 16, Math.PI * 1.6), { pos: [-L / 2 - 0.05, by + Hb * 0.15, 0], rot: [0, H, 0], color: c });
  else if (tl === 'horse') P.add(ell(0.08, 0.3, 0.08), { ...fur, pos: [-L / 2 - 0.08, by - Hb * 0.1, 0], rot: [0, 0, -0.35], color: o.maneColor ?? c });
  return P;
}

// ---------------------------------------------------------------- 새, 물고기, 그 밖
function owl() {
  const P = new Parts(), f = { rough: 0.8 };
  P.add(ell(0.36, 0.48, 0.36), { ...f, pos: [0, 0.5, 0], color: 0x9a6a42 });
  P.add(ell(0.2, 0.32, 0.27), { ...f, pos: [0.2, 0.44, 0], color: 0xf2dcb4, colorFn: (v) => (Math.sin(v.y * 40) > 0.6 ? 0xd6b88a : null) });
  for (const s of [-1, 1]) {
    P.add(sph(0.13, 14, 10), { pos: [0.27, 0.72, s * 0.15], color: 0xffd84a, rough: 0.3 });
    P.add(sph(0.075, 12, 9), { pos: [0.37, 0.73, s * 0.15], color: BLACK, rough: 0.1 });
    P.add(sph(0.025, 6, 5), { pos: [0.43, 0.77, s * 0.13], color: WHITE });
    P.add(cone(0.07, 0.2, 8), { ...f, pos: [0.0, 0.98, s * 0.2], rot: [s * 0.35, 0, -0.2], color: 0x7a4e2e });
    P.add(ell(0.08, 0.28, 0.2), { ...f, pos: [-0.02, 0.45, s * 0.32], rot: [s * 0.15, 0, 0], color: 0x7a4e2e });
    P.add(ell(0.07, 0.03, 0.05), { pos: [0.18, 0.03, s * 0.12], color: 0xffa93a, rough: 0.4 });
  }
  P.add(cone(0.05, 0.12, 8), { pos: [0.37, 0.6, 0], rot: [0, 0, -H - 0.3], color: 0xffa93a, rough: 0.4 });
  return P;
}
function chick() {
  const P = new Parts(), Y = 0xffd93a;
  P.add(ell(0.34, 0.3, 0.3), { pos: [0, 0.32, 0], color: Y, rough: 0.8 });
  P.add(sph(0.24, 16, 12), { pos: [0.18, 0.68, 0], color: Y, rough: 0.8 });
  eyes(P, 0.18, 0.68, 0.24, { up: 0.15, spread: 0.42 });
  P.add(cone(0.06, 0.15, 8), { pos: [0.46, 0.64, 0], rot: [0, 0, -H], color: 0xff8a1a, rough: 0.4 });
  for (const s of [-1, 1]) {
    P.add(ell(0.16, 0.08, 0.04), { pos: [-0.02, 0.4, s * 0.3], rot: [0, 0, 0.4], color: 0xffc81a, rough: 0.8 });
    P.add(cyl(0.02, 0.02, 0.06, 6), { pos: [0.05, 0.03, s * 0.1], color: 0xff8a1a });
    P.add(ell(0.08, 0.02, 0.06), { pos: [0.1, 0.01, s * 0.1], color: 0xff8a1a });
    P.add(ell(0.05, 0.035, 0.03), { pos: [0.33, 0.6, s * 0.17], color: 0xffa0a0, rough: 0.9 });
  }
  P.add(ell(0.04, 0.09, 0.03), { pos: [0.12, 0.94, 0], rot: [0, 0, -0.3], color: Y });
  return P;
}
function penguin() {
  const P = new Parts(), K = 0x23262e;
  P.add(ell(0.3, 0.5, 0.28), { pos: [0, 0.52, 0], color: K, rough: 0.5 });
  P.add(ell(0.2, 0.4, 0.22), { pos: [0.13, 0.47, 0], color: WHITE, rough: 0.6 });
  P.add(sph(0.22, 16, 12), { pos: [0.04, 1.0, 0], color: K, rough: 0.5 });
  P.add(ell(0.13, 0.13, 0.17), { pos: [0.14, 0.97, 0], color: WHITE, rough: 0.6 });
  eyes(P, 0.04, 1.0, 0.22, { up: 0.12, spread: 0.35, fwd: 0.88 });
  P.add(cone(0.05, 0.14, 8), { pos: [0.3, 0.95, 0], rot: [0, 0, -H], color: 0xffa21a, rough: 0.4 });
  for (const s of [-1, 1]) {
    P.add(ell(0.08, 0.3, 0.05), { pos: [0.0, 0.55, s * 0.3], rot: [s * 0.25, 0, 0.1], color: K, rough: 0.5 });
    P.add(ell(0.1, 0.03, 0.07), { pos: [0.12, 0.02, s * 0.1], color: 0xffa21a, rough: 0.5 });
  }
  return P;
}
function ostrich() {
  const P = new Parts();
  P.add(ell(0.36, 0.25, 0.26), { pos: [0, 0.75, 0], color: 0x2e2a2a, rough: 0.9 });
  P.add(ell(0.16, 0.12, 0.2), { pos: [-0.36, 0.82, 0], color: WHITE, rough: 0.9 });
  P.add(tube([[0.25, 0.8, 0], [0.32, 1.05, 0], [0.3, 1.3, 0], [0.36, 1.45, 0]], 0.04, 14, 8), { color: 0xf0b8a6, rough: 0.8 });
  P.add(sph(0.08, 12, 9), { pos: [0.38, 1.5, 0], color: 0xf0b8a6, rough: 0.8 });
  eyes(P, 0.38, 1.5, 0.08, { r: 0.28, up: 0.2, spread: 0.45, fwd: 0.6 });
  P.add(ell(0.08, 0.025, 0.035), { pos: [0.48, 1.48, 0], color: 0xf2a65a });
  for (const s of [-1, 1]) {
    P.add(tube([[0.02, 0.6, s * 0.1], [0.08, 0.32, s * 0.1], [0.02, 0.04, s * 0.1]], 0.03, 10, 6), { color: 0xf0b8a6 });
    P.add(ell(0.08, 0.03, 0.04), { pos: [0.08, 0.02, s * 0.1], color: 0xe8a090 });
  }
  return P;
}
function whale() {
  const P = new Parts(), B = 0x3d7dd8;
  const body = ell(0.55, 0.32, 0.34); deform(body, (v) => { if (v.x < 0) { const k = 1 + v.x * 0.9; v.y *= k; v.z *= k; v.y += -v.x * 0.15; } });
  P.add(body, { pos: [0, 0.34, 0], color: B, rough: 0.4, colorFn: (v) => (v.y < -0.12 && v.x > -0.3 ? 0xe8f2ff : null) });
  for (const s of [-1, 1]) P.add(ell(0.16, 0.035, 0.12), { pos: [-0.62, 0.48, s * 0.12], rot: [s * 0.3, s * 0.4, 0], color: B, rough: 0.4 });
  for (const s of [-1, 1]) P.add(ell(0.14, 0.03, 0.08), { pos: [0.18, 0.15, s * 0.32], rot: [s * 0.6, 0.4 * s, 0], color: B, rough: 0.4 });
  eyes(P, 0.3, 0.38, 0.25, { r: 0.12, up: 0, spread: 1.05, fwd: 0.5 });
  P.add(cyl(0.025, 0.04, 0.18, 8), { pos: [0.15, 0.74, 0], color: 0xa8dcff, rough: 0.1 });
  for (const s of [-1, 0, 1]) P.add(sph(0.05, 8, 6), { pos: [0.15 + s * 0.06, 0.85 - Math.abs(s) * 0.03, s * 0.08], color: 0xa8dcff, rough: 0.1 });
  return P;
}
function shark() {
  const P = new Parts(), G = 0x7d8fa6;
  const body = ell(0.6, 0.2, 0.2); deform(body, (v) => { if (v.x < 0) { const k = 1 + v.x * 1.2; v.y *= k; v.z *= k; } });
  P.add(body, { pos: [0, 0.3, 0], color: G, rough: 0.45, colorFn: (v) => (v.y < -0.05 ? 0xf0f2f6 : null) });
  P.add(cone(0.12, 0.26, 10), { pos: [-0.02, 0.55, 0], rot: [0, 0, 0.35], scale: [1, 1, 0.3], color: G, rough: 0.45 });
  P.add(cone(0.1, 0.3, 10), { pos: [-0.66, 0.42, 0], rot: [0, 0, 0.6], scale: [1, 1, 0.25], color: G, rough: 0.45 });
  P.add(cone(0.08, 0.2, 10), { pos: [-0.64, 0.2, 0], rot: [0, 0, 2.3], scale: [1, 1, 0.25], color: G, rough: 0.45 });
  for (const s of [-1, 1]) P.add(cone(0.08, 0.22, 8), { pos: [0.15, 0.17, s * 0.18], rot: [s * 1.9, 0, 0.6], scale: [1, 1, 0.3], color: G });
  eyes(P, 0.38, 0.35, 0.18, { r: 0.12, up: 0.1, spread: 0.85, fwd: 0.55 });
  P.add(torus(0.06, 0.012, 6, 12, Math.PI), { pos: [0.5, 0.24, 0], rot: [H, 0, Math.PI], color: 0x4a2a2a });
  return P;
}
function squid() {
  const P = new Parts(), C = 0xffa08c;
  P.add(ell(0.2, 0.36, 0.2), { pos: [0, 0.7, 0], color: C, rough: 0.5 });
  P.add(cone(0.24, 0.22, 4), { pos: [0, 1.05, 0], rot: [0, Math.PI / 4, 0], scale: [1, 1, 0.25], color: C, rough: 0.5 });
  P.add(sph(0.16, 14, 10), { pos: [0, 0.36, 0], color: C, rough: 0.5 });
  eyes(P, 0, 0.4, 0.16, { r: 0.2, up: 0.1, spread: 0.45, fwd: 0.82 });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2, x = Math.cos(a) * 0.1, z = Math.sin(a) * 0.1;
    P.add(tube([[x, 0.3, z], [x * 2.2, 0.15, z * 2.2], [x * 2.8, 0.02, z * 2.8], [x * 3.6, 0.05, z * 3.6]], 0.03, 12, 6), { color: C, rough: 0.5 });
  }
  return P;
}
function frog() {
  const P = new Parts(), G = 0x5fc24a;
  P.add(ell(0.38, 0.24, 0.36), { pos: [0, 0.24, 0], color: G, rough: 0.5 });
  P.add(ell(0.26, 0.14, 0.28), { pos: [0.12, 0.18, 0], color: 0xd8f0a8, rough: 0.6 });
  for (const s of [-1, 1]) {
    P.add(sph(0.12, 14, 10), { pos: [0.18, 0.46, s * 0.18], color: G, rough: 0.5 });
    P.add(sph(0.08, 12, 9), { pos: [0.26, 0.5, s * 0.19], color: WHITE, rough: 0.2 });
    P.add(sph(0.05, 10, 8), { pos: [0.31, 0.51, s * 0.19], color: BLACK, rough: 0.1 });
    P.add(ell(0.22, 0.08, 0.12), { pos: [-0.12, 0.08, s * 0.32], color: G, rough: 0.5 });
    P.add(ell(0.1, 0.03, 0.08), { pos: [0.3, 0.02, s * 0.22], color: G, rough: 0.5 });
  }
  P.add(torus(0.16, 0.012, 6, 16, Math.PI * 0.8), { pos: [0.33, 0.27, 0], rot: [H, 0, Math.PI * 1.1], color: 0x2f6a24 });
  return P;
}
function butterfly() {
  const P = new Parts();
  P.add(ell(0.06, 0.06, 0.4), { pos: [0, 0.35, 0], color: 0x3a2a3a, rough: 0.6 });
  P.add(sph(0.08, 12, 9), { pos: [0, 0.35, 0.42], color: 0x3a2a3a, rough: 0.6 });
  for (const s of [-1, 1]) {
    for (const [z, r, y, col] of [[0.18, 0.32, 0.62, 0xff7ab0], [-0.2, 0.24, 0.5, 0xffb03a]]) {
      const g = ell(r, 0.02, r * 0.8); P.add(g, { pos: [s * r * 0.9, y, z], rot: [0, 0, s * 0.5], color: col, rough: 0.5,
        colorFn: (v) => (Math.hypot(v.x * 1.4 - s * r * 0.2, v.z) < r * 0.28 ? 0xfff3a0 : Math.hypot(v.x, v.z) > r * 0.85 ? 0x7a3a6a : null) });
    }
    P.add(tube([[0, 0.38, 0.48], [s * 0.06, 0.5, 0.6], [s * 0.1, 0.55, 0.66]], 0.008, 8, 4), { color: 0x3a2a3a });
    P.add(sph(0.022, 6, 5), { pos: [s * 0.1, 0.55, 0.66], color: 0x3a2a3a });
  }
  return P;
}

// ---------------------------------------------------------------- 과일·채소
/** 둥근 열매: 몸 + 꼭지 + 잎 + 꽃받침 */
function round(o) {
  const P = new Parts();
  const g = sph(1, 24, 18);
  deform(g, (v) => {
    const a = Math.atan2(v.z, v.x);
    let k = 1 + (o.ribs ? o.ribs[1] * Math.cos(a * o.ribs[0]) * (1 - v.y * v.y) : 0);
    if (o.dimple) k *= 1 - o.dimple * Math.exp(-(1 - v.y) * 6) * (v.y > 0 ? 1 : 0);
    if (o.lumpy) k *= 1 + o.lumpy * Math.sin(v.x * 7 + v.y * 5) * Math.sin(v.z * 6 - v.y * 3);
    if (o.taper) k *= 1 + o.taper * v.y;      // 아래가 좁다 (사과)
    v.x *= (o.sx ?? 1) * k; v.z *= (o.sz ?? 1) * k; v.y *= o.sy ?? 0.92;
    if (o.point) v.y += o.point * Math.max(0, -v.y) ** 3;     // 아래가 뾰족
  });
  P.add(g, { pos: [0, o.sy ?? 0.92, 0], color: o.color, rough: o.rough ?? 0.4, colorFn: o.fn });
  const top = (o.sy ?? 0.92) * 2 - (o.dimple ? o.dimple * 0.9 : 0);
  if (o.stem) P.add(cyl(0.035, 0.05, o.stem, 8), { pos: [0, top + o.stem / 2 - 0.02, 0], rot: [0, 0, 0.15], color: o.stemColor ?? 0x6a4a2a, rough: 0.8 });
  if (o.leaf) P.add(ell(0.22, 0.025, 0.1), { pos: [0.14, top + (o.stem ?? 0) * 0.6, 0.04], rot: [0.3, 0.4, 0.35], color: 0x4aa83a, rough: 0.6 });
  if (o.calyx) for (let i = 0; i < o.calyx; i++) {
    const a = (i / o.calyx) * Math.PI * 2;
    const cl = o.calyxLen ?? 0.2;
    P.add(ell(cl, 0.03, cl * 0.35), { pos: [Math.cos(a) * cl * 0.7, top + 0.01, Math.sin(a) * cl * 0.7], rot: [0, -a, -0.35], color: o.calyxColor ?? 0x3f9b3a, rough: 0.6 });
  }
  return P;
}
function grapes() {
  const P = new Parts(), C = 0x7b3fa8;
  const rows = [[0, 1.2, 1], [1.02, 1.12, 4], [0.98, 1.0, 6], [0.86, 0.86, 7], [0.7, 0.72, 6], [0.52, 0.58, 5], [0.34, 0.44, 3], [0.12, 0.3, 1]];
  for (const [rr, y, n] of rows) for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + y * 2.3, r = rr * 0.22;
    P.add(sph(0.12, 12, 9), { pos: [Math.cos(a) * r, y * 0.9, Math.sin(a) * r], color: (i + n) % 3 ? C : 0x8e52bd, rough: 0.25 });
  }
  P.add(tube([[0, 1.1, 0], [0.02, 1.25, 0], [0.08, 1.33, 0]], 0.025, 8, 5), { color: 0x6a4a2a, rough: 0.8 });
  P.add(ell(0.22, 0.02, 0.16), { pos: [0.16, 1.25, 0.05], rot: [0.2, 0.3, 0.3], color: 0x4aa83a, rough: 0.6 });
  return P;
}
function carrot() {
  const P = new Parts();
  const g = cone(0.2, 0.95, 16); deform(g, (v) => { v.x *= 1 + 0.06 * Math.sin(v.y * 30); });
  P.add(g, { pos: [0, 0.48, 0], rot: [0, 0, Math.PI], color: 0xff8a1a, rough: 0.5 });
  for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; P.add(ell(0.05, 0.3, 0.03), { pos: [Math.cos(a) * 0.06, 1.18, Math.sin(a) * 0.06], rot: [Math.sin(a) * 0.4, 0, -Math.cos(a) * 0.4], color: 0x3faa3a, rough: 0.6 }); }
  return P;
}
function pepper() {
  const P = new Parts();
  P.add(tube([[-0.05, 1.0, 0], [0.02, 0.7, 0], [0.12, 0.35, 0], [0.32, 0.12, 0], [0.48, 0.1, 0]], 0.09, 20, 10), { color: 0xe0261c, rough: 0.25 });
  deform(P.list[0], (v) => { const t = Math.max(0, Math.min(1, (1.05 - v.y) / 1)); v.z *= 1 - 0.55 * t * t; });
  P.add(ell(0.11, 0.05, 0.11), { pos: [-0.05, 1.03, 0], color: 0x3f9b3a, rough: 0.6 });
  P.add(cyl(0.025, 0.03, 0.14, 6), { pos: [-0.06, 1.12, 0], rot: [0, 0, 0.3], color: 0x3f9b3a });
  return P;
}
function eggplant() {
  const P = new Parts();
  const g = sph(1, 20, 16); deform(g, (v) => { const k = 0.55 + 0.45 * (1 - (v.y + 1) / 2); v.x *= 0.32 * (0.6 + k); v.z *= 0.32 * (0.6 + k); v.y *= 0.62; v.x += 0.12 * v.y * v.y; });
  P.add(g, { pos: [0, 0.62, 0], color: 0x5b2a78, rough: 0.2 });
  P.add(ell(0.16, 0.06, 0.16), { pos: [0.12, 1.2, 0], color: 0x3f8a3a, rough: 0.6 });
  P.add(cyl(0.03, 0.04, 0.16, 6), { pos: [0.13, 1.3, 0], color: 0x3f8a3a });
  return P;
}
function mushroom() {
  const P = new Parts();
  P.add(cyl(0.16, 0.2, 0.5, 14), { pos: [0, 0.25, 0], color: 0xf6efe0, rough: 0.7 });
  const g = sph(0.5, 22, 12); deform(g, (v) => { v.y = Math.max(v.y, 0) * 0.8; });
  P.add(g, { pos: [0, 0.48, 0], color: 0xe2342a, rough: 0.4, colorFn: (v) => { const d = [[0.2, 0.3, 0.1], [-0.15, 0.32, 0.2], [0.05, 0.38, -0.25], [-0.3, 0.15, -0.2], [0.3, 0.12, -0.25], [0.32, 0.18, 0.28], [-0.25, 0.2, 0.32], [0.0, 0.1, 0.45], [-0.42, 0.08, 0.05]]; return d.some(([x, y, z]) => Math.hypot(v.x - x, v.y - y, v.z - z) < 0.09) ? 0xffffff : null; } });
  return P;
}
function strawberry() {
  const P = new Parts();
  const g = sph(1, 20, 16); deform(g, (v) => { const k = 0.55 + 0.45 * (v.y + 1) / 2; v.x *= 0.42 * k; v.z *= 0.42 * k; v.y *= 0.5; });
  P.add(g, { pos: [0, 0.5, 0], color: 0xe8202c, rough: 0.35, colorFn: (v) => (Math.sin(v.x * 60) * Math.sin(v.y * 60) * Math.sin(v.z * 60) > 0.55 ? 0xffe07a : null) });
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; P.add(ell(0.14, 0.02, 0.05), { pos: [Math.cos(a) * 0.12, 0.98, Math.sin(a) * 0.12], rot: [0, -a, -0.3], color: 0x3f9b3a, rough: 0.6 }); }
  P.add(cyl(0.02, 0.025, 0.12, 6), { pos: [0, 1.04, 0], color: 0x3f9b3a });
  return P;
}
function acorn() {
  const P = new Parts();
  const nut = sph(1, 18, 14); deform(nut, (v) => { v.x *= 0.32; v.z *= 0.32; v.y *= 0.42; if (v.y < 0) { v.x *= 1 + v.y * 0.5; v.z *= 1 + v.y * 0.5; } });
  P.add(nut, { pos: [0, 0.46, 0], color: 0xb87a3a, rough: 0.35 });
  const cap = sph(0.36, 18, 10); deform(cap, (v) => { v.y = Math.max(v.y, -0.05) * 0.55; });
  P.add(cap, { pos: [0, 0.74, 0], color: 0x7a5232, rough: 0.9, colorFn: (v) => ((Math.sin(v.x * 50) + Math.sin(v.z * 50)) > 1 ? 0x5e3e24 : null) });
  P.add(cyl(0.03, 0.04, 0.14, 6), { pos: [0, 0.98, 0], rot: [0, 0, 0.2], color: 0x5e3e24 });
  return P;
}
function chestnut() {
  const P = new Parts();
  const g = sph(1, 20, 16); deform(g, (v) => { v.x *= 0.45; v.z *= 0.28; v.y *= 0.4; if (v.y > 0) { v.x *= 1 - v.y * 0.55; } });
  P.add(g, { pos: [0, 0.4, 0], color: 0x7a3e1e, rough: 0.3, colorFn: (v) => (v.y < -0.2 ? 0xd8b48a : null) });
  P.add(cone(0.04, 0.1, 6), { pos: [0, 0.84, 0], color: 0xd8b48a });
  return P;
}
function onion() {
  const P = new Parts();
  const g = sph(1, 20, 16); deform(g, (v) => { v.x *= 0.45; v.z *= 0.45; v.y *= 0.42; if (v.y > 0) { const k = 1 - v.y * 0.6; v.x *= k; v.z *= k; v.y *= 1.4; } });
  P.add(g, { pos: [0, 0.42, 0], color: 0xd8984a, rough: 0.35, colorFn: (v) => (Math.sin(Math.atan2(v.z, v.x) * 10) > 0.85 ? 0xb8783a : null) });
  P.add(cone(0.05, 0.25, 8), { pos: [0, 1.0, 0], color: 0xc8883a });
  for (let i = 0; i < 6; i++) { const a = i; P.add(cyl(0.006, 0.006, 0.08, 4), { pos: [Math.cos(a) * 0.05, 0.02, Math.sin(a) * 0.05], rot: [Math.sin(a) * 0.6, 0, Math.cos(a) * 0.6], color: 0xe8d8b8 }); }
  return P;
}
function walnut() {
  return round({ color: 0xb88a52, sx: 0.95, sy: 0.85, sz: 0.85, lumpy: 0.08, rough: 0.9,
    fn: (v) => (Math.abs(v.z) < 0.04 || Math.sin(v.x * 22 + Math.sin(v.y * 9) * 2) * Math.sin(v.y * 19) > 0.5 ? 0x8a6232 : null) });
}
function greenOnion() {
  const P = new Parts();
  P.add(cyl(0.07, 0.07, 0.5, 10), { pos: [0, 0.25, 0], color: 0xf4f6ea, rough: 0.5 });
  for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2; P.add(tube([[0, 0.45, 0], [Math.cos(a) * 0.08, 0.9, Math.sin(a) * 0.08], [Math.cos(a) * 0.25, 1.35, Math.sin(a) * 0.25]], 0.04, 12, 8), { color: 0x4cb83a, rough: 0.5 }); }
  for (let i = 0; i < 7; i++) { const a = i * 0.9; P.add(cyl(0.006, 0.006, 0.12, 4), { pos: [Math.cos(a) * 0.04, 0.0, Math.sin(a) * 0.04], rot: [Math.sin(a) * 0.9, 0, Math.cos(a) * 0.9], color: 0xe8e0c8 }); }
  return P;
}

export const LIVING = {
  // 앉은 동물
  bear: () => sitter({ color: 0x9a6438, belly: 0xd8b088, ears: 'round', tail: 'nub' }),
  panda: () => sitter({ color: 0xf6f4ee, body: 0xf6f4ee, arms: 0x26262a, feet: 0x26262a, earColor: 0x26262a, earIn: 0x26262a, belly: 0xf6f4ee, muzzle: 0xffffff, patches: 0x26262a, ears: 'round', tail: 'nub' }),
  rabbit: () => sitter({ color: 0xf4eee8, belly: 0xffffff, ears: 'long', tail: 'pom', nose: 0xff7a9a, muzzle: 0xffffff }),
  cat: () => sitter({ color: 0xf2a04a, belly: 0xfff2dc, ears: 'pointy', tail: 'long', nose: 0xff8a9a, muzzle: 0xfff2dc, headR: 0.38 }),
  dog: () => sitter({ color: 0xe8c48a, belly: 0xfff4e0, ears: 'floppy', earColor: 0x9a6a3a, tail: 'nub', snout: true, muzzle: 0xfff4e0 }),
  raccoon: () => sitter({ color: 0x8e8a86, belly: 0xd8d4ce, mask: 0x2e2c2c, ears: 'round', earIn: 0xffffff, tail: 'ringed', muzzle: 0xf4f0ea }),
  fox: () => sitter({ color: 0xf07a28, belly: 0xffffff, ears: 'pointy', earIn: 0xffffff, tail: 'bushy', snout: true, muzzle: 0xffffff, cheeks: 0xffffff, feet: 0x3a2a2a, arms: 0xf07a28 }),
  // 네 발로 선 동물
  lion: () => quad({ color: 0xf2b84a, mane: 'lion', maneColor: 0xb8622a, ears: 'round', tail: 'tuft', snoutL: 0.4, snout: 0xffe0a8, headR: 0.26 }),
  hippo: () => quad({ color: 0x9a8aa8, bodyL: 1.0, bodyH: 0.56, legH: 0.18, legR: 0.11, headR: 0.3, headX: 0.12, headY: -0.08, snoutL: 0.75, snoutH: 0.62, snoutW: 0.85, ears: 'round', tail: 'thin', nostril: 0x5a4a68 }),
  cow: () => quad({ color: 0xffffff, bodyFn: (v) => ((Math.sin(v.x * 9) + Math.sin(v.z * 11 + v.y * 6)) > 1.1 ? 0x2e2a2a : null), ears: 'side', horns: 0xf0e6c8, snout: 0xffb8c2, nostril: 0x9a5a62, hoof: 0x3a3030, tail: 'tuft', tuft: 0x2e2a2a }),
  giraffe: () => quad({ color: 0xf4c25a, bodyL: 0.7, bodyH: 0.42, legH: 0.6, legR: 0.06, neckH: 0.8, neckR: 0.07, headR: 0.18, headLong: 1.3, snoutL: 0.4, ossicones: 0x8a5a2a, ears: 'side',
    bodyFn: (v) => (Math.sin(v.x * 18) * Math.sin(v.z * 18 + v.y * 9) > 0.25 ? 0xb06a2a : null), neckFn: (v) => (Math.sin(v.y * 22) * Math.sin(v.x * 12) > 0.2 ? 0xb06a2a : null), tail: 'tuft', tuft: 0x5a3a1a }),
  horse: () => quad({ color: 0xa8683a, legH: 0.5, legR: 0.07, neckH: 0.3, headR: 0.2, headLong: 1.4, snoutL: 0.55, mane: 'horse', maneColor: 0x3e2a1e, ears: 'pointy', hoof: 0x3a2a22, tail: 'horse' }),
  sheep: () => quad({ color: 0xf6f2e8, fluffy: true, legs: 0x3a3232, head: 0x3a3232, snout: 0x3a3232, ears: 'side', earColor: 0x3a3232, headR: 0.22, tail: 'nub', legR: 0.06 }),
  camel: () => quad({ color: 0xd8a868, legH: 0.55, legR: 0.06, neckH: 0.32, headR: 0.17, headLong: 1.35, snoutL: 0.5, hump: [[-0.12, 1], [0.15, 0.9]], ears: 'round', tail: 'tuft', tuft: 0x8a6a3a }),
  pig: () => quad({ color: 0xffb0c0, bodyL: 0.85, legH: 0.18, legR: 0.08, headR: 0.27, headY: -0.05, snoutL: 0, pigNose: 0xff8aa2, ears: 'flop', tail: 'curly' }),
  elephant: () => quad({ color: 0x9aa4b0, bodyL: 0.95, bodyH: 0.62, legH: 0.32, legR: 0.12, headR: 0.32, headX: 0.12, headY: 0.05, snoutL: 0, ears: 'big', trunk: true, tusks: true, tail: 'thin' }),
  // 새, 바다, 그 밖
  owl, chick, penguin, ostrich, whale, shark, squid, frog, butterfly,
  // 과일·채소
  apple: () => round({ color: 0xd8202a, sx: 1, sy: 0.95, dimple: 0.22, taper: 0.18, stem: 0.3, leaf: true, fn: (v) => (v.y > 0.35 && Math.sin(v.x * 26 + v.z * 9) > 0.7 ? 0xf05040 : null) }),
  tomato: () => { const P = round({ color: 0xf2361e, sy: 0.72, dimple: 0.06, calyx: 6, calyxLen: 0.3, calyxColor: 0x2f9a2a, ribs: [6, 0.05], rough: 0.25 }); P.add(cyl(0.04, 0.05, 0.12, 8), { pos: [0, 1.48, 0], color: 0x2f9a2a }); return P; },
  persimmon: () => round({ color: 0xff7a1a, sy: 0.74, calyx: 4, calyxColor: 0x6a8a3a, ribs: [4, 0.05] }),
  tangerine: () => round({ color: 0xff9a1a, sy: 0.8, stem: 0.08, stemColor: 0x3f8a3a, leaf: true, rough: 0.6, fn: (v) => (Math.sin(v.x * 70) * Math.sin(v.z * 70) > 0.8 ? 0xf08a10 : null) }),
  plum: () => round({ color: 0x9a2050, sy: 0.92, stem: 0.14, dimple: 0.06, fn: (v) => (v.x > 0.5 && v.y > 0 ? 0xc03a6a : null) }),
  watermelon: () => round({ color: 0x3aa84a, sx: 1.15, sy: 0.9, sz: 1.0, stem: 0.12, fn: (v) => (Math.sin(Math.atan2(v.z, v.x) * 9 + Math.sin(v.y * 8) * 0.8) > 0.25 ? 0x1e6a2a : null) }),
  pumpkin: () => round({ color: 0xff8a1a, sx: 1.15, sy: 0.72, sz: 1.15, ribs: [10, 0.09], stem: 0.22, stemColor: 0x5a7a2a }),
  potato: () => round({ color: 0xc8a06a, sx: 1.2, sy: 0.65, sz: 0.85, lumpy: 0.08, rough: 0.9, fn: (v) => (Math.sin(v.x * 23) * Math.sin(v.y * 17) * Math.sin(v.z * 19) > 0.85 ? 0x8a6a3a : null) }),
  garlic: () => { const P = round({ color: 0xf6f0e4, sy: 0.75, ribs: [8, 0.07], rough: 0.6, fn: (v) => (Math.sin(Math.atan2(v.z, v.x) * 8) > 0.9 ? 0xe8c8d8 : null) }); P.add(cone(0.08, 0.35, 8), { pos: [0, 1.6, 0], color: 0xe8e0cc, rough: 0.7 }); return P; },
  grapes, carrot, pepper, eggplant, mushroom, strawberry, acorn, chestnut, onion, walnut, greenOnion,
};
