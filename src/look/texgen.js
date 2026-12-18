// Procedural texture generators for materials.js  [lookdev]
// Dependency-free (no three.js) so it runs both on the main thread and inside texgen-worker.js.
// generateFamily(name, size, full) -> { size, tile, alb: Uint8Array|null (sRGB RGBA), nrm: Uint8Array|null, orm: Uint8Array|null,
//   norm: [r, g, b] (1 / mean linear albedo, so the shader can use the map as a relative modulator), ms }
// ============================================================================ seeded noise fields
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function hash2(x, y, s) {   // integer hash -> [0,1)
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
const FN = 256, FM = FN - 1;
// periodic value-noise fBm on a FN x FN grid, normalized to 0..1 (period 1 in sample space)
function makeField(seed, base, octaves, gain = 0.5) {
  const rnd = mulberry32(seed);
  const out = new Float32Array(FN * FN);
  let amp = 1;
  for (let o = 0; o < octaves; o++) {
    const P = base << o;
    if (P > FN) break;
    const lat = new Float32Array(P * P);
    for (let i = 0; i < lat.length; i++) lat[i] = rnd();
    const s = P / FN;
    for (let y = 0; y < FN; y++) {
      const fy = y * s, iy = fy | 0; let ty = fy - iy; ty = ty * ty * (3 - 2 * ty);
      const r0 = (iy % P) * P, r1 = ((iy + 1) % P) * P;
      for (let x = 0; x < FN; x++) {
        const fx = x * s, ix = fx | 0; let tx = fx - ix; tx = tx * tx * (3 - 2 * tx);
        const x1 = (ix + 1) % P;
        const a = lat[r0 + ix], b = lat[r0 + x1], c = lat[r1 + ix], d = lat[r1 + x1];
        const top = a + (b - a) * tx, bot = c + (d - c) * tx;
        out[y * FN + x] += amp * (top + (bot - top) * ty);
      }
    }
    amp *= gain;
  }
  let mn = Infinity, mx = -Infinity;
  for (let i = 0; i < out.length; i++) { const v = out[i]; if (v < mn) mn = v; if (v > mx) mx = v; }
  const k = 1 / Math.max(1e-6, mx - mn);
  for (let i = 0; i < out.length; i++) out[i] = (out[i] - mn) * k;
  return out;
}
// Band-limited fields for the CPU generators: the finest octave is 32 cells per field period, so S(F, q * k) stays below
// Nyquist for k <= 16 on 1024² maps (k <= 8 on 512²) — no sparkly per-pixel normal noise.
let F1, F2, F3, F4;   // cloudy, medium, fine, finest
function fields() {
  if (!F1) { F1 = makeField(1103, 4, 4); F2 = makeField(2207, 8, 3); F3 = makeField(3301, 16, 2); F4 = makeField(4409, 32, 1); }
}
// periodic bilinear sample (u, v in field periods)
function S(F, u, v) {
  let x = u * FN, y = v * FN;
  x -= Math.floor(x / FN) * FN; y -= Math.floor(y / FN) * FN;
  const ix = x | 0, iy = y | 0, fx = x - ix, fy = y - iy;
  const x0 = ix & FM, x1 = (ix + 1) & FM, y0 = (iy & FM) * FN, y1 = ((iy + 1) & FM) * FN;
  const a = F[y0 + x0], b = F[y0 + x1], c = F[y1 + x0], d = F[y1 + x1];
  const t = a + (b - a) * fx, bt = c + (d - c) * fx;
  return t + (bt - t) * fy;
}
const fract = (v) => v - Math.floor(v);
// thin streaks along +x (1 px wide rows, smooth along the row; seg px per segment; tileable when size % seg == 0)
function streak(x, y, size, seg, seed) {
  const n = size / seg, f = x / seg, s0 = Math.floor(f), t = f - s0, tt = t * t * (3 - 2 * t);
  const a = hash2(y, s0 % n, seed), b = hash2(y, (s0 + 1) % n, seed);
  return a + (b - a) * tt;
}
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const sstep = (a, b, v) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const TAU = Math.PI * 2;

// ============================================================================ texture families
// gen(size, B) fills B.h (height m), B.a (rgb albedo modulator ~1), B.r (roughness modulator ~1), B.o (cavity AO 0..1).
// tile: [W, H] meters covered by one texture repeat. cls: 'big' -> Q.textureSize, 'small' -> half.
function planks(P) {
  return function (size, B) {
    const W = P.W, pw = P.pw, nRows = Math.round(W / pw), rnd = mulberry32(P.seed);
    const rows = [];
    for (let r = 0; r < nRows; r++) {
      const cuts = []; let x = rnd() * W; let acc = 0;
      while (true) {
        cuts.push(fract(x / W) * W);
        const L = P.minL + rnd() * (P.maxL - P.minL);
        acc += L; x += L;
        if (acc > W - P.minL * 0.8) break;
      }
      cuts.sort((a, b) => a - b);
      const pl = cuts.map(() => ({ tone: 1 + (rnd() - 0.5) * P.toneVar, hue: (rnd() - 0.5) * 0.06, o1: rnd() * 7, o2: rnd() * 7, rf: P.ring * (0.8 + rnd() * 0.5) }));
      rows.push({ cuts, pl });
    }
    const knots = [];
    for (let i = 0; i < (P.knots || 0); i++) knots.push({ x: rnd() * W, row: (rnd() * nRows) | 0, r: 0.006 + rnd() * 0.012, fy: 0.25 + rnd() * 0.5 });
    const px = W / size, bevW = P.bevel, gap = P.gap;
    let i = 0;
    for (let y = 0; y < size; y++) {
      const ym = (y + 0.5) * px, row = Math.min(nRows - 1, (ym / pw) | 0), ly = ym - row * pw, R = rows[row];
      for (let x = 0; x < size; x++, i++) {
        const xm = (x + 0.5) * px;
        const c = R.cuts; let k = c.length - 1;
        for (let j = 0; j < c.length; j++) if (c[j] <= xm) k = j;
        const s = c[k], e = c[(k + 1) % c.length];
        const lx = fract((xm - s) / W) * W, len = fract((e - s) / W) * W || W;
        const pl = R.pl[k];
        const dEdge = Math.min(ly, pw - ly, lx, len - lx);
        const q = xm / W, r = ym / W;
        // grain: flat-sawn growth rings warped by low-frequency fields
        let rc = ly * pl.rf + 3.2 * S(F1, q * 2 + pl.o1, r * 6 + pl.o2) + 1.1 * S(F2, q * 4 + pl.o2, r * 12) + 0.25 * S(F3, q * 8, r * 12);
        let knot = 0;
        for (let n = 0; n < knots.length; n++) {
          const K = knots[n]; if (K.row !== row) continue;
          let dx = xm - K.x; dx -= Math.round(dx / W) * W;
          const dy = (ly - K.fy * pw) * 1.7, d2 = dx * dx + dy * dy, rr = K.r * K.r;
          if (d2 < rr * 40) { rc += 2.4 * Math.exp(-d2 / (rr * 6)); knot = Math.max(knot, 1 - sstep(rr * 0.15, rr * 0.5, d2)); }
        }
        const ring = fract(rc);
        const late = sstep(0.55, 0.9, ring) * (1 - sstep(0.92, 1.0, ring));
        const pore = sstep(0.62, 0.95, streak(x, y, size, 16, k + row * 7)) * (0.6 + 0.8 * late);
        const fleck = S(F3, q * 6, r * 10 + pl.o2);
        let L = pl.tone * (1 - P.grain * late - 0.10 * pore - 0.05 * (fleck - 0.5)) * (1 - 0.55 * knot);
        const seam = 1 - sstep(gap * 0.5, gap * 0.5 + px * 1.2, dEdge);
        L *= 1 - 0.55 * seam;
        B.a[i * 3] = L * (1 + pl.hue) * (1 - 0.05 * late);
        B.a[i * 3 + 1] = L * (1 - 0.10 * late);
        B.a[i * 3 + 2] = L * (1 - pl.hue) * (1 - 0.18 * late);
        const bev = 1 - sstep(gap * 0.5, gap * 0.5 + bevW, dEdge);
        B.h[i] = -P.bevelDepth * bev - P.gapDepth * seam + 0.00006 * late - 0.00004 * pore - 0.0002 * knot;
        B.r[i] = 1 + 0.12 * late + 0.6 * seam + 0.1 * (pore - 0.5) + 0.25 * knot;
        B.o[i] = 1 - 0.7 * seam - 0.25 * bev;
      }
    }
  };
}
function woodGrain(size, B) {   // continuous grain, 1 m tile (furniture, doors)
  let i = 0;
  for (let y = 0; y < size; y++) {
    const r = (y + 0.5) / size;
    for (let x = 0; x < size; x++, i++) {
      const q = (x + 0.5) / size;
      // flat-sawn look: long continuous growth lines (only low-frequency warps along the board -> cathedral arches,
      // no short-scale break-up that read as ripples), fine pore streaks, gentle board-scale tone drift
      const rc = r * 52 + 5.5 * S(F1, q * 1, r * 2) + 1.4 * S(F2, q * 1, r * 6) + 0.6 * Math.sin(q * TAU * 2 + r * 9);
      const ring = fract(rc);
      const late = sstep(0.45, 0.85, ring) * (1 - sstep(0.9, 1, ring));
      const pore = sstep(0.7, 0.97, streak(x, y, size, 24, 3)) * (0.5 + 0.7 * late);
      const L = 1 - 0.17 * late - 0.08 * pore + 0.07 * (S(F2, q * 2, r * 1.5) - 0.5) + 0.03 * (S(F3, q * 6, r * 20) - 0.5);
      B.a[i * 3] = L; B.a[i * 3 + 1] = L * (1 - 0.06 * late); B.a[i * 3 + 2] = L * (1 - 0.12 * late);
      B.h[i] = 0.00003 * late - 0.00003 * pore;
      B.r[i] = 1 + 0.1 * late + 0.1 * (pore - 0.5);
    }
  }
}
function slats(size, B) {   // vertical walnut slats, 1 m tile: 18 slats, grooves between
  const N = 18, gapF = 0.24;
  let i = 0;
  for (let y = 0; y < size; y++) {
    const r = (y + 0.5) / size;
    for (let x = 0; x < size; x++, i++) {
      const q = (x + 0.5) / size, sx = q * N, id = Math.floor(sx), f = sx - id;
      const inGap = f > 1 - gapF;
      const dEdge = Math.min(f, 1 - gapF - f) / N;          // meters to slat edge
      const rnd = hash2(id, 7, 99);
      const rc = f * 3.5 + rnd * 5 + 2.2 * S(F1, q * 2 + rnd, r * 2) + 0.9 * S(F2, q * 4, r * 6);
      const ring = fract(rc), late = sstep(0.5, 0.9, ring) * (1 - sstep(0.93, 1, ring));
      const pore = sstep(0.62, 0.95, streak(y, x, size, 16, 5)) * (0.6 + 0.8 * late);
      let L = (0.92 + rnd * 0.16) * (1 - 0.25 * late - 0.14 * pore);
      if (inGap) {
        L *= 0.22; B.h[i] = -0.012; B.o[i] = 0.2; B.r[i] = 1.4;
      } else {
        const round = 1 - sstep(0, 0.0025, dEdge);
        B.h[i] = -0.0015 * round * round + 0.00004 * late; B.o[i] = 1 - 0.3 * round; B.r[i] = 1 + 0.1 * late;
        L *= 1 - 0.15 * round;
      }
      B.a[i * 3] = L; B.a[i * 3 + 1] = L * 0.97; B.a[i * 3 + 2] = L * 0.93;
    }
  }
}
function marble(P) {   // veined marble; P.dark = black marble with pale veins; P.slab adds slab seams
  return function (size, B) {
    const W = P.W, px = W / size, ns = P.slab ? Math.round(W / P.slab) : 1;
    let i = 0;
    for (let y = 0; y < size; y++) {
      const r0 = (y + 0.5) / size;
      for (let x = 0; x < size; x++, i++) {
        const q0 = (x + 0.5) / size;
        let q = q0, r = r0, seam = 0;
        if (P.slab) {
          const sx = Math.floor(q0 * ns), sy = Math.floor(r0 * ns);
          q += hash2(sx, sy, 5) * 3; r += hash2(sx, sy, 6) * 3;
          const fx = fract(q0 * ns), fy = fract(r0 * ns);
          const d = Math.min(fx, 1 - fx, fy, 1 - fy) * (W / ns);
          seam = 1 - sstep(0.0004, 0.0004 + px * 1.2, d);
        }
        const w1 = S(F1, q * 2, r * 2), w2 = S(F2, q * 4 + 0.3, r * 4), w3 = S(F3, q * 8, r * 8);
        const s1 = TAU * (q * 2 + r * 1) + 7 * w1 + 3 * w2 + 1.2 * w3;
        const v1 = 1 - sstep(0, 0.05 + 0.07 * w2, Math.abs(Math.sin(s1)));
        const s2 = TAU * (q * 3 - r * 5) + 9 * w2 + 4 * w3;
        const v2 = (1 - sstep(0, 0.03, Math.abs(Math.sin(s2)))) * sstep(0.45, 0.7, w1);
        const cloud = (w1 - 0.5) * 0.10 + (w3 - 0.5) * 0.05;
        const vein = Math.min(1, v1 * (0.5 + 0.6 * w3) + v2 * 0.45);
        if (P.dark) {
          const L = 0.16 * (1 + cloud * 2);
          B.a[i * 3] = L + vein * 1.7; B.a[i * 3 + 1] = L + vein * 1.62; B.a[i * 3 + 2] = L + vein * 1.45;
        } else {
          const L = 1 + cloud;
          B.a[i * 3] = L - vein * 0.36; B.a[i * 3 + 1] = L - vein * 0.35; B.a[i * 3 + 2] = L - vein * 0.31;
        }
        if (seam) { B.a[i * 3] *= 1 - 0.35 * seam; B.a[i * 3 + 1] *= 1 - 0.35 * seam; B.a[i * 3 + 2] *= 1 - 0.35 * seam; }
        B.h[i] = -0.00002 * vein - 0.0006 * seam + 0.00003 * (w2 - 0.5);
        B.r[i] = 1 + 0.35 * vein + 1.5 * seam;
        B.o[i] = 1 - 0.6 * seam;
      }
    }
  };
}
const TERRAZZO_CHIPS = [[1.18, 1.18, 1.2], [1.12, 1.1, 1.08], [0.72, 0.72, 0.74], [0.25, 0.25, 0.27], [1.05, 0.62, 0.48], [1.08, 0.88, 0.55], [0.74, 0.84, 0.72], [1.12, 0.9, 0.86]];
function terrazzo(size, B) {   // 1 m tile, chips on a warm cement matrix (polished flat)
  const levels = [{ N: 40, rMin: 0.0035, rMax: 0.010, p: 0.85 }, { N: 10, rMin: 0.011, rMax: 0.024, p: 0.4 }];
  // precompute chips per level cell
  for (const Lv of levels) {
    const N = Lv.N, s = Lv.N * 7 + 17; Lv.cells = [];
    for (let wy = 0; wy < N; wy++) for (let wx = 0; wx < N; wx++) {
      if (hash2(wx, wy, s) > Lv.p) { Lv.cells.push(null); continue; }
      Lv.cells.push({
        px: 0.15 + 0.7 * hash2(wx, wy, s + 1), py: 0.15 + 0.7 * hash2(wx, wy, s + 2), ph: hash2(wx, wy, s + 3) * TAU,
        rad: Lv.rMin + (Lv.rMax - Lv.rMin) * hash2(wx, wy, s + 4), C: TERRAZZO_CHIPS[(hash2(wx, wy, s + 5) * TERRAZZO_CHIPS.length) | 0],
      });
    }
  }
  let i = 0;
  for (let y = 0; y < size; y++) {
    const r = (y + 0.5) / size;
    for (let x = 0; x < size; x++, i++) {
      const q = (x + 0.5) / size;
      const sand = (hash2(x, y, 3) - 0.5) * 0.08 + (S(F3, q * 8, r * 8) - 0.5) * 0.06 + (S(F1, q * 2, r * 2) - 0.5) * 0.05;
      let cr = 1 + sand, cg = 1 + sand, cb = 1 + sand, chip = 0, edge = 0;
      for (let l = 0; l < levels.length; l++) {
        const Lv = levels[l], N = Lv.N, gx = Math.floor(q * N), gy = Math.floor(r * N), lim = Lv.rMax * 1.45;
        for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
          const cx = gx + ox, cy = gy + oy, wx = ((cx % N) + N) % N, wy = ((cy % N) + N) % N;
          const c = Lv.cells[wy * N + wx]; if (!c) continue;
          const dx = q - (cx + c.px) / N, dy = r - (cy + c.py) / N;
          if (Math.abs(dx) > lim || Math.abs(dy) > lim) continue;
          const d = Math.sqrt(dx * dx + dy * dy);
          if (d > c.rad * 1.45) continue;
          const ang = Math.atan2(dy, dx);
          const rad = c.rad * (1 + 0.28 * Math.sin(3 * ang + c.ph) + 0.14 * Math.sin(5 * ang + c.ph * 2));
          if (d < rad) {
            const v = 1 + (hash2(x, y, 9) - 0.5) * 0.05 + (S(F4, q * 8, r * 8) - 0.5) * 0.12;
            cr = c.C[0] * v; cg = c.C[1] * v; cb = c.C[2] * v; chip = 1; edge = Math.max(edge, sstep(rad * 0.8, rad, d));
          }
        }
      }
      B.a[i * 3] = cr; B.a[i * 3 + 1] = cg; B.a[i * 3 + 2] = cb;
      B.h[i] = 0.00003 * (S(F2, q * 4, r * 4) - 0.5) - 0.00002 * edge;
      B.r[i] = chip ? 0.75 : 1.12;
    }
  }
}
function tiles(P) {   // porcelain / glazed tiles with grout; P.colors = colored mosaic variation
  return function (size, B) {
    const W = P.W, px = W / size, nx = Math.round(W / P.tw), ny = Math.round(W / P.th), g = P.grout;
    let i = 0;
    for (let y = 0; y < size; y++) {
      const ym = (y + 0.5) * px, iy = Math.min(ny - 1, (ym / P.th) | 0), fy = ym - iy * P.th;
      for (let x = 0; x < size; x++, i++) {
        const xm = (x + 0.5) * px;
        let ix = Math.min(nx - 1, (xm / P.tw) | 0), fx = xm - ix * P.tw;
        if (P.bond && (iy & 1)) { const xo = xm + P.tw * P.bond, k = (xo / P.tw) | 0; ix = k % nx; fx = xo - k * P.tw; }      // running bond: odd rows shifted
        const id = ix * 131 + iy;
        const q = xm / W, r = ym / W;
        const dEdge = Math.min(fx, P.tw - fx, fy, P.th - fy);
        const grout = 1 - sstep(g * 0.5, g * 0.5 + px * 0.9, dEdge);
        const edgeR = 1 - sstep(g * 0.5, g * 0.5 + P.round, dEdge);
        const tone = 1 + (hash2(id, 1, P.seed) - 0.5) * P.toneVar;
        const stone = (S(F2, q * 4 + hash2(id, 2, P.seed) * 5, r * 4) - 0.5) * P.stone + (S(F4, q * 8, r * 8) - 0.5) * P.stone * 0.5;
        let cr = tone * (1 + stone), cg = cr, cb = cr;
        if (P.colors) {
          const C = P.colors[(hash2(id, 3, P.seed) * P.colors.length) | 0];
          cr *= C[0]; cg *= C[1]; cb *= C[2];
        }
        const G = P.groutColor;
        B.a[i * 3] = cr + (G[0] - cr) * grout; B.a[i * 3 + 1] = cg + (G[1] - cg) * grout; B.a[i * 3 + 2] = cb + (G[2] - cb) * grout;
        const wave = P.wave ? P.wave * (S(F1, q * 4 + hash2(id, 4, 1), r * 4) - 0.5) : 0;
        // P.depth: deeper joints (cobbles); P.lap: every course rises toward one edge (overlapping roof tiles)
        B.h[i] = (P.depth || 1) * (-0.0015 * edgeR * edgeR - 0.0015 * grout) + wave + (P.lap ? P.lap * (fy / P.th) : 0);
        B.r[i] = (1 + 0.05 * stone) * (1 - grout) + 3.0 * grout;
        B.o[i] = 1 - 0.55 * grout - 0.15 * edgeR;
      }
    }
  };
}
function plaster(size, B) {   // lime plaster: soft mottling + trowel relief, 2 m tile
  let i = 0;
  for (let y = 0; y < size; y++) {
    const r = (y + 0.5) / size;
    for (let x = 0; x < size; x++, i++) {
      const q = (x + 0.5) / size;
      const w = S(F1, q * 2, r * 2), m = S(F2, q * 4 + w * 0.3, r * 4), f = S(F3, q * 8, r * 8), d = S(F4, q * 8 + 0.5, r * 8 + 0.5);
      const trowel = Math.abs(Math.sin(TAU * (q * 3 + r * 2) + 6 * w + 2 * m));
      const L = 1 + 0.06 * (w - 0.5) + 0.04 * (m - 0.5) + 0.02 * (d - 0.5) - 0.02 * sstep(0.85, 1, trowel);
      B.a[i * 3] = L; B.a[i * 3 + 1] = L * (1 - 0.004 * (w - 0.5)); B.a[i * 3 + 2] = L * (1 - 0.012 * (w - 0.5));
      B.h[i] = 0.00045 * m + 0.00018 * f + 0.00006 * d + 0.00012 * sstep(0.8, 1, trowel);
      B.r[i] = 1 + 0.06 * (f - 0.5) - 0.12 * sstep(0.75, 1, trowel) * w;
    }
  }
}
function concrete(size, B) {   // board-formed concrete, 2.4 m tile: 16 boards of 0.15 m, tie holes, bug holes
  const W = 2.4, px = W / size, bh = 0.15, nb = 16;
  let i = 0;
  for (let y = 0; y < size; y++) {
    const ym = (y + 0.5) * px, b = Math.min(nb - 1, (ym / bh) | 0), fy = ym - b * bh, r = ym / W;
    const btone = 1 + (hash2(b, 0, 77) - 0.5) * 0.10, boff = hash2(b, 1, 77) * 9;
    for (let x = 0; x < size; x++, i++) {
      const xm = (x + 0.5) * px, q = xm / W;
      const grainA = streak(x, y, size, 32, 9 + b) * 0.6 + S(F3, q * 2 + boff, r * 12) * 0.4, grainB = S(F3, q * 1 + boff, r * 24);
      const mott = S(F1, q * 2, r * 2), m2 = S(F2, q * 4, r * 4);
      const dB = Math.min(fy, bh - fy);
      const lip = Math.exp(-(dB * dB) / (0.0025 * 0.0025));
      const hx = fract(xm / 0.6) * 0.6 - 0.3, hy = fract((ym - 0.075) / 0.6) * 0.6 - 0.3, hd = Math.sqrt(hx * hx + hy * hy);
      const tie = 1 - sstep(0.010, 0.0135, hd);
      const cx = Math.floor(xm / 0.012), cy = Math.floor(ym / 0.012), hh = hash2(cx % 200, cy % 200, 31);
      let bug = 0;
      if (hh < 0.05) {
        const ox = (cx + 0.5) * 0.012 - xm, oy = (cy + 0.5) * 0.012 - ym, rr = 0.0008 + hh * 0.03;
        bug = 1 - sstep(rr * 0.6, rr, Math.sqrt(ox * ox + oy * oy));
      }
      const L = btone * (1 + 0.10 * (mott - 0.5) + 0.06 * (m2 - 0.5) + 0.07 * (grainA - 0.5) + 0.05 * (grainB - 0.5)) * (1 - 0.45 * tie) * (1 - 0.4 * bug) * (1 - 0.06 * lip);
      B.a[i * 3] = L; B.a[i * 3 + 1] = L; B.a[i * 3 + 2] = L * (1.01 - 0.02 * (mott - 0.5));
      B.h[i] = 0.0004 * grainA + 0.0003 * grainB + 0.0007 * lip - 0.006 * tie - 0.002 * bug + 0.0004 * m2;
      B.r[i] = 1 + 0.08 * (mott - 0.5) + 0.2 * bug;
      B.o[i] = 1 - 0.6 * tie - 0.4 * bug;
    }
  }
}
function travertine(size, B) {   // 2.4 m tile, running-bond blocks 1.2 x 0.6, banding + elongated pores
  const W = 2.4, px = W / size, bw = 1.2, bh = 0.6, g = 0.003;
  let i = 0;
  for (let y = 0; y < size; y++) {
    const ym = (y + 0.5) * px, by = (ym / bh) | 0, fy = ym - by * bh, r = ym / W;
    for (let x = 0; x < size; x++, i++) {
      const xs = (x + 0.5) * px + (by & 1) * bw * 0.5, xm = xs % W, bx = (xm / bw) | 0, fx = xm - bx * bw, q = (x + 0.5) / size;
      const id = bx * 7 + by, off = hash2(id, 0, 13) * 5;
      const dEdge = Math.min(fx, bw - fx, fy, bh - fy), joint = 1 - sstep(g * 0.5, g * 0.5 + px, dEdge);
      const band = S(F1, q * 2 + off, r * 8), band2 = S(F2, q * 2 + off, r * 12);
      const pore = S(F3, q * 3 + off, r * 20), pin = hash2(x, y, 41);
      const p = 1 - sstep(0.12, 0.22, pore * (0.8 + 0.4 * band2));
      const pinh = pin > 0.997 ? 1 : 0;
      const tone = 1 + (hash2(id, 1, 13) - 0.5) * 0.08;
      const L = tone * (1 + 0.16 * (band - 0.5) + 0.06 * (band2 - 0.5)) * (1 - 0.4 * p - 0.3 * pinh) * (1 - 0.35 * joint);
      const warm = 0.06 * (0.5 - band);
      B.a[i * 3] = L * (1 + warm * 0.3); B.a[i * 3 + 1] = L * (1 - warm * 0.1); B.a[i * 3 + 2] = L * (1 - warm * 0.6);
      B.h[i] = -0.002 * p - 0.0008 * pinh - 0.001 * joint + 0.0002 * band2;
      B.r[i] = 1 + 0.4 * p + 0.8 * joint;
      B.o[i] = 1 - 0.5 * p - 0.5 * joint;
    }
  }
}
function weave(P) {   // plain/twill weave; tile P.W m, P.N threads per tile
  return function (size, B) {
    const N = P.N, warpR = [], weftR = [];
    for (let k = 0; k < N; k++) { warpR.push(hash2(k, 1, P.seed)); weftR.push(hash2(k, 2, P.seed)); }
    let i = 0;
    for (let y = 0; y < size; y++) {
      const r = (y + 0.5) / size, ty = r * N, iy = Math.floor(ty), fy = ty - iy;
      for (let x = 0; x < size; x++, i++) {
        const q = (x + 0.5) / size, tx = q * N, ix = Math.floor(tx), fx = tx - ix;
        const over = P.twill ? ((ix + iy) % 4) < 2 : ((ix + iy) & 1) === 0;
        const slubW = 1 + P.slub * (S(F3, ix / N + 0.37, r * 3) - 0.5) * 2;
        const slubF = 1 + P.slub * (S(F3, q * 3, iy / N + 0.71) - 0.5) * 2;
        const profW = Math.pow(Math.max(0, Math.sin(Math.PI * clamp01((fx - 0.5) / Math.min(1, 0.85 * slubW) + 0.5))), 0.6);
        const profF = Math.pow(Math.max(0, Math.sin(Math.PI * clamp01((fy - 0.5) / Math.min(1, 0.85 * slubF) + 0.5))), 0.6);
        const hw = profW * (0.65 + 0.35 * Math.sin(Math.PI * fy)), hf = profF * (0.65 + 0.35 * Math.sin(Math.PI * fx));
        const h = over ? Math.max(hw, hf * 0.55) : Math.max(hf, hw * 0.55);
        const tr = over ? warpR[ix % N] : weftR[iy % N];
        const fuzz = (S(F4, q * 8, r * 8) - 0.5) * P.fuzz + (hash2(x, y, 5) - 0.5) * P.fuzz * 0.5;
        const L = (1 + (tr - 0.5) * P.thread + fuzz) * (0.72 + 0.28 * h) * (1 + (over ? P.warpBias : -P.warpBias));
        B.a[i * 3] = L; B.a[i * 3 + 1] = L; B.a[i * 3 + 2] = L;
        B.h[i] = P.depth * (h + fuzz * 0.5);
        B.r[i] = 1 + 0.08 * (1 - h);
        B.o[i] = 0.75 + 0.25 * h;
      }
    }
  };
}
function boucle(size, B) {   // looped yarn, 0.1 m tile
  const N = 30, cells = [];
  for (let wy = 0; wy < N; wy++) for (let wx = 0; wx < N; wx++) {
    const L = [];
    for (let l = 0; l < 2; l++) { const s = 50 + l * 10; L.push([hash2(wx, wy, s), hash2(wx, wy, s + 1), 0.42 + 0.25 * hash2(wx, wy, s + 2), 0.92 + 0.16 * hash2(wx, wy, s + 3)]); }
    cells.push(L);
  }
  let i = 0;
  for (let y = 0; y < size; y++) {
    const r = (y + 0.5) / size, gy = Math.floor(r * N);
    for (let x = 0; x < size; x++, i++) {
      const q = (x + 0.5) / size, gx = Math.floor(q * N);
      let h = 0, lb = 1;
      for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
        const cx = gx + ox, cy = gy + oy, wx = ((cx % N) + N) % N, wy = ((cy % N) + N) % N;
        const C = cells[wy * N + wx];
        for (let l = 0; l < 2; l++) {
          const c = C[l];
          const dx = q * N - (cx + c[0]), dy = r * N - (cy + c[1]), d = Math.sqrt(dx * dx + dy * dy);
          if (d > 1.1) continue;
          const ring = Math.exp(-((d - c[2]) * (d - c[2])) / 0.018) + 0.5 * Math.exp(-(d * d) / 0.05);
          if (ring > h) { h = ring; lb = c[3]; }
        }
      }
      h = Math.min(1, h);
      const L = lb * (0.7 + 0.3 * h) + (hash2(x, y, 8) - 0.5) * 0.05;
      B.a[i * 3] = L; B.a[i * 3 + 1] = L; B.a[i * 3 + 2] = L;
      B.h[i] = 0.0012 * h; B.r[i] = 1; B.o[i] = 0.55 + 0.45 * h;
    }
  }
}
function velvet(size, B) {   // crushed pile, 0.5 m tile
  let i = 0;
  for (let y = 0; y < size; y++) {
    const r = (y + 0.5) / size;
    for (let x = 0; x < size; x++, i++) {
      const q = (x + 0.5) / size;
      const c = S(F1, q * 3, r * 3), c2 = S(F2, q * 6, r * 6), d = S(F4, q * 8, r * 8);
      const L = 1 + 0.10 * (c - 0.5) + 0.05 * (c2 - 0.5) + 0.04 * (d - 0.5) + (hash2(x, y, 2) - 0.5) * 0.03;
      B.a[i * 3] = L; B.a[i * 3 + 1] = L; B.a[i * 3 + 2] = L;
      B.h[i] = 0.00025 * c2 + 0.0001 * d; B.r[i] = 1 + 0.15 * (c - 0.5);
    }
  }
}
function pile(P) {   // rug / carpet pile, 0.5 m tile
  return function (size, B) {
    let i = 0;
    for (let y = 0; y < size; y++) {
      const r = (y + 0.5) / size;
      for (let x = 0; x < size; x++, i++) {
        const q = (x + 0.5) / size;
        const t = S(F4, q * P.k, r * P.k), t2 = S(F3, q * 4, r * 4), n = hash2(x, y, 4);
        const h = 0.6 * t + 0.4 * n;
        const L = (0.78 + 0.3 * h) * (1 + 0.06 * (S(F1, q * 2, r * 2) - 0.5)) * (1 + 0.04 * (t2 - 0.5));
        B.a[i * 3] = L; B.a[i * 3 + 1] = L; B.a[i * 3 + 2] = L;
        B.h[i] = P.depth * h; B.r[i] = 1; B.o[i] = 0.6 + 0.4 * h;
      }
    }
  };
}
function leather(size, B) {   // 0.3 m tile, cellular grain with creases
  const N = 96;
  let i = 0;
  for (let y = 0; y < size; y++) {
    const r = (y + 0.5) / size;
    for (let x = 0; x < size; x++, i++) {
      const q = (x + 0.5) / size, gx = Math.floor(q * N), gy = Math.floor(r * N);
      let d1 = 9, d2 = 9;
      for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
        const cx = gx + ox, cy = gy + oy, wx = ((cx % N) + N) % N, wy = ((cy % N) + N) % N;
        const dx = q * N - (cx + hash2(wx, wy, 70)), dy = r * N - (cy + hash2(wx, wy, 71)), d = dx * dx + dy * dy;
        if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
      }
      const e = Math.sqrt(d2) - Math.sqrt(d1), crease = 1 - sstep(0.0, 0.22, e);
      const w = S(F2, q * 4, r * 4), wr = S(F1, q * 2, r * 2);
      const L = (1 - 0.18 * crease) * (1 + 0.10 * (wr - 0.5) + 0.05 * (w - 0.5));
      B.a[i * 3] = L; B.a[i * 3 + 1] = L * (1 - 0.02 * crease); B.a[i * 3 + 2] = L * (1 - 0.04 * crease);
      B.h[i] = -0.00012 * crease + 0.0004 * w;
      B.r[i] = 0.85 + 0.45 * crease + 0.1 * (wr - 0.5);
      B.o[i] = 1 - 0.35 * crease;
    }
  }
}
function rattan(size, B) {   // diagonal cane weave, 0.2 m tile
  const N = 24;
  let i = 0;
  for (let y = 0; y < size; y++) {
    const r = (y + 0.5) / size;
    for (let x = 0; x < size; x++, i++) {
      const q = (x + 0.5) / size, a = (q + r) * N, b = (q - r) * N;
      const ia = Math.floor(a), ib = Math.floor(b), fa = a - ia, fb = b - ib;
      const pa = Math.max(0, Math.sin(Math.PI * clamp01((fa - 0.5) / 0.8 + 0.5)));
      const pb = Math.max(0, Math.sin(Math.PI * clamp01((fb - 0.5) / 0.8 + 0.5)));
      const overA = ((ia + ib) & 1) === 0;
      const ha = pa * (overA ? 1 : 0.5), hb = pb * (overA ? 0.5 : 1);
      const useA = ha >= hb, h = Math.max(ha, hb);
      const fib = useA ? S(F4, (q + r) * 2, (q - r) * 8) : S(F4, (q - r) * 2 + 0.5, (q + r) * 8);
      const hole = h < 0.08 ? 1 : 0;
      const L = hole ? 0.15 : (0.8 + 0.25 * h) * (1 + 0.18 * (fib - 0.5)) * (1 + (hash2(useA ? ia : ib, useA ? 1 : 2, 5) - 0.5) * 0.12);
      B.a[i * 3] = L; B.a[i * 3 + 1] = L * (hole ? 1 : 0.98); B.a[i * 3 + 2] = L * (hole ? 1 : 0.9);
      B.h[i] = 0.0015 * h - (hole ? 0.003 : 0); B.r[i] = 1 + 0.15 * (fib - 0.5); B.o[i] = hole ? 0.2 : 0.6 + 0.4 * h;
    }
  }
}
function brushed(size, B) {   // brushed metal streaks along U, 0.5 m tile
  const segs = Math.max(1, size >> 5);
  let i = 0;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++, i++) {
      const seg = x >> 5, t = (x & 31) / 32;
      const n0 = hash2(y, seg, 3), n1 = hash2(y, (seg + 1) % segs, 3);
      const line = n0 + (n1 - n0) * t;
      const ny = hash2(y >> 2, (x >> 7), 4);
      const q = (x + 0.5) / size, r = (y + 0.5) / size;
      const v = 0.6 * line + 0.4 * ny, sm = S(F1, q * 2, r * 2);
      const L = 1 + 0.04 * (v - 0.5) + 0.03 * (sm - 0.5);
      B.a[i * 3] = L; B.a[i * 3 + 1] = L; B.a[i * 3 + 2] = L;
      B.h[i] = 0.000004 * v; B.r[i] = 1 + 0.35 * (v - 0.5) + 0.15 * (sm - 0.5);
    }
  }
}
function noiseSurface(fn) {   // generic per-pixel surfaces (paper, cardboard, soil, glaze, ...)
  return function (size, B) {
    let i = 0;
    for (let y = 0; y < size; y++) {
      const r = (y + 0.5) / size;
      for (let x = 0; x < size; x++, i++) fn((x + 0.5) / size, r, x, y, i, B);
    }
  };
}
function setA(B, i, r, g, b) { B.a[i * 3] = r; B.a[i * 3 + 1] = g; B.a[i * 3 + 2] = b; }
const NS = {
  paper: (q, r, x, y, i, B) => {
    const f = S(F3, q * 4, r * 4), d = S(F4, q * 8, r * 8), sp = hash2(x, y, 1);
    const L = 1 + 0.03 * (f - 0.5) + 0.03 * (d - 0.5) - (sp > 0.998 ? 0.15 : 0);
    setA(B, i, L, L, L * 0.995); B.h[i] = 0.00003 * d + 0.00002 * f; B.r[i] = 1 + 0.06 * (d - 0.5);
  },
  cardboard: (q, r, x, y, i, B) => {
    const f = S(F2, q * 4, r * 4), d = S(F4, q * 8, r * 8), sp = hash2(x, y, 2);
    const flute = Math.sin(TAU * r * 125);
    const L = (1 + 0.09 * (f - 0.5) + 0.06 * (d - 0.5)) * (sp > 0.993 ? 0.7 : 1) * (1 + 0.015 * flute);
    setA(B, i, L, L * 0.99, L * 0.97); B.h[i] = 0.00006 * flute + 0.00004 * d; B.r[i] = 1 + 0.1 * (d - 0.5);
  },
  soil: (q, r, x, y, i, B) => {
    const f = S(F3, q * 2, r * 2), d = S(F4, q * 8, r * 8), n = hash2(x, y, 3), peb = d > 0.78 ? 1 : 0;
    const L = (0.8 + 0.4 * f) * (0.85 + 0.3 * n) * (peb ? 1.5 : 1);
    setA(B, i, L, L * (peb ? 1.02 : 1), L * (peb ? 1.06 : 1)); B.h[i] = 0.002 * f + 0.0015 * d + 0.0005 * n; B.o[i] = 0.6 + 0.4 * f;
  },
  glaze: (q, r, x, y, i, B) => {
    const f = S(F1, q * 2, r * 2), d = S(F2, q * 4, r * 4), L = 1 + 0.04 * (f - 0.5) + 0.02 * (d - 0.5);
    setA(B, i, L, L, L); B.h[i] = 0.00025 * f + 0.00008 * d; B.r[i] = 1 + 0.15 * (d - 0.5);
  },
  peel: (q, r, x, y, i, B) => {
    const d = S(F4, q * 8, r * 8), f = S(F3, q * 4, r * 4), L = 1 + 0.02 * (f - 0.5);
    setA(B, i, L, L, L); B.h[i] = 0.00003 * d; B.r[i] = 1 + 0.08 * (d - 0.5);
  },
  grass: (q, r, x, y, i, B) => {
    const f = S(F1, q * 2, r * 2), m = S(F2, q * 4, r * 4), b = S(F4, q * 8 + 0.1 * Math.sin(TAU * r * 8), r * 4), n = hash2(x, y, 6);
    const dry = sstep(0.6, 0.85, m), L = (0.7 + 0.5 * b) * (0.85 + 0.25 * n) * (1 + 0.15 * (f - 0.5));
    setA(B, i, L * (1 + 0.45 * dry), L * (1 + 0.12 * dry), L * (1 - 0.1 * dry)); B.h[i] = 0.004 * b + 0.002 * n; B.o[i] = 0.5 + 0.5 * b;
  },
  leaf: (q, r, x, y, i, B) => {
    const w = S(F2, q * 2, r * 2), vs = Math.abs(Math.sin(TAU * (q * 10 + r * 10) + 3 * w));
    const vein = 1 - sstep(0.0, 0.12, vs), mid = S(F1, q * 2, r * 2), L = (1 + 0.12 * (mid - 0.5)) * (1 + 0.25 * vein);
    setA(B, i, L * (1 + 0.08 * vein), L, L * (1 - 0.15 * vein)); B.h[i] = -0.0001 * vein; B.r[i] = 1 + 0.2 * (mid - 0.5);
  },
  water: (q, r, x, y, i, B) => {
    let h = 0;
    for (const w of WATER_WAVES) h += w[2] * Math.sin(TAU * (w[0] * q + w[1] * r) + w[3]);
    h += 0.004 * (S(F3, q * 2, r * 2) - 0.5);
    B.h[i] = h;
  },
};
const WATER_WAVES = [[3, 1, 0.012, 0.1], [-2, 3, 0.009, 1.7], [5, -2, 0.006, 2.4], [1, 6, 0.005, 0.9], [-7, -4, 0.003, 4.1], [9, 5, 0.002, 3.3]];
const POOL_COLORS = [[0.92, 1.0, 1.02], [0.82, 0.96, 1.0], [1.0, 1.04, 1.04], [0.74, 0.9, 0.98], [0.95, 1.08, 1.05]];
const FAMILIES = {
  oakFloor:  { tile: [2.4, 2.4], cls: 'big', gen: planks({ W: 2.4, pw: 0.2, minL: 0.9, maxL: 2.2, gap: 0.0012, bevel: 0.0025, bevelDepth: 0.0009, gapDepth: 0.0008, ring: 42, grain: 0.22, toneVar: 0.16, knots: 7, seed: 71 }) },
  deckTeak:  { tile: [2.32, 2.32], cls: 'big', gen: planks({ W: 2.32, pw: 0.145, minL: 1.2, maxL: 2.3, gap: 0.007, bevel: 0.002, bevelDepth: 0.001, gapDepth: 0.01, ring: 60, grain: 0.3, toneVar: 0.2, knots: 2, seed: 83 }) },
  ceilWood:  { tile: [2.4, 2.4], cls: 'big', gen: planks({ W: 2.4, pw: 0.1, minL: 2.4, maxL: 2.4, gap: 0.004, bevel: 0.001, bevelDepth: 0.0005, gapDepth: 0.008, ring: 55, grain: 0.18, toneVar: 0.12, knots: 1, seed: 97 }) },
  woodGrain: { tile: [1, 1], cls: 'small', gen: woodGrain },
  slats:     { tile: [1, 1], cls: 'big', gen: slats },
  marble:    { tile: [2, 2], cls: 'big', gen: marble({ W: 2 }) },
  marbleFloor: { tile: [2, 2], cls: 'big', gen: marble({ W: 2, slab: 1.0 }) },
  marbleBlack: { tile: [2, 2], cls: 'small', gen: marble({ W: 2, dark: true }) },
  terrazzo:  { tile: [1, 1], cls: 'big', gen: terrazzo },
  tileFloor: { tile: [2.4, 2.4], cls: 'big', gen: tiles({ W: 2.4, tw: 1.2, th: 0.6, grout: 0.002, round: 0.0012, toneVar: 0.04, stone: 0.07, groutColor: [0.78, 0.76, 0.73], seed: 3 }) },
  tileWall:  { tile: [1.2, 1.2], cls: 'big', gen: tiles({ W: 1.2, tw: 0.075, th: 0.3, grout: 0.0018, round: 0.0025, toneVar: 0.07, stone: 0.03, wave: 0.00035, groutColor: [0.86, 0.85, 0.82], seed: 5 }) },
  poolMosaic: { tile: [0.5, 0.5], cls: 'small', gen: tiles({ W: 0.5, tw: 0.025, th: 0.025, grout: 0.002, round: 0.001, toneVar: 0.12, stone: 0.02, wave: 0.0002, groutColor: [1.15, 1.12, 1.08], colors: POOL_COLORS, seed: 9 }) },
  plaster:   { tile: [2, 2], cls: 'big', gen: plaster },
  concrete:  { tile: [2.4, 2.4], cls: 'big', gen: concrete },
  travertine: { tile: [2.4, 2.4], cls: 'big', gen: travertine },
  linen:     { tile: [0.1, 0.1], cls: 'small', gen: weave({ N: 56, slub: 0.35, thread: 0.16, fuzz: 0.08, depth: 0.0003, warpBias: 0.02, seed: 11 }) },
  cotton:    { tile: [0.05, 0.05], cls: 'small', gen: weave({ N: 48, slub: 0.08, thread: 0.06, fuzz: 0.05, depth: 0.0002, warpBias: 0.01, seed: 13 }) },
  wool:      { tile: [0.1, 0.1], cls: 'small', gen: weave({ N: 32, twill: true, slub: 0.2, thread: 0.1, fuzz: 0.16, depth: 0.0006, warpBias: 0.04, seed: 17 }) },
  boucle:    { tile: [0.1, 0.1], cls: 'small', gen: boucle },
  velvet:    { tile: [0.5, 0.5], cls: 'small', gen: velvet },
  rugPile:   { tile: [0.5, 0.5], cls: 'small', gen: pile({ k: 8, depth: 0.0025 }) },
  carpet:    { tile: [0.5, 0.5], cls: 'small', gen: pile({ k: 8, depth: 0.0015 }) },
  leather:   { tile: [0.3, 0.3], cls: 'small', gen: leather },
  rattan:    { tile: [0.2, 0.2], cls: 'small', gen: rattan },
  brushed:   { tile: [0.5, 0.5], cls: 'small', gen: brushed },
  paper:     { tile: [0.3, 0.3], cls: 'small', gen: noiseSurface(NS.paper) },
  cardboard: { tile: [0.5, 0.5], cls: 'small', gen: noiseSurface(NS.cardboard) },
  soil:      { tile: [0.5, 0.5], cls: 'small', gen: noiseSurface(NS.soil) },
  glaze:     { tile: [0.5, 0.5], cls: 'small', gen: noiseSurface(NS.glaze) },
  peel:      { tile: [0.2, 0.2], cls: 'small', gen: noiseSurface(NS.peel) },
  grass:     { tile: [1, 1], cls: 'big', gen: noiseSurface(NS.grass) },
  leaf:      { tile: [0.2, 0.2], cls: 'small', gen: noiseSurface(NS.leaf) },
  water:     { tile: [4, 4], cls: 'small', gen: noiseSurface(NS.water), normalOnly: true },
  // old town stage: rounded setts in running bond, overlapping clay roof tiles
  cobble:    { tile: [1.6, 1.6], cls: 'big', gen: tiles({ W: 1.6, tw: 0.16, th: 0.1, grout: 0.014, round: 0.02, toneVar: 0.26, stone: 0.16, groutColor: [0.52, 0.49, 0.45], bond: 0.5, depth: 5, seed: 21 }) },
  roofTile:  { tile: [1.2, 1.2], cls: 'big', gen: tiles({ W: 1.2, tw: 0.2, th: 0.3, grout: 0.006, round: 0.03, toneVar: 0.3, stone: 0.14, groutColor: [0.5, 0.44, 0.42], bond: 0.5, depth: 3, lap: 0.02, seed: 23 }) },
};


