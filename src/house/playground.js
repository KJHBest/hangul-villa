// Ground + surroundings of the PLAYGROUND stage (src/layout-playground.js). Same contract as createHouse:
// createPlaygroundGround({ scene, Q }) -> { group, colliders, rooms, surfaces, glass, spawnPoints, update, ... }
// Flat rubber-mat / sand ground in zone colours, a low fence with an invisible wall above it (nobody leaves), trees,
// lamp posts, benches outside, apartment blocks + hills far away. The equipment is in src/furniture/playground.js.
import * as THREE from '../../lib/three/build/three.module.js';
import { mergeVertices } from '../../lib/three/addons/utils/BufferGeometryUtils.js';
import { ROOMS, FOOT } from '../layout.js';
import { Builder, V, boxCollider, rng } from './builder.js';
import { face } from './walls.js';

const paint = (color, roughness = 0.95) => ({ key: 'wall_plaster', ov: { color, roughness } });
export const ZONE_COLOR = { slides: 0x6fb6a0, rides: 0xe6c36a, sandpit: 0xd9bd8a, plaza: 0xd98a6a, swings: 0x7aa7d6, picnic: 0xc9c4b6 };
const GREEN = { key: 'frame_black', ov: { color: 0x3f7a58, roughness: 0.6 } };
const WHITE = { key: 'frame_black', ov: { color: 0xeeeeea, roughness: 0.5 } };
const LEAF = { key: 'plant_leaf', ov: { color: 0x4a7a3a, roughness: 0.85 } };
const TRUNK = { key: 'wood_oak', ov: { color: 0x6b5644, roughness: 0.95 } };

