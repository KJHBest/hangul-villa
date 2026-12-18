// Equipment of the PLAYGROUND stage (src/layout-playground.js). Same contract as createFurniture, plus MOVING things:
//   createPlaygroundFurniture({ scene, Q, house }) -> { group, colliders, surfaces, lamps, stats, update,
//       dynamic: collider[]   // moving colliders, mutated every step (player.setDynamic(list))
//       step(dt, tAbs?)       // advance the equipment; tAbs (seconds, shared clock) keeps co-op players in phase }
// Interaction = a collider's ride(state, info): called by the player physics for whoever stands on that collider
// (src/player/player.js): the slide pulls you down, the merry-go-round carries you round, the trampoline and the spring
// riders bounce you, the seesaw tips under your weight (bigger Pomu = heavier).
// Rule (co-op): static colliders + surfaces are identical on every quality tier (the mess is placed on them); the moving
// parts never carry mess.
import * as THREE from '../../lib/three/build/three.module.js';
import { FLOOR_Y, roomById } from '../layout.js';
import { mat } from '../look/materials.js';
import { createBuilder } from './builder.js';
import { buildContactShadows } from './contact.js';
import { rbox, box, cyl, sphere, torus, tube } from './shapes.js';
import { initPieces, K, COL, benchWood } from './pieces.js';

const S = 0, N = Math.PI, E = Math.PI / 2, W = -Math.PI / 2;
const RED = 0xe0483c, YEL = 0xf2c744, BLU = 0x3f8ed0, GRN = 0x58b368, ORG = 0xf08a3c, PUR = 0x9b7fd1;
const q = () => K.q;
const G = 9.8;

