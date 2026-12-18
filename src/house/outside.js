// Outside the glass: teak terrace platform, infinity pool (animated water surface, knife edge, catch basin), lower deck,
// garden terrain (flat garden -> cliff to the sea in the south + west, hills north + east), low stone garden walls, cliff-edge
// glass balustrades, travertine entry path, planters, and procedural tropical plants (palms, bananas, agaves, shrubs).
import * as THREE from '../../lib/three/build/three.module.js';
import { mat } from '../look/materials.js';
import { OUTSIDE } from '../layout.js';
import { mergeVertices } from '../../lib/three/addons/utils/BufferGeometryUtils.js';
import { rng, rectSubAll } from './builder.js';
import { face } from './walls.js';
import { railing } from './stairs.js';

const T = OUTSIDE.terrace, POOL = OUTSIDE.pool;
const DECK_Y = T.y;                  // -0.05
const WATER_Y = -0.115;
const KNIFE_Y = -0.13;
const LEAF = 'plant_leaf';

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
function vnoise(x, z) { // cheap smooth value noise
  const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi;
  const h = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  return (h(xi, zi) * (1 - u) + h(xi + 1, zi) * u) * (1 - v) + (h(xi, zi + 1) * (1 - u) + h(xi + 1, zi + 1) * u) * v;
}
export function terrainHeight(x, z) {
  const wob = 2.5 * (vnoise(x * 0.07 + 3, z * 0.07) - 0.5);
  const drop = Math.max(smooth(-24.5 + wob, -44 + wob, x), smooth(18.4 + wob * 0.2, 30 + wob, z));
  let y = -0.1 - drop * 18 - 3 * drop * (vnoise(x * 0.09, z * 0.09) - 0.5);
  const hill = Math.max(smooth(-26, -60, z), smooth(32, 62, x)) * (1 - drop);
  y += hill * (5 + 4 * vnoise(x * 0.05, z * 0.05));
  const garden = 1 - Math.max(drop, smooth(0, 1, hill * 4));
  const far = smooth(16, 26, Math.hypot(x / 1.3, z));
  y += 0.25 * (vnoise(x * 0.12 + 7, z * 0.12) - 0.5) * garden * far;
  return y;
}

