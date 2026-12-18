// Soft contact shadows under every floor-standing piece of furniture: one merged mesh of nine-slice quads (vertex alpha:
// dark under the footprint, fading out a hand's width beyond it). Reads as the ambient occlusion where a sofa / cabinet /
// bed meets the floor — the thing the eye uses to "ground" objects — on every tier (high also has GTAO, so it is lighter).
// 1 draw call, no textures.
import * as THREE from '../../lib/three/build/three.module.js';
import { FLOOR_Y } from '../layout.js';
import { mat } from '../look/materials.js';

export function buildContactShadows({ colliders, surfaces, Q }) {
  const strength = Q && Q.ao ? 0.32 : 0.5;
  const rugs = (surfaces || []).filter((s) => s.kind === 'rug');
  const pos = [], col = [], idx = [];
  const rugTop = (x, z, level, y) => {
    let top = y;
    for (const r of rugs) {
      if (r.floorLevel !== level) continue;
      if (x >= r.min.x - 0.05 && x <= r.max.x + 0.05 && z >= r.min.z - 0.05 && z <= r.max.z + 0.05) top = Math.max(top, r.max.y);
    }
    return top;
  };
  // footprint: centre (cx, cz), half extents (hx, hz) in the local frame rotated by rotY; height h
  const emit = (cx, cz, hx, hz, rotY, y, h) => {
    if (hx < 0.03 || hz < 0.03 || hx > 3.5 || hz > 3.5) return;
    const hh = Math.min(1, h);
    const out = 0.05 + 0.1 * hh;                                   // fade beyond the footprint
    const inn = Math.min(0.25, 0.45 * Math.min(hx, hz));             // fade inside it
    const a = strength * (h < 0.2 ? 0.45 : h < 0.5 ? 0.75 : 1);
    const xs = [-hx - out, -hx + inn, hx - inn, hx + out], zs = [-hz - out, -hz + inn, hz - inn, hz + out];
    const c = Math.cos(rotY), s = Math.sin(rotY), base = pos.length / 3;
    for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) {
      const lx = xs[i], lz = zs[j];
      pos.push(cx + lx * c + lz * s, y, cz - lx * s + lz * c);
      const inside = (i === 1 || i === 2) && (j === 1 || j === 2);
      col.push(0, 0, 0, inside ? a : 0);
    }
    for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) {
      const v = base + j * 4 + i;
      idx.push(v, v + 4, v + 1, v + 1, v + 4, v + 5);
    }
  };
  for (const C of colliders || []) {
    let level, y0, cx, cz, hx, hz, rotY = 0, h;
    if (C.kind === 'box') { y0 = C.min.y; cx = (C.min.x + C.max.x) / 2; cz = (C.min.z + C.max.z) / 2; hx = (C.max.x - C.min.x) / 2; hz = (C.max.z - C.min.z) / 2; h = C.max.y - C.min.y; }
    else if (C.kind === 'obb') { y0 = C.center.y - C.half.y; cx = C.center.x; cz = C.center.z; hx = C.half.x; hz = C.half.z; rotY = C.rotY || 0; h = 2 * C.half.y; }
    else if (C.kind === 'cyl') { y0 = C.center.y; cx = C.center.x; cz = C.center.z; hx = hz = C.radius * 0.8; h = C.height; }
    else continue;
    level = FLOOR_Y.findIndex((fy) => Math.abs(y0 - fy) < 0.12);
    if (level < 0) continue;                                          // wall-mounted / on a table: no floor contact
    const y = rugTop(cx, cz, level, FLOOR_Y[level]) + 0.004;
    emit(cx, cz, hx, hz, rotY, y, h);
  }
  if (!idx.length) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
  g.setIndex(idx);
  g.computeBoundingSphere();
  const mesh = new THREE.Mesh(g, mat('contact_shadow'));
  mesh.name = 'furn:contact_shadow';
  mesh.renderOrder = -1;                  // first among the transparent pass (under slime, glass, items' fx)
  mesh.castShadow = false; mesh.receiveShadow = false;
  mesh.matrixAutoUpdate = false; mesh.updateMatrix();
  mesh.userData.noProbe = false;
  return mesh;
}