// ---------------------------------------------------------------------------- encode
function srgbByte(lin) {
  const v = lin <= 0 ? 0 : lin >= 1 ? 1 : lin;
  const s = v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055;
  return (s * 255 + 0.5) | 0;
}
const SRGB_LUT = new Uint8Array(4096);
for (let i = 0; i < 4096; i++) SRGB_LUT[i] = srgbByte(i / 4095);
const ALB_SCALE = 0.5;   // stored linear = modulator * 0.5 (2x headroom)
export function familySize(name, textureSize) {
  const F = FAMILIES[name];
  let size = F.cls === 'big' ? textureSize : Math.max(128, textureSize >> 1);
  if (F.normalOnly) size = Math.min(size, 512);
  return size;
}
export function familyInfo(name) { const F = FAMILIES[name]; return F ? { tile: F.tile, normalOnly: !!F.normalOnly } : null; }
export function generateFamily(name, size, full) {
  const F = FAMILIES[name];
  fields();
  const t0 = (typeof performance !== 'undefined' ? performance.now() : Date.now());
  const n = size * size;
  const B = { h: new Float32Array(n), a: new Float32Array(n * 3).fill(1), r: new Float32Array(n).fill(1), o: new Float32Array(n).fill(1) };
  F.gen(size, B);
  const out = { size, tile: F.tile, alb: null, nrm: null, orm: null, norm: [1, 1, 1], ms: 0 };
  if (!F.normalOnly) {
    const alb = new Uint8Array(n * 4); let mr = 0, mg = 0, mb = 0;
    for (let i = 0; i < n; i++) {
      const ri = Math.max(0, Math.min(4095, (B.a[i * 3] * ALB_SCALE * 4095) | 0));
      const gi = Math.max(0, Math.min(4095, (B.a[i * 3 + 1] * ALB_SCALE * 4095) | 0));
      const bi = Math.max(0, Math.min(4095, (B.a[i * 3 + 2] * ALB_SCALE * 4095) | 0));
      alb[i * 4] = SRGB_LUT[ri]; alb[i * 4 + 1] = SRGB_LUT[gi]; alb[i * 4 + 2] = SRGB_LUT[bi]; alb[i * 4 + 3] = 255;
      mr += ri; mg += gi; mb += bi;
    }
    out.norm = [4095 * n / Math.max(1, mr), 4095 * n / Math.max(1, mg), 4095 * n / Math.max(1, mb)];
    out.alb = alb;
  }
  if (full || F.normalOnly) {
    const W = F.tile[0] / size, H = F.tile[1] / size;
    const nrm = new Uint8Array(n * 4), orm = F.normalOnly ? null : new Uint8Array(n * 4);
    for (let y = 0; y < size; y++) {
      const yu = ((y + 1) % size) * size, yd = ((y - 1 + size) % size) * size, yc = y * size;
      for (let x = 0; x < size; x++) {
        const xl = (x - 1 + size) % size, xr = (x + 1) % size, i = yc + x;
        const dx = (B.h[yc + xr] - B.h[yc + xl]) / (2 * W), dy = (B.h[yu + x] - B.h[yd + x]) / (2 * H);
        const il = 1 / Math.sqrt(dx * dx + dy * dy + 1);
        nrm[i * 4] = ((-dx * il) * 127.5 + 127.5) | 0; nrm[i * 4 + 1] = ((-dy * il) * 127.5 + 127.5) | 0; nrm[i * 4 + 2] = (il * 127.5 + 127.5) | 0; nrm[i * 4 + 3] = 255;
        if (orm) { orm[i * 4] = (clamp01(B.o[i]) * 255) | 0; orm[i * 4 + 1] = (clamp01(B.r[i] * 0.5) * 255) | 0; orm[i * 4 + 2] = 0; orm[i * 4 + 3] = 255; }
      }
    }
    out.nrm = nrm; out.orm = orm;
  }
  out.ms = (typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0;
  return out;
}
export { makeField, FN };