export function buildOutside(ctx) {
  const { B, Q, lights } = ctx;
  const detail = Q ? Q.decorDetail : 1;
  const R = rng(4242);

  // ---------------------------------------------------------------- terrace platform + deck
  const P = { x0: POOL.x0 - 0.35, x1: POOL.x1 + 0.35, z0: POOL.z0 - 0.35, z1: POOL.z1 };       // pool + coping
  const LZ = { x0: P.x0, x1: P.x1, z0: POOL.z1, z1: T.z1 };                                    // infinity-edge zone
  const plat = { x0: T.x0, x1: T.x1, z0: 8.0, z1: T.z1 };
  // retaining sides of the platform (stone), down into the falling ground
  face(B, 'stone_travertine', 'x', -1, plat.x0, plat.z0, plat.z1, -3.0, DECK_Y);
  face(B, 'stone_travertine', 'x', 1, plat.x1, plat.z0, plat.z1, -3.0, DECK_Y);
  face(B, 'stone_travertine', 'z', 1, plat.z1, plat.x0, LZ.x0, -3.0, DECK_Y);
  face(B, 'stone_travertine', 'z', 1, plat.z1, LZ.x1, plat.x1, -3.0, DECK_Y);
  face(B, 'stone_travertine', 'z', 1, plat.z1, LZ.x0, LZ.x1, -3.0, -0.75);
  // deck (teak) everywhere except pool + infinity zone
  for (const q of rectSubAll([plat], [{ ...P, z1: T.z1 + 1 }])) {
    B.box('deck_teak', [q.x0, DECK_Y - 0.06, q.z0], [q.x1, DECK_Y, q.z1], { skip: { ny: true } });
  }
  // coping (travertine) N / W / E
  B.box('stone_travertine', [P.x0, DECK_Y - 0.06, P.z0], [P.x1, DECK_Y + 0.004, POOL.z0], { skip: { ny: true } });
  B.box('stone_travertine', [P.x0, DECK_Y - 0.06, POOL.z0], [POOL.x0, DECK_Y + 0.004, POOL.z1], { skip: { ny: true } });
  B.box('stone_travertine', [POOL.x1, DECK_Y - 0.06, POOL.z0], [P.x1, DECK_Y + 0.004, POOL.z1], { skip: { ny: true } });
  // pool shell
  const yF = -1.45;
  face(B, 'pool_tile', 'y', 1, yF, POOL.x0, POOL.x1, POOL.z0, POOL.z1);
  face(B, 'pool_tile', 'z', 1, POOL.z0, POOL.x0, POOL.x1, yF, DECK_Y);
  face(B, 'pool_tile', 'x', 1, POOL.x0, POOL.z0, POOL.z1, yF, DECK_Y);
  face(B, 'pool_tile', 'x', -1, POOL.x1, POOL.z0, POOL.z1, yF, DECK_Y);
  face(B, 'pool_tile', 'z', -1, POOL.z1, POOL.x0, POOL.x1, yF, KNIFE_Y);
  const kz1 = POOL.z1 + 0.15;
  face(B, 'pool_tile', 'y', 1, KNIFE_Y, POOL.x0, POOL.x1, POOL.z1, kz1);
  face(B, 'pool_tile', 'z', 1, kz1, POOL.x0, POOL.x1, -0.62, KNIFE_Y);
  // infinity zone retaining sides (from deck level down to lower deck)
  face(B, 'stone_travertine', 'x', 1, LZ.x0, LZ.z0, LZ.z1, -0.75, DECK_Y);
  face(B, 'stone_travertine', 'x', -1, LZ.x1, LZ.z0, LZ.z1, -0.75, DECK_Y);
  B.box('stone_travertine', [LZ.x0, DECK_Y - 0.06, LZ.z0], [POOL.x0, DECK_Y + 0.004, kz1], { skip: { ny: true } });
  B.box('stone_travertine', [POOL.x1, DECK_Y - 0.06, LZ.z0], [LZ.x1, DECK_Y + 0.004, kz1], { skip: { ny: true } });
  // catch basin
  const bz0 = kz1, bz1 = kz1 + 0.6;
  face(B, 'pool_tile', 'y', 1, -0.62, POOL.x0, POOL.x1, bz0, bz1);
  face(B, 'pool_tile', 'z', -1, bz1, POOL.x0, POOL.x1, -0.62, -0.45);
  B.box('stone_travertine', [LZ.x0, -0.75, bz1], [LZ.x1, -0.45, bz1 + 0.15]);
  face(B, 'pool_tile', 'x', 1, POOL.x0, bz0, bz1, -0.62, -0.45);
  face(B, 'pool_tile', 'x', -1, POOL.x1, bz0, bz1, -0.62, -0.45);
  // lower deck
  B.box('deck_teak', [LZ.x0, -0.81, bz1 + 0.15], [LZ.x1, -0.75, LZ.z1], { skip: { ny: true } });
  // static water: spill sheet over the knife edge + basin
  B.setOpts('water_pool', { castShadow: false, renderOrder: 1 });
  face(B, { key: 'glass_frosted', ov: { color: 0x9fd3dc, opacity: 0.45 } }, 'z', 1, kz1 + 0.012, POOL.x0, POOL.x1, -0.5, WATER_Y); // spill sheet
  face(B, 'water_pool', 'y', 1, -0.5, POOL.x0, POOL.x1, kz1 + 0.012, bz1);
  // submerged steps (west end) + pool lights
  for (let k = 0; k < 3; k++) {
    const y = -0.35 - k * 0.3;
    B.box('pool_tile', [POOL.x0, yF, POOL.z0 + 0.0], [POOL.x0 + 0.45 * (3 - k), y, POOL.z0 + 2.2], { skip: { ny: true, nx: true, nz: true } });
  }
  for (let x = POOL.x0 + 3; x < POOL.x1 - 1; x += 5) {
    B.box({ key: 'bulb_warm', ov: { emissive: 0x9fe8ff, emissiveIntensity: 3 } }, [x - 0.12, -0.78, POOL.z0], [x + 0.12, -0.66, POOL.z0 + 0.008]);
    lights.push({ kind: 'pool', room: null, level: 0, pos: { x, y: -0.72, z: POOL.z0 + 0.1 } });
  }
  // cliff-edge glass balustrades (terrace south edges outside the infinity zone + garden edges)
  railing(ctx, [T.x0, T.z1 - 0.06], [LZ.x0, T.z1 - 0.06], DECK_Y, { inward: -1, noClip: true });
  railing(ctx, [LZ.x1, T.z1 - 0.06], [T.x1, T.z1 - 0.06], DECK_Y, { inward: -1, noClip: true });
  railing(ctx, [LZ.x0, T.z1 - 0.06], [LZ.x1, T.z1 - 0.06], -0.75, { inward: -1, noClip: true });
  railing(ctx, [-24, -6], [-24, 18], -0.1, { inward: 1, noClip: true });
  railing(ctx, [-24, 18.2], [T.x0, 18.2], -0.1, { inward: -1, noClip: true });
  railing(ctx, [T.x1, 18.2], [30, 18.2], -0.1, { inward: -1, noClip: true });

  // ---------------------------------------------------------------- animated pool water surface
  const water = makeWater(ctx, Q);

  // ---------------------------------------------------------------- terrain (2 m grid aligned with house + terrace edges)
  const ext = 64, step = 2;
  const N = ext * 2 / step;
  const hgt = [];
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) hgt.push(terrainHeight(-ext + i * step, -ext + j * step));
  const grass = [], rock = [];
  const hole = (x, z) => (x > -12 && x < 12 && z > -8 && z < 8) || (x > T.x0 && x < T.x1 && z > 8 && z < T.z1);
  const H = (i, j) => hgt[j * (N + 1) + i];
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x0 = -ext + i * step, z0 = -ext + j * step, x1 = x0 + step, z1 = z0 + step;
    if (hole((x0 + x1) / 2, (z0 + z1) / 2)) continue;
    const a = [x0, H(i, j), z0], b = [x1, H(i + 1, j), z0], c = [x1, H(i + 1, j + 1), z1], d = [x0, H(i, j + 1), z1];
    for (const tri of [[a, d, c], [a, c, b]]) {
      const e1 = [tri[1][0] - tri[0][0], tri[1][1] - tri[0][1], tri[1][2] - tri[0][2]];
      const e2 = [tri[2][0] - tri[0][0], tri[2][1] - tri[0][1], tri[2][2] - tri[0][2]];
      const ny = e1[2] * e2[0] - e1[0] * e2[2];
      const l = Math.hypot(e1[1] * e2[2] - e1[2] * e2[1], ny, e1[0] * e2[1] - e1[1] * e2[0]);
      const ym = (tri[0][1] + tri[1][1] + tri[2][1]) / 3;
      (ny / l > 0.55 || ym > -4 ? grass : rock).push(...tri[0], ...tri[1], ...tri[2]);
    }
  }
  smoothTris(B, 'garden_grass', grass);
  smoothTris(B, { key: 'wall_stone', ov: { color: 0x6e6252, roughness: 0.95 } }, rock);

  // ---------------------------------------------------------------- garden walls, path, entry
  const gw = (x0, z0, x1, z1) => {
    B.box('wall_stone', [x0, -0.6, z0], [x1, 1.05, z1], { skip: { ny: true } });
    B.box('stone_travertine', [x0 - 0.03, 1.05, z0 - 0.03], [x1 + 0.03, 1.12, z1 + 0.03]);
  };
  gw(-24, -24.35, -2.6, -24); gw(2.6, -24.35, 30.35, -24);
  gw(30, -24, 30.35, 18.2); gw(-24.35, -24, -24, -6);
  // gate pillars
  for (const x of [-3.0, 2.6]) B.box('wall_stone', [x, -0.2, -24.5], [x + 0.4, 1.6, -23.85]);
  // entry forecourt + stepping pavers to the gate
  B.box('stone_travertine', [-2.6, -0.16, -10.0], [2.6, -0.03, -8.15]);
  for (let z = -10.12; z > -23.8; z -= 1.0) B.box('stone_travertine', [-0.9, -0.16, z - 0.9], [0.9, -0.05, z]);
  // driveway band (darker stone) beside the path
  B.box({ key: 'wall_stone', ov: { color: 0x6f6a63, roughness: 0.85 } }, [3.4, -0.15, -23.9], [9.4, -0.07, -10.4], { skip: { ny: true } });
  // terrace planters
  const planter = (x0, z0, x1, z1, h) => {
    B.box('stone_travertine', [x0, DECK_Y, z0], [x1, DECK_Y + h, z1], { skip: { py: true, ny: true } });
    B.box('stone_travertine', [x0, DECK_Y + h - 0.02, z0], [x1, DECK_Y + h, z0 + 0.06]); B.box('stone_travertine', [x0, DECK_Y + h - 0.02, z1 - 0.06], [x1, DECK_Y + h, z1]);
    B.box('stone_travertine', [x0, DECK_Y + h - 0.02, z0], [x0 + 0.06, DECK_Y + h, z1]); B.box('stone_travertine', [x1 - 0.06, DECK_Y + h - 0.02, z0], [x1, DECK_Y + h, z1]);
    face(B, 'soil', 'y', 1, DECK_Y + h - 0.06, x0 + 0.06, x1 - 0.06, z0 + 0.06, z1 - 0.06);
    return DECK_Y + h - 0.06;
  };
  const pA = planter(8.3, 8.7, 13.7, 9.5, 0.5);
  const pB = planter(-13.85, 9.4, -12.75, 17.3, 0.55);

  // ---------------------------------------------------------------- plants
  const k = detail;
  const palms = [
    [-13.3, 10.2, pB, 8.2], [-13.3, 14.6, pB, 6.6], [-13.4, 16.9, pB, 9.0], [-19.5, -1.5, -0.1, 8.5], [-20.5, 9.5, -0.1, 7.4],
    [-17.5, -14, -0.1, 9.2], [12.0, 16.8, DECK_Y, 7.0], [19.5, 11, -0.1, 8.0], [24, -5, -0.1, 9.5], [-8.5, -16.5, -0.1, 7.6],
    [9.5, -17.5, -0.1, 8.4], [21, -18.5, -0.1, 7.2], [26.5, 8, -0.1, 6.8],
  ];
  const nPalm = Math.max(5, Math.round(palms.length * Math.min(1, 0.35 + k * 0.65)));
  for (let i = 0; i < nPalm; i++) palm(B, R, palms[i][0], palms[i][2], palms[i][1], palms[i][3], k);
  const bananas = [[13.2, 1.6], [13.3, -4.2], [-13.0, -5.6], [-3.1, -10.6], [4.2, -10.7], [13.3, 6.2], [-14.5, -9.5], [16, -10]];
  for (let i = 0; i < Math.round(bananas.length * Math.min(1, 0.4 + k * 0.6)); i++) banana(B, R, bananas[i][0], -0.1, bananas[i][1]);
  for (let x = 8.8; x < 13.4; x += 1.1) agave(B, R, x + (R() - 0.5) * 0.2, pA, 9.1 + (R() - 0.5) * 0.15, 0.45 + R() * 0.2);
  for (const [x, z] of [[-2.2, -12.0], [2.3, -13.4], [-2.4, -15.9], [2.2, -18.2], [-2.3, -20.6]]) agave(B, R, x, -0.1, z, 0.55 + R() * 0.25);
  // hedges along the garden walls + loose shrubs
  const shrubM = { key: LEAF, ov: { color: 0x2c4a26, roughness: 0.8 } };
  _shrubDetail = k >= 0.6 ? 2 : 1;
  const hedgeStep = k >= 0.6 ? 1.2 : 2.0;
  for (let x = -23.3; x < 29.5; x += hedgeStep) if (Math.abs(x) > 3.4) shrub(B, R, shrubM, x, -23.2, 0.75 + R() * 0.3);
  for (let z = -23; z < 17.5; z += hedgeStep) shrub(B, R, shrubM, 29.2, z, 0.7 + R() * 0.35);
  for (let z = -23; z < -6.5; z += hedgeStep) shrub(B, R, shrubM, -23.2, z, 0.7 + R() * 0.3);
  for (const [x, z] of [[-14, -2], [-14.8, 3], [14.6, -1], [15.2, 4.8], [-6, -9.4], [6.5, -9.6], [-10, -9.3], [10.5, -9.2], [-16, 15], [17, 15.5]]) shrub(B, R, shrubM, x, z, 0.6 + R() * 0.5);

  return { water, update(dt) { water.update(dt); } };
}

