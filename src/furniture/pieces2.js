// Furniture pieces (part 2): kitchen, bedroom, bathroom, kids, study, outdoor.
// Local frame: origin on the floor at the footprint centre, front facing +Z (back against the wall at -Z), width along X.
import * as THREE from '../../lib/three/build/three.module.js';
import { rbox, cushion, pillow, box, cyl, lathe, sphere, torus, tube, slab, roundRectShape, stadiumShape, ellipseShape, bendX, drape, rng } from './shapes.js';
import { K, COL, tableLamp, bookRow, bookStack, vase, bowl, smallPlant, candle, photoFrame, sculptureSmall, mirrorRect, sconce, bladePlant } from './pieces.js';

const q = () => K.q;
const seg = (hi, lo = Math.max(6, Math.round(hi / 2))) => (K.q >= 0.9 ? hi : K.q >= 0.6 ? Math.round((hi + lo) / 2) : lo);

function flip(g) {
  const ix = g.getIndex();
  if (ix) for (let i = 0; i < ix.count; i += 3) { const a = ix.getX(i + 1); ix.setX(i + 1, ix.getX(i + 2)); ix.setX(i + 2, a); }
  else for (const name of Object.keys(g.attributes)) {
    const at = g.attributes[name], k = at.itemSize, arr = at.array;
    for (let t = 0; t + 2 < at.count; t += 3) for (let c = 0; c < k; c++) { const i1 = (t + 1) * k + c, i2 = (t + 2) * k + c, tmp = arr[i1]; arr[i1] = arr[i2]; arr[i2] = tmp; }
  }
  const n = g.getAttribute('normal'); for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i));
  return g;
}
/** thick folded strip: cross-section path [[z,y]...] of thickness t, extruded along X by w (centred) */
function foldStrip(path, t, w) {
  const L = [], R = [];
  for (let i = 0; i < path.length; i++) {
    const a = path[Math.max(0, i - 1)], b = path[Math.min(path.length - 1, i + 1)];
    let dz = b[0] - a[0], dy = b[1] - a[1]; const l = Math.hypot(dz, dy) || 1; dz /= l; dy /= l;
    L.push(new THREE.Vector2(path[i][0] - dy * t / 2, path[i][1] + dz * t / 2));
    R.push(new THREE.Vector2(path[i][0] + dy * t / 2, path[i][1] - dz * t / 2));
  }
  const shape = new THREE.Shape([...L, ...R.reverse()]);
  const g = new THREE.ExtrudeGeometry(shape, { depth: w, bevelEnabled: false, curveSegments: 4 });
  g.translate(0, 0, -w / 2); g.rotateY(Math.PI / 2);   // extrusion now along X; shape x -> -z
  const p = g.getAttribute('position'); for (let i = 0; i < p.count; i++) p.setZ(i, -p.getZ(i));
  flip(g); g.computeVertexNormals();
  return g;
}
function hangingTowel(f, x, y, z, w = 0.45, len = 0.5, tint = COL.white, rb = 0.015) {
  const path = [];
  for (let i = 0; i <= 6; i++) { const t = i / 6; path.push([-rb - 0.002 - t * 0.01, -len * (1 - t) * 0.92]); }
  for (let i = 1; i < 8; i++) { const a = Math.PI - (i / 8) * Math.PI; path.push([Math.cos(a) * (rb + 0.006), Math.sin(a) * (rb + 0.006)]); }
  for (let i = 0; i <= 6; i++) { const t = i / 6; path.push([rb + 0.002 + t * 0.012, -len * t]); }
  f.add(foldStrip(path, 0.01, w).translate(x, y, z), 'fabric_cotton', tint);
}
function towelStack(f, x, y, z, n = 3, tints = [COL.white, COL.oat, COL.sage]) {
  let yy = y;
  for (let i = 0; i < n; i++) { f.add(cushion(0.36, 0.055, 0.26, { r: 0.025, puff: [0, 0.006, 0.0], q: q() * 0.7, seed: 200 + i }).translate(x + (i % 2) * 0.01, yy + 0.0275, z), 'fabric_cotton', tints[i % tints.length]); yy += 0.055; }
  return yy;
}
function bottle(f, x, y, z, h = 0.18, tint = 0x8a5a2a) {
  f.add(lathe([[0, 0], [0.032, 0], [0.034, h * 0.7], [0.012, h * 0.82], [0.012, h], [0, h]], 12).translate(x, y, z), 'plastic_glossy', tint);
}

