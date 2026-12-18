// 뿅! 한글빌라 — 방 안에서 가구를 돌아가는 길 찾기.  [player]
// "누른 곳으로 굴러가기"가 탁자에 막혀 멈추지 않게 한다. 방 하나를 작은 칸으로 나누고(포무가 설 수 있는 칸만 길),
// A* 로 길을 찾은 뒤, 곧게 갈 수 있는 구간은 곧게 펴서 꺾이는 점만 남긴다.
// three.js 에 기대지 않는다.
//
//   createPathGrid({ world, room: { x0, x1, z0, z1 }, floorY, radius, step }) ->
//     { find(from: { x, z }, to: { x, z }, avoid?: [{ x, z, r }]) -> [{ x, z }, …] (from 다음 점부터 to 까지) | null,  isFree(x, z),  nearestFree(x, z) }
//   avoid = 이번 길에서만 막힌 것으로 치는 원들 (다른 글자를 건드리지 않고 돌아가게). 출발점이 그 안이면 그 원은 무시한다.

export function createPathGrid({ world, room, floorY = 0, radius = 0.26, step = 0.2 } = {}) {
  const nx = Math.max(1, Math.round((room.x1 - room.x0) / step)), nz = Math.max(1, Math.round((room.z1 - room.z0) / step));
  const sx = (room.x1 - room.x0) / nx, sz = (room.z1 - room.z0) / nz;
  const free = new Uint8Array(nx * nz);
  const cx = (i) => room.x0 + (i + 0.5) * sx, cz = (j) => room.z0 + (j + 0.5) * sz;
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      const x = cx(i), z = cz(j);
      const y = world.supportY(x, floorY + radius + 0.02, z, radius);
      free[j * nx + i] = Number.isFinite(y) && Math.abs(y - (floorY + radius)) < 0.03 && world.isFree(x, y + 0.002, z, radius * 0.97, 0, radius) ? 1 : 0;
    }
  }
  const ci = (x) => Math.min(nx - 1, Math.max(0, Math.floor((x - room.x0) / sx)));
  const cj = (z) => Math.min(nz - 1, Math.max(0, Math.floor((z - room.z0) / sz)));
  let block = null;         // 이번 find 에서만 막힌 칸 (avoid)
  const ok = (i, j) => i >= 0 && j >= 0 && i < nx && j < nz && free[j * nx + i] === 1 && !(block && block[j * nx + i]);
  const isFree = (x, z) => x >= room.x0 && x <= room.x1 && z >= room.z0 && z <= room.z1 && ok(ci(x), cj(z));

  /** (x, z) 에서 가장 가까운 빈 칸의 가운데. 1.5 m 안에 없으면 null. */
  function nearestFree(x, z) {
    const i0 = ci(x), j0 = cj(z);
    if (ok(i0, j0)) return { i: i0, j: j0 };
    let best = null, bd = Infinity;
    const R = Math.ceil(1.5 / Math.min(sx, sz));
    for (let dj = -R; dj <= R; dj++) for (let di = -R; di <= R; di++) {
      const i = i0 + di, j = j0 + dj;
      if (!ok(i, j)) continue;
      const d = Math.hypot(cx(i) - x, cz(j) - z);
      if (d < bd) { bd = d; best = { i, j }; }
    }
    return bd <= 1.5 ? best : null;
  }

  /** 두 점 사이를 곧게 갈 수 있나 (칸 크기의 절반 간격으로 짚어 본다) */
  function clear(ax, az, bx, bz) {
    const d = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(d / (Math.min(sx, sz) * 0.5)));
    for (let k = 0; k <= n; k++) { const t = k / n; if (!isFree(ax + (bx - ax) * t, az + (bz - az) * t)) return false; }
    return true;
  }

  const g = new Float32Array(nx * nz), from = new Int32Array(nx * nz), state = new Uint8Array(nx * nz);     // state: 0 새것, 1 열림, 2 닫힘
  const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

  const blockBuf = new Uint8Array(nx * nz);
  function find(a, b, avoid = null) {
    block = null;
    if (avoid && avoid.length) {
      blockBuf.fill(0);
      for (const c of avoid) {
        if (Math.hypot(a.x - c.x, a.z - c.z) < c.r) continue;           // 이미 그 안에 있으면 막지 않는다
        for (let j = Math.max(0, cj(c.z - c.r)); j <= Math.min(nz - 1, cj(c.z + c.r)); j++) {
          for (let i = Math.max(0, ci(c.x - c.r)); i <= Math.min(nx - 1, ci(c.x + c.r)); i++) if (Math.hypot(cx(i) - c.x, cz(j) - c.z) < c.r) blockBuf[j * nx + i] = 1;
        }
      }
      block = blockBuf;
    }
    try { return search(a, b); } finally { block = null; }
  }
  function search(a, b) {
    const s = nearestFree(a.x, a.z), e = nearestFree(b.x, b.z);
    if (!s || !e) return null;
    const goalFree = isFree(b.x, b.z);
    const end = goalFree ? { x: b.x, z: b.z } : { x: cx(e.i), z: cz(e.j) };       // 가구 위를 눌렀으면 가장 가까운 빈 자리까지
    if (clear(a.x, a.z, end.x, end.z)) return [end];
    g.fill(Infinity); state.fill(0);
    const si = s.j * nx + s.i, ei = e.j * nx + e.i;
    const open = [si];
    g[si] = 0; from[si] = -1; state[si] = 1;
    const hcost = (idx) => Math.hypot((idx % nx) - e.i, Math.floor(idx / nx) - e.j);
    while (open.length) {
      let bi = 0, bf = Infinity;
      for (let k = 0; k < open.length; k++) { const f = g[open[k]] + hcost(open[k]); if (f < bf) { bf = f; bi = k; } }
      const cur = open[bi];
      open[bi] = open[open.length - 1]; open.pop();
      if (cur === ei) break;
      state[cur] = 2;
      const i = cur % nx, j = Math.floor(cur / nx);
      for (const [di, dj] of DIRS) {
        const ni = i + di, nj = j + dj;
        if (!ok(ni, nj)) continue;
        if (di && dj && (!ok(i + di, j) || !ok(i, j + dj))) continue;      // 모서리를 비스듬히 스쳐 지나가지 않는다
        const n = nj * nx + ni;
        if (state[n] === 2) continue;
        const cost = g[cur] + (di && dj ? 1.4142 : 1);
        if (cost < g[n]) { g[n] = cost; from[n] = cur; if (state[n] !== 1) { state[n] = 1; open.push(n); } }
      }
    }
    if (!Number.isFinite(g[ei])) return null;
    const cells = [];
    for (let c = ei; c !== -1; c = from[c]) cells.push({ x: cx(c % nx), z: cz(Math.floor(c / nx)) });
    cells.reverse();
    cells[0] = { x: a.x, z: a.z };
    cells.push(end);
    // 곧게 펴기: 지금 점에서 곧게 갈 수 있는 가장 먼 점으로 건너뛴다
    const out = [];
    let k = 0;
    while (k < cells.length - 1) {
      let m = cells.length - 1;
      while (m > k + 1 && !clear(cells[k].x, cells[k].z, cells[m].x, cells[m].z)) m--;
      out.push(cells[m]);
      k = m;
    }
    return out;
  }

  return { find, isFree, nearestFree: (x, z) => { const c = nearestFree(x, z); return c ? { x: cx(c.i), z: cz(c.j) } : null; }, nx, nz, free };
}