/** Indexed-by-position smooth shading for terrain triangles. */
function smoothTris(B, m, arr) {
  if (!arr.length) return;
  const map = new Map(), pos = [], idx = [];
  for (let i = 0; i < arr.length; i += 3) {
    const key = arr[i].toFixed(2) + ',' + arr[i + 2].toFixed(2);
    let v = map.get(key);
    if (v === undefined) { v = pos.length / 3; map.set(key, v); pos.push(arr[i], arr[i + 1], arr[i + 2]); }
    idx.push(v);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  const uv = []; for (let i = 0; i < pos.length; i += 3) uv.push(pos[i], pos[i + 2]);
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  B.geometry(m, g);
}

// ---------------------------------------------------------------- water
function makeWater(ctx, Q) {
  const nx = Q && Q.name === 'low' ? 18 : 36, nz = Q && Q.name === 'low' ? 6 : 12;
  const w = POOL.x1 - POOL.x0, d = POOL.z1 + 0.162 - POOL.z0;
  const g = new THREE.PlaneGeometry(w, d, nx, nz);
  g.rotateX(-Math.PI / 2);
  g.translate((POOL.x0 + POOL.x1) / 2, WATER_Y, POOL.z0 + d / 2);
  const uv = g.attributes.uv, p = g.attributes.position;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i), p.getZ(i));
  const mesh = new THREE.Mesh(g, mat('water_pool'));
  mesh.name = 'house:pool_water'; mesh.receiveShadow = true; mesh.castShadow = false; mesh.renderOrder = 1;
  ctx.dynamicGroup.add(mesh);
  const base = Float32Array.from(p.array);
  let t = 0, acc = 0;
  const animate = !(Q && Q.name === 'low');
  return {
    mesh,
    update(dt) {
      if (!animate) return;
      t += dt; acc += dt; if (acc < 1 / 30) return; acc = 0;
      for (let i = 0; i < p.count; i++) {
        const x = base[i * 3], z = base[i * 3 + 2];
        const edge = Math.min(1, (z - POOL.z0) * 2, (POOL.z1 - z) * 4 + 0.1, (x - POOL.x0) * 2, (POOL.x1 - x) * 2);
        p.array[i * 3 + 1] = WATER_Y + Math.max(0, edge) * (0.006 * Math.sin(x * 1.7 + t * 1.3) + 0.004 * Math.sin(z * 2.3 - t * 1.7) + 0.003 * Math.sin((x + z) * 3.1 + t * 2.2));
      }
      p.needsUpdate = true; g.computeVertexNormals();
    },
  };
}