// ------------------------------------------------------------------ kitchen
/** base cabinet run. o: { w, d, h, front, sink: x, cook: x, top } */
export function baseRun(f, o = {}) {
  const w = o.w, d = o.d ?? 0.62, h = o.h ?? 0.91, front = o.front ?? 'wood_white_oak', top = o.top ?? 'quartz_counter';
  f.add(box(w - 0.02, 0.1, d - 0.1).translate(0, 0.05, -0.05), 'wood_black');
  f.add(box(w, h - 0.13, d - 0.05).translate(0, 0.1 + (h - 0.13) / 2, -0.025), front);
  const units = Math.max(1, Math.round(w / 0.6)), uw = w / units;
  for (let i = 0; i < units; i++) {
    const cx = -w / 2 + uw * (i + 0.5);
    const isSink = o.sink != null && Math.abs(cx - o.sink) < uw * 0.6, isCook = o.cook != null && Math.abs(cx - o.cook) < uw * 0.6;
    const drawers = isCook || (!isSink && i % 2 === 0) ? [0.16, 0.25, 0.34] : [0.765];
    let y = 0.1 + 0.003;
    for (const dh of drawers) {
      f.add(rbox(uw - 0.004, dh - 0.004, 0.02, 0.002, { rs: 1 }).translate(cx, y + dh / 2, d / 2 - 0.01), front);
      f.add(rbox(Math.min(0.32, uw * 0.6), 0.012, 0.02, 0.005, { rs: 1 }).translate(cx, y + dh - 0.03, d / 2 + 0.01), 'metal_brass');
      y += dh;
    }
  }
  const ty = h - 0.03, ov = 0.02;
  const cut = o.sink != null ? { x: o.sink, w: 0.72, d: 0.42 } : null;
  if (cut) {
    const zc = 0.02, zz0 = zc - cut.d / 2, zz1 = zc + cut.d / 2, x0 = cut.x - cut.w / 2, x1 = cut.x + cut.w / 2;
    const pieces = [[-w / 2, x0, -d / 2, d / 2 + ov], [x1, w / 2, -d / 2, d / 2 + ov], [x0, x1, -d / 2, zz0], [x0, x1, zz1, d / 2 + ov]];
    for (const [a, b, c, e] of pieces) f.add(box(b - a, 0.03, e - c).translate((a + b) / 2, ty + 0.015, (c + e) / 2), top);
    // basin
    f.add(box(cut.w - 0.02, 0.01, cut.d - 0.02).translate(cut.x, ty - 0.2, zc), 'metal_steel');
    for (const sx of [-1, 1]) f.add(box(0.01, 0.2, cut.d - 0.02).translate(cut.x + sx * (cut.w / 2 - 0.015), ty - 0.1, zc), 'metal_steel');
    for (const sz of [-1, 1]) f.add(box(cut.w - 0.02, 0.2, 0.01).translate(cut.x, ty - 0.1, zc + sz * (cut.d / 2 - 0.015)), 'metal_steel');
    f.add(cyl(0.025, 0.025, 0.02, 12).translate(cut.x, ty + 0.03, zz0 - 0.06), 'metal_chrome');
    f.add(tube([[cut.x, ty + 0.03, zz0 - 0.06], [cut.x, ty + 0.38, zz0 - 0.06], [cut.x, ty + 0.42, zz0 + 0.06], [cut.x, ty + 0.3, zz0 + 0.17]], 0.012, 16, 8), 'metal_chrome');
  } else f.add(box(w, 0.03, d + ov).translate(0, ty + 0.015, ov / 2), top);
  if (o.cook != null) {
    f.add(rbox(0.8, 0.008, 0.52, 0.004).translate(o.cook, ty + 0.034, 0.02), 'screen_off');
    for (const [dx, dz, rr] of [[-0.2, -0.12, 0.1], [0.2, -0.12, 0.08], [-0.2, 0.13, 0.08], [0.2, 0.13, 0.11]]) f.add(torus(rr, 0.002, 3, 24).rotateX(Math.PI / 2).translate(o.cook + dx, ty + 0.039, 0.02 + dz), 'metal_steel');
  }
  f.box(-w / 2, 0, -d / 2, w / 2, h, d / 2 + ov);
  f.surf('counter', -w / 2 + 0.05, -d / 2 + 0.05, w / 2 - 0.05, d / 2 - 0.03, h);
  if (o.decor !== false && q() > 0.3) {
    const r = K.r, dx = o.sink != null ? o.sink : 0;
    // cutting board + bowl, oil bottles, utensil crock
    const bx = o.cook != null ? o.cook + 0.75 : dx + 0.8;
    if (bx < w / 2 - 0.2) { f.add(rbox(0.42, 0.025, 0.3, 0.01).rotateY(0.2).translate(bx, h + 0.0125, -0.1), 'wood_oak'); bowl(f, bx - 0.05, h + 0.025, -0.08, 0.1, 'ceramic_glaze', COL.cream); }
    const cx = o.cook != null ? o.cook - 0.6 : -w / 2 + 0.3;
    if (cx > -w / 2 + 0.1) { f.add(cyl(0.065, 0.06, 0.16, 14).translate(cx, h, -0.2), 'ceramic_glaze', 0x3c3a36); for (let i = 0; i < 4; i++) f.add(cyl(0.008, 0.008, 0.26, 5).rotateZ((i - 1.5) * 0.12).translate(cx + (i - 1.5) * 0.015, h + 0.1, -0.2), 'wood_oak'); }
    if (q() > 0.6) { bottle(f, cx + 0.15, h, -0.22, 0.24, 0x5b6b2a); bottle(f, cx + 0.22, h, -0.2, 0.2, 0xa0762a); }
    void r;
  }
}
/** tall unit (fridge / pantry / oven column) */
export function tallUnit(f, o = {}) {
  const w = o.w ?? 0.75, h = o.h ?? 2.4, d = o.d ?? 0.64, front = o.front ?? 'wood_white_oak', kind = o.kind ?? 'pantry';
  f.add(box(w - 0.02, 0.1, d - 0.1).translate(0, 0.05, -0.05), 'wood_black');
  f.add(box(w, h - 0.1, d - 0.04).translate(0, 0.1 + (h - 0.1) / 2, -0.02), front);
  if (kind === 'oven') {
    const oy = 0.95;
    f.add(rbox(w - 0.01, oy - 0.1, 0.02, 0.003).translate(0, 0.1 + (oy - 0.1) / 2, d / 2 - 0.01), front);
    f.add(rbox(w - 0.03, 0.6, 0.025, 0.004).translate(0, oy + 0.3, d / 2 - 0.01), 'metal_black');
    f.add(box(w - 0.12, 0.38, 0.004).translate(0, oy + 0.27, d / 2 + 0.004), 'screen_off');
    f.add(rbox(w - 0.2, 0.014, 0.03, 0.006).translate(0, oy + 0.53, d / 2 + 0.025), 'metal_steel');
    f.add(rbox(w - 0.01, h - oy - 0.61, 0.02, 0.003).translate(0, oy + 0.6 + (h - oy - 0.6) / 2, d / 2 - 0.01), front);
  } else {
    const doors = kind === 'fridge' ? [[0.1, 1.5], [1.5, h]] : [[0.1, h]];
    for (const [a, b] of doors) {
      f.add(rbox(w - 0.004, b - a - 0.004, 0.022, 0.003).translate(0, (a + b) / 2, d / 2 - 0.011), front);
      const hl = Math.min(0.9, (b - a) * 0.6);
      f.add(rbox(0.014, hl, 0.022, 0.006).translate(-w / 2 + 0.05, kind === 'fridge' && a < 1 ? b - hl / 2 - 0.08 : a + hl / 2 + 0.08, d / 2 + 0.012), 'metal_brass');
    }
  }
  f.box(-w / 2, 0, -d / 2, w / 2, h, d / 2);
}
export function rangeHood(f, o = {}) {   // f on the wall at hood bottom (y), back at z = 0
  const w = o.w ?? 0.95, h = o.h ?? 1.5, d = o.d ?? 0.5;
  f.add(rbox(w, h, d, 0.02, { taper: 0.72, rs: 2 }).translate(0, h / 2, d / 2), 'wall_plaster_warm');
  f.add(box(w + 0.01, 0.05, d + 0.01).translate(0, 0.025, d / 2), 'metal_brass');
  f.add(box(w - 0.1, 0.004, d - 0.1).translate(0, -0.001, d / 2), 'led_strip');
}
export function floatingShelf(f, w = 1.2) {   // back at z = 0, shelf bottom at local y = 0
  f.add(rbox(w, 0.045, 0.26, 0.006).translate(0, 0.0225, 0.13), 'wood_oak');
  if (q() > 0.4) {
    const r = K.r; let x = -w / 2 + 0.1;
    while (x < w / 2 - 0.12) {
      const k = r.int(0, 3);
      if (k === 0) { for (let i = 0; i < 4; i++) f.add(lathe([[0, 0], [0.1, 0], [0.11, 0.02], [0.115, 0.025], [0.105, 0.025], [0.09, 0.01], [0, 0.01]], 16).translate(x + 0.08, 0.045 + i * 0.022, 0.13), 'ceramic_glaze', COL.cream); x += 0.27; }
      else if (k === 1) { vase(f, x + 0.06, 0.045, 0.13, 0.22, 'ceramic_glaze', r.pick([COL.terracotta, COL.sage, 0x3c3a36]), 0); x += 0.16; }
      else if (k === 2) { for (let i = 0; i < 3; i++) f.add(lathe([[0, 0], [0.04, 0], [0.045, 0.1], [0.04, 0.1], [0.035, 0.01], [0, 0.01]], 12).translate(x + 0.05 + i * 0.1, 0.045, 0.12), 'glass_clear'); x += 0.32; }
      else { smallPlant(f, x + 0.08, 0.045, 0.13, 0.2, r.int(1, 99)); x += 0.2; }
    }
  }
}
/** kitchen island with waterfall quartz ends; stool side is +Z (overhang `oh`) */
export function island(f, o = {}) {
  const w = o.w ?? 3.0, d = o.d ?? 1.15, h = o.h ?? 0.92, oh = 0.3, top = o.top ?? 'quartz_counter';
  f.add(rbox(w, 0.04, d, 0.004, { rs: 1 }).translate(0, h - 0.02, 0), top);
  for (const sx of [-1, 1]) f.add(rbox(0.04, h - 0.04, d, 0.003, { rs: 1 }).translate(sx * (w / 2 - 0.02), (h - 0.04) / 2, 0), top);
  const bw = w - 0.08, bd = d - oh;
  f.add(box(bw - 0.02, 0.1, bd - 0.08).translate(0, 0.05, -oh / 2 + 0.0), 'wood_black');
  f.add(box(bw, h - 0.14, bd - 0.02).translate(0, 0.1 + (h - 0.14) / 2, -oh / 2), 'wood_walnut');
  const ribs = Math.round(bw / (q() >= 0.6 ? 0.035 : 0.07)), rw = bw / ribs;
  const rib = cyl(rw * 0.5, rw * 0.5, h - 0.15, q() >= 0.9 ? 8 : 5, true); rib.scale(1, 1, 0.5);
  for (let i = 0; i < ribs; i++) f.add(rib.clone().translate(-bw / 2 + rw * (i + 0.5), 0.1, -oh / 2 + bd / 2 - 0.01), 'wood_walnut');
  // work side drawers (-Z)
  const units = Math.round(bw / 0.6), uw = bw / units;
  for (let i = 0; i < units; i++) for (const [a, b] of [[0.1, 0.36], [0.36, 0.62], [0.62, h - 0.04]]) {
    f.add(rbox(uw - 0.004, b - a - 0.004, 0.02, 0.002, { rs: 1 }).translate(-bw / 2 + uw * (i + 0.5), (a + b) / 2, -d / 2 + 0.01), 'wood_walnut');
    f.add(rbox(0.25, 0.012, 0.02, 0.005, { rs: 1 }).translate(-bw / 2 + uw * (i + 0.5), b - 0.03, -d / 2 - 0.008), 'metal_brass');
  }
  f.box(-w / 2, 0, -d / 2, w / 2, h, d / 2);
  f.surf('counter', -w / 2 + 0.08, -d / 2 + 0.06, w / 2 - 0.08, d / 2 - 0.06, h);
  if (q() > 0.3) {
    bowl(f, -w * 0.25, h, 0.05, 0.2, 'ceramic_glaze', 0xe7e0d3);
    if (q() > 0.6) for (let i = 0; i < 6; i++) f.add(sphere(0.04, 10, 8).translate(-w * 0.25 + Math.cos(i * 1.1) * 0.08, h + 0.07 + (i > 3 ? 0.04 : 0), 0.05 + Math.sin(i * 1.1) * 0.08), 'ceramic_glaze', [0xe9b33a, 0x9db04a, 0xd8582e][i % 3]);
    vase(f, w * 0.28, h, -0.1, 0.3, 'ceramic_glaze', COL.terracotta, 0);
    bookStack(f, w * 0.05, -0.25, h, 2, 0.2, 0.26);
  }
}

