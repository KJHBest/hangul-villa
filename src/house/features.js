// Feature architecture: the board-formed concrete fireplace wall that rises the full 6.8 m of the living room (east side,
// under the master bedroom's "art wall"), a floating travertine hearth bench, a live linear fire, the walnut slat wall on the
// living room's north wall (under the gallery), and the guest-bath vanity build-out with a lit alcove.
import * as THREE from '../../lib/three/build/three.module.js';
import { mat } from '../look/materials.js';
import { boxCollider, V } from './builder.js';
import { buildLayeredWall, wallColliders } from './walls.js';

export const FIRE = { x0: -0.45, x1: -0.12, z0: 3.2, z1: 5.8, y0: 0.55, y1: 1.0 };
export const FEATURE_WALL = { x0: -0.45, x1: 0.02, z0: 0.9, z1: 7.85, y0: 0, y1: 6.8 };
export const HEARTH = { x0: -1.0, x1: -0.45, z0: 2.4, z1: 6.6, y: 0.4 };
export const SLATS = { x0: -7.6, x1: -3.6, z: -1.93, y1: 3.15 };
export const GB_BUILDOUT = { x0: 8.07, x1: 8.27, z0: -1.93, z1: 0.93, alcove: { z0: -1.38, z1: 0.22, y1: 2.3 } };

export function buildFeatures(ctx) {
  const { B, colliders, surfaces, Q, lights, niches } = ctx;
  const detail = Q ? Q.decorDetail : 1;
  const out = { update: () => {} };

  // ---------------------------------------------------------------- concrete fireplace wall (two layers: firebox slot in front)
  const FW = FEATURE_WALL;
  const spec = {
    axis: 'z', u0: FW.z0, sgn: 1, tStart: 0, tEnd: FW.z1 - FW.z0, baseY: 0, topY: FW.y1, hideTop: true, hideBottom: true, ySplits: [3.15],
    layers: [
      { w0: FW.x0, w1: FIRE.x1, role: 'front', openings: [{ t0: FIRE.z0 - FW.z0, t1: FIRE.z1 - FW.z0, y0: FIRE.y0, y1: FIRE.y1, kind: 'fire' }] },
      { w0: FIRE.x1, w1: FW.x1, role: 'back', openings: [] },
    ],
    faceMat(info) {
      if (info.type === 'side') {
        if (info.interface) return info.L.role === 'back' ? 'metal_black' : null;
        if (info.L.role === 'front') return 'wall_concrete';
        return info.y1 <= 3.15 + 1e-4 ? 'wall_plaster' : null;   // kitchen side; above is slab / master wall
      }
      if (info.type === 'end') return 'wall_concrete';
      return 'metal_black'; // firebox reveals
    },
  };
  buildLayeredWall(B, spec);
  colliders.push(boxCollider([FW.x0, 0, FW.z0], [FW.x1, FW.y1, FW.z1]));
  B.box('skirting', [FW.x1, 0, FW.z0], [FW.x1 + 0.012, 0.075, FW.z1], { skip: { ny: true } });
  // shadow-gap reveal lines in the concrete (board-form lifts every 1.2 m) — thin dark grooves
  if (detail >= 0.4) for (let y = 1.2; y < FW.y1 - 0.2; y += 1.2) {
    if (y > FIRE.y0 - 0.05 && y < FIRE.y1 + 0.05) continue;
    B.box('wall_concrete', [FW.x0 - 0.004, y - 0.006, FW.z0 + 0.004], [FW.x0, y + 0.006, FW.z1], { skip: { px: true }, });
  }
  // ember bed + flames
  B.box('metal_black', [FIRE.x0 + 0.02, FIRE.y0, FIRE.z0 + 0.02], [FIRE.x1 - 0.02, FIRE.y0 + 0.04, FIRE.z1 - 0.02], { skip: { ny: true } });
  B.box({ key: 'bulb_warm', ov: { color: 0x2a1408, emissive: 0xff5a14, emissiveIntensity: 2.2 } },
    [FIRE.x0 + 0.06, FIRE.y0 + 0.04, FIRE.z0 + 0.06], [FIRE.x1 - 0.06, FIRE.y0 + 0.055, FIRE.z1 - 0.06], { skip: { ny: true } });
  out.fire = makeFlames(ctx, detail);
  lights.push({ kind: 'fire', room: 'living', level: 0, pos: V((FIRE.x0 + FIRE.x1) / 2, FIRE.y0 + 0.2, (FIRE.z0 + FIRE.z1) / 2), color: 0xff8a3a });

  // floating hearth bench
  B.box('stone_travertine', [HEARTH.x0, HEARTH.y - 0.09, HEARTH.z0], [HEARTH.x1, HEARTH.y, HEARTH.z1]);
  B.box('wall_concrete', [HEARTH.x0 + 0.1, 0, HEARTH.z0 + 0.1], [HEARTH.x1, HEARTH.y - 0.09, HEARTH.z1 - 0.1], { skip: { py: true, ny: true } });
  colliders.push(boxCollider([HEARTH.x0, 0, HEARTH.z0], [HEARTH.x1, HEARTH.y, HEARTH.z1]));
  surfaces.push({ room: 'living', kind: 'shelf', min: V(HEARTH.x0 + 0.03, HEARTH.y, HEARTH.z0 + 0.05), max: V(HEARTH.x1 - 0.02, HEARTH.y, HEARTH.z1 - 0.05), floorLevel: 0 });

  // ---------------------------------------------------------------- walnut slat wall (living north wall under the gallery)
  const S = SLATS;
  B.box('wood_black', [S.x0, 0, S.z], [S.x1, S.y1, S.z + 0.015], { skip: { ny: true, py: true, nz: true } });
  const pitch = 0.07, sw = 0.042;
  const n = Math.floor((S.x1 - S.x0 - sw) / pitch);
  const off = (S.x1 - S.x0 - n * pitch - sw) / 2;
  for (let i = 0; i <= n; i++) {
    const x = S.x0 + off + i * pitch;
    B.box('wall_wood_slat', [x, 0.004, S.z + 0.015], [x + sw, S.y1, S.z + 0.047], { skip: { ny: true, py: true, nz: true } });
  }
  colliders.push(boxCollider([S.x0, 0, S.z], [S.x1, S.y1, S.z + 0.047]));
  lights.push({ kind: 'wallwash', room: 'living', level: 0, min: V(S.x0, S.y1 - 0.05, S.z), max: V(S.x1, S.y1, S.z + 0.1) });

  // ---------------------------------------------------------------- guest bath vanity build-out with alcove
  const G = GB_BUILDOUT;
  const gspec = {
    axis: 'z', u0: G.z0, sgn: 1, tStart: 0, tEnd: G.z1 - G.z0, baseY: 0, topY: 3.15, hideTop: true, hideBottom: true,
    layers: [{ w0: G.x0, w1: G.x1, role: 'bo', openings: [{ t0: G.alcove.z0 - G.z0, t1: G.alcove.z1 - G.z0, y0: 0, y1: G.alcove.y1, kind: 'niche' }] }],
    faceMat(info) { if (info.type === 'side' && info.side < 0) return null; return 'wall_tile_bath'; },
  };
  buildLayeredWall(B, gspec);
  wallColliders(gspec, G.x0, G.x1, gspec.layers[0].openings, 0, colliders);
  B.box('led_strip', [G.x0 + 0.02, G.alcove.y1 - 0.02, G.alcove.z0 + 0.02], [G.x0 + 0.17, G.alcove.y1 - 0.004, G.alcove.z1 - 0.02]);
  niches.push({ id: 'guestBathVanity', room: 'guestBath', kind: 'vanity', min: V(G.x0, 0, G.alcove.z0), max: V(G.x1, G.alcove.y1, G.alcove.z1), normal: V(1, 0, 0) });

  // floor-surface exclusions (consumed by floors.js)
  ctx.features.livingExclude = [
    { x0: HEARTH.x0 - 0.08, x1: 0.1, z0: FW.z0 - 0.08, z1: 8 },
    { x0: S.x0 - 0.05, x1: S.x1 + 0.05, z0: -2.1, z1: S.z + 0.12 },
  ];
  ctx.features.bathExclude = [{ room: 'guestBath', x0: 7.9, x1: G.x1 + 0.05, z0: -2.1, z1: 1.1 }];

  out.update = (dt) => { if (out.fire) out.fire.update(dt); };
  return out;
}