// ---------------------------------------------------------------- plants
const v3 = (x, y, z) => new THREE.Vector3(x, y, z);
function palm(B, R, x, y, z, Hh, detail) {
  const lean = v3(R() - 0.5, 0, R() - 0.5).normalize().multiplyScalar(Hh * (0.08 + R() * 0.12));
  const P = (s) => v3(x + lean.x * s * s, y + s * Hh, z + lean.z * s * s);
  // trunk
  const seg = 9, rad = 7, pos = [], idx = [], uv = [];
  for (let i = 0; i <= seg; i++) {
    const s = i / seg, c = P(s), r = 0.17 * (1 - 0.3 * s) + 0.1 * Math.max(0, 1 - s * 6) + 0.012 * Math.sin(s * 60);
    for (let k = 0; k <= rad; k++) { const a = (k / rad) * Math.PI * 2; pos.push(c.x + Math.cos(a) * r, c.y, c.z + Math.sin(a) * r); uv.push(a * 0.2, s * Hh); }
  }
  for (let i = 0; i < seg; i++) for (let k = 0; k < rad; k++) { const a = i * (rad + 1) + k, b = a + rad + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  B.geometry({ key: 'wood_oak', ov: { color: 0x7d6e5d, roughness: 0.95 } }, g);
  // crown
  const top = P(1);
  const nF = detail >= 0.6 ? 14 : 10;
  const tris = [];
  const spineM = { key: LEAF, ov: { color: 0x5b6b34 } };
  for (let f = 0; f < nF; f++) {
    const az = (f / nF) * Math.PI * 2 + R() * 0.4;
    const el = 0.75 - (f % 3) * 0.45 - R() * 0.25;        // some up, some out, some drooping
    const len = 2.4 + R() * 1.0;
    const dir = v3(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el));
    const side = v3(-Math.sin(az), 0, Math.cos(az));
    const pts = [];
    const ns = 12;
    for (let s = 0; s <= ns; s++) {
      const t = s / ns;
      pts.push(top.clone().addScaledVector(dir, len * t).add(v3(0, -len * 0.55 * t * t * (0.6 + R() * 0.2), 0)));
    }
    for (let s = 1; s < ns; s++) {
      const t = s / ns, a = pts[s], b = pts[s + 1];
      const fwd = b.clone().sub(a).normalize();
      const L = (0.15 + 0.85 * Math.sin(Math.PI * Math.min(1, t * 1.1))) * 0.85;
      for (const sd of [-1, 1]) {
        const tipDir = side.clone().multiplyScalar(sd).addScaledVector(fwd, 0.55).add(v3(0, -0.45, 0)).normalize();
        const tip = a.clone().addScaledVector(tipDir, L);
        const b2 = a.clone().addScaledVector(fwd, 0.11);
        tris.push(a.x, a.y, a.z, b2.x, b2.y, b2.z, tip.x, tip.y, tip.z);
      }
    }
    // spine ribbon
    const sp = [];
    for (let s = 0; s < ns; s++) {
      const a = pts[s], b = pts[s + 1], wdt = 0.03 * (1 - s / ns) + 0.008;
      const a0 = a.clone().addScaledVector(side, -wdt), a1 = a.clone().addScaledVector(side, wdt), b0 = b.clone().addScaledVector(side, -wdt * 0.8), b1 = b.clone().addScaledVector(side, wdt * 0.8);
      sp.push(a0.x, a0.y, a0.z, a1.x, a1.y, a1.z, b1.x, b1.y, b1.z, a0.x, a0.y, a0.z, b1.x, b1.y, b1.z, b0.x, b0.y, b0.z);
    }
    B.tris(spineM, sp);
  }
  B.tris({ key: LEAF, ov: { color: 0x4a6e2f } }, tris);
  // coconut cluster / crown shaft
  const cg = new THREE.IcosahedronGeometry(0.28, 0); cg.translate(top.x, top.y - 0.15, top.z);
  B.geometry({ key: LEAF, ov: { color: 0x5a5a2a } }, cg);
}