// ------------------------------------------------------------------ bedroom
/** bed. o: { w, l, duvet, sheet, pillows:[...], throwTint, head: 'channel'|'panel', frameKey } */
export function bed(f, o = {}) {
  const w = o.w ?? 1.8, l = o.l ?? 2.1, top = 0.56;
  const frameKey = o.frameKey ?? 'fabric_linen', frameTint = o.frameTint ?? COL.oat;
  f.add(box(w - 0.1, 0.08, l - 0.1).translate(0, 0.04, 0), 'wood_black');
  f.add(cushion(w + 0.12, 0.24, l + 0.1, { r: 0.05, puff: [0.01, 0.005, 0.01], q: q() * 0.8, seed: 301, skip: ['-y'], wrinkle: 0.002 }).translate(0, 0.08 + 0.12, 0.03), frameKey, frameTint);
  f.add(cushion(w, 0.24, l - 0.04, { r: 0.07, puff: [0.01, 0.012, 0.01], q: q() * 0.8, seed: 302 }).translate(0, 0.32 + 0.11, 0), 'fabric_cotton', o.sheet ?? COL.white);
  // headboard
  const hh = o.headH ?? 1.2, hz = -l / 2 - 0.06;
  if ((o.head ?? 'channel') === 'channel') {
    const n = Math.max(5, Math.round((w + 0.2) / 0.2)), cw = (w + 0.24) / n;
    for (let i = 0; i < n; i++) f.add(cushion(cw - 0.004, hh - 0.08, 0.12, { r: 0.05, puff: [0.012, 0.004, 0.028], q: q() * 0.8, seed: 310 + i }).translate(-(w + 0.24) / 2 + cw * (i + 0.5), 0.08 + (hh - 0.08) / 2, hz), frameKey, frameTint);
  } else {
    f.add(rbox(w + 0.3, hh, 0.07, 0.02, { rs: 2 }).translate(0, hh / 2, hz - 0.02), 'wood_walnut');
  }
  // duvet + turn-down
  const lc = l * 0.74, dz = l / 2 - lc / 2;
  // drape is centred on its own length: shift it so the foot fold sits at the mattress foot
  f.add([].concat(drape(w + 0.04, lc, top + 0.02, { drop: 0.3, q: q(), seed: o.seed ?? 5, wrinkle: 0.011, loft: 0.035 })).map((g) => g.translate(0, 0, dz)), 'fabric_linen', o.duvet ?? COL.linenWhite);
  f.add(cushion(w + 0.06, 0.06, 0.28, { r: 0.03, puff: [0, 0.012, 0.01], q: q() * 0.8, seed: 320, wrinkle: 0.006 }).translate(0, top + 0.035, -l / 2 + l * 0.26 - 0.1), 'fabric_linen', o.sheet2 ?? o.duvet ?? COL.linenWhite);
  // pillows
  const pw = w > 1.7 ? 2 : 1, pcol = o.pillows ?? [COL.white, COL.white, COL.oat, COL.terracotta];
  for (let i = 0; i < pw * 2; i++) {
    const across = pw === 1 ? 0 : (i % 2 ? 1 : -1) * w * 0.25;
    if (i < pw) f.add(pillow(w / pw - 0.1, 0.42, 0.2, { q: q(), seed: 330 + i }).rotateX(-1.15).translate(across, top + 0.08, -l / 2 + 0.3), 'fabric_cotton', pcol[0]);
    else f.add(pillow(Math.min(0.62, w / pw - 0.12), 0.56, 0.2, { q: q(), seed: 340 + i }).rotateX(-0.32).translate(across, top + 0.28, -l / 2 + 0.14), 'fabric_linen', pcol[1 % pcol.length] === COL.white ? pcol[2] : pcol[2]);
  }
  if (pcol[3]) f.add(pillow(0.5, 0.32, 0.16, { q: q(), seed: 350 }).rotateX(-0.4).translate(0, top + 0.21, -l / 2 + 0.42), 'fabric_velvet', pcol[3]);
  // throw over the foot
  f.add([].concat(drape(w + 0.08, 0.42, top + 0.065, { drop: 0.26, q: q() * 0.8, seed: 9, wrinkle: 0.008, loft: 0.0, thick: 0.02, edgeR: 0.08 })).map((g) => g.translate(0, 0, l / 2 - 0.21 + 0.01)), 'fabric_wool', o.throwTint ?? COL.taupe);
  f.box(-w / 2 - 0.06, 0, -l / 2 - 0.12, w / 2 + 0.06, top + 0.04, l / 2 + 0.12);
  f.box(-w / 2 - 0.14, 0, -l / 2 - 0.14, w / 2 + 0.14, hh, -l / 2 + 0.02);
  f.surf('bed', -w / 2 + 0.1, -l / 2 + 0.6, w / 2 - 0.1, l / 2 - 0.12, top + 0.06);
  return { lc, dz };
}
export function nightstand(f, o = {}) {
  const w = o.w ?? 0.52, h = o.h ?? 0.52, d = o.d ?? 0.42, key = o.key ?? 'wood_walnut';
  f.add(rbox(w, h - 0.06, d, 0.01, { rs: 2 }).translate(0, 0.06 + (h - 0.06) / 2, 0), key);
  for (const sx of [-1, 1]) f.add(box(0.03, 0.06, d - 0.08).translate(sx * (w / 2 - 0.06), 0.03, 0), 'metal_black');
  f.add(box(w - 0.04, 0.004, 0.004).translate(0, h * 0.55, d / 2), 'wood_black');
  f.add(sphere(0.014, 10, 8).translate(0, h * 0.35, d / 2 + 0.01), 'metal_brass');
  f.box(-w / 2, 0, -d / 2, w / 2, h, d / 2);
  f.surf('table', -w / 2 + 0.05, -d / 2 + 0.05, w / 2 - 0.05, d / 2 - 0.05, h);
  if (o.lamp !== false) tableLamp(f.at(-0.06, h, -0.06), { h: 0.5, tint: o.lampTint });
  if (q() > 0.5) { bookStack(f, 0.13, 0.08, h, 2, 0.15, 0.21); }
}
export function wardrobe(f, o = {}) {
  const w = o.w ?? 2.4, h = o.h ?? 2.5, d = o.d ?? 0.6, key = o.key ?? 'wood_white_oak';
  f.add(box(w - 0.02, 0.08, d - 0.08).translate(0, 0.04, -0.04), 'wood_black');
  f.add(box(w, h - 0.08, d - 0.03).translate(0, 0.08 + (h - 0.08) / 2, -0.015), key);
  const n = Math.max(2, Math.round(w / 0.55)), dw = w / n;
  for (let i = 0; i < n; i++) {
    f.add(rbox(dw - 0.005, h - 0.085, 0.022, 0.003, { rs: 1 }).translate(-w / 2 + dw * (i + 0.5), 0.08 + (h - 0.08) / 2, d / 2 - 0.011), key);
    const hx = -w / 2 + dw * (i + 0.5) + (i % 2 ? -1 : 1) * (dw / 2 - 0.045);
    f.add(rbox(0.016, 0.7, 0.022, 0.007).translate(hx, 1.05, d / 2 + 0.011), 'metal_brass');
  }
  f.box(-w / 2, 0, -d / 2, w / 2, h, d / 2);
}
export function dresser(f, o = {}) {
  const w = o.w ?? 1.4, h = o.h ?? 0.78, d = o.d ?? 0.48, key = o.key ?? 'wood_walnut';
  f.add(box(w - 0.06, 0.1, d - 0.06).translate(0, 0.05, 0), 'wood_black');
  f.add(rbox(w, h - 0.1, d, 0.008, { rs: 2 }).translate(0, 0.1 + (h - 0.1) / 2, 0), key);
  for (let r = 0; r < 3; r++) for (let c = 0; c < 2; c++) {
    const y = 0.1 + (h - 0.12) * (r + 0.5) / 3, x = (c - 0.5) * w / 2;
    f.add(box(w / 2 - 0.02, 0.004, 0.004).translate(x, 0.1 + (h - 0.12) * r / 3 + 0.01, d / 2), 'wood_black');
    f.add(rbox(0.12, 0.014, 0.018, 0.006).translate(x, y, d / 2 + 0.009), 'metal_brass');
  }
  f.box(-w / 2, 0, -d / 2, w / 2, h, d / 2);
  f.surf('table', -w / 2 + 0.05, -d / 2 + 0.05, w / 2 - 0.05, d / 2 - 0.05, h);
  if (q() > 0.3) { vase(f, -w * 0.3, h, -0.05, 0.32, 'ceramic_glaze', COL.cream, 0); bookStack(f, w * 0.15, 0, h, 3, 0.22, 0.28); photoFrame(f, w * 0.35, h, -0.1, 0.2, 0.25); }
}
export function desk(f, o = {}) {
  const w = o.w ?? 1.4, d = o.d ?? 0.65, h = 0.75, key = o.key ?? 'wood_walnut';
  f.add(rbox(w, 0.035, d, 0.01, { rs: 2 }).translate(0, h - 0.0175, 0), key);
  for (const sx of [-1, 1]) {
    f.add(rbox(0.04, h - 0.035, d - 0.08, 0.01).translate(sx * (w / 2 - 0.06), (h - 0.035) / 2, 0), key);
  }
  if (o.drawer !== false) { f.add(rbox(0.42, 0.12, d - 0.1, 0.006).translate(w / 2 - 0.3, h - 0.035 - 0.06, 0), key); f.add(rbox(0.12, 0.012, 0.02, 0.005).translate(w / 2 - 0.3, h - 0.1, d / 2 - 0.04), 'metal_brass'); }
  f.box(-w / 2, h - 0.17, -d / 2, w / 2, h, d / 2, { crawl: true });
  for (const sx of [-1, 1]) f.box(sx * (w / 2 - 0.06) - 0.03, 0, -d / 2 + 0.04, sx * (w / 2 - 0.06) + 0.03, h, d / 2 - 0.04);
  f.surf('desk', -w / 2 + 0.05, -d / 2 + 0.05, w / 2 - 0.05, d / 2 - 0.05, h);
  if (q() > 0.25) {
    // laptop, lamp, books, cup
    const lp = f.at(-0.05, h, 0.02, 0);
    lp.add(rbox(0.32, 0.012, 0.22, 0.006).translate(0, 0.006, 0), 'metal_steel');
    lp.add(rbox(0.32, 0.21, 0.008, 0.004).rotateX(-0.25).translate(0, 0.11, -0.13), 'metal_steel');
    lp.add(box(0.3, 0.19, 0.001).rotateX(-0.25).translate(0, 0.11, -0.125), 'screen_on');
    const lx = -w / 2 + 0.18;
    f.add(cyl(0.07, 0.08, 0.02, 16).translate(lx, h, -0.18), 'metal_black');
    f.add(tube([[lx, h + 0.02, -0.18], [lx + 0.02, h + 0.32, -0.2], [lx + 0.18, h + 0.42, -0.12]], 0.008, 10, 5), 'metal_black');
    f.add(lathe([[0.01, 0.08], [0.05, 0.06], [0.08, 0]], 14).rotateX(0.5).translate(lx + 0.2, h + 0.33, -0.1), 'metal_black');
    f.lamp(lx + 0.2, h + 0.32, -0.1, 0xffd9a8, 0.4, 'desk');
    bookStack(f, w / 2 - 0.25, -0.15, h, 3, 0.2, 0.26);
    f.add(cyl(0.04, 0.035, 0.1, 14).translate(w / 2 - 0.4, h, 0.12), 'ceramic_glaze', COL.cream);
  }
}
export function deskChair(f, o = {}) {   // swivel office chair facing +Z
  const sh = 0.48;
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    f.add(rbox(0.3, 0.03, 0.05, 0.012).translate(0.15, 0.07, 0).rotateY(a), 'metal_chrome');
    f.add(sphere(0.025, 8, 6).translate(Math.cos(a) * 0.29, 0.025, -Math.sin(a) * 0.29), 'rubber');
  }
  f.add(cyl(0.025, 0.025, sh - 0.12, 10).translate(0, 0.07, 0), 'metal_chrome');
  f.add(cushion(0.5, 0.08, 0.48, { r: 0.035, puff: [0, 0.015, 0], q: q(), seed: 401 }).translate(0, sh, 0.02), o.key ?? 'leather_black', o.tint);
  const back = bendX(rbox(0.46, 0.5, 0.06, 0.025, { rs: 2, mi: 6, miScale: true }), 0.5);
  f.add(back.rotateX(-0.12).translate(0, sh + 0.33, -0.22), o.key ?? 'leather_black', o.tint);
  f.add(rbox(0.04, 0.3, 0.02, 0.008).rotateX(-0.3).translate(0, sh + 0.08, -0.2), 'metal_chrome');
  for (const sx of [-1, 1]) {
    f.add(rbox(0.05, 0.025, 0.26, 0.01).translate(sx * 0.27, sh + 0.2, 0.0), 'leather_black');
    f.add(tube([[sx * 0.2, sh - 0.02, -0.05], [sx * 0.27, sh + 0.05, -0.05], [sx * 0.27, sh + 0.19, -0.02]], 0.01, 6, 5), 'metal_chrome');
  }
  f.cyl(0, 0, 0.3, 0, sh + 0.05);
}
export function woodChair(f, o = {}) {   // simple study / desk chair (non-instanced)
  const W = 0.48, D = 0.5, sh = 0.46;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) f.add(cyl(0.016, 0.019, sz < 0 ? 0.8 : sh - 0.02, 10).translate(sx * (W / 2 - 0.03), 0, sz * (D / 2 - 0.04)), o.key ?? 'wood_oak');
  f.add(rbox(W, 0.035, D, 0.01, { rs: 2 }).translate(0, sh - 0.0175, 0), o.key ?? 'wood_oak');
  f.add(bendX(rbox(W, 0.12, 0.02, 0.008, { rs: 2, mi: 5, miScale: true }), 0.4).translate(0, 0.74, -D / 2 + 0.02), o.key ?? 'wood_oak');
  f.box(-W / 2, 0, -D / 2, W / 2, sh, D / 2);
}
export function ottoman(f, o = {}) {
  const r = o.r ?? 0.32, h = o.h ?? 0.4;
  f.add(rbox(r * 2, h, r * 2, Math.min(r * 0.9, 0.2), { rs: seg(4, 2), mi: 3, puff: [0.01, 0.02, 0.01] }).translate(0, h / 2, 0), o.key ?? 'fabric_boucle', o.tint ?? COL.oat);
  f.cyl(0, 0, r, 0, h);
  f.surf('sofa', -r * 0.6, -r * 0.6, r * 0.6, r * 0.6, h + 0.02);
}

