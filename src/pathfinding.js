// A* sur la grille du terrain, avec lissage par ligne de vue.
import { G } from './state.js';

class Heap {
  constructor() { this.a = []; this.f = []; }
  push(n, f) {
    const a = this.a, F = this.f; let i = a.length; a.push(n); F.push(f);
    while (i > 0) { const p = (i - 1) >> 1; if (F[p] <= f) break; a[i] = a[p]; F[i] = F[p]; i = p; }
    a[i] = n; F[i] = f;
  }
  pop() {
    const a = this.a, F = this.f, top = a[0], ln = a.pop(), lf = F.pop();
    if (a.length) {
      let i = 0; const n = a.length;
      for (;;) {
        let c = 2 * i + 1; if (c >= n) break;
        if (c + 1 < n && F[c + 1] < F[c]) c++;
        if (F[c] >= lf) break;
        a[i] = a[c]; F[i] = F[c]; i = c;
      }
      a[i] = ln; F[i] = lf;
    }
    return top;
  }
  get size() { return this.a.length; }
}

let gScore, from, closed, stamp, stampVal = 0;

export function nearestWalkable(i, j, ok = G.terrain.walkable) {
  if (ok(i, j)) return [i, j];
  for (let r = 1; r < 40; r++) {
    for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
      if (Math.abs(di) !== r && Math.abs(dj) !== r) continue;
      if (ok(i + di, j + dj)) return [i + di, j + dj];
    }
  }
  return [i, j];
}

// File d'attente : les calculs de chemin sont étalés sur plusieurs images (budget en ms).
const queue = new Map();
export function requestPath(u, x, z) { queue.set(u, [x, z]); u.pathPending = true; }
export function processPaths(ms) {
  const t0 = performance.now();
  for (const [u, [x, z]] of queue) {
    queue.delete(u);
    u.pathPending = false;
    if (!u.dead) { u.path = findPath(u.x, u.z, x, z, u.naval); u.stuckT = 0; }
    if (performance.now() - t0 > ms) break;
  }
}

export function findPath(sx, sz, tx, tz, naval = false) {
  const T = G.terrain, { res } = T.grid, n = res * res;
  const ok = naval ? T.navigable : T.walkable;
  if (!gScore || gScore.length !== n) { gScore = new Float32Array(n); from = new Int32Array(n); closed = new Uint8Array(n); stamp = new Uint32Array(n); }
  stampVal++;
  let [si, sj] = T.cellOf(sx, sz);
  [si, sj] = nearestWalkable(si, sj, ok);
  let [ti, tj] = T.cellOf(tx, tz);
  const targetOk = ok(ti, tj);
  [ti, tj] = nearestWalkable(ti, tj, ok);
  const start = sj * res + si, goal = tj * res + ti;
  const h = (i, j) => { const dx = Math.abs(i - ti), dz = Math.abs(j - tj); return ((dx + dz) + (1.414 - 2) * Math.min(dx, dz)) * 1.15; };
  const open = new Heap();
  stamp[start] = stampVal; gScore[start] = 0; from[start] = -1; closed[start] = 0;
  open.push(start, h(si, sj));
  let best = start, bestH = h(si, sj), iter = 0;
  while (open.size && iter++ < 300000) {
    const cur = open.pop();
    if (cur === goal) { best = cur; break; }
    if (closed[cur] && stamp[cur] === stampVal) continue;
    closed[cur] = 1;
    const ci = cur % res, cj = (cur / res) | 0;
    const hc = h(ci, cj); if (hc < bestH) { bestH = hc; best = cur; }
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      if (!di && !dj) continue;
      const ni = ci + di, nj = cj + dj;
      if (!ok(ni, nj)) continue;
      if (di && dj && (!ok(ci + di, cj) || !ok(ci, cj + dj))) continue;
      const nk = nj * res + ni;
      const g = gScore[cur] + (di && dj ? 1.414 : 1);
      if (stamp[nk] !== stampVal) { stamp[nk] = stampVal; closed[nk] = 0; gScore[nk] = Infinity; }
      if (closed[nk] || g >= gScore[nk]) continue;
      gScore[nk] = g; from[nk] = cur;
      open.push(nk, g + h(ni, nj));
    }
  }
  const cells = [];
  for (let c = best; c !== -1; c = from[c]) { cells.push(c); if (c === start) break; }
  cells.reverse();
  const pts = cells.map(c => T.cellCenter(c % res, (c / res) | 0));
  if (best === goal && targetOk) pts.push([tx, tz]);
  return smooth(pts, sx, sz, ok);
}

function lineClear(ax, az, bx, bz, ok) {
  const T = G.terrain, d = Math.hypot(bx - ax, bz - az), steps = Math.ceil(d / (T.step * 0.5));
  for (let s = 1; s < steps; s++) {
    const t = s / steps, [i, j] = T.cellOf(ax + (bx - ax) * t, az + (bz - az) * t);
    if (!ok(i, j)) return false;
  }
  return true;
}

function smooth(pts, sx, sz, ok) {
  if (pts.length < 2) return pts;
  const out = [];
  let cx = sx, cz = sz, k = 0;
  while (k < pts.length) {
    let far = k;
    for (let m = pts.length - 1; m > k; m--) if (lineClear(cx, cz, pts[m][0], pts[m][1], ok)) { far = m; break; }
    out.push(pts[far]); cx = pts[far][0]; cz = pts[far][1]; k = far + 1;
  }
  return out;
}