function banana(B, R, x, y, z) {
  const nL = 6 + Math.floor(R() * 3);
  const tris = [];
  for (let l = 0; l < nL; l++) {
    const az = (l / nL) * Math.PI * 2 + R() * 0.5;
    const stemH = 0.9 + R() * 1.0;
    const base = v3(x + Math.cos(az) * 0.08, y, z + Math.sin(az) * 0.08);
    const lean = 0.25 + R() * 0.25;
    const dirS = v3(Math.cos(az) * lean, 1, Math.sin(az) * lean).normalize();
    const p0 = base.clone().addScaledVector(dirS, stemH);
    // stem
    const side = v3(-Math.sin(az), 0, Math.cos(az));
    const s0 = base.clone().addScaledVector(side, -0.025), s1 = base.clone().addScaledVector(side, 0.025), s2 = p0.clone().addScaledVector(side, 0.015), s3 = p0.clone().addScaledVector(side, -0.015);
    tris.push(s0.x, s0.y, s0.z, s1.x, s1.y, s1.z, s2.x, s2.y, s2.z, s0.x, s0.y, s0.z, s2.x, s2.y, s2.z, s3.x, s3.y, s3.z);
    // blade along an arc
    const len = 1.1 + R() * 0.6, wid = 0.28 + R() * 0.1;
    const el = 0.6 + R() * 0.5;
    const d = v3(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el));
    const ns = 7;
    let prev = null;
    for (let s = 0; s <= ns; s++) {
      const t = s / ns;
      const c = p0.clone().addScaledVector(d, len * t).add(v3(0, -len * 0.5 * t * t, 0));
      const w = wid * Math.sin(Math.PI * Math.min(1, 0.08 + t * 0.95));
      const fold = v3(0, -0.06 * w / wid, 0);
      const L0 = c.clone().addScaledVector(side, -w).add(fold), L1 = c.clone().addScaledVector(side, w).add(fold);
      if (prev) {
        const [pa, pc, pb] = prev;
        tris.push(pa.x, pa.y, pa.z, pc.x, pc.y, pc.z, c.x, c.y, c.z, pa.x, pa.y, pa.z, c.x, c.y, c.z, L0.x, L0.y, L0.z);
        tris.push(pc.x, pc.y, pc.z, pb.x, pb.y, pb.z, L1.x, L1.y, L1.z, pc.x, pc.y, pc.z, L1.x, L1.y, L1.z, c.x, c.y, c.z);
      }
      prev = [L0, c, L1];
    }
  }
  B.tris({ key: LEAF, ov: { color: 0x4f8040 } }, tris);
}

