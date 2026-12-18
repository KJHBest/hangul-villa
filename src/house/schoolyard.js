// Outside of the SCHOOL stage (seen through the windows only): a flat schoolyard south of the classroom block — packed
// sand sports ground with a running track + centre line, football goals, a basketball hoop, the 구령대 (review stand) with
// a flagpole under the classroom windows, round trees along the fence, a brick gate; a paved forecourt at the main
// entrance on the north side and green hills far away. No colliders (nobody gets outside).
import * as THREE from '../../lib/three/build/three.module.js';
import { mergeVertices } from '../../lib/three/addons/utils/BufferGeometryUtils.js';
import { FOOT } from '../layout.js';
import { rng, rectSubAll } from './builder.js';
import { face } from './walls.js';

const SAND = { key: 'wall_plaster', ov: { color: 0xc9a777, roughness: 1 } };
const PAVE = { key: 'wall_concrete', ov: { color: 0xb9b6ad, roughness: 0.95 } };
const LINE = { key: 'wall_plaster', ov: { color: 0xf2efe6, roughness: 0.9 } };
const TRACK = { key: 'wall_plaster', ov: { color: 0xb5674a, roughness: 1 } };
const WHITE = { key: 'frame_black', ov: { color: 0xeeeeea, roughness: 0.5 } };
const GREEN = { key: 'frame_black', ov: { color: 0x3f7a58, roughness: 0.6 } };
const BRICK = { key: 'wall_stone', ov: { color: 0xb86a50 } };
const LEAF = { key: 'plant_leaf', ov: { color: 0x3e6a34, roughness: 0.85 } };
const TRUNK = { key: 'wood_oak', ov: { color: 0x6b5644, roughness: 0.95 } };
const Y = -0.12;      // yard level (the building's plinth shows 12 cm of brick)

