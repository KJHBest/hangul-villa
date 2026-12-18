// 뿅! 클린빌라 — static collision world for Pomu (sphere) and the camera (padded segment).  [player]
// Pure math, no three.js dependency (colliders only need .x/.y/.z on their vectors), so tools/player-test.mjs can run it in node.
//
// Collider formats (GAME.md):
//   { kind:'box',  min, max }                                  axis-aligned box
//   { kind:'obb',  center, half, rotY }                        yaw-rotated box (three.js rotation.y convention)
//   { kind:'ramp', min, max, axis:'x'|'z', dir:+1|-1, y0, y1 } sloped solid wedge (stairs). The surface rises y0 -> y1 along
//                                                              `axis` in direction `dir`; solid from min.y up to the surface.
//   { kind:'cyl',  center (base), radius, height }             vertical cylinder
// Optional extras honoured here: `noCamera: true` (or tag 'railing' / 'glassRail') -> ignored by the camera cast.
//
// Ramps: a sphere with radius >= stairRadius sees the smooth slope; a smaller sphere sees the individual steps
// (risers ~0.2 m) and therefore cannot climb them.

const CELL = 1.0;
const GRID_OFF = 4096;

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

export function createCollisionWorld(colliders = [], opts = {}) {
  const stairRadius = opts.stairRadius ?? 0.17;
  const riser = opts.riser ?? 0.2;
  const safetyFloorY = 'safetyFloorY' in opts ? opts.safetyFloorY : 0;     // implicit infinite floor (null = none)
  let recs = [];
  let grid = new Map();
  let stamp = new Uint32Array(16);
  let stampId = 1;
  let builtFrom = null, builtLen = -1;
  const cand = [];

  // --------------------------------------------------------------- build
  function makeRec(c, idx) {
    const r = { t: 0, src: c, idx, noCam: !!(c.noCamera || c.tag === 'railing' || c.tag === 'glassRail') };
    if (c.kind === 'box') {
      r.t = 0;
      r.minx = c.min.x; r.miny = c.min.y; r.minz = c.min.z; r.maxx = c.max.x; r.maxy = c.max.y; r.maxz = c.max.z;
      r.bx0 = r.minx; r.bx1 = r.maxx; r.by0 = r.miny; r.by1 = r.maxy; r.bz0 = r.minz; r.bz1 = r.maxz;
    } else if (c.kind === 'obb') {
      r.t = 1;
      const cs = Math.cos(c.rotY || 0), sn = Math.sin(c.rotY || 0);
      r.cx = c.center.x; r.cy = c.center.y; r.cz = c.center.z; r.hx = c.half.x; r.hy = c.half.y; r.hz = c.half.z; r.c = cs; r.s = sn;
      const ex = Math.abs(cs) * r.hx + Math.abs(sn) * r.hz, ez = Math.abs(sn) * r.hx + Math.abs(cs) * r.hz;
      r.bx0 = r.cx - ex; r.bx1 = r.cx + ex; r.by0 = r.cy - r.hy; r.by1 = r.cy + r.hy; r.bz0 = r.cz - ez; r.bz1 = r.cz + ez;
    } else if (c.kind === 'ramp') {
      r.t = 2;
      r.minx = c.min.x; r.miny = c.min.y; r.minz = c.min.z; r.maxx = c.max.x; r.maxy = c.max.y; r.maxz = c.max.z;
      r.ax = c.axis === 'z' ? 2 : 0;
      r.dir = (c.dir || 1) >= 0 ? 1 : -1;
      r.lo = r.ax === 0 ? (r.dir > 0 ? r.minx : r.maxx) : (r.dir > 0 ? r.minz : r.maxz);
      r.L = r.ax === 0 ? r.maxx - r.minx : r.maxz - r.minz;
      r.w0 = r.ax === 0 ? r.minz : r.minx; r.w1 = r.ax === 0 ? r.maxz : r.maxx;
      r.y0 = c.y0 ?? r.miny; r.y1 = c.y1 ?? r.maxy; r.ymin = r.miny;
      r.m = (r.y1 - r.y0) / Math.max(1e-6, r.L);                 // slope dy/du
      const nl = Math.hypot(r.m, 1); r.nu = -r.m / nl; r.ny = 1 / nl;  // slope normal in (u, y)
      r.bx0 = r.minx; r.bx1 = r.maxx; r.by0 = r.ymin; r.by1 = Math.max(r.y0, r.y1, r.maxy); r.bz0 = r.minz; r.bz1 = r.maxz;
      // cross-section polygon in (u, y), counter-clockwise. For stairs the walkable top follows the NOSING line (one riser
      // above the plain diagonal) so a big slime rides on the tread edges instead of sinking through them; it eases in
      // over the first 2.5 treads and ends with the flat last tread.
      {
        const nR = Math.max(1, Math.round(Math.abs(r.y1 - r.y0) / riser));
        const tread = r.L / nR, rise = (r.y1 - r.y0) / nR;
        const P = [[0, r.ymin], [r.L, r.ymin], [r.L, r.y1]];
        // (`plain: true` = a real slope — a sloping street, a humped bridge: the walkable top is the plain diagonal)
        if (opts.stairNosing !== false && !c.plain && nR >= 5 && r.y1 > r.y0) { P.push([r.L - tread, r.y1]); P.push([2.5 * tread, r.y0 + 3.5 * rise]); }
        if (r.y0 > r.ymin + 1e-4) P.push([0, r.y0]);
        r.poly = P;
        r.edges = P.map((a, i) => {
          const b = P[(i + 1) % P.length];
          const du = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(du, dy) || 1e-9;
          const nu = dy / len, ny = -du / len;
          return { au: a[0], ay: a[1], bu: b[0], by: b[1], nu, ny, c: nu * a[0] + ny * a[1], len };
        }).filter((e) => e.len > 1e-6);
      }
      // step boxes for small spheres (columns: step k spans u in [k, k+1]*L/n, solid from ymin to the step top)
      const n = Math.max(1, Math.round(Math.abs(r.y1 - r.y0) / riser));
      r.steps = [];
      for (let k = 0; k < n; k++) {
        const ua = (k / n) * r.L, ub = ((k + 1) / n) * r.L, top = r.y0 + (r.y1 - r.y0) * ((k + 1) / n);
        const a = r.lo + r.dir * ua, b = r.lo + r.dir * ub;
        const s0 = Math.min(a, b), s1 = Math.max(a, b);
        const st = r.ax === 0
          ? { minx: s0, maxx: s1, minz: r.minz, maxz: r.maxz, miny: r.ymin, maxy: top }
          : { minx: r.minx, maxx: r.maxx, minz: s0, maxz: s1, miny: r.ymin, maxy: top };
        r.steps.push(st);
      }
    } else if (c.kind === 'cyl') {
      r.t = 3;
      r.cx = c.center.x; r.cy = c.center.y; r.cz = c.center.z; r.R = c.radius; r.h = c.height;
      r.bx0 = r.cx - r.R; r.bx1 = r.cx + r.R; r.by0 = r.cy; r.by1 = r.cy + r.h; r.bz0 = r.cz - r.R; r.bz1 = r.cz + r.R;
    } else return null;
    for (const k of ['bx0', 'bx1', 'by0', 'by1', 'bz0', 'bz1']) if (!Number.isFinite(r[k])) return null;
    return r;
  }

  function build() {
    recs = []; grid = new Map();
    for (let i = 0; i < colliders.length; i++) {
      const r = colliders[i] && makeRec(colliders[i], i);
      if (!r) continue;
      const id = recs.length; recs.push(r);
      const ix0 = Math.floor(r.bx0 / CELL), ix1 = Math.floor(r.bx1 / CELL), iz0 = Math.floor(r.bz0 / CELL), iz1 = Math.floor(r.bz1 / CELL);
      for (let ix = ix0; ix <= ix1; ix++) for (let iz = iz0; iz <= iz1; iz++) {
        const key = (ix + GRID_OFF) * 8192 + (iz + GRID_OFF);
        let a = grid.get(key); if (!a) { a = []; grid.set(key, a); } a.push(id);
      }
    }
    stamp = new Uint32Array(Math.max(16, recs.length)); stampId = 1;
    builtFrom = colliders; builtLen = colliders.length;
  }
  // DYNAMIC colliders (moving playground equipment): a short list checked by brute force after the static grid. Their
  // objects are mutated by the owner every frame; refreshDynamic() re-reads them. Ids continue after the static ones.
  let dynList = [], dyn = [];
  function refreshDynamic() { dyn.length = 0; for (let i = 0; i < dynList.length; i++) { const r = dynList[i] && makeRec(dynList[i], -2 - i); if (r) dyn.push(r); } }
  const rec = (id) => (id < recs.length ? recs[id] : dyn[id - recs.length]);
  function ensure() { if (builtFrom !== colliders || builtLen !== colliders.length) build(); }

  // candidates whose AABB overlaps the query AABB -> cand[] (rec ids)
  function query(x0, y0, z0, x1, y1, z1) {
    ensure();
    cand.length = 0;
    if (++stampId > 0xfffffff0) { stamp.fill(0); stampId = 1; }
    const ix0 = Math.floor(x0 / CELL), ix1 = Math.floor(x1 / CELL), iz0 = Math.floor(z0 / CELL), iz1 = Math.floor(z1 / CELL);
    if ((ix1 - ix0 + 1) * (iz1 - iz0 + 1) > 4096) return cand;
    for (let ix = ix0; ix <= ix1; ix++) for (let iz = iz0; iz <= iz1; iz++) {
      const a = grid.get((ix + GRID_OFF) * 8192 + (iz + GRID_OFF));
      if (!a) continue;
      for (let j = 0; j < a.length; j++) {
        const id = a[j];
        if (stamp[id] === stampId) continue;
        stamp[id] = stampId;
        const r = recs[id];
        if (r.bx1 < x0 || r.bx0 > x1 || r.by1 < y0 || r.by0 > y1 || r.bz1 < z0 || r.bz0 > z1) continue;
        cand.push(id);
      }
    }
    for (let k = 0; k < dyn.length; k++) {
      const r = dyn[k];
      if (r.bx1 < x0 || r.bx0 > x1 || r.by1 < y0 || r.by0 > y1 || r.bz1 < z0 || r.bz0 > z1) continue;
      cand.push(recs.length + k);
    }
    return cand;
  }

  // --------------------------------------------------------------- signed distance (center -> surface) + outward normal
  const res = { sd: 0, nx: 0, ny: 1, nz: 0 };
  function boxSD(px, py, pz, minx, miny, minz, maxx, maxy, maxz) {
    const qx = clamp(px, minx, maxx), qy = clamp(py, miny, maxy), qz = clamp(pz, minz, maxz);
    const dx = px - qx, dy = py - qy, dz = pz - qz;
    const d2 = dx * dx + dy * dy + dz * dz;
    if (d2 > 1e-14) {
      const d = Math.sqrt(d2);
      res.sd = d; res.nx = dx / d; res.ny = dy / d; res.nz = dz / d;
      return res;
    }
    // inside: nearest face
    let pen = px - minx, nx = -1, ny = 0, nz = 0, v;
    if ((v = maxx - px) < pen) { pen = v; nx = 1; ny = 0; nz = 0; }
    if ((v = py - miny) < pen) { pen = v; nx = 0; ny = -1; nz = 0; }
    if ((v = maxy - py) < pen) { pen = v; nx = 0; ny = 1; nz = 0; }
    if ((v = pz - minz) < pen) { pen = v; nx = 0; ny = 0; nz = -1; }
    if ((v = maxz - pz) < pen) { pen = v; nx = 0; ny = 0; nz = 1; }
    res.sd = -pen; res.nx = nx; res.ny = ny; res.nz = nz;
    return res;
  }
  function obbSD(px, py, pz, r) {
    const dx = px - r.cx, dz = pz - r.cz;
    const lx = r.c * dx - r.s * dz, lz = r.s * dx + r.c * dz;
    boxSD(lx, py - r.cy, lz, -r.hx, -r.hy, -r.hz, r.hx, r.hy, r.hz);
    const nx = res.nx, nz = res.nz;
    res.nx = r.c * nx + r.s * nz; res.nz = -r.s * nx + r.c * nz;
    return res;
  }
  function cylSD(px, py, pz, r) {
    const dx = px - r.cx, dz = pz - r.cz;
    const rho = Math.hypot(dx, dz);
    const top = r.cy + r.h;
    if (rho > r.R || py > top || py < r.cy) {
      const k = rho > r.R ? r.R / rho : 1;
      const qx = r.cx + dx * k, qz = r.cz + dz * k, qy = clamp(py, r.cy, top);
      const ex = px - qx, ey = py - qy, ez = pz - qz;
      const d = Math.hypot(ex, ey, ez) || 1e-9;
      res.sd = d; res.nx = ex / d; res.ny = ey / d; res.nz = ez / d;
      return res;
    }
    const side = r.R - rho, up = top - py, down = py - r.cy;
    if (side <= up && side <= down) {
      const inv = rho > 1e-9 ? 1 / rho : 0;
      res.sd = -side; res.nx = rho > 1e-9 ? dx * inv : 1; res.ny = 0; res.nz = rho > 1e-9 ? dz * inv : 0;
    } else if (up <= down) { res.sd = -up; res.nx = 0; res.ny = 1; res.nz = 0; }
    else { res.sd = -down; res.nx = 0; res.ny = -1; res.nz = 0; }
    return res;
  }
  // closest point on segment (ax,ay)-(bx,by) in 2D
  let cpU = 0, cpY = 0;
  function seg2(pu, py, au, ay, bu, by) {
    const eu = bu - au, ey = by - ay, l2 = eu * eu + ey * ey;
    const t = l2 > 1e-12 ? clamp(((pu - au) * eu + (py - ay) * ey) / l2, 0, 1) : 0;
    cpU = au + eu * t; cpY = ay + ey * t;
    const du = pu - cpU, dy = py - cpY;
    return du * du + dy * dy;
  }
  function rampSD(px, py, pz, r) {
    const pa = r.ax === 0 ? px : pz;
    const u = r.dir > 0 ? pa - r.lo : r.lo - pa;
    const w = r.ax === 0 ? pz : px;
    const E = r.edges;
    let in2 = true;
    for (let i = 0; i < E.length; i++) { const e = E[i]; if (e.nu * u + e.ny * py - e.c > 0) { in2 = false; break; } }
    const inW = w >= r.w0 && w <= r.w1;
    let nu, ny, nw;
    if (in2 && inW) {
      let pen = Infinity; nu = 0; ny = 1; nw = 0;
      for (let i = 0; i < E.length; i++) {
        const e = E[i];
        const v = e.c - (e.nu * u + e.ny * py);
        if (v < pen) { pen = v; nu = e.nu; ny = e.ny; nw = 0; }
      }
      let v;
      if ((v = w - r.w0) < pen) { pen = v; nu = 0; ny = 0; nw = -1; }
      if ((v = r.w1 - w) < pen) { pen = v; nu = 0; ny = 0; nw = 1; }
      res.sd = -pen;
    } else {
      let qu = u, qy = py;
      if (!in2) {
        let best = Infinity, bu = u, by = py;
        for (let i = 0; i < E.length; i++) {
          const e = E[i];
          const d2 = seg2(u, py, e.au, e.ay, e.bu, e.by);
          if (d2 < best) { best = d2; bu = cpU; by = cpY; }
        }
        qu = bu; qy = by;
      }
      const qw = clamp(w, r.w0, r.w1);
      const du = u - qu, dy = py - qy, dw = w - qw;
      const d = Math.hypot(du, dy, dw) || 1e-9;
      res.sd = d; nu = du / d; ny = dy / d; nw = dw / d;
    }
    const na = nu * r.dir;
    if (r.ax === 0) { res.nx = na; res.nz = nw; } else { res.nz = na; res.nx = nw; }
    res.ny = ny;
    return res;
  }

  // --------------------------------------------------------------- sphere contacts
  // out: array of reusable contact objects {nx,ny,nz,sd,id,step}; returns count. Includes the safety floor (id -1).
  // modeRadius: the body radius that decides smooth ramp vs. steps (defaults to rad; pass the real radius when probing
  // with a smaller core sphere)
  function sphereContacts(px, py, pz, rad, out, margin = 0, modeRadius = rad) {
    const R = rad + margin;
    const ids = query(px - R, py - R, pz - R, px + R, py + R, pz + R);
    pOut = out; pN = 0;
    const smoothAll = modeRadius >= stairRadius - 1e-6;
    for (let i = 0; i < ids.length; i++) {
      const r = rec(ids[i]);
      const smooth = smoothAll || r.src.smooth;      // `smooth: true` ramps are real slopes (slides), not stairs
      if (r.t === 0) boxSD(px, py, pz, r.minx, r.miny, r.minz, r.maxx, r.maxy, r.maxz);
      else if (r.t === 1) obbSD(px, py, pz, r);
      else if (r.t === 3) cylSD(px, py, pz, r);
      else if (smooth) rampSD(px, py, pz, r);
      else {
        for (const s of r.steps) {
          if (px < s.minx - R || px > s.maxx + R || pz < s.minz - R || pz > s.maxz + R || py < s.miny - R || py > s.maxy + R) continue;
          boxSD(px, py, pz, s.minx, s.miny, s.minz, s.maxx, s.maxy, s.maxz);
          if (res.sd < R) push(res.sd, res.nx, res.ny, res.nz, ids[i]);
        }
        continue;
      }
      if (res.sd < R) push(res.sd, res.nx, res.ny, res.nz, ids[i]);
    }
    if (safetyFloorY !== null && py - safetyFloorY < R) push(py - safetyFloorY, 0, 1, 0, -1);
    return pN;
  }
  let pOut = null, pN = 0;
  function push(sd, nx, ny, nz, id) {
    let c = pOut[pN]; if (!c) c = pOut[pN] = { nx: 0, ny: 0, nz: 0, sd: 0, id: 0 };
    c.nx = nx; c.ny = ny; c.nz = nz; c.sd = sd; c.id = id; pN++;
  }

  let supId = -1;      // collider under the sphere in the last supportY() call (-1 = the implicit floor / none)
  // Highest resting height for a sphere center at (x, z) that is at or below y (+tol). Returns -Infinity if none.
  function supportY(px, py, pz, rad, tol = 0.002) {
    const ids = query(px - rad, -1e9, pz - rad, px + rad, py + rad, pz + rad);
    let best = safetyFloorY !== null && safetyFloorY + rad <= py + tol ? safetyFloorY + rad : -Infinity;
    const smoothAll = rad >= stairRadius - 1e-6;
    let cur = -1; supId = -1;
    const consider = (h) => { if (h <= py + tol && h > best) { best = h; supId = cur; } };
    const boxTop = (lx, lz, minx, minz, maxx, maxz, top) => {
      const ex = lx < minx ? minx - lx : lx > maxx ? lx - maxx : 0;
      const ez = lz < minz ? minz - lz : lz > maxz ? lz - maxz : 0;
      const e2 = ex * ex + ez * ez;
      if (e2 < rad * rad * 0.96) consider(top + Math.sqrt(rad * rad - e2));
    };
    for (let i = 0; i < ids.length; i++) {
      const r = rec(ids[i]);
      cur = ids[i];
      const smooth = smoothAll || r.src.smooth;
      if (r.t === 0) boxTop(px, pz, r.minx, r.minz, r.maxx, r.maxz, r.maxy);
      else if (r.t === 1) {
        const dx = px - r.cx, dz = pz - r.cz;
        boxTop(r.c * dx - r.s * dz, r.s * dx + r.c * dz, -r.hx, -r.hz, r.hx, r.hz, r.cy + r.hy);
      } else if (r.t === 3) {
        const e = Math.max(0, Math.hypot(px - r.cx, pz - r.cz) - r.R);
        if (e < rad * 0.98) consider(r.cy + r.h + Math.sqrt(rad * rad - e * e));
      } else if (smooth) {
        const pa = r.ax === 0 ? px : pz, w = r.ax === 0 ? pz : px;
        const u = r.dir > 0 ? pa - r.lo : r.lo - pa;
        const ew = w < r.w0 ? r.w0 - w : w > r.w1 ? w - r.w1 : 0;
        if (ew > rad * 0.9 || u < -rad || u > r.L + rad) continue;
        const re = Math.sqrt(Math.max(0, rad * rad - ew * ew));     // effective radius past the side
        for (const e of r.edges) {
          if (e.ny <= 0.05) continue;                                 // top chain only
          // resting on the edge's line: contact point u - re*nu must lie on the segment
          const uc = u - re * e.nu;
          const lo = Math.min(e.au, e.bu), hi = Math.max(e.au, e.bu);
          if (uc >= lo && uc <= hi) consider((e.c - e.nu * uc) / e.ny + re * e.ny);
          // resting on the segment's end vertices
          let du = u - e.au; if (Math.abs(du) < re) consider(e.ay + Math.sqrt(re * re - du * du));
          du = u - e.bu; if (Math.abs(du) < re) consider(e.by + Math.sqrt(re * re - du * du));
        }
      } else {
        for (const s of r.steps) boxTop(px, pz, s.minx, s.minz, s.maxx, s.maxz, s.maxy);
      }
    }
    return best;
  }

  // Is a sphere of radius rc at p clear of everything (beyond `slack`)?
  const tmpC = [];
  function isFree(px, py, pz, rc, slack = 0, modeRadius = rc) {
    const n = sphereContacts(px, py, pz, rc, tmpC, 0, modeRadius);
    for (let i = 0; i < n; i++) if (tmpC[i].sd < rc - slack) return false;
    return true;
  }

  // --------------------------------------------------------------- padded segment cast (camera)
  // Returns hit fraction t in [0,1] (1 = clear). Colliders the start point is already inside of are ignored.
  let slT0 = 0, slT1 = 1;
  function slabAxis(o, d, mn, mx) {
    if (Math.abs(d) < 1e-12) return o >= mn && o <= mx;
    let ta = (mn - o) / d, tb = (mx - o) / d;
    if (ta > tb) { const s = ta; ta = tb; tb = s; }
    if (ta > slT0) slT0 = ta; if (tb < slT1) slT1 = tb;
    return slT0 <= slT1;
  }
  function slab(ax, ay, az, dx, dy, dz, minx, miny, minz, maxx, maxy, maxz) {
    slT0 = 0; slT1 = 1;
    if (!slabAxis(ax, dx, minx, maxx) || !slabAxis(ay, dy, miny, maxy) || !slabAxis(az, dz, minz, maxz)) return 2;
    return slT0;
  }
  const inBox = (x, y, z, minx, miny, minz, maxx, maxy, maxz) => x > minx && x < maxx && y > miny && y < maxy && z > minz && z < maxz;
  function boxCast(ax, ay, az, dx, dy, dz, minx, miny, minz, maxx, maxy, maxz, pad) {
    if (inBox(ax, ay, az, minx, miny, minz, maxx, maxy, maxz)) return 2;
    if (inBox(ax, ay, az, minx - pad, miny - pad, minz - pad, maxx + pad, maxy + pad, maxz + pad)) pad = 0;
    return slab(ax, ay, az, dx, dy, dz, minx - pad, miny - pad, minz - pad, maxx + pad, maxy + pad, maxz + pad);
  }
  // convex clip (Cyrus–Beck) against planes n·x <= d
  function cbCast(ax, ay, az, dx, dy, dz, planes, pad) {
    let t0 = 0, t1 = 1, inside = true;
    for (const p of planes) if (p[0] * ax + p[1] * ay + p[2] * az > p[3]) { inside = false; break; }
    if (inside) return 2;
    let insidePad = true;
    for (const p of planes) if (p[0] * ax + p[1] * ay + p[2] * az > p[3] + pad) { insidePad = false; break; }
    if (insidePad) pad = 0;
    for (const p of planes) {
      const num = p[3] + pad - (p[0] * ax + p[1] * ay + p[2] * az);
      const den = p[0] * dx + p[1] * dy + p[2] * dz;
      if (Math.abs(den) < 1e-12) { if (num < 0) return 2; continue; }
      const t = num / den;
      if (den < 0) { if (t > t0) t0 = t; } else if (t < t1) t1 = t;
      if (t0 > t1) return 2;
    }
    return t0;
  }
  function rampPlanes(r) {
    if (r.planes) return r.planes;
    const P = [];
    const axv = (a, b) => (r.ax === 0 ? [a, 0, b] : [b, 0, a]);   // (axis comp, lateral comp) -> xyz
    // polygon edges: nu*u + ny*y <= c with u = dir*(a - lo)  ->  (nu*dir)*a + ny*y <= c + nu*dir*lo
    for (const e of r.edges) { const n = axv(e.nu * r.dir, 0); P.push([n[0], e.ny, n[2], e.c + e.nu * r.dir * r.lo]); }
    { const n = axv(0, -1); P.push([n[0], 0, n[2], -r.w0]); }
    { const n = axv(0, 1); P.push([n[0], 0, n[2], r.w1]); }
    r.planes = P;
    return P;
  }
  function segmentCast(ax, ay, az, bx, by, bz, pad = 0.05) {
    const dx = bx - ax, dy = by - ay, dz = bz - az;
    const ids = query(Math.min(ax, bx) - pad, Math.min(ay, by) - pad, Math.min(az, bz) - pad,
      Math.max(ax, bx) + pad, Math.max(ay, by) + pad, Math.max(az, bz) + pad);
    let best = 1;
    for (let i = 0; i < ids.length; i++) {
      const r = rec(ids[i]);
      if (r.noCam) continue;
      let t = 2;
      if (r.t === 0) t = boxCast(ax, ay, az, dx, dy, dz, r.minx, r.miny, r.minz, r.maxx, r.maxy, r.maxz, pad);
      else if (r.t === 1) {
        const ox = ax - r.cx, oz = az - r.cz;
        const lx = r.c * ox - r.s * oz, lz = r.s * ox + r.c * oz;
        const ldx = r.c * dx - r.s * dz, ldz = r.s * dx + r.c * dz;
        t = boxCast(lx, ay - r.cy, lz, ldx, dy, ldz, -r.hx, -r.hy, -r.hz, r.hx, r.hy, r.hz, pad);
      } else if (r.t === 3) {
        const ox = ax - r.cx, oz = az - r.cz;
        const inside = ox * ox + oz * oz < r.R * r.R && ay > r.cy && ay < r.cy + r.h;
        if (inside) continue;
        const R = r.R + pad;
        const A = dx * dx + dz * dz, B = 2 * (ox * dx + oz * dz), C = ox * ox + oz * oz - R * R;
        let r0 = -Infinity, r1 = Infinity;
        if (A < 1e-12) { if (C > 0) continue; } else {
          const disc = B * B - 4 * A * C; if (disc < 0) continue;
          const sq = Math.sqrt(disc); r0 = (-B - sq) / (2 * A); r1 = (-B + sq) / (2 * A);
        }
        let y0 = -Infinity, y1 = Infinity;
        const lo = r.cy - pad, hi = r.cy + r.h + pad;
        if (Math.abs(dy) < 1e-12) { if (ay < lo || ay > hi) continue; } else {
          y0 = (lo - ay) / dy; y1 = (hi - ay) / dy; if (y0 > y1) { const s = y0; y0 = y1; y1 = s; }
        }
        const e0 = Math.max(r0, y0, 0), e1 = Math.min(r1, y1, 1);
        if (e0 <= e1) t = e0;
      } else t = cbCast(ax, ay, az, dx, dy, dz, rampPlanes(r), pad);
      if (t < best) best = t;
    }
    return best;
  }

  build();
  return {
    get count() { return recs.length; },
    stairRadius, safetyFloorY,
    rebuild: build,
    setColliders(list) { colliders = list; build(); },
    sphereContacts, supportY, isFree, segmentCast,
    setDynamic(list) { dynList = list || []; refreshDynamic(); }, refreshDynamic,
    /** the collider object the last supportY() rested on (null = floor / nothing) */
    supportSrc() { const r = supId >= 0 ? rec(supId) : null; return r ? r.src : null; },
    srcOf(id) { const r = id >= 0 ? rec(id) : null; return r ? r.src : null; },
    // debug
    _recs: () => recs,
  };
}