function agave(B, R, x, y, z, size) {
  const n = 14 + Math.floor(R() * 6), tris = [];
  for (let i = 0; i < n; i++) {
    const az = i * 2.39996 + R() * 0.2, el = 0.35 + (i / n) * 0.9;
    const L = size * (0.6 + 0.5 * (1 - i / n));
    const d = v3(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el));
    const side = v3(-Math.sin(az), 0, Math.cos(az));
    const b = v3(x, y + 0.03, z), w = 0.07 * size / 0.6;
    const m = b.clone().addScaledVector(d, L * 0.5).add(v3(0, -0.05 * L, 0));
    const tip = b.clone().addScaledVector(d, L).add(v3(0, -0.18 * L, 0));
    const b0 = b.clone().addScaledVector(side, -w * 0.6), b1 = b.clone().addScaledVector(side, w * 0.6);
    const m0 = m.clone().addScaledVector(side, -w).add(v3(0, 0.02, 0)), m1 = m.clone().addScaledVector(side, w).add(v3(0, 0.02, 0));
    tris.push(b0.x, b0.y, b0.z, b1.x, b1.y, b1.z, m1.x, m1.y, m1.z, b0.x, b0.y, b0.z, m1.x, m1.y, m1.z, m0.x, m0.y, m0.z);
    tris.push(m0.x, m0.y, m0.z, m1.x, m1.y, m1.z, tip.x, tip.y, tip.z);
  }
  B.tris({ key: LEAF, ov: { color: 0x7d9c8a, roughness: 0.55 } }, tris);
}