export function createPlaygroundGround({ scene, Q } = {}) {
  const t0 = performance.now();
  const group = new THREE.Group(); group.name = 'house';
  const B = new Builder();
  const detail = Q ? Q.decorDetail : 1;
  const R = rng(5151);
  const colliders = [], surfaces = [];
  const flat = (m, x0, z0, x1, z1, y = 0) => face(B, m, 'y', 1, y, x0, x1, z0, z1);

  // ---------------------------------------------------------------- ground: one mat colour per zone, sand in the sand box
  for (const r of ROOMS) {
    flat(paint(ZONE_COLOR[r.id] || 0xc9c4b6), r.x0, r.z0, r.x1, r.z1);
    surfaces.push({ room: r.id, kind: 'floor', min: V(r.x0 + 0.12, 0, r.z0 + 0.12), max: V(r.x1 - 0.12, 0, r.z1 - 0.12), floorLevel: 0 });
  }
  // white seams between the zones + a hopscotch on the plaza
  const LINE = paint(0xf4f1e8, 0.9);
  for (const r of ROOMS) {      // a seam along every inner zone border
    if (r.x1 < FOOT.x1 - 1e-6) flat(LINE, r.x1 - 0.04, r.z0, r.x1 + 0.04, r.z1, 0.004);
    if (r.z1 < FOOT.z1 - 1e-6) flat(LINE, r.x0, r.z1 - 0.04, r.x1, r.z1 + 0.04, 0.004);
  }
  for (let k = 0; k < 6; k++) { const z = 6.9 + k * 0.5; flat(LINE, -0.26, z, 0.26, z + 0.03, 0.004); flat(LINE, -0.26, z, -0.23, z + 0.5, 0.004); flat(LINE, 0.23, z, 0.26, z + 0.5, 0.004); }
  colliders.push(boxCollider([FOOT.x0 - 2, -0.4, FOOT.z0 - 2], [FOOT.x1 + 2, 0, FOOT.z1 + 2]));
  // grass + paths around
  const EXT = 80;
  for (const [x0, z0, x1, z1] of [[-EXT, -EXT, EXT, FOOT.z0 - 0.3], [-EXT, FOOT.z1 + 0.3, EXT, EXT], [-EXT, FOOT.z0 - 0.3, FOOT.x0 - 0.3, FOOT.z1 + 0.3], [FOOT.x1 + 0.3, FOOT.z0 - 0.3, EXT, FOOT.z1 + 0.3]]) flat('garden_grass', x0, z0, x1, z1, -0.03);
  flat(paint(0xbdb8ac), FOOT.x0 - 0.3, FOOT.z0 - 0.3, FOOT.x1 + 0.3, FOOT.z1 + 0.3, -0.01);
  flat(paint(0xb9b4a8), -1.6, FOOT.z1 + 0.3, 1.6, 30, -0.02);      // path from the gate

  // ---------------------------------------------------------------- fence (low, colourful) + invisible wall above it
  const fenceRun = (x0, z0, x1, z1) => {
    const alongX = Math.abs(x1 - x0) > Math.abs(z1 - z0), L = alongX ? x1 - x0 : z1 - z0, n = Math.max(1, Math.round(Math.abs(L) / 1.2));
    for (let i = 0; i <= n; i++) {
      const t = i / n, x = x0 + (alongX ? L * t : 0), z = z0 + (alongX ? 0 : L * t);
      B.box(GREEN, [x - 0.04, 0, z - 0.04], [x + 0.04, 1.0, z + 0.04]);
    }
    for (const h of [0.35, 0.9]) B.box(WHITE, [Math.min(x0, x1) - (alongX ? 0 : 0.025), h, Math.min(z0, z1) - (alongX ? 0.025 : 0)], [Math.max(x0, x1) + (alongX ? 0 : 0.025), h + 0.05, Math.max(z0, z1) + (alongX ? 0.025 : 0)]);
    const pal = [0xe0483c, 0xf2c744, 0x3f8ed0, 0x58b368];
    const m = Math.max(1, Math.round(Math.abs(L) / 0.3));
    if (detail >= 0.4) for (let i = 0; i < m; i++) {
      const t = (i + 0.5) / m, x = x0 + (alongX ? L * t : 0), z = z0 + (alongX ? 0 : L * t);
      B.box({ key: 'frame_black', ov: { color: pal[i % 4], roughness: 0.6 } }, [x - (alongX ? 0.05 : 0.015), 0.1, z - (alongX ? 0.015 : 0.05)], [x + (alongX ? 0.05 : 0.015), 0.85, z + (alongX ? 0.015 : 0.05)]);
    }
  };
  const X0 = FOOT.x0, X1 = FOOT.x1, Z0 = FOOT.z0, Z1 = FOOT.z1;
  fenceRun(X0, Z0, X1, Z0); fenceRun(X0, Z0, X0, Z1); fenceRun(X1, Z0, X1, Z1);
  fenceRun(X0, Z1, -1.4, Z1); fenceRun(1.4, Z1, X1, Z1);      // gate gap (closed by the invisible wall)
  for (const x of [-1.4, 1.4]) B.box({ key: 'frame_black', ov: { color: 0xe0483c } }, [x - 0.09, 0, Z1 - 0.09], [x + 0.09, 1.5, Z1 + 0.09]);
  B.box({ key: 'frame_black', ov: { color: 0xf2c744 } }, [-1.5, 1.5, Z1 - 0.06], [1.5, 1.75, Z1 + 0.06]);
  for (const [a, b] of [[[X0 - 0.3, 0, Z0 - 0.3], [X1 + 0.3, 12, Z0]], [[X0 - 0.3, 0, Z1], [X1 + 0.3, 12, Z1 + 0.3]], [[X0 - 0.3, 0, Z0], [X0, 12, Z1]], [[X1, 0, Z0], [X1 + 0.3, 12, Z1]]]) colliders.push({ ...boxCollider(a, b), noCamera: true });

  // ---------------------------------------------------------------- trees, lamp posts, benches, far buildings
  const tree = (x, z, h, r) => {
    B.geometry(TRUNK, new THREE.CylinderGeometry(0.09 * h / 4, 0.16 * h / 4, h * 0.5, 7).translate(x, h * 0.25, z));
    const n = detail >= 0.6 ? 3 : 2;
    for (let c = 0; c < n; c++) {
      const a = R() * Math.PI * 2, d = c ? r * 0.45 : 0, rc = r * (c ? 0.68 : 1);
      let g = new THREE.IcosahedronGeometry(rc, detail >= 0.6 ? 2 : 1);
      g.deleteAttribute('normal'); g.deleteAttribute('uv'); g = mergeVertices(g);
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) { const vx = p.getX(i), vy = p.getY(i), vz = p.getZ(i), k = 0.86 + 0.28 * Math.abs(Math.sin(vx * 5.1 + vy * 3.7 + vz * 4.3 + c)); p.setXYZ(i, vx * k, vy * k * 0.82, vz * k); }
      g.computeVertexNormals();
      g.translate(x + Math.cos(a) * d, h * 0.5 + rc * 0.62 + (c ? R() * r * 0.3 : 0), z + Math.sin(a) * d);
      B.geometry(LEAF, g);
    }
  };
  const k = Math.min(1, 0.45 + detail * 0.55);
  const ring = [];
  for (let x = FOOT.x0 - 2.6; x <= FOOT.x1 + 2.6; x += 6.2) { ring.push([x, FOOT.z0 - 2.8]); if (Math.abs(x) > 3) ring.push([x, FOOT.z1 + 2.8]); }
  for (let z = FOOT.z0 + 3; z <= FOOT.z1 - 3; z += 6) { ring.push([FOOT.x0 - 2.8, z]); ring.push([FOOT.x1 + 2.8, z]); }
  for (let i = 0; i < Math.round(ring.length * k); i++) tree(ring[i][0] + (R() - 0.5), ring[i][1] + (R() - 0.5), 5.5 + R() * 2.5, 1.8 + R() * 0.9);
  for (const [x, z] of [[FOOT.x0 - 1.2, FOOT.z0 - 1.2], [FOOT.x1 + 1.2, FOOT.z0 - 1.2], [FOOT.x0 - 1.2, FOOT.z1 + 1.2], [FOOT.x1 + 1.2, FOOT.z1 + 1.2]]) {      // lamp posts
    B.box({ key: 'frame_black', ov: { color: 0x3c4a5a } }, [x - 0.06, 0, z - 0.06], [x + 0.06, 4.2, z + 0.06]);
    B.box({ key: 'led_strip', ov: { emissive: 0xfff3d6, color: 0xfff3d6, emissiveIntensity: 0.6 } }, [x - 0.22, 4.2, z - 0.22], [x + 0.22, 4.45, z + 0.22]);
  }
  // apartment blocks behind the trees (the neighbourhood) + low hills
  const blocks = [[-38, -40, 16, 30, 9, 0xd8d2c6], [-10, -46, 20, 36, 9, 0xcfd6dc], [22, -42, 16, 27, 9, 0xddd0c0], [48, -14, 9, 33, 18, 0xd3d9d0], [-50, 6, 9, 30, 18, 0xd9d3cb], [34, 44, 18, 24, 9, 0xcfd6dc], [-28, 48, 18, 27, 9, 0xddd0c0]];
  for (const [x, z, w, h, d, col] of blocks) {
    B.box(paint(col), [x - w / 2, 0, z - d / 2], [x + w / 2, h, z + d / 2], { skip: { ny: true } });
    if (detail >= 0.4) for (let fy = 2.2; fy < h - 1; fy += 2.8) for (let fx = -w / 2 + 1.2; fx < w / 2 - 0.8; fx += 2.2) {
      const zf = z + (z < 0 ? d / 2 + 0.02 : -d / 2 - 0.02), xf = x + (x < 0 ? w / 2 + 0.02 : -w / 2 - 0.02);
      if (Math.abs(z) > Math.abs(x)) B.box({ key: 'frame_black', ov: { color: 0x5f7a92, roughness: 0.3 } }, [x + fx, fy, Math.min(zf, zf + 0.02)], [x + fx + 1.2, fy + 1.3, Math.max(zf, zf + 0.02)]);
      else if (fx < d / 2 - 1) B.box({ key: 'frame_black', ov: { color: 0x5f7a92, roughness: 0.3 } }, [Math.min(xf, xf + 0.02), fy, z + fx * (d / w)], [Math.max(xf, xf + 0.02), fy + 1.3, z + fx * (d / w) + 1.0]);
    }
  }
  for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2 + 0.3, r = 52 + R() * 20, h = 8 + R() * 8; B.geometry(paint(0x6f9468, 1), new THREE.SphereGeometry(r, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, h / r, 1).translate(Math.cos(a) * 130, -0.5, Math.sin(a) * 130)); }

  const stats = B.build(group);
  if (scene) scene.add(group);
  const rooms = ROOMS.map((r) => ({
    ...r, floorY: 0, ceilY: 6,
    bounds: { min: V(r.x0, 0, r.z0), max: V(r.x1, 6, r.z1) },
    center: V((r.x0 + r.x1) / 2, 0, (r.z0 + r.z1) / 2), doors: [], lights: 0,
  }));
  // players start on the plaza just inside the gate
  const spawnPoints = [V(-0.7, 0, FOOT.z1 - 1.1), V(0.7, 0, FOOT.z1 - 1.1), V(-0.7, 0, FOOT.z1 - 2.0), V(0.7, 0, FOOT.z1 - 2.0)];
  const info = { tris: stats.tris, drawCalls: stats.calls, meshes: stats.calls, colliders: colliders.length, surfaces: surfaces.length, buildMs: Math.round(performance.now() - t0) };
  return {
    group, colliders, rooms, surfaces, glass: [], spawnPoints,
    doors: [], niches: [], lights: [], glazing: [], frontDoor: null, features: {}, water: null, info,
    update() {},
  };
}