// ---------------------------------------------------------------- animated linear fire (one small dynamic mesh)
function makeFlames(ctx, detail) {
  const count = detail >= 0.6 ? 17 : 10;
  const xc = (FIRE.x0 + FIRE.x1) / 2;
  const pos = new Float32Array(count * 5 * 3);
  const idx = [];
  const base = [];
  const rnd = mulberry(77);
  for (let i = 0; i < count; i++) {
    const z = FIRE.z0 + 0.12 + (i + 0.5) * (FIRE.z1 - FIRE.z0 - 0.24) / count + (rnd() - 0.5) * 0.04;
    const x = xc + (rnd() - 0.5) * 0.1;
    const h = 0.11 + rnd() * 0.15, w = 0.11 + rnd() * 0.08;
    base.push({ x, z, h, w, ph: rnd() * 10, sp: 5 + rnd() * 5 });
    const b = i * 5;
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3, b, b + 3, b + 4);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(count * 15).fill(0).map((_, k) => (k % 3 === 0 ? -1 : 0)), 3));
  g.setIndex(idx);
  const m = mat('bulb_warm', { color: 0x000000, emissive: 0xff7a26, emissiveIntensity: 2.2, transparent: true, opacity: 0.55,
    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(g, m);
  mesh.name = 'house:fire'; mesh.frustumCulled = false; mesh.renderOrder = 3;
  ctx.dynamicGroup.add(mesh);
  const y0 = FIRE.y0 + 0.05;
  let t = 0;
  const write = () => {
    for (let i = 0; i < count; i++) {
      const f = base[i];
      const flick = 0.75 + 0.25 * Math.sin(t * f.sp + f.ph) + 0.12 * Math.sin(t * f.sp * 2.3 + f.ph * 1.7);
      const h = Math.min(FIRE.y1 - y0 - 0.04, f.h * flick), sway = 0.025 * Math.sin(t * 3.1 + f.ph);
      const o = i * 15;
      // left-bottom, right-bottom, right-mid, tip, left-mid (a tongue)
      pos[o] = f.x; pos[o + 1] = y0; pos[o + 2] = f.z - f.w / 2;
      pos[o + 3] = f.x; pos[o + 4] = y0; pos[o + 5] = f.z + f.w / 2;
      pos[o + 6] = f.x; pos[o + 7] = y0 + h * 0.45; pos[o + 8] = f.z + f.w * 0.42 + sway * 0.5;
      pos[o + 9] = f.x; pos[o + 10] = y0 + h; pos[o + 11] = f.z + sway;
      pos[o + 12] = f.x; pos[o + 13] = y0 + h * 0.45; pos[o + 14] = f.z - f.w * 0.42 + sway * 0.5;
    }
    g.attributes.position.needsUpdate = true;
  };
  write();
  return { mesh, update(dt) { t += dt; write(); } };
}
function mulberry(a) { return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