// a shrub = 3-5 overlapping lumpy leaf clumps (reads as a bush, not a single blob); lobes from two noise octaves
let _shrubDetail = 1;
function shrub(B, R, m, x, z, r) {
  const nC = (_shrubDetail > 1 ? 3 : 2) + Math.floor(R() * (_shrubDetail > 1 ? 3 : 2)), y0 = terrainHeight(x, z);
  for (let c = 0; c < nC; c++) {
    const a = R() * Math.PI * 2, d = c === 0 ? 0 : r * (0.35 + R() * 0.35);
    const rc = r * (c === 0 ? 0.78 : 0.5 + R() * 0.25);
    const cx = x + Math.cos(a) * d, cz = z + Math.sin(a) * d;
    let g = new THREE.IcosahedronGeometry(rc, _shrubDetail);
    g.deleteAttribute('normal'); g.deleteAttribute('uv'); g = mergeVertices(g);
    const p = g.attributes.position, sx = cx * 1.7 + c * 3.1;
    for (let i = 0; i < p.count; i++) {
      const vx = p.getX(i), vy = p.getY(i), vz = p.getZ(i);
      const n = 0.78 + 0.32 * vnoise(vx * 4.5 / r + sx, vz * 4.5 / r + vy * 3 / r + cz) + 0.16 * vnoise(vx * 13 / r + cz, vy * 13 / r + vz * 7 / r + sx);
      p.setXYZ(i, vx * n * 1.12, Math.max(-rc * 0.35, vy * n * (0.8 + R() * 0.0)), vz * n * 1.12);
    }
    g.computeVertexNormals();
    g.translate(cx, y0 + rc * (c === 0 ? 0.62 : 0.45), cz);
    B.geometry(m, g);
  }
}