// ------------------------------------------------------------------ kids
export function bunkBed(f, o = {}) {   // long axis along X, wall side at -Z
  const L = o.l ?? 2.05, W = o.w ?? 1.0, H = 1.75, key = 'wood_painted_white';
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) f.add(rbox(0.07, H, 0.07, 0.015).translate(sx * (L / 2 - 0.035), H / 2, sz * (W / 2 - 0.035)), key);
  for (const y of [0.22, 1.2]) {
    for (const sz of [-1, 1]) f.add(rbox(L - 0.07, 0.14, 0.04, 0.01).translate(0, y, sz * (W / 2 - 0.035)), key);
    for (const sx of [-1, 1]) f.add(rbox(0.04, 0.14, W - 0.07, 0.01).translate(sx * (L / 2 - 0.035), y, 0), key);
    f.add(cushion(L - 0.12, 0.16, W - 0.1, { r: 0.05, puff: [0, 0.01, 0], q: q() * 0.7, seed: 501 }).translate(0, y + 0.13, 0), 'fabric_cotton', COL.white);
  }
  const duv = o.duvets ?? [COL.sky, COL.lemon];
  [[0.22, duv[0]], [1.2, duv[1]]].forEach(([y, c], i) => {
    const dg = drape(W - 0.1, (L - 0.12) * 0.72, y + 0.22, { drop: 0.1, q: q() * 0.8, seed: 520 + i, wrinkle: 0.01, loft: 0.02, edgeR: 0.04 });
    for (const g of [].concat(dg)) { g.rotateY(Math.PI / 2); g.translate((L - 0.12) * 0.14, 0, 0); }
    f.add(dg, 'fabric_cotton', c);
    f.add(pillow(0.55, 0.36, 0.16, { q: q(), seed: 530 + i }).rotateX(-1.2).rotateY(Math.PI / 2).translate(-L / 2 + 0.3, y + 0.28, 0), 'fabric_cotton', COL.white);
  });
  // upper guard rails (front, leaving the ladder gap at +X end) + back rail
  f.add(rbox(L - 0.6, 0.06, 0.035, 0.01).translate(-0.27, 1.62, W / 2 - 0.035), key);
  f.add(rbox(L - 0.07, 0.06, 0.035, 0.01).translate(0, 1.62, -W / 2 + 0.035), key);
  for (const x of [-L / 2 + 0.5, -0.1, 0.3]) f.add(rbox(0.035, 0.36, 0.03, 0.008).translate(x, 1.45, W / 2 - 0.035), key);
  // ladder at +X end on the front
  const lx = L / 2 - 0.3;
  for (const dx of [-0.2, 0.2]) f.add(rbox(0.045, 1.55, 0.04, 0.01).translate(lx + dx, 0.775, W / 2 + 0.03), key);
  for (let i = 1; i <= 5; i++) f.add(cyl(0.016, 0.016, 0.4, 10).rotateZ(Math.PI / 2).translate(lx + 0.2, i * 0.27, W / 2 + 0.03), 'wood_oak');
  // colliders: lower bunk solid to its mattress top; posts; upper bunk slab
  f.box(-L / 2, 0, -W / 2, L / 2, 0.52, W / 2);
  f.box(-L / 2, 1.13, -W / 2, L / 2, 1.75, W / 2);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) f.box(sx * (L / 2 - 0.035) - 0.035, 0, sz * (W / 2 - 0.035) - 0.035, sx * (L / 2 - 0.035) + 0.035, H, sz * (W / 2 - 0.035) + 0.035);
  f.box(lx - 0.23, 0, W / 2, lx + 0.23, 1.55, W / 2 + 0.06);
  f.surf('bed', -L / 2 + 0.15, -W / 2 + 0.12, L / 2 - 0.15, W / 2 - 0.12, 0.52);
  f.surf('bed', -L / 2 + 0.15, -W / 2 + 0.12, L / 2 - 0.15, W / 2 - 0.12, 1.5);
}
export function toyShelf(f, o = {}) {
  const w = o.w ?? 1.6, h = o.h ?? 0.8, d = o.d ?? 0.36, cols = Math.round(w / 0.4), rows = 2, key = 'wood_white_oak';
  const t = 0.022, cw = w / cols, rh = h / rows, r = K.r;
  for (let c = 0; c <= cols; c++) f.add(box(t, h, d).translate(-w / 2 + c * cw + (c === 0 ? t / 2 : c === cols ? -t / 2 : 0), h / 2, 0), key);
  for (let i = 0; i <= rows; i++) f.add(box(w, t, d).translate(0, i * rh + (i === 0 ? t / 2 : i === rows ? -t / 2 : 0), 0), key);
  f.add(box(w, h, 0.01).translate(0, h / 2, -d / 2 + 0.005), key);
  const bins = [COL.coral, COL.mint, COL.lemon, COL.sky, COL.lilac, COL.blush];
  for (let i = 0; i < rows; i++) for (let c = 0; c < cols; c++) {
    const x = -w / 2 + cw * (c + 0.5), y = i * rh + t;
    const k = (i * cols + c + (o.seed || 0)) % 3;
    if (k === 0) f.add(rbox(cw - 0.06, rh - 0.07, d - 0.05, 0.03, { rs: 2, mi: 2, puff: [0.01, 0, 0.01] }).translate(x, y + (rh - 0.07) / 2, 0.01), 'fabric_cotton', bins[(i + c) % bins.length]);
    else if (k === 1) { for (let b = 0; b < 3; b++) f.add(rbox(0.07, 0.07, 0.07, 0.006).translate(x - 0.08 + b * 0.08, y + 0.035, 0), 'plastic', r.pick(bins)); f.add(rbox(0.07, 0.07, 0.07, 0.006).translate(x - 0.04, y + 0.105, 0), 'plastic', r.pick(bins)); }
    else { f.add(sphere(0.07, 14, 10).translate(x - 0.05, y + 0.07, 0), 'plastic_glossy', r.pick(bins)); bookRow(f.at(0, 0, 0), x + 0.03, x + cw / 2 - 0.03, y, d - 0.08, rh - 0.08, 0, false); }
  }
  f.box(-w / 2, 0, -d / 2, w / 2, h, d / 2);
  f.surf('shelf', -w / 2 + 0.04, -d / 2 + 0.04, w / 2 - 0.04, d / 2 - 0.04, h);
  if (q() > 0.4) {   // toys on top
    f.add(sphere(0.09, 16, 12).translate(-w / 2 + 0.2, h + 0.09, 0), 'plastic_glossy', COL.coral);
    let yy = h; for (let i = 0; i < 4; i++) { f.add(rbox(0.09 - i * 0.012, 0.06, 0.09 - i * 0.012, 0.008).rotateY(i * 0.3).translate(w / 2 - 0.25, yy + 0.03, 0), 'plastic', [COL.sky, COL.lemon, COL.mint, COL.coral][i]); yy += 0.06; }
    // plush bear (spheres)
    const bx = 0.05; f.add(sphere(0.1, 14, 10).scale(1, 1.1, 0.9).translate(bx, h + 0.1, 0), 'fabric_wool', 0xb88a5a); f.add(sphere(0.075, 14, 10).translate(bx, h + 0.26, 0.01), 'fabric_wool', 0xb88a5a);
    for (const sx of [-1, 1]) f.add(sphere(0.028, 8, 6).translate(bx + sx * 0.055, h + 0.32, 0), 'fabric_wool', 0xb88a5a);
  }
}
export function teepee(f, o = {}) {
  const r = o.r ?? 0.7, h = o.h ?? 1.65;
  const n = 5;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + 0.3;
    f.add(tube([[Math.sin(a) * r * 1.02, 0, Math.cos(a) * r * 1.02], [-Math.sin(a) * 0.08, h + 0.3, -Math.cos(a) * 0.08]], 0.016, 2, 6), 'wood_oak');
  }
  const prof = []; for (let i = 0; i <= 6; i++) { const t = i / 6; prof.push([r * (1 - t) + 0.06 * t, t * h]); }
  const gap = 0.55;
  const outer = lathe(prof, seg(24, 12), gap, Math.PI * 2 - gap * 2);
  // gentle sag between poles
  const p = outer.getAttribute('position');
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), a = Math.atan2(x, z), rr = Math.hypot(x, z); const s = 1 - 0.04 * Math.abs(Math.sin(a * n / 2 * 2)) * (1 - p.getY(i) / h); p.setX(i, x * s); p.setZ(i, z * s); void rr; }
  outer.computeVertexNormals();
  f.add(outer, 'fabric_cotton', COL.cream);
  f.add(flip(outer.clone()), 'fabric_cotton', 0xe5dccb);
  // stripe band + flaps tied back
  f.add(lathe([[r * 0.78 + 0.003, h * 0.22], [r * 0.7 + 0.003, h * 0.3]], seg(24, 12), gap, Math.PI * 2 - gap * 2), 'fabric_cotton', COL.terracotta);
  f.add(cushion(0.7, 0.1, 0.6, { r: 0.04, q: q() * 0.7, seed: 560 }).translate(0, 0.05, -0.05), 'fabric_cotton', COL.mint);
  f.cyl(0, 0, r * 0.9, 0, h);
}
export function kidsTable(f) {
  f.add(slab(ellipseShape(0.8, 0.8, 32), 0.03, 0.008).translate(0, 0.5, 0), 'wood_white_oak');
  for (let i = 0; i < 3; i++) { const a = i * 2.094; f.add(cyl(0.02, 0.024, 0.5, 8).translate(Math.cos(a) * 0.25, 0, Math.sin(a) * 0.25), 'wood_white_oak'); }
  f.cyl(0, 0, 0.4, 0, 0.53);
  f.surf('table', -0.25, -0.25, 0.25, 0.25, 0.53);
  for (const [a, c] of [[0.5, COL.coral], [3.6, COL.sky]]) {
    const sx = Math.cos(a) * 0.58, sz = Math.sin(a) * 0.58;
    f.add(cyl(0.15, 0.15, 0.04, 16).translate(sx, 0.28, sz), 'plastic', c);
    for (let i = 0; i < 3; i++) { const b = i * 2.094; f.add(cyl(0.015, 0.018, 0.28, 6).translate(sx + Math.cos(b) * 0.1, 0, sz + Math.sin(b) * 0.1), 'wood_white_oak'); }
    f.cyl(sx, sz, 0.16, 0, 0.32);
  }
  if (q() > 0.4) { for (let i = 0; i < 5; i++) f.add(cyl(0.005, 0.005, 0.09, 6).rotateZ(Math.PI / 2).rotateY(i * 0.4).translate(0.05 + i * 0.012, 0.535, 0.05), 'plastic', [COL.coral, COL.lemon, COL.sky, COL.mint, COL.lilac][i]); f.add(box(0.21, 0.004, 0.3).rotateY(0.3).translate(-0.08, 0.532, -0.02), 'paper'); }
}