export function createPlaygroundFurniture({ scene, Q, house } = {}) {
  const t0 = performance.now();
  const B = createBuilder(Q);
  initPieces(B, 20270505);
  const put = (room, x, z, rot = 0) => { const R = roomById(room); return B.root(room, R.level).at(x, FLOOR_Y[R.level], z, rot); };
  const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
  const dynamic = [], movers = [];
  const group = new THREE.Group(); group.name = 'furniture';
  const dyn = new THREE.Group(); dyn.name = 'furniture:moving';
  const M = (color, key = 'plastic_glossy') => mat(key === 'plastic_glossy' || key === 'plastic' ? 'frame_black' : key, { color, roughness: 0.45 });
  const mesh = (geo, color, key) => { const m = new THREE.Mesh(geo, M(color, key)); m.castShadow = false; m.receiveShadow = true; return m; };

  // building kit shared by the fort and the castle: towers, sloping bridges / ramps, tube slides
  const makeKit = (f) => {
    const D = 1.3;      // half deck
    const ramp = (x0, z0, x1, z1, y0, y1, axis, dir, extra) => { B.colliders.push({ kind: 'ramp', min: V3(Math.min(x0, x1), Math.min(y0, y1) - 0.16, Math.min(z0, z1)), max: V3(Math.max(x0, x1), Math.max(y0, y1), Math.max(z0, z1)), axis, dir, y0: Math.min(y0, y1), y1: Math.max(y0, y1), smooth: true, ...(extra || {}) }); };
    const tower = (cx, cz, H, roofTint, open) => {      // open: sides without a railing ('n','s','w','e')
      f.add(box(2 * D, 0.12, 2 * D).translate(cx, H - 0.06, cz), 'wood_oak');
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) { f.add(cyl(0.08, 0.08, H + 2.0, 10).translate(cx + sx * (D - 0.09), 0, cz + sz * (D - 0.09)), 'wood_oak'); f.cyl(cx + sx * (D - 0.09), cz + sz * (D - 0.09), 0.09, 0, H + 2.0); }
      f.add(new THREE.ConeGeometry(2.1, 1.1, 4, 1).rotateY(Math.PI / 4).translate(cx, H + 2.55, cz), 'plastic_glossy', roofTint);
      f.box(cx - D, H - 0.14, cz - D, cx + D, H, cz + D, { crawl: true });
      f.surf('climb', cx - D + 0.2, cz - D + 0.2, cx + D - 0.2, cz + D - 0.2, H);
      const sides = { n: [cx - D, cz - D, cx + D, cz - D + 0.06], s: [cx - D, cz + D - 0.06, cx + D, cz + D], w: [cx - D, cz - D, cx - D + 0.06, cz + D], e: [cx + D - 0.06, cz - D, cx + D, cz + D] };
      const railSeg = (x0, z0, x1, z1) => {
        f.add(box(x1 - x0, 0.06, z1 - z0).translate((x0 + x1) / 2, H + 0.9, (z0 + z1) / 2), 'wood_oak');
        f.add(box(x1 - x0, 0.55, z1 - z0).translate((x0 + x1) / 2, H + 0.4, (z0 + z1) / 2), 'wood_oak');
        f.box(x0, H, z0, x1, H + 0.95, z1);
      };
      for (const k of Object.keys(sides)) {
        const [x0, z0, x1, z1] = sides[k];
        if (!open.includes(k)) { railSeg(x0, z0, x1, z1); continue; }
        // an open side keeps a rail on both sides of the 1.4 m doorway in its middle (bridge / slide)
        const GAP = 0.7;
        if (k === 'n' || k === 's') { railSeg(x0, z0, cx - GAP, z1); railSeg(cx + GAP, z0, x1, z1); } else { railSeg(x0, z0, x1, cz - GAP); railSeg(x0, cz + GAP, x1, z1); }
        // door posts: the rail stubs end on a post standing on the deck (nothing hangs free at the doorway)
        for (const u of [-GAP, GAP]) {
          const px = (k === 'n' || k === 's') ? cx + u : (x0 + x1) / 2, pz = (k === 'n' || k === 's') ? (z0 + z1) / 2 : cz + u;
          f.add(cyl(0.055, 0.055, 1.12, 8).translate(px, H - 0.06, pz), 'wood_oak');
          f.add(cyl(0.075, 0.075, 0.05, 8).translate(px, H + 1.06, pz), 'wood_oak');
        }
      }
    };
    /** a plank bridge / ramp between two heights, with rope rails */
    const bridge = (x0, z0, x1, z1, ya, yb, axis, w = 0.65, key = 'wood_oak') => {
      const run = axis === 'x' ? x1 - x0 : z1 - z0, len = Math.hypot(run, yb - ya), ang = Math.atan2(yb - ya, run);
      const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, cy = (ya + yb) / 2;
      const g = axis === 'x' ? box(len, 0.08, 2 * w).rotateZ(ang) : box(2 * w, 0.08, len).rotateX(-ang);
      f.add(g.translate(cx, cy - 0.04, cz), key);
      for (const sd of [-1, 1]) {
        const r = axis === 'x' ? box(len, 0.05, 0.05).rotateZ(ang).translate(cx, cy + 0.8, cz + sd * w) : box(0.05, 0.05, len).rotateX(-ang).translate(cx + sd * w, cy + 0.8, cz);
        f.add(r, key === 'wood_oak' ? 'rattan' : key);
        // rail posts: the handrail stands on posts from the deck, one at each end and every ~0.9 m between
        const nP = Math.max(2, Math.round(Math.abs(run) / 0.9) + 1);
        for (let i = 0; i < nP; i++) {
          const t = 0.03 + 0.94 * (i / (nP - 1)), py = ya + (yb - ya) * t;
          const px = axis === 'x' ? x0 + run * t : cx + sd * w, pz = axis === 'x' ? cz + sd * w : z0 + run * t;
          f.add(box(0.06, 0.86, 0.06).translate(px, py + 0.4, pz), key);
        }
        // side guard along the slope (keeps you on the bridge)
        const segs = 3;
        for (let k = 0; k < segs; k++) {
          const ta = k / segs, tb = (k + 1) / segs, yl = Math.min(ya + (yb - ya) * ta, ya + (yb - ya) * tb), yh = Math.max(ya + (yb - ya) * ta, ya + (yb - ya) * tb);
          if (axis === 'x') f.box(x0 + run * ta, yl, cz + sd * w - 0.03, x0 + run * tb, yh + 0.85, cz + sd * w + 0.03, { tag: 'railing' });
          else f.box(cx + sd * w - 0.03, yl, z0 + run * ta, cx + sd * w + 0.03, yh + 0.85, z0 + run * tb, { tag: 'railing' });
        }
      }
      const up = yb > ya ? 1 : -1;
      if (axis === 'x') ramp(x0, cz - w, x1, cz + w, ya, yb, 'x', up); else ramp(cx - w, z0, cx + w, z1, ya, yb, 'z', up);
      // the way up is strewn with litter: a sloped surface for the item heap (same on every tier)
      const iw = w - 0.14;
      if (axis === 'x') f.surf('climb', x0, cz - iw, x1, cz + iw, Math.max(ya, yb)); else f.surf('climb', cx - iw, z0, cx + iw, z1, Math.max(ya, yb));
      B.surfaces[B.surfaces.length - 1].slope = axis === 'x' ? { axis: 'x', a: x0, b: x1, ya, yb } : { axis: 'z', a: z0, b: z1, ya, yb };
    };
    /** a tube slide: silver half-pipe + hoops; pulls you down at `speed` */
    const slide = (x0, z0, x1, z1, H, axis, speed, w = 0.6) => {      // from (x0,z0) at height H down to (x1,z1) on the ground
      const run = axis === 'x' ? x1 - x0 : z1 - z0, len = Math.hypot(run, H), ang = Math.atan2(H, Math.abs(run)), sg = Math.sign(run);
      const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
      // the trough: the LOWER half of a pipe (you ride in it, open to the sky), built with an inside and an outside skin so
      // it is solid from every angle, from below too, on every quality tier
      let pipe = new THREE.CylinderGeometry(w + 0.08, w + 0.08, len, 14, 1, true, -Math.PI / 2, Math.PI);      // half shell, axis Y
      pipe = axis === 'x' ? pipe.rotateX(Math.PI / 2).rotateY(Math.PI / 2).rotateZ(-sg * ang) : pipe.rotateX(Math.PI / 2).rotateX(sg * ang);
      pipe.translate(cx, H / 2 + w * 0.55, cz);
      const inner = pipe.clone(), ix = inner.getIndex(), nn = inner.getAttribute('normal');
      for (let i = 0; i < ix.count; i += 3) { const t = ix.getX(i + 1); ix.setX(i + 1, ix.getX(i + 2)); ix.setX(i + 2, t); }
      for (let i = 0; i < nn.count; i++) nn.setXYZ(i, -nn.getX(i), -nn.getY(i), -nn.getZ(i));
      f.add(pipe, 'metal_chrome'); f.add(inner, 'metal_chrome');
      // support frames under the trough (two legs + a cross bar), so a long slide does not hang in the air
      const sup = Math.max(1, Math.round(Math.abs(run) / 2.4));
      for (let k = 1; k <= sup; k++) {
        const t = k / (sup + 1), sx = x0 + (x1 - x0) * t, sz = z0 + (z1 - z0) * t, by = H * (1 - t) - 0.14;
        if (by < 0.3) continue;
        for (const sd of [-1, 1]) f.add(cyl(0.045, 0.045, by, 8).translate(sx + (axis === 'z' ? sd * (w + 0.12) : 0), 0, sz + (axis === 'x' ? sd * (w + 0.12) : 0)), 'metal_steel');
        f.add(box(axis === 'z' ? 2 * w + 0.34 : 0.08, 0.08, axis === 'x' ? 2 * w + 0.34 : 0.08).translate(sx, by, sz), 'metal_steel');
      }
      const hoops = Math.max(2, Math.round(len / 1.3));
      for (let k = 1; k < hoops; k++) {
        const t = k / hoops, hx = x0 + (x1 - x0) * t, hz = z0 + (z1 - z0) * t, hy = H * (1 - t) + w * 0.55;
        let h = torus(w + 0.1, 0.035, 5, 16);
        h = axis === 'x' ? h.rotateY(Math.PI / 2).rotateZ(-sg * ang) : h.rotateX(sg * ang);
        f.add(h.translate(hx, hy, hz), 'plastic_glossy', [RED, YEL, BLU][k % 3]);
      }
      f.add(box(axis === 'x' ? 0.9 : 2 * w + 0.2, 0.05, axis === 'x' ? 2 * w + 0.2 : 0.9).translate(x1 + (axis === 'x' ? sg * 0.45 : 0), 0.025, z1 + (axis === 'z' ? sg * 0.45 : 0)), 'metal_chrome');
      const col = axis === 'x'
        ? { min: [Math.min(x0, x1), cz - w], max: [Math.max(x0, x1), cz + w], dir: -sg }
        : { min: [cx - w, Math.min(z0, z1)], max: [cx + w, Math.max(z0, z1)], dir: -sg };
      B.colliders.push({ kind: 'ramp', min: V3(col.min[0], 0, col.min[1]), max: V3(col.max[0], H, col.max[1]), axis, dir: col.dir, y0: 0, y1: H, smooth: true, slide: true,
        ride(st, info) {
          const k = Math.min(1, 7 * info.dt);
          if (axis === 'x') { st.vel.x += (sg * speed - st.vel.x) * k; st.vel.z *= Math.max(0, 1 - 4 * info.dt); } else { st.vel.z += (sg * speed - st.vel.z) * k; st.vel.x *= Math.max(0, 1 - 4 * info.dt); }
        } });
      // low side walls so nobody drops off half-way
      for (const sd of [-1, 1]) {
        if (axis === 'x') f.box(Math.min(x0, x1), 0, cz + sd * (w + 0.05) - 0.03, Math.max(x0, x1), H + 0.5, cz + sd * (w + 0.05) + 0.03, { tag: 'railing' });
        else f.box(cx + sd * (w + 0.05) - 0.03, 0, Math.min(z0, z1), cx + sd * (w + 0.05) + 0.03, H + 0.5, Math.max(z0, z1), { tag: 'railing' });
      }
    };
    return { D, ramp, tower, bridge, slide };
  };

  // ======================================================================= ADVENTURE FORT (slides zone)
  // three towers of rising height, joined by sloping bridges; ramp up from the ground; three tube slides down
  {
    const id = 'slides', f = B.root(id, 0);
    const { D, tower, bridge, slide } = makeKit(f);
    const T1 = [-13.5, -3.5, 1.5], T2 = [-13.5, -8.6, 2.5], T3 = [-6.6, -8.6, 3.4];
    tower(T1[0], T1[1], T1[2], RED, ['e', 'n', 'w']);
    tower(T2[0], T2[1], T2[2], BLU, ['s', 'e']);
    tower(T3[0], T3[1], T3[2], YEL, ['w', 's', 'e']);
    bridge(T1[0] + D, T1[1], T1[0] + D + 3.4, T1[1], T1[2], 0, 'x');                    // ground ramp, from the east
    bridge(T1[0], T2[1] + D, T1[0], T1[1] - D, T2[2], T1[2], 'z');                       // tower 1 -> tower 2 (north, up)
    bridge(T2[0] + D, T2[1], T3[0] - D, T3[1], T2[2], T3[2], 'x');                       // tower 2 -> tower 3 (east, up)
    slide(T1[0] - D, T1[1], T1[0] - D - 2.9, T1[1], T1[2], 'x', 5.5);                     // short slide west off tower 1
    slide(T3[0], T3[1] + D, T3[0], T3[1] + D + 7.2, T3[2], 'z', 7.5);                     // the long tube, south off tower 3
    slide(T3[0] + D, T3[1], T3[0] + D + 3.0, T3[1], T3[2], 'x', 8.0);                     // the steep drop, east off tower 3
    // low deck + tyre stack + stepping stumps round the fort
    const g = put(id, -16.2, 0.0);
    g.add(rbox(1.6, 0.3, 1.6, 0.04, { rs: 1 }).translate(0, 0.15, 0), 'plastic_glossy', GRN);
    g.box(-0.8, 0, -0.8, 0.8, 0.3, 0.8); g.surf('table', -0.65, -0.65, 0.65, 0.65, 0.3);
    const tyres = put(id, -4.2, -11.0);
    for (let i = 0; i < 3; i++) tyres.add(torus(0.34, 0.14, 8, 18).rotateX(Math.PI / 2).translate(0, 0.14 + i * 0.27, 0), 'rubber');
    tyres.cyl(0, 0, 0.48, 0, 0.82);
    [[-16.6, -11.0, 0.25], [-15.7, -10.6, 0.4], [-16.4, -9.9, 0.55], [-15.4, -11.4, 0.3]].forEach(([x, z, h]) => { const p = put(id, x, z); p.add(cyl(0.26, 0.28, h, 10), 'wood_oak'); p.cyl(0, 0, 0.27, 0, h); });
  }

  // ======================================================================= sand pit (sandpit zone)
  {
    const id = 'sandpit', bx0 = -17.0, bx1 = -8.0, bz0 = 2.6, bz1 = 10.6;
    const f = B.root(id, 0);
    f.add(box(bx1 - bx0, 0.02, bz1 - bz0).translate((bx0 + bx1) / 2, 0.012, (bz0 + bz1) / 2), 'plastic', 0xe6cf9c);
    for (const [x0, z0, x1, z1] of [[bx0 - 0.16, bz0 - 0.16, bx1 + 0.16, bz0], [bx0 - 0.16, bz1, bx1 + 0.16, bz1 + 0.16], [bx0 - 0.16, bz0, bx0, bz1], [bx1, bz0, bx1 + 0.16, bz1]]) {
      f.add(rbox(x1 - x0, 0.13, z1 - z0, 0.03, { rs: 1 }).translate((x0 + x1) / 2, 0.065, (z0 + z1) / 2), 'wood_oak');
      f.box(x0, 0, z0, x1, 0.13, z1);
    }
    for (const [x, z, tint] of [[-14.8, 4.4, RED], [-11.0, 5.0, BLU], [-13.0, 8.6, YEL], [-9.6, 9.0, GRN]]) {      // spring riders: hop on, get bounced
      const r = put(id, x, z, x * 1.3);
      r.add(cyl(0.05, 0.07, 0.32, 8), 'metal_steel');
      r.add(rbox(0.7, 0.34, 0.3, 0.12, { rs: 2 }).translate(0, 0.5, 0), 'plastic_glossy', tint);
      r.add(sphere(0.17, 12, 8).translate(0.38, 0.72, 0), 'plastic_glossy', tint);
      r.add(box(0.03, 0.2, 0.5).translate(0.2, 0.75, 0), 'metal_steel');
      const c = r.world(0, 0, 0);
      B.colliders.push({ kind: 'cyl', center: V3(c.x, 0, c.z), radius: 0.34, height: 0.68, ride(st) { st.vel.y = Math.sqrt(2 * G * (0.25 + 0.5 * st.radius)); st.grounded = false; } });
    }
    const bucket = put(id, -9.0, 3.6);
    bucket.add(new THREE.ConeGeometry(0.32, 0.4, 10).translate(0, 0.2, 0), 'plastic', 0xd9bd8a);
    bucket.cyl(0, 0, 0.3, 0, 0.36);
  }

  // ======================================================================= rides zone: merry-go-round, trampoline, tunnel, dome
  {
    const cx = 2.0, cz = -4.4, R = 1.7, H = 0.12, OMEGA = 0.85;      // merry-go-round (turns all the time)
    const g = new THREE.Group(); g.position.set(cx, 0, cz);
    g.add(mesh(new THREE.CylinderGeometry(R, R, H, 28).translate(0, H / 2, 0), RED));
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      g.add(mesh(new THREE.CylinderGeometry(R - 0.04, R - 0.04, 0.012, 10, 1, false, a, Math.PI / 6).translate(0, H + 0.006, 0), [YEL, BLU][i % 2]));
      g.add(mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.85, 6).translate(Math.cos(a) * (R - 0.12), H + 0.42, Math.sin(a) * (R - 0.12)), 0xf4f4f0));
    }
    g.add(mesh(new THREE.TorusGeometry(R - 0.12, 0.025, 5, 28).rotateX(Math.PI / 2).translate(0, H + 0.85, 0), 0xf4f4f0));
    g.add(mesh(new THREE.CylinderGeometry(0.1, 0.12, 1.0, 10).translate(0, 0.5, 0), BLU));
    dyn.add(g);
    B.colliders.push({ kind: 'cyl', center: V3(cx, 0, cz), radius: R, height: H,
      ride(st, info) {
        const a = OMEGA * info.dt, c = Math.cos(a), s = Math.sin(a), dx = st.pos.x - cx, dz = st.pos.z - cz;
        st.pos.x = cx + dx * c + dz * s; st.pos.z = cz - dx * s + dz * c;      // same sense as Object3D.rotation.y
        const vx = st.vel.x, vz = st.vel.z; st.vel.x = vx * c + vz * s; st.vel.z = -vx * s + vz * c;
        const d = Math.hypot(dx, dz) || 1, out = OMEGA * OMEGA * d * 0.35 * info.dt;
        st.vel.x += (dx / d) * out; st.vel.z += (dz / d) * out;
      } });
    B.colliders.push({ kind: 'cyl', center: V3(cx, 0, cz), radius: 0.13, height: 1.0 });
    movers.push((dt, t) => { g.rotation.y = OMEGA * t; });
    // trampoline (in-ground): every landing throws you back up, higher than a jump
    const tx = 0.4, tz = -9.6, TR = 1.45, t = put('rides', tx, tz);
    t.add(cyl(TR, TR, 0.09, 24), 'rubber');
    t.add(torus(TR - 0.1, 0.1, 6, 24).rotateX(Math.PI / 2).translate(0, 0.09, 0), 'plastic_glossy', BLU);
    t.add(cyl(TR - 0.22, TR - 0.22, 0.012, 24).translate(0, 0.092, 0), 'fabric_cotton', 0x2a2d33);
    B.colliders.push({ kind: 'cyl', center: V3(tx, 0, tz), radius: TR, height: 0.1,
      ride(st, info) { st.vel.y = Math.max(Math.sqrt(2 * G * (0.5 + 1.3 * st.radius)), Math.min(9, info.impact * 0.8)); st.grounded = false; } });
    // crawl tunnel (a big pipe): only a small Pomu fits through
    const tn = put('rides', 4.6, -0.9), TL = 3.2, TRd = 0.62;
    tn.add(new THREE.CylinderGeometry(TRd, TRd, TL, 16, 1, true).rotateZ(Math.PI / 2).translate(0, TRd, 0), 'plastic_glossy', GRN, { side: THREE.DoubleSide });
    for (const sx of [-1, 1]) tn.add(torus(TRd, 0.05, 6, 18).rotateY(Math.PI / 2).translate(sx * TL / 2, TRd, 0), 'plastic_glossy', YEL);
    for (const sz of [-1, 1]) tn.box(-TL / 2, 0, sz * TRd - 0.05, TL / 2, 2 * TRd, sz * TRd + 0.05);
    tn.box(-TL / 2, 2 * TRd - 0.1, -TRd, TL / 2, 2 * TRd, TRd, { crawl: true });
    // climbing dome (a frame of bars: roll under it, bump round it)
    const dm = put('rides', 5.0, -9.4), DR = 1.5;
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2, pts = [];
      for (let k = 0; k <= 6; k++) { const ph = (k / 6) * Math.PI / 2; pts.push([Math.cos(a) * DR * Math.cos(ph), DR * Math.sin(ph), Math.sin(a) * DR * Math.cos(ph)]); }
      dm.add(tube(pts, 0.03, 8, 6), 'plastic_glossy', [RED, BLU, YEL][i % 3]);
      dm.cyl(Math.cos(a) * DR, Math.sin(a) * DR, 0.06, 0, 0.5);
    }
    for (const ph of [0.35, 0.8]) dm.add(torus(DR * Math.cos(ph), 0.025, 5, 24).rotateX(Math.PI / 2).translate(0, DR * Math.sin(ph), 0), 'plastic_glossy', 0xf4f4f0);
  }

  // ======================================================================= plaza: two seesaws (the loaded end goes down)
  const seesaws = [];
  for (const [cx, cz, tint, tilt0] of [[0, 3.8, GRN, 0.2], [0, 6.0, ORG, -0.2]]) {
    const L = 2.1, Hh = 0.5, HW = 0.22, MAX = 0.215;
    const f = B.root('plaza', 0).at(cx, 0, cz);
    f.add(box(0.5, Hh, 0.3).translate(0, Hh / 2, 0), 'metal_steel');
    f.add(box(2 * L + 0.2, 0.03, 0.7).translate(0, 0.015, 0), 'rubber');      // safety pad (keeps the mess out from under the plank)
    f.box(-L - 0.1, 0, -0.35, L + 0.1, 0.035, 0.35);
    const g = new THREE.Group(); g.position.set(cx, Hh, cz);
    g.add(mesh(new THREE.BoxGeometry(2 * L, 0.07, 2 * HW).translate(0, 0.035, 0), tint));
    for (const sx of [-1, 1]) {
      g.add(mesh(new THREE.BoxGeometry(0.34, 0.05, 2 * HW + 0.06).translate(sx * (L - 0.25), 0.095, 0), YEL));
      g.add(mesh(new THREE.TorusGeometry(0.13, 0.02, 5, 10, Math.PI).rotateY(Math.PI / 2).translate(sx * (L - 0.62), 0.07, 0), 0xf4f4f0));
    }
    dyn.add(g);
    const col = { kind: 'ramp', min: V3(cx - L, 0, cz - HW), max: V3(cx + L, 1, cz + HW), axis: 'x', dir: 1, y0: 0, y1: 1, smooth: true, torque: 0,
      ride(st) { col.torque += Math.pow(Math.max(0.05, st.radius), 3) * (st.pos.x - cx); } };
    const sw = { g, col, tilt: tilt0, vel: 0 };
    const pose = () => {
      const t = Math.abs(sw.tilt) < 0.02 ? (sw.tilt < 0 ? -0.02 : 0.02) : sw.tilt, d = L * Math.tan(Math.abs(t));
      col.dir = t > 0 ? 1 : -1; col.y0 = Hh + 0.07 - d; col.y1 = Hh + 0.07 + d; col.max.y = col.y1;
      g.rotation.z = sw.tilt;
    };
    pose();
    dynamic.push(col); seesaws.push(sw);
    movers.push((dt) => {
      const acc = -Math.max(-9, Math.min(9, col.torque * 900)) - sw.vel * 2.2;
      col.torque = 0;
      sw.vel += acc * dt; sw.tilt += sw.vel * dt;
      if (sw.tilt > MAX) { sw.tilt = MAX; if (sw.vel > 0) sw.vel = 0; } else if (sw.tilt < -MAX) { sw.tilt = -MAX; if (sw.vel < 0) sw.vel = 0; }
      pose();
    });
  }

  // ======================================================================= WHITE CASTLE + swings (swings zone)
  {
    const id = 'swings', f = B.root(id, 0);
    const { bridge, slide } = makeKit(f);
    const WH = 'wood_painted_white', GOLD = 'metal_brass', H = 2.2, D = 1.3, CZ = -9.7;
    const XS = [8.9, 12.6, 16.3];
    const hi = () => K.q > 0.3, GLASS = 'glass_frosted';
    /** balustrade: bottom rail, turned balusters, top rail (visual only; the collider is added by the caller) */
    const balustrade = (x0, z0, x1, z1) => {
      const alongX = (x1 - x0) > (z1 - z0), len = alongX ? x1 - x0 : z1 - z0, xm = (x0 + x1) / 2, zm = (z0 + z1) / 2;
      f.add(box(alongX ? len : 0.1, 0.07, alongX ? 0.1 : len).translate(xm, H + 0.86, zm), WH);
      f.add(box(alongX ? len : 0.08, 0.06, alongX ? 0.08 : len).translate(xm, H + 0.09, zm), WH);
      const n = Math.max(1, Math.round(len / (hi() ? 0.17 : 0.3)));
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n, bx = alongX ? x0 + len * t : xm, bz = alongX ? zm : z0 + len * t;
        f.add(cyl(0.022, 0.034, 0.72, 6).translate(bx, H + 0.12, bz), WH);
      }
    };
    /** a palace tower: white corner piers with plinths + gold capitals, arches with keystones, a deck at H, a glazed lantern
     *  storey, a stepped cornice and a ribbed glass dome with a gold spire */
    const castleTower = (cx, big, open) => {
      const top = H + (big ? 2.5 : 2.0);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        const px = cx + sx * (D - 0.13), pz = CZ + sz * (D - 0.13);
        f.add(box(0.26, top, 0.26).translate(px, top / 2, pz), WH);
        f.add(box(0.36, 0.22, 0.36).translate(px, 0.11, pz), WH);                              // plinth
        f.add(box(0.34, 0.07, 0.34).translate(px, H - 0.55, pz), GOLD);                         // capital under the arches
        f.add(box(0.32, 0.06, 0.32).translate(px, top - 0.2, pz), GOLD);
        f.box(px - 0.13, 0, pz - 0.13, px + 0.13, top, pz + 0.13);
      }
      f.add(box(2 * D, 0.14, 2 * D).translate(cx, H - 0.07, CZ), WH);
      f.box(cx - D, H - 0.16, CZ - D, cx + D, H, CZ + D, { crawl: true });
      f.surf('climb', cx - D + 0.25, CZ - D + 0.25, cx + D - 0.25, CZ + D - 0.25, H);
      for (const [ax, az, rot, side] of [[0, -1, 0, 'n'], [0, 1, 0, 's'], [-1, 0, Math.PI / 2, 'w'], [1, 0, Math.PI / 2, 'e']]) {
        const x = cx + ax * (D - 0.05), z = CZ + az * (D - 0.05), at = (g, dx, y) => g.rotateY(rot).translate(x + (rot ? 0 : dx), y, z + (rot ? dx : 0));
        // ground floor: spandrel, arch ring, keystone, a row of little gold arches (the frieze), the gold band under the deck
        f.add(at(box(2 * D - 0.26, 0.34, 0.1), 0, H - 0.33), WH);
        f.add(at(torus(0.78, 0.07, 5, 16, Math.PI), 0, H - 0.95), WH);
        f.add(at(box(0.14, 0.2, 0.14), 0, H - 0.2), GOLD);
        f.add(at(box(2 * D, 0.07, 0.12), 0, H + 0.02), GOLD);
        if (hi()) for (const u of [-0.72, -0.36, 0.36, 0.72]) f.add(at(torus(0.13, 0.022, 4, 8, Math.PI), u, H - 0.42), GOLD);
        // lantern storey: glass wall with a white lattice on the closed sides; an arched header on the doorway sides
        const wh = top - H - 0.3;
        if (!open.includes(side)) {
          f.add(at(box(2 * D - 0.3, wh - 0.75, 0.02), 0, H + 0.9 + (wh - 0.75) / 2), GLASS);
          for (const u of [-0.74, -0.37, 0, 0.37, 0.74]) f.add(at(box(0.04, wh - 0.75, 0.05), u, H + 0.9 + (wh - 0.75) / 2), WH);
          if (hi()) for (let yy = H + 1.25; yy < top - 0.45; yy += 0.36) f.add(at(box(2 * D - 0.3, 0.035, 0.05), 0, yy), WH);
        } else {
          f.add(at(torus(0.7, 0.05, 5, 14, Math.PI), 0, top - 1.0), WH);
          // door jambs: the arch stands on two posts that rise from the deck (they also end the railings and take the handrails)
          for (const u of [-0.7, 0.7]) { f.add(at(box(0.1, top - 1.0 - H, 0.1), u, H + (top - 1.0 - H) / 2), WH); f.add(at(box(0.15, 0.06, 0.15), u, top - 1.0), GOLD); }
          f.add(at(box(0.12, 0.16, 0.12), 0, top - 0.32), GOLD);
        }
        // stepped cornice
        f.add(at(box(2 * D, 0.1, 0.1), 0, top - 0.05), WH);
        f.add(at(box(2 * D + 0.16, 0.08, 0.16), 0, top + 0.04), WH);
      }
      // deck railings: balustrades (leave the doorways of `open` sides free: 1.4 m in the middle)
      const sides = { n: [cx - D, CZ - D, cx + D, CZ - D + 0.06], s: [cx - D, CZ + D - 0.06, cx + D, CZ + D], w: [cx - D, CZ - D, cx - D + 0.06, CZ + D], e: [cx + D - 0.06, CZ - D, cx + D, CZ + D] };
      const railSeg = (x0, z0, x1, z1) => { if (x1 - x0 < 0.02 || z1 - z0 < 0.02) return; balustrade(x0, z0, x1, z1); f.box(x0, H, z0, x1, H + 0.95, z1); };
      for (const k of Object.keys(sides)) {
        const [x0, z0, x1, z1] = sides[k], GAP = 0.7;
        if (!open.includes(k)) railSeg(x0, z0, x1, z1);
        else if (k === 'n' || k === 's') { railSeg(x0, z0, cx - GAP, z1); railSeg(cx + GAP, z0, x1, z1); } else { railSeg(x0, z0, x1, CZ - GAP); railSeg(x0, CZ + GAP, x1, z1); }
      }
      // roof slab, a low drum, the glass dome with ribs + two lattice rings, a gold ball-and-spire finial, corner urns
      f.add(box(2 * D + 0.3, 0.12, 2 * D + 0.3).translate(cx, top + 0.14, CZ), WH);
      const dr = big ? 1.25 : 1.05, dy = top + 0.4;
      f.add(cyl(dr + 0.06, dr + 0.1, 0.22, 20).translate(cx, top + 0.2, CZ), WH);
      f.add(torus(dr + 0.07, 0.03, 4, 24).rotateX(Math.PI / 2).translate(cx, dy, CZ), GOLD);
      f.add(new THREE.SphereGeometry(dr, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 1.2, 1).translate(cx, dy, CZ), GLASS);
      const ribs = hi() ? 12 : 8;
      for (let i = 0; i < ribs; i++) f.add(torus(dr, 0.028, 4, 12, Math.PI / 2).rotateZ(Math.PI / 2).rotateY((i / ribs) * Math.PI * 2).scale(1, 1.2, 1).translate(cx, dy, CZ), WH);
      for (const ph of [0.45, 0.95]) f.add(torus(dr * Math.cos(ph), 0.022, 4, 24).rotateX(Math.PI / 2).translate(cx, dy + dr * 1.2 * Math.sin(ph), CZ), WH);
      const fy = dy + dr * 1.2;
      f.add(cyl(0.09, 0.14, 0.18, 10).translate(cx, fy - 0.04, CZ), GOLD);
      f.add(sphere(0.12, 10, 8).translate(cx, fy + 0.22, CZ), GOLD);
      f.add(new THREE.ConeGeometry(0.06, 0.6, 8).translate(cx, fy + 0.62, CZ), GOLD);
      if (big) {      // a pennant on the centre spire
        f.add(cyl(0.012, 0.012, 0.7, 5).translate(cx, fy + 0.9, CZ), GOLD);
        f.add(new THREE.ConeGeometry(0.14, 0.42, 3).rotateZ(-Math.PI / 2).scale(1, 1, 0.08).translate(cx + 0.22, fy + 1.45, CZ), 'fabric_cotton', RED);
      }
      if (hi()) for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        f.add(cyl(0.07, 0.05, 0.16, 8).translate(cx + sx * (D + 0.02), top + 0.2, CZ + sz * (D + 0.02)), WH);
        f.add(sphere(0.07, 8, 6).translate(cx + sx * (D + 0.02), top + 0.42, CZ + sz * (D + 0.02)), GOLD);
      }
    };
    castleTower(XS[0], false, ['e', 's']);
    castleTower(XS[1], true, ['w', 'e', 's']);
    castleTower(XS[2], false, ['w', 's']);
    // colonnade walkways between the towers: a white deck on columns with arches and a panelled fascia, balustrades,
    // and a little pitched glass roof over it (the "glasshouse" gallery)
    for (let k = 0; k < 2; k++) {
      const x0 = XS[k] + D, x1 = XS[k + 1] - D, w = 0.7, xm = (x0 + x1) / 2, span = x1 - x0;
      f.add(box(span, 0.14, 2 * w).translate(xm, H - 0.07, CZ), WH);
      f.box(x0, H - 0.16, CZ - w, x1, H, CZ + w, { crawl: true });
      f.surf('climb', x0, CZ - w + 0.12, x1, CZ + w - 0.12, H);
      for (const sd of [-1, 1]) {
        const z = CZ + sd * w;
        balustrade(x0, z - 0.03, x1, z + 0.03); f.box(x0, H, z - 0.03, x1, H + 0.95, z + 0.03);
        f.add(box(span, 0.3, 0.08).translate(xm, H - 0.29, z), WH);                                  // fascia
        f.add(box(span, 0.05, 0.1).translate(xm, H + 0.0, z), GOLD);
        if (hi()) for (const u of [-0.25, 0.25]) f.add(box(0.14, 0.14, 0.03).rotateZ(Math.PI / 4).translate(xm + u * span, H - 0.29, z + sd * 0.045), GOLD);      // diamond panels
        for (const t of [0.25, 0.75]) f.add(torus(span * 0.22, 0.05, 5, 12, Math.PI).translate(x0 + span * t, H - 0.62, z), WH);                                  // two arches per bay
        // a column in the middle with a base + gold capital
        const cz = CZ + sd * (w - 0.1);
        f.add(cyl(0.09, 0.11, H - 0.7, 10).translate(xm, 0.12, cz), WH); f.add(box(0.3, 0.12, 0.3).translate(xm, 0.06, cz), WH);
        f.add(cyl(0.15, 0.1, 0.1, 10).translate(xm, H - 0.6, cz), GOLD);
        f.cyl(xm, cz, 0.11, 0, H - 0.16);
        // glass roof: posts at the rail + two pitched panes
        for (const px of [x0 + 0.06, x1 - 0.06]) f.add(box(0.05, 1.0, 0.05).translate(px, H + 1.38, z), WH);
        f.add(box(span, 0.03, 0.82).rotateX(sd * 0.5).translate(xm, H + 2.07, CZ + sd * 0.36), GLASS);
        f.add(box(span, 0.05, 0.05).translate(xm, H + 1.88, z), WH);
      }
      f.add(box(span, 0.06, 0.06).translate(xm, H + 2.27, CZ), WH);      // ridge
      if (hi()) for (const t of [0.33, 0.67]) for (const sd of [-1, 1]) f.add(box(0.035, 0.035, 0.86).rotateX(sd * 0.5).translate(x0 + span * t, H + 2.08, CZ + sd * 0.36), WH);
    }
    // stairs up into the right tower from the south, tube slides down from the left + centre towers
    bridge(XS[2], CZ + D, XS[2], CZ + D + 3.9, H, 0, 'z', 0.65, WH);
    slide(XS[0], CZ + D, XS[0], CZ + D + 4.3, H, 'z', 6.0);
    slide(XS[1], CZ + D, XS[1], CZ + D + 4.8, H, 'z', 6.5);
    {      // the stair: step ridges, newel posts with gold balls, a red runner
      const sx = XS[2], z0 = CZ + D, run = 3.9;
      for (let i = 0; i < 12; i++) { const t = (i + 0.5) / 12; f.add(box(1.3, 0.05, 0.1).translate(sx, H * (1 - t) + 0.02, z0 + run * t), WH); }
      f.add(box(0.5, 0.012, Math.hypot(run, H)).rotateX(Math.atan2(H, run)).translate(sx, H / 2 + 0.012, z0 + run / 2), 'fabric_cotton', 0xb8322e);
      for (const sd of [-1, 1]) { f.add(box(0.14, 1.0, 0.14).translate(sx + sd * 0.72, 0.5, z0 + run + 0.05), WH); f.add(sphere(0.1, 8, 6).translate(sx + sd * 0.72, 1.08, z0 + run + 0.05), GOLD); f.cyl(sx + sd * 0.72, z0 + run + 0.05, 0.09, 0, 1.0); }
    }
    // palace garden: flower beds along the front, two lamp standards
    for (const [bx, bz, bw] of [[10.75, -8.1, 1.5], [14.45, -8.1, 1.5]]) {
      const b = put(id, bx, bz);
      b.add(rbox(bw, 0.22, 0.5, 0.04, { rs: 1 }).translate(0, 0.11, 0), 'plant_pot', 0xf2efe9);
      b.add(box(bw - 0.1, 0.03, 0.4).translate(0, 0.225, 0), 'soil');
      const n = hi() ? 9 : 5;
      for (let i = 0; i < n; i++) { const u = -bw / 2 + 0.15 + (bw - 0.3) * (i / (n - 1)); b.add(sphere(0.09, 7, 5).translate(u, 0.33, (i % 2 ? 0.08 : -0.08)), 'plastic', [RED, YEL, 0xff7ad1, 0xf4f4f0, PUR][i % 5]); b.add(sphere(0.1, 6, 4).scale(1, 0.5, 1).translate(u, 0.25, 0), 'plant_leaf', 0x3f7a3a); }
      b.box(-bw / 2, 0, -0.25, bw / 2, 0.24, 0.25);
    }
    for (const lx of [7.6, 17.6]) {
      const l = put(id, lx, -6.4);
      l.add(cyl(0.05, 0.09, 2.6, 8), 'metal_black'); l.add(cyl(0.14, 0.1, 0.12, 8).translate(0, 2.6, 0), GOLD);
      l.add(sphere(0.2, 12, 8).translate(0, 2.9, 0), 'lamp_shade'); l.add(new THREE.ConeGeometry(0.1, 0.22, 8).translate(0, 3.2, 0), GOLD);
      l.cyl(0, 0, 0.09, 0, 2.6);
    }
    // topiary cones + white garden benches in front (as in a palace garden)
    for (const [x, z] of [[10.8, -3.2], [14.5, -3.2]]) { const t = put(id, x, z); t.add(cyl(0.2, 0.24, 0.3, 10), 'plant_pot', 0xf2efe9); t.add(new THREE.ConeGeometry(0.42, 1.5, 10).translate(0, 1.05, 0), 'plant_leaf', 0x356b3a); t.cyl(0, 0, 0.3, 0, 1.6); }

    // swing set, south of the castle
    const px = 12.5, pz = -0.7, TOP = 2.4, LEN = 1.85, T = 2.7, AMP = 0.5, HALF = 3.1;
    const sf = put(id, px, pz);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) sf.add(tube([[sx * HALF, TOP, 0], [sx * (HALF + 0.2), 0, sz * 0.8]], 0.05, 4, 8), 'plastic_glossy', BLU);
    sf.add(cyl(0.05, 0.05, 2 * HALF, 8).rotateZ(Math.PI / 2).translate(HALF, TOP, 0), 'plastic_glossy', BLU);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) sf.cyl(sx * (HALF + 0.2), sz * 0.8, 0.09, 0, 0.9);
    [-1.9, 0, 1.9].forEach((ox, i) => {
      const g = new THREE.Group(); g.position.set(px + ox, TOP, pz);
      for (const sx of [-1, 1]) g.add(mesh(new THREE.CylinderGeometry(0.012, 0.012, LEN, 5).translate(sx * 0.24, -LEN / 2, 0), 0x777a7e));
      g.add(mesh(new THREE.BoxGeometry(0.58, 0.05, 0.24).translate(0, -LEN, 0), [RED, YEL, GRN][i]));
      dyn.add(g);
      const col = { kind: 'box', min: V3(0, 0, 0), max: V3(0, 0, 0), noCamera: true };
      dynamic.push(col);
      movers.push((dt, t) => {
        const a = AMP * Math.sin((t / T) * Math.PI * 2 + i * 1.9);
        g.rotation.x = -a;
        const z = pz + LEN * Math.sin(a), y = TOP - LEN * Math.cos(a);
        col.min.set(px + ox - 0.29, y - 0.04, z - 0.14); col.max.set(px + ox + 0.29, y + 0.04, z + 0.14);
      });
    });
    benchWood(put(id, 17.3, -4.6, W), { w: 1.8, d: 0.38, key: 'wood_white_oak' });
  }
  // balance course (rides zone, north edge): a low beam and stumps of rising height
  {
    const id = 'rides';
    const beam = put(id, 4.4, -11.4);
    beam.add(rbox(3.6, 0.2, 0.26, 0.03, { rs: 1 }).translate(0, 0.1, 0), 'wood_oak'); beam.box(-1.8, 0, -0.13, 1.8, 0.2, 0.13);
    [[-2.2, -11.2, 0.2], [-1.4, -10.9, 0.35], [-2.3, -6.6, 0.5], [-2.2, -1.2, 0.35], [-1.2, -0.6, 0.2]].forEach(([x, z, h]) => { const p = put(id, x, z); p.add(cyl(0.3, 0.32, h, 10), 'wood_oak'); p.cyl(0, 0, 0.31, 0, h); });
  }

  // ======================================================================= the outer ring (the yard grew to 46 x 28 m)
  {      // PIRATE SHIP (west, slides zone): a deck 1.1 m up, a gangway from the east, a slide off the south end
    const id = 'slides', f = B.root(id, 0), { bridge, slide } = makeKit(f);
    const X0 = -22.4, X1 = -19.4, Z0 = -12.6, Z1 = -6.6, H = 1.1, xm = (X0 + X1) / 2, GZ = -8.0, HULL = 0x7a4a2c;
    f.add(rbox(X1 - X0, H, Z1 - Z0, 0.06, { rs: 1 }).translate(xm, H / 2, (Z0 + Z1) / 2), 'wood_oak', HULL);
    f.add(box(X1 - X0 + 0.1, 0.12, Z1 - Z0 + 0.1).translate(xm, H * 0.55, (Z0 + Z1) / 2), 'plastic_glossy', YEL);          // the gold stripe
    f.add(box(X1 - X0 - 0.12, 0.03, Z1 - Z0 - 0.12).translate(xm, H + 0.005, (Z0 + Z1) / 2), 'wood_oak');
    f.box(X0, 0, Z0, X1, H, Z1); f.surf('climb', X0 + 0.25, Z0 + 0.25, X1 - 0.25, Z1 - 0.25, H);
    // the pointed prow (north)
    f.add(new THREE.CylinderGeometry((X1 - X0) / 2, (X1 - X0) / 2, H, 3, 1).rotateY(Math.PI).scale(1, 1, 0.75).translate(xm, H / 2, Z0 - 0.5), 'wood_oak', HULL);
    f.box(xm - 0.7, 0, Z0 - 1.0, xm + 0.7, H, Z0);
    f.add(cyl(0.04, 0.05, 1.6, 6).rotateX(-1.1).translate(xm, H + 0.1, Z0 - 0.2), 'wood_oak');                               // bowsprit
    // bulwarks with posts; doorways for the gangway (east) and the slide (south)
    const rail = (x0, z0, x1, z1) => {
      f.add(box(Math.max(0.08, x1 - x0), 0.5, Math.max(0.08, z1 - z0)).translate((x0 + x1) / 2, H + 0.3, (z0 + z1) / 2), 'wood_oak', HULL);
      f.add(box(Math.max(0.12, x1 - x0), 0.06, Math.max(0.12, z1 - z0)).translate((x0 + x1) / 2, H + 0.58, (z0 + z1) / 2), 'wood_oak');
      f.box(Math.min(x0, x1 - 0.06), H, Math.min(z0, z1 - 0.06), Math.max(x1, x0 + 0.06), H + 0.9, Math.max(z1, z0 + 0.06));
    };
    rail(X0, Z0, X1, Z0); rail(X0, Z0, X0, Z1);
    rail(X1, Z0, X1, GZ - 0.7); rail(X1, GZ + 0.7, X1, Z1);
    rail(X0, Z1, xm - 0.7, Z1); rail(xm + 0.7, Z1, X1, Z1);
    for (const [px, pz] of [[X0, Z0], [X1, Z0], [X0, Z1], [X1, Z1], [X1, GZ - 0.7], [X1, GZ + 0.7], [xm - 0.7, Z1], [xm + 0.7, Z1], [X0, (Z0 + Z1) / 2]]) { f.add(cyl(0.06, 0.06, 0.8, 8).translate(px, H, pz), 'wood_oak'); f.add(sphere(0.08, 8, 6).translate(px, H + 0.84, pz), 'plastic_glossy', YEL); }
    // mast, yard, sail, crow's nest, flag; a ship's wheel at the stern
    const mz = -10.2;
    f.add(cyl(0.09, 0.11, 5.2, 10).translate(xm, H, mz), 'wood_oak'); f.cyl(xm, mz, 0.12, H, H + 5.2);
    f.add(cyl(0.04, 0.04, 2.6, 6).rotateZ(Math.PI / 2).translate(xm + 1.3, H + 4.0, mz), 'wood_oak');
    f.add(cyl(0.04, 0.04, 2.6, 6).rotateZ(Math.PI / 2).translate(xm + 1.3, H + 2.0, mz), 'wood_oak');
    f.add(box(2.4, 1.9, 0.03).translate(xm, H + 3.0, mz + 0.06), 'fabric_cotton', 0xf4efe2);
    for (const u of [-0.8, 0, 0.8]) f.add(box(0.36, 1.9, 0.012).translate(xm + u, H + 3.0, mz + 0.08), 'fabric_cotton', RED);
    f.add(cyl(0.42, 0.34, 0.36, 12).translate(xm, H + 4.35, mz), 'wood_oak', HULL);
    f.add(new THREE.ConeGeometry(0.2, 0.6, 3).rotateZ(-Math.PI / 2).scale(1, 1, 0.08).translate(xm + 0.34, H + 5.0, mz), 'fabric_cotton', 0x22252b);
    f.add(cyl(0.05, 0.07, 0.7, 8).translate(xm, H, Z1 - 1.0), 'wood_oak'); f.add(torus(0.3, 0.035, 5, 14).translate(xm, H + 0.85, Z1 - 1.06), 'wood_oak', HULL);
    f.cyl(xm, Z1 - 1.0, 0.1, H, H + 0.8);
    bridge(X1, GZ, X1 + 2.8, GZ, H, 0, 'x');
    slide(xm, Z1, xm, Z1 + 2.6, H, 'z', 5.0);
    // a few barrels alongside
    for (const [bx, bz] of [[-18.9, -11.6], [-18.6, -12.5]]) { const b = put(id, bx, bz); b.add(cyl(0.28, 0.28, 0.62, 12), 'wood_oak', HULL); for (const y of [0.12, 0.5]) b.add(torus(0.285, 0.02, 4, 14).rotateX(Math.PI / 2).translate(0, y, 0), 'metal_steel'); b.cyl(0, 0, 0.28, 0, 0.62); }
  }
  {      // BOUNCY CASTLE (east, picnic zone): an inflatable pad that throws you up, walls on three sides, a soft ramp in
    const id = 'picnic', f = B.root(id, 0);
    const X0 = 19.0, X1 = 22.4, Z0 = 4.2, Z1 = 10.2, H = 0.5, zm = (Z0 + Z1) / 2;
    f.add(rbox(X1 - X0, H, Z1 - Z0, 0.12, { rs: 2 }).translate((X0 + X1) / 2, H / 2, zm), 'plastic_glossy', BLU);
    for (let i = 0; i < 5; i++) f.add(box(X1 - X0 - 0.3, 0.012, 0.06).translate((X0 + X1) / 2, H + 0.004, Z0 + (Z1 - Z0) * (i + 0.5) / 5 + 0.6 - 0.6), 'plastic_glossy', 0x2f6fb0);
    B.colliders.push({ kind: 'box', min: V3(X0, 0, Z0), max: V3(X1, H, Z1),
      ride(st, info) { st.vel.y = Math.max(Math.sqrt(2 * G * (0.6 + 1.3 * st.radius)), Math.min(9, info.impact * 0.85)); st.grounded = false; } });
    const wall = (x0, z0, x1, z1, tint) => { f.add(rbox(x1 - x0, 1.3, z1 - z0, 0.14, { rs: 2 }).translate((x0 + x1) / 2, H + 0.65, (z0 + z1) / 2), 'plastic_glossy', tint); f.box(x0, H, z0, x1, H + 2.4, z1); };
    wall(X0, Z0 - 0.4, X1, Z0, YEL); wall(X0, Z1, X1, Z1 + 0.4, YEL); wall(X1, Z0 - 0.4, X1 + 0.4, Z1 + 0.4, RED);
    for (const [px, pz, tint] of [[X0 + 0.2, Z0 - 0.2, RED], [X0 + 0.2, Z1 + 0.2, RED], [X1 + 0.2, Z0 - 0.2, PUR], [X1 + 0.2, Z1 + 0.2, PUR]]) {
      f.add(cyl(0.34, 0.36, 2.6, 14).translate(px, 0, pz), 'plastic_glossy', tint);
      f.add(new THREE.ConeGeometry(0.46, 0.8, 14).translate(px, 3.0, pz), 'plastic_glossy', YEL);
      f.add(sphere(0.09, 8, 6).translate(px, 3.44, pz), 'plastic_glossy', RED);
      f.cyl(px, pz, 0.36, 0, 2.6);
    }
    f.add(torus(1.2, 0.16, 6, 14, Math.PI).rotateY(Math.PI / 2).translate(X0 + 0.2, H + 1.3, zm), 'plastic_glossy', GRN);      // entrance arch (stands on the two posts below)
    for (const u of [-1.2, 1.2]) { f.add(cyl(0.16, 0.16, 1.3, 10).translate(X0 + 0.2, H, zm + u), 'plastic_glossy', GRN); f.cyl(X0 + 0.2, zm + u, 0.16, H, H + 1.3); }
    // the soft ramp up (west side)
    f.add(box(Math.hypot(1.3, H), 0.1, 2.0).rotateZ(Math.atan2(H, 1.3)).translate(X0 - 0.65, H / 2 - 0.05, zm), 'plastic_glossy', ORG);
    f.add(box(1.3, 0.02, 2.0).translate(X0 - 0.65, 0.01, zm), 'plastic_glossy', ORG);
    B.colliders.push({ kind: 'ramp', min: V3(X0 - 1.3, -0.16, zm - 1.0), max: V3(X0, H, zm + 1.0), axis: 'x', dir: 1, y0: 0, y1: H, smooth: true });
  }
  {      // BOUNCE MUSHROOMS (south-west, sandpit zone): hop from cap to cap, each one higher
    const id = 'sandpit';
    [[-19.4, 3.4, 0.1, RED], [-21.2, 4.8, 0.35, YEL], [-19.8, 6.6, 0.6, RED], [-21.4, 8.4, 0.85, PUR], [-19.6, 10.2, 1.1, RED], [-21.3, 12.0, 0.5, ORG]].forEach(([x, z, h, tint]) => {
      const m = put(id, x, z), R = 0.62;
      m.add(cyl(0.2, 0.26, h, 12), 'plastic', 0xf4efe2);
      m.add(new THREE.SphereGeometry(R, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.45, 1).translate(0, h, 0), 'plastic_glossy', tint);
      m.add(cyl(R, R, 0.03, 16).translate(0, h - 0.015, 0), 'plastic', 0xf4efe2);
      if (K.q > 0.3) for (let i = 0; i < 5; i++) { const a = i * 1.257 + x; m.add(sphere(0.08, 7, 5).scale(1, 0.4, 1).translate(Math.cos(a) * R * 0.55, h + R * 0.45 * 0.78, Math.sin(a) * R * 0.55), 'plastic', 0xffffff); }
      B.colliders.push({ kind: 'cyl', center: V3(x, 0, z), radius: R, height: h + R * 0.45 * 0.6,
        ride(st, info) { st.vel.y = Math.max(Math.sqrt(2 * G * (0.75 + 1.3 * st.radius)), Math.min(9, info.impact * 0.85)); st.grounded = false; } });
    });
  }
  {      // HEDGE MAZE (north-east, swings zone): the palace garden — low hedges in a zig-zag, topiary balls on the ends
    const id = 'swings', f = B.root(id, 0), HG = 0x3d7a3f, X0 = 18.9, X1 = 22.6, hh = 0.55;
    const hedge = (x0, z0, x1, z1) => { f.add(rbox(x1 - x0, hh, z1 - z0, 0.06, { rs: 1 }).translate((x0 + x1) / 2, hh / 2, (z0 + z1) / 2), 'plant_leaf', HG); f.box(x0, 0, z0, x1, hh, z1); };
    const ball = (x, z) => { f.add(sphere(0.3, 10, 8).translate(x, hh + 0.2, z), 'plant_leaf', 0x4c8f4a); };
    [-11.6, -9.9, -8.2, -6.5, -4.8, -3.1].forEach((z, i) => {
      if (i % 2 === 0) { hedge(X0, z - 0.15, X1 - 1.1, z + 0.15); ball(X1 - 1.1, z); } else { hedge(X0 + 1.1, z - 0.15, X1, z + 0.15); ball(X0 + 1.1, z); }
    });
    hedge(X0 - 0.3, -11.75, X0, -4.0); ball(X0 - 0.15, -4.0); ball(X0 - 0.15, -11.75);
    // a little statue-fountain at the far end as the prize
    const st = put(id, 20.8, -12.8);
    st.add(cyl(0.5, 0.56, 0.3, 14), 'stone_travertine'); st.add(cyl(0.12, 0.16, 0.7, 10).translate(0, 0.3, 0), 'stone_travertine'); st.add(cyl(0.34, 0.1, 0.12, 14).translate(0, 1.0, 0), 'stone_travertine'); st.add(sphere(0.12, 10, 8).translate(0, 1.2, 0), 'metal_brass');
    st.cyl(0, 0, 0.56, 0, 1.1);
  }
  // ======================================================================= picnic corner
  {
    const id = 'picnic';
    const table = (x, z, rot, tint) => {
      const f = put(id, x, z, rot), w = 1.8, h = 0.72;
      f.add(rbox(w, 0.05, 0.8, 0.012, { rs: 1 }).translate(0, h - 0.025, 0), 'wood_oak');
      for (const sz of [-1, 1]) f.add(rbox(w, 0.045, 0.28, 0.01, { rs: 1 }).translate(0, 0.42, sz * 0.66), 'wood_oak');
      for (const sx of [-1, 1]) {
        const lx = sx * (w / 2 - 0.22);
        f.add(box(0.06, h - 0.05, 0.06).translate(lx, (h - 0.05) / 2, 0), 'plastic_glossy', tint);
        f.add(box(0.06, 0.05, 1.6).translate(lx, 0.37, 0), 'plastic_glossy', tint);
        for (const sz of [-1, 1]) f.add(box(0.06, 0.37, 0.06).translate(lx, 0.185, sz * 0.66), 'plastic_glossy', tint);
        f.box(lx - 0.04, 0, -0.8, lx + 0.04, 0.4, 0.8); f.box(lx - 0.04, 0.4, -0.04, lx + 0.04, h - 0.05, 0.04);
      }
      f.box(-w / 2, h - 0.06, -0.4, w / 2, h, 0.4, { crawl: true });
      for (const sz of [-1, 1]) f.box(-w / 2, 0.37, sz * 0.66 - 0.14, w / 2, 0.44, sz * 0.66 + 0.14, { crawl: true });
      f.surf('table', -w / 2 + 0.08, -0.32, w / 2 - 0.08, 0.32, h);
    };
    table(9.2, 3.8, 0, GRN); table(13.6, 6.6, 0.5, BLU); table(10.0, 9.4, 0, RED);
    benchWood(put(id, 17.3, 4.0, W), { w: 1.8, d: 0.38 });
    benchWood(put(id, 13.5, 11.4, N), { w: 2.0, d: 0.38 });
    const bins = put(id, 16.6, 11.2);
    [BLU, YEL, GRN].forEach((tint, i) => { bins.add(cyl(0.2, 0.17, 0.62, 12).translate((i - 1) * 0.48, 0, 0), 'plastic', tint); bins.cyl((i - 1) * 0.48, 0, 0.21, 0, 0.62); });
    const tap = put(id, 7.0, 8.0);
    tap.add(cyl(0.16, 0.2, 0.85, 12), 'stone_travertine'); tap.add(cyl(0.24, 0.16, 0.08, 12).translate(0, 0.85, 0), 'metal_steel');
    tap.cyl(0, 0, 0.25, 0, 0.93);
    const cart = put(id, 7.6, 2.2);
    cart.add(rbox(1.3, 0.75, 0.7, 0.04, { rs: 1 }).translate(0, 0.55, 0), 'plastic_glossy', RED);
    for (const sx of [-1, 1]) cart.add(cyl(0.2, 0.2, 0.06, 12).rotateX(Math.PI / 2).translate(sx * 0.5, 0.2, 0.36), 'rubber');
    cart.add(cyl(0.025, 0.025, 1.5, 6).translate(0, 0.92, 0), 'metal_steel');
    cart.add(new THREE.ConeGeometry(1.1, 0.42, 8).translate(0, 2.5, 0), 'plastic_glossy', YEL);
    cart.box(-0.65, 0, -0.35, 0.65, 0.93, 0.35); cart.surf('counter', -0.55, -0.27, 0.55, 0.27, 0.93);
    void PUR; void E; void S; void COL;
  }

  // ======================================================================= finalize
  const stats = B.finalize(group);
  const contact = buildContactShadows({ colliders: B.colliders.filter((c) => !c.ride || c.kind === 'cyl'), surfaces: B.surfaces, Q });
  if (contact) { group.add(contact); stats.meshes++; }
  group.add(dyn);
  group.updateMatrixWorld(true);
  if (scene) scene.add(group);
  stats.ms = Math.round(performance.now() - t0);
  stats.colliders = B.colliders.length; stats.surfaces = B.surfaces.length;
  let tLocal = 0;
  const step = (dt, tAbs) => { tLocal += dt; const t = Number.isFinite(tAbs) ? tAbs : tLocal; for (const m of movers) m(dt, t); };
  step(0);
  void house; void q;
  return { group, colliders: B.colliders, surfaces: B.surfaces, lamps: B.lamps, stats, dynamic, step, seesaws, update() {} };
}