export function buildSchoolyard(ctx) {
  const { B, Q } = ctx;
  const detail = Q ? Q.decorDetail : 1;
  const R = rng(9090);
  const flat = (m, x0, z0, x1, z1, y = Y) => face(B, m, 'y', 1, y, x0, x1, z0, z1);
  const box = (m, a, b, o) => B.box(m, a, b, o);

  // ---------------------------------------------------------------- ground: grass far out, sand yard south, paving north
  const EXT = 70;
  const yard = { x0: -30, x1: 30, z0: FOOT.z1, z1: 44 };
  const court = { x0: -16, x1: 16, z0: FOOT.z0 - 12, z1: FOOT.z0 };
  for (const q of rectSubAll([{ x0: -EXT, x1: EXT, z0: -EXT, z1: EXT }], [yard, court, { ...FOOT }])) flat('garden_grass', q.x0, q.z0, q.x1, q.z1, Y - 0.02);
  for (const q of rectSubAll([yard], [{ ...FOOT }])) flat(SAND, q.x0, q.z0, q.x1, q.z1);
  for (const q of rectSubAll([court], [{ ...FOOT }])) flat(PAVE, q.x0, q.z0, q.x1, q.z1);
  // strip of paving + planting bed along the classroom windows
  flat(PAVE, FOOT.x0 - 2, FOOT.z1, FOOT.x1 + 2, FOOT.z1 + 2.2, Y + 0.012);
  flat(PAVE, FOOT.x0 - 2.5, FOOT.z0, FOOT.x0, FOOT.z1, Y + 0.012); flat(PAVE, FOOT.x1, FOOT.z0, FOOT.x1 + 2.5, FOOT.z1, Y + 0.012);

  // ---------------------------------------------------------------- running track (oval) + field lines + goals
  const cx = 0, cz = 25, hx = 13, rz = 8.5;      // straights along x, half circles at both ends
  const seg = detail >= 0.6 ? 20 : 12;
  const ring = (rIn, rOut, m, y) => {
    const pos = [], idx = [];
    const pts = [];
    for (let i = 0; i <= seg; i++) { const a = -Math.PI / 2 + (i / seg) * Math.PI; pts.push([cx + hx + Math.cos(a), Math.sin(a)]); }
    for (let i = 0; i <= seg; i++) { const a = Math.PI / 2 + (i / seg) * Math.PI; pts.push([cx - hx + Math.cos(a), Math.sin(a)]); }
    pts.push(pts[0]);
    for (const [px, pn] of pts) {
      const c = px > cx ? cx + hx : cx - hx, ux = px - c;
      pos.push(c + ux * rIn, y, cz + pn * rIn, c + ux * rOut, y, cz + pn * rOut);
    }
    for (let i = 0; i < pts.length - 1; i++) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    const uv = []; for (let i = 0; i < pos.length; i += 3) uv.push(pos[i], pos[i + 2]);
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals();
    B.geometry(m, g);
  };
  ring(rz, rz + 3.6, TRACK, Y + 0.01);
  for (const r of [rz, rz + 1.2, rz + 2.4, rz + 3.6]) ring(r - 0.04, r + 0.04, LINE, Y + 0.02);
  // football pitch inside the track
  const px0 = cx - hx + 1, px1 = cx + hx - 1, pz0 = cz - rz + 1.5, pz1 = cz + rz - 1.5, lw = 0.06, ly = Y + 0.02;
  flat(LINE, px0, pz0, px1, pz0 + lw, ly); flat(LINE, px0, pz1 - lw, px1, pz1, ly); flat(LINE, px0, pz0, px0 + lw, pz1, ly); flat(LINE, px1 - lw, pz0, px1, pz1, ly);
  flat(LINE, cx - lw / 2, pz0, cx + lw / 2, pz1, ly);
  for (const [gx, sg] of [[px0, 1], [px1, -1]]) {      // goals (white posts + crossbar)
    for (const dz of [-1.8, 1.8]) box(WHITE, [gx - 0.05, Y, cz + dz - 0.05], [gx + 0.05, Y + 2.0, cz + dz + 0.05]);
    box(WHITE, [gx - 0.05, Y + 1.95, cz - 1.85], [gx + 0.05, Y + 2.05, cz + 1.85]);
    for (const dz of [-1.8, 1.8]) box(WHITE, [Math.min(gx, gx - sg * 1.0), Y + 1.95, cz + dz - 0.03], [Math.max(gx, gx - sg * 1.0), Y + 2.0, cz + dz + 0.03]);
    flat(LINE, Math.min(gx, gx + sg * 3), cz - 3.2, Math.max(gx, gx + sg * 3), cz - 3.2 + lw, ly); flat(LINE, Math.min(gx, gx + sg * 3), cz + 3.2 - lw, Math.max(gx, gx + sg * 3), cz + 3.2, ly);
    flat(LINE, gx + sg * 3 - lw / 2, cz - 3.2, gx + sg * 3 + lw / 2, cz + 3.2, ly);
  }

  // ---------------------------------------------------------------- 구령대 (review stand) + flagpole in front of the block
  const sx0 = -3.2, sx1 = 3.2, sz0 = FOOT.z1 + 3.2, sz1 = FOOT.z1 + 6.0;
  box(PAVE, [sx0, Y, sz0], [sx1, Y + 0.9, sz1], { skip: { ny: true } });
  for (let k = 0; k < 4; k++) box(PAVE, [-1.4, Y, sz1 + k * 0.32], [1.4, Y + 0.9 - (k + 1) * 0.18, sz1 + (k + 1) * 0.32], { skip: { ny: true } });
  for (const x of [sx0 + 0.15, sx1 - 0.15]) box(WHITE, [x - 0.07, Y + 0.9, sz0 + 0.1], [x + 0.07, Y + 3.5, sz0 + 0.24]);
  box(GREEN, [sx0 - 0.3, Y + 3.5, sz0 - 0.2], [sx1 + 0.3, Y + 3.62, sz1 + 0.3]);                                 // canopy
  for (const x of [sx0 + 0.15, sx1 - 0.15]) box(WHITE, [x - 0.07, Y + 0.9, sz1 - 0.24], [x + 0.07, Y + 3.5, sz1 - 0.1]);
  const fx = sx1 + 2.0, fz = sz0 + 1.2;
  box(WHITE, [fx - 0.05, Y, fz - 0.05], [fx + 0.05, Y + 8.5, fz + 0.05]);
  box({ key: 'wall_plaster', ov: { color: 0xf4f4f0, roughness: 0.8 } }, [fx + 0.05, Y + 7.2, fz - 0.01], [fx + 1.65, Y + 8.3, fz + 0.01]);
  box({ key: 'wall_plaster', ov: { color: 0xd8463c, roughness: 0.8 } }, [fx + 0.6, Y + 7.5, fz - 0.014], [fx + 1.1, Y + 8.0, fz + 0.014]);

  // ---------------------------------------------------------------- basketball hoops at the west end of the yard
  for (const z of [9, 15]) {
    const x = -24;
    box(WHITE, [x - 0.07, Y, z - 0.07], [x + 0.07, Y + 3.3, z + 0.07]);
    box(WHITE, [x, Y + 3.15, z - 0.05], [x + 1.0, Y + 3.25, z + 0.05]);
    box({ key: 'wall_plaster', ov: { color: 0xf4f4f0 } }, [x + 1.0, Y + 2.8, z - 0.9], [x + 1.05, Y + 3.9, z + 0.9]);
    const rim = new THREE.TorusGeometry(0.23, 0.02, 4, 14).rotateX(Math.PI / 2).translate(x + 1.32, Y + 3.05, z);
    B.geometry({ key: 'frame_black', ov: { color: 0xe0652c } }, rim);
  }
  // horizontal bars + a jungle gym by the east fence (silhouettes)
  for (let k = 0; k < 3; k++) {
    const x = 24.5, z = 8 + k * 2.2, h = 1.2 + k * 0.35;
    for (const dz of [0, 1.8]) box(GREEN, [x - 0.04, Y, z + dz - 0.04], [x + 0.04, Y + h, z + dz + 0.04]);
    box(WHITE, [x - 0.025, Y + h - 0.05, z], [x + 0.025, Y + h, z + 1.8]);
  }

  // ---------------------------------------------------------------- fence, gate, trees
  const fence = (x0, z0, x1, z1) => {
    const alongX = Math.abs(x1 - x0) > Math.abs(z1 - z0), L = alongX ? x1 - x0 : z1 - z0, n = Math.max(1, Math.round(Math.abs(L) / 3));
    box(BRICK, [Math.min(x0, x1) - (alongX ? 0 : 0.12), Y, Math.min(z0, z1) - (alongX ? 0.12 : 0)], [Math.max(x0, x1) + (alongX ? 0 : 0.12), Y + 0.55, Math.max(z0, z1) + (alongX ? 0.12 : 0)], { skip: { ny: true } });
    for (let i = 0; i <= n; i++) {
      const t = i / n, x = x0 + (alongX ? L * t : 0), z = z0 + (alongX ? 0 : L * t);
      box(GREEN, [x - 0.04, Y + 0.55, z - 0.04], [x + 0.04, Y + 1.9, z + 0.04]);
    }
    for (const h of [0.95, 1.8]) box(GREEN, [Math.min(x0, x1) - (alongX ? 0 : 0.02), Y + h, Math.min(z0, z1) - (alongX ? 0.02 : 0)], [Math.max(x0, x1) + (alongX ? 0 : 0.02), Y + h + 0.04, Math.max(z0, z1) + (alongX ? 0.02 : 0)]);
  };
  fence(-32, -22, -32, 46); fence(32, -22, 32, 46); fence(-32, 46, 32, 46);
  fence(-32, -22, -3.2, -22); fence(3.2, -22, 32, -22);
  for (const x of [-3.2, 3.2]) box(BRICK, [x - 0.35, Y, -22.35], [x + 0.35, Y + 2.3, -21.65]);      // gate pillars
  flat(PAVE, -2.6, -22, 2.6, FOOT.z0 - 12, Y + 0.012);

  const tree = (x, z, h, r) => {
    const tr = new THREE.CylinderGeometry(0.09 * h / 4, 0.16 * h / 4, h * 0.5, 7).translate(x, Y + h * 0.25, z);
    B.geometry(TRUNK, tr);
    const n = detail >= 0.6 ? 3 : 2;
    for (let c = 0; c < n; c++) {
      const a = R() * Math.PI * 2, d = c ? r * 0.45 : 0, rc = r * (c ? 0.68 : 1);
      let g = new THREE.IcosahedronGeometry(rc, detail >= 0.6 ? 2 : 1);
      g.deleteAttribute('normal'); g.deleteAttribute('uv'); g = mergeVertices(g);
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const vx = p.getX(i), vy = p.getY(i), vz = p.getZ(i), k = 0.86 + 0.28 * Math.abs(Math.sin(vx * 5.1 + vy * 3.7 + vz * 4.3 + c));
        p.setXYZ(i, vx * k, vy * k * 0.82, vz * k);
      }
      g.computeVertexNormals();
      g.translate(x + Math.cos(a) * d, Y + h * 0.5 + rc * 0.62 + (c ? R() * r * 0.3 : 0), z + Math.sin(a) * d);
      B.geometry(LEAF, g);
    }
  };
  const k = Math.min(1, 0.45 + detail * 0.55);
  const row = (x0, z0, x1, z1, n) => { const m = Math.max(2, Math.round(n * k)); for (let i = 0; i < m; i++) { const t = (i + 0.5) / m; tree(x0 + (x1 - x0) * t + (R() - 0.5), z0 + (z1 - z0) * t + (R() - 0.5), 5 + R() * 2.5, 1.7 + R() * 0.9); } };
  row(-29.5, 6, -29.5, 44, 9); row(29.5, 6, 29.5, 44, 9); row(-28, 43.5, 28, 43.5, 12);
  row(-29, -20, -6, -20, 6); row(6, -20, 29, -20, 6);
  for (const x of [-10.5, -6.5, -2.5, 2.5, 6.5, 10.5]) tree(x, FOOT.z1 + 1.1, 2.2, 0.75);      // small trees under the classroom windows
  // far hills (a low ring of soft cones) so the horizon is not a flat line
  const hill = (x, z, r, h) => { const g = new THREE.SphereGeometry(r, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, h / r, 1).translate(x, Y - 0.5, z); B.geometry({ key: 'wall_plaster', ov: { color: 0x6f9468, roughness: 1 } }, g); };
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2 + 0.2; hill(Math.cos(a) * 120, Math.sin(a) * 120, 48 + R() * 22, 9 + R() * 9); }

  return { water: null, update() {} };
}