// ------------------------------------------------------------------ bathroom
export function vanity(f, o = {}) {   // floating: back on wall (-Z)
  const w = o.w ?? 1.6, d = o.d ?? 0.5, y0 = 0.42, h = 0.45, n = o.sinks ?? 2, top = o.top ?? 'marble_white';
  f.add(box(w, h, d - 0.02).translate(0, y0 + h / 2, -0.01), 'wood_walnut');
  const ribs = Math.round(w / (q() >= 0.6 ? 0.03 : 0.06)), rw = w / ribs;
  const rib = cyl(rw * 0.5, rw * 0.5, h - 0.02, q() >= 0.9 ? 8 : 5, true); rib.scale(1, 1, 0.5);
  for (let i = 0; i < ribs; i++) f.add(rib.clone().translate(-w / 2 + rw * (i + 0.5), y0 + 0.01, d / 2 - 0.02), 'wood_walnut');
  const ty = y0 + h;
  f.add(rbox(w + 0.02, 0.03, d, 0.004).translate(0, ty + 0.015, 0), top);
  for (let i = 0; i < n; i++) {
    const x = n === 1 ? 0 : (i - (n - 1) / 2) * (w / n);
    f.add(lathe([[0, 0], [0.12, 0], [0.19, 0.06], [0.21, 0.13], [0.2, 0.135], [0.185, 0.07], [0.12, 0.02], [0, 0.02]], seg(32, 16)).translate(x, ty + 0.03, 0.03), 'ceramic_white');
    f.add(cyl(0.022, 0.022, 0.03, 12).rotateX(Math.PI / 2).translate(x, ty + 0.3, -d / 2 + 0.015), 'metal_brass');
    f.add(tube([[x, ty + 0.3, -d / 2 + 0.03], [x, ty + 0.3, -d / 2 + 0.17], [x, ty + 0.27, -d / 2 + 0.21]], 0.011, 6, 8), 'metal_brass');
    f.add(cyl(0.018, 0.018, 0.04, 12).rotateX(Math.PI / 2).translate(x + 0.12, ty + 0.25, -d / 2 + 0.02), 'metal_brass');
    // mirror above each sink
    const mf = f.at(x, ty + 0.62 + 0.4, -d / 2, 0);
    mirrorRect(mf, Math.min(0.62, w / n - 0.12), 0.8, 0.3);
    const mw = Math.min(0.62, w / n - 0.12);
    if (o.sconces !== false && q() > 0.3) { if (i === 0) sconce(f.at(x - mw / 2 - 0.12, ty + 1.0, -d / 2)); if (i === n - 1) sconce(f.at(x + mw / 2 + 0.12, ty + 1.0, -d / 2)); }
  }
  f.box(-w / 2, y0, -d / 2, w / 2, ty + 0.03, d / 2, { crawl: true });
  f.surf('counter', -w / 2 + 0.04, -d / 2 + 0.05, w / 2 - 0.04, d / 2 - 0.04, ty + 0.03);
  if (q() > 0.3) {
    f.add(rbox(0.3, 0.015, 0.14, 0.006).translate(0, ty + 0.037, -0.1), 'marble_black');
    bottle(f, -0.08, ty + 0.045, -0.1, 0.17, 0x7a4b23); bottle(f, 0.02, ty + 0.045, -0.1, 0.14, 0xd9d3c6);
    smallPlant(f, 0.1, ty + 0.045, -0.1, 0.18, 77);
    f.add(cushion(0.3, 0.05, 0.22, { r: 0.02, q: q() * 0.7, seed: 601 }).translate(w / 2 - 0.2, ty + 0.055, 0.05), 'fabric_cotton', COL.white);
  }
}
export function tub(f, o = {}) {   // oval freestanding tub, long axis X
  const L = o.l ?? 1.7, W = o.w ?? 0.8;
  const g = lathe([[0, 0.02], [0.28, 0.0], [0.35, 0.05], [0.39, 0.3], [0.4, 0.58], [0.385, 0.6], [0.37, 0.58], [0.355, 0.35], [0.3, 0.14], [0, 0.12]], seg(48, 24));
  g.scale(L / W, 1, 1).scale(W / 0.8, 1, W / 0.8);
  f.add(g, 'ceramic_white');
  if (o.water !== false) f.add(slab(ellipseShape(L * 0.88, W * 0.84, 48), 0.004, 0).translate(0, 0.44, 0), 'water_pool');
  // floor-mounted filler at -X end
  const fx = -L / 2 - 0.22;
  f.add(cyl(0.035, 0.04, 0.02, 14).translate(fx, 0, 0), 'metal_brass');
  f.add(tube([[fx, 0.02, 0], [fx, 0.85, 0], [fx + 0.05, 0.95, 0], [fx + 0.2, 0.9, 0]], 0.014, 16, 8), 'metal_brass');
  f.box(-L / 2, 0, -W / 2, L / 2, 0.6, W / 2);
  f.cyl(fx, 0, 0.05, 0, 0.95);
}
export function shower(f, o = {}) {   // walk-in: tray w x d centred, glass along +Z edge covering `cover` of the width from -X
  const w = o.w ?? 1.3, d = o.d ?? 1.0, cover = o.cover ?? 0.7, H = 2.05;
  f.add(rbox(w, 0.03, d, 0.004).translate(0, 0.015, 0), 'terrazzo');
  f.add(box(w * 0.6, 0.004, 0.04).translate(0, 0.032, -d / 2 + 0.12), 'metal_steel');
  const gw = w * cover, gx = -w / 2 + gw / 2;
  f.add(box(gw, H, 0.01).translate(gx, 0.03 + H / 2, d / 2), 'glass_clear');
  f.add(box(gw, 0.02, 0.02).translate(gx, 0.03, d / 2), 'metal_black');
  f.add(box(0.02, H, 0.02).translate(-w / 2 + 0.01, 0.03 + H / 2, d / 2), 'metal_black');
  f.add(cyl(0.008, 0.008, d, 6).rotateX(Math.PI / 2).translate(gx + gw / 2 - 0.02, 0.03 + H, 0), 'metal_black');
  f.add(cyl(0.12, 0.12, 0.012, 24).translate(0, 2.2, -d / 2 + 0.3), 'metal_brass');
  f.add(tube([[0, 2.21, -d / 2 + 0.3], [0, 2.3, -d / 2 + 0.25], [0, 2.32, -d / 2 + 0.02]], 0.012, 8, 6), 'metal_brass');
  f.add(cyl(0.03, 0.03, 0.02, 12).rotateX(Math.PI / 2).translate(0.25, 1.1, -d / 2 + 0.01), 'metal_brass');
  if (q() > 0.4) { for (let i = 0; i < 3; i++) bottle(f, -w / 2 + 0.12 + i * 0.08, 0.03, -d / 2 + 0.08, 0.2 - i * 0.02, [0xd9d3c6, 0x7a4b23, 0x55614a][i]); }
  f.box(-w / 2, 0, d / 2 - 0.02, -w / 2 + gw, H + 0.03, d / 2 + 0.02);
}
export function toilet(f) {   // wall-hung, back at -Z
  f.add(rbox(0.37, 0.3, 0.55, 0.12, { rs: seg(3, 2), mi: 2, taper: 1.05 }).translate(0, 0.39, 0.275 - 0.03), 'ceramic_white');
  f.add(rbox(0.37, 0.03, 0.5, 0.06, { rs: 2 }).translate(0, 0.555, 0.26), 'ceramic_white');
  f.add(rbox(0.24, 0.16, 0.012, 0.01).translate(0, 1.0, 0.006), 'metal_brass');
  f.box(-0.19, 0.22, -0.03, 0.19, 0.58, 0.53);
}
export function towelLadder(f, o = {}) {   // leaning against wall (-Z)
  const h = 1.7, base = 0.32;
  for (const sx of [-0.22, 0.22]) f.add(tube([[sx, 0, base], [sx, h, 0.03]], 0.016, 2, 8), o.key ?? 'wood_oak');
  const rungs = [0.45, 0.8, 1.15, 1.5];
  for (const y of rungs) { const z = base - (base - 0.03) * (y / h); f.add(cyl(0.012, 0.012, 0.44, 8).rotateZ(Math.PI / 2).translate(0, y, z), o.key ?? 'wood_oak'); }
  hangingTowel(f, 0, 1.15, base - (base - 0.03) * (1.15 / h), 0.36, 0.55, o.t1 ?? COL.white);
  hangingTowel(f, 0, 0.8, base - (base - 0.03) * (0.8 / h), 0.38, 0.4, o.t2 ?? COL.sage);
  f.box(-0.25, 0, -0.02, 0.25, h, base + 0.03);
}
export function towelRail(f, w = 0.6, y = 1.1, tint = COL.white) {   // wall rail with towel, back at -Z
  for (const sx of [-1, 1]) f.add(cyl(0.012, 0.012, 0.07, 8).rotateX(Math.PI / 2).translate(sx * w / 2, y, 0.035), 'metal_brass');
  f.add(cyl(0.01, 0.01, w, 8).rotateZ(Math.PI / 2).translate(0, y, 0.07), 'metal_brass');
  hangingTowel(f, 0, y, 0.07, w - 0.1, 0.6, tint, 0.011);
}
export function stoolSmall(f, o = {}) {   // teak / walnut bath stool with towels
  f.add(lathe([[0, 0], [0.16, 0], [0.12, 0.2], [0.17, 0.42], [0.17, 0.45], [0, 0.45]], seg(24, 12)), o.key ?? 'wood_oak');
  f.cyl(0, 0, 0.17, 0, 0.45);
  f.surf('table', -0.1, -0.1, 0.1, 0.1, 0.45);
  if (o.towels !== false) towelStack(f, 0, 0.45, 0, 2);
}

// ------------------------------------------------------------------ outdoor
export function lounger(f, o = {}) {   // head at -Z
  const W = 0.72, L = 2.0, y = 0.32;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) f.add(rbox(0.06, y, 0.06, 0.01).translate(sx * (W / 2 - 0.04), y / 2, sz * (L / 2 - 0.1)), 'deck_teak');
  for (const sx of [-1, 1]) f.add(rbox(0.05, 0.07, L, 0.01).translate(sx * (W / 2 - 0.025), y, 0), 'deck_teak');
  const n = 14; for (let i = 0; i < n; i++) f.add(box(W - 0.1, 0.02, L * 0.65 / n - 0.01).translate(0, y + 0.02, L / 2 - (i + 0.5) * L * 0.65 / n), 'deck_teak');
  f.add(cushion(W - 0.06, 0.07, L * 0.64, { r: 0.03, puff: [0, 0.01, 0], q: q() * 0.7, seed: 701 }).translate(0, y + 0.07, L / 2 - L * 0.32 - 0.02), 'fabric_cotton', o.tint ?? COL.cream);
  const back = f.at(0, y + 0.03, -L / 2 + L * 0.35, 0);
  back.add(box(W - 0.1, 0.03, 0.66).rotateX(0.75).translate(0, 0.22, -0.26), 'deck_teak');
  back.add(cushion(W - 0.08, 0.07, 0.64, { r: 0.03, q: q() * 0.7, seed: 702 }).rotateX(0.75).translate(0, 0.27, -0.23), 'fabric_cotton', o.tint ?? COL.cream);
  if (o.towel) f.add(cyl(0.07, 0.07, W - 0.2, 14).rotateZ(Math.PI / 2).translate(0, y + 0.17, -0.1), 'fabric_cotton', o.towel);
}
export function umbrella(f, o = {}) {
  const R = o.r ?? 1.5, H = 2.5;
  f.add(rbox(0.5, 0.1, 0.5, 0.02).translate(0, 0.05, 0), 'wall_concrete');
  f.add(cyl(0.025, 0.025, H, 10), 'deck_teak');
  const prof = []; for (let i = 0; i <= 8; i++) { const t = i / 8; prof.push([R * (1 - t), H - 0.35 + 0.4 * Math.pow(t, 0.8) - 0.05 * Math.sin(t * Math.PI)]); }
  prof.reverse();
  const can = lathe(prof.map(([a, b]) => [a, b]), seg(32, 16));
  f.add(can, 'fabric_cotton', o.tint ?? 0xe9dfcc);
  f.add(flip(can.clone()), 'fabric_cotton', 0xd8ccb6);
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; f.add(tube([[0, H - 0.6, 0], [Math.sin(a) * R * 0.95, H - 0.36, Math.cos(a) * R * 0.95]], 0.006, 2, 4), 'deck_teak'); }
}
export function planter(f, o = {}) {
  const w = o.w ?? 1.2, d = o.d ?? 0.5, h = o.h ?? 0.6;
  f.add(rbox(w, h, d, 0.02, { rs: 1 }).translate(0, h / 2, 0), o.key ?? 'wall_concrete');
  f.add(box(w - 0.08, 0.01, d - 0.08).translate(0, h - 0.04, 0), 'soil');
  const n = Math.max(1, Math.round(w / 0.45));
  for (let i = 0; i < n; i++) bladePlant(f.at(-w / 2 + (i + 0.5) * w / n, 0, 0), { noPot: true, soilY: h - 0.04, h: o.grassH ?? 0.9, n: 26, w: 0.025, tilt: 0.55, droop: 0.25, spread: Math.min(0.18, d * 0.35), seed: 900 + i + (o.seed || 0), tint: [0x8a8f5a, 0x9aa268, 0x7d8a52, 0xb3a970] });
  f.box(-w / 2, 0, -d / 2, w / 2, h, d / 2);
}
export function outdoorTable(f, o = {}) {
  const w = o.w ?? 1.1, d = o.d ?? 0.65, h = o.h ?? 0.38;
  const n = Math.round(w / 0.08);
  for (let i = 0; i < n; i++) f.add(box(w / n - 0.01, 0.025, d).translate(-w / 2 + (i + 0.5) * w / n, h - 0.0125, 0), 'deck_teak');
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) f.add(box(0.05, h - 0.025, 0.05).translate(sx * (w / 2 - 0.05), (h - 0.025) / 2, sz * (d / 2 - 0.05)), 'deck_teak');
  if (q() > 0.4) { bowl(f, 0, h, 0, 0.14, 'ceramic_glaze', COL.terracotta); f.add(lathe([[0, 0], [0.035, 0], [0.04, 0.16], [0.012, 0.2], [0.012, 0.28], [0, 0.28]], 12).translate(0.3, h, 0.1), 'glass_clear'); }
}
export { flip, hangingTowel, towelStack, bottle, foldStrip };
