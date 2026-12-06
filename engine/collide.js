// Engine A · circle-vs-rect collision with wall sliding, plus a small grid path planner. Metres.
// rect = {x1,z1,x2,z2,id, inset?}: `inset` lets the circle come that much closer (low furniture), walls keep the full radius.
// Pure maths, no three.js: it also runs in the Node tests (dev/test-movement.mjs).
// opts.inside(x,z): true on the walkable floor; walk goals and planned paths stay on it (never outside the flat).
export function createCollider(rects = [], opts = {}) {
  const inside = opts.inside || (() => true);
  let R = [];
  const norm = (r) => ({
    id: r.id, inset: r.inset || 0,
    x1: Math.min(r.x1, r.x2), x2: Math.max(r.x1, r.x2),
    z1: Math.min(r.z1, r.z2), z2: Math.max(r.z1, r.z2),
  });
  const set = (rs) => { R = (rs || []).map(norm); grid = null; };
  let grid = null;   // cached planning grid {r, ...}, rebuilt when the rects or the radius change
  set(rects);

  function hit(x, z, r, ignore) {
    for (let i = 0; i < R.length; i++) {
      const b = R[i];
      if (ignore && b.id === ignore) continue;
      const rr = r - b.inset;
      const cx = x < b.x1 ? b.x1 : x > b.x2 ? b.x2 : x;
      const cz = z < b.z1 ? b.z1 : z > b.z2 ? b.z2 : z;
      const dx = x - cx, dz = z - cz;
      if (dx * dx + dz * dz < rr * rr) return b;
    }
    return null;
  }
  // push the circle out of every rect it overlaps (a few passes for corners)
  function resolve(x, z, r) {
    for (let it = 0; it < 6; it++) {
      let moved = false;
      for (let i = 0; i < R.length; i++) {
        const b = R[i], rr = r - b.inset;
        const cx = x < b.x1 ? b.x1 : x > b.x2 ? b.x2 : x;
        const cz = z < b.z1 ? b.z1 : z > b.z2 ? b.z2 : z;
        let dx = x - cx, dz = z - cz;
        const d2 = dx * dx + dz * dz;
        if (d2 >= rr * rr) continue;
        moved = true;
        if (d2 > 1e-10) {
          const d = Math.sqrt(d2), k = (rr - d) / d;
          x += dx * k; z += dz * k;
        } else {           // centre inside the rect: leave through the nearest side
          const l = x - b.x1, rt = b.x2 - x, t = z - b.z1, bt = b.z2 - z;
          const m = Math.min(l, rt, t, bt);
          if (m === l) x = b.x1 - rr; else if (m === rt) x = b.x2 + rr;
          else if (m === t) z = b.z1 - rr; else z = b.z2 + rr;
        }
      }
      if (!moved) break;
    }
    return { x, z };
  }
  /** distance from (x,z) to the nearest rect edge (0 inside one); `only` filters rects by id */
  function clearance(x, z, only) {
    let best = Infinity;
    for (const b of R) {
      if (only && !only(b)) continue;
      const cx = x < b.x1 ? b.x1 : x > b.x2 ? b.x2 : x;
      const cz = z < b.z1 ? b.z1 : z > b.z2 ? b.z2 : z;
      best = Math.min(best, Math.hypot(x - cx, z - cz));
    }
    return best;
  }
  /** the straight segment a->b is clear for a circle of radius r (sampled every 2 cm) */
  function segClear(x0, z0, x1, z1, r) {
    const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 0.02));
    for (let i = 0; i <= n; i++) if (hit(x0 + (x1 - x0) * i / n, z0 + (z1 - z0) * i / n, r)) return false;
    return true;
  }
  /** closest free spot to (x,z) within maxR (rings every 4 cm), or null */
  function nearestFree(x, z, r, maxR = 0.8) {
    if (inside(x, z) && !hit(x, z, r)) return { x, z };
    for (let rad = 0.04; rad <= maxR + 1e-9; rad += 0.04) {
      const n = Math.max(8, Math.ceil(2 * Math.PI * rad / 0.04));
      let best = null;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * 2 * Math.PI, px = x + Math.cos(a) * rad, pz = z + Math.sin(a) * rad;
        if (inside(px, pz) && !hit(px, pz, r)) { best = { x: px, z: pz }; break; }
      }
      if (best) return best;
    }
    return null;
  }
  // ---- grid A* (8-connected, 5 cm cells) over the rects' bounding box, then string-pulled to a few waypoints
  const CELL = 0.05;
  function buildGrid(r) {
    if (grid && grid.r === r) return grid;
    let x1 = Infinity, z1 = Infinity, x2 = -Infinity, z2 = -Infinity;
    for (const b of R) { x1 = Math.min(x1, b.x1); z1 = Math.min(z1, b.z1); x2 = Math.max(x2, b.x2); z2 = Math.max(z2, b.z2); }
    if (!isFinite(x1)) return (grid = null);
    const W = Math.ceil((x2 - x1) / CELL) + 1, H = Math.ceil((z2 - z1) / CELL) + 1, free = new Uint8Array(W * H);
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) free[j * W + i] = inside(x1 + i * CELL, z1 + j * CELL) && !hit(x1 + i * CELL, z1 + j * CELL, r) ? 1 : 0;
    return (grid = { r, x1, z1, W, H, free });
  }
  function path(x0, z0, x1, z1, r) {
    if (segClear(x0, z0, x1, z1, r)) return [{ x: x1, z: z1 }];
    const g = buildGrid(r); if (!g) return null;
    const { W, H, free } = g;
    const ci = (x, z) => [Math.round((x - g.x1) / CELL), Math.round((z - g.z1) / CELL)];
    const ok = (i, j) => i >= 0 && j >= 0 && i < W && j < H && free[j * W + i];
    // start / goal cells: the nearest free cell that the real point reaches in a straight line
    const snap = (x, z) => {
      const [i0, j0] = ci(x, z);
      for (let s = 0; s <= 6; s++) for (let dj = -s; dj <= s; dj++) for (let di = -s; di <= s; di++) {
        if (Math.max(Math.abs(di), Math.abs(dj)) !== s) continue;
        const i = i0 + di, j = j0 + dj;
        if (ok(i, j) && segClear(x, z, g.x1 + i * CELL, g.z1 + j * CELL, r * 0.98)) return j * W + i;
      }
      return -1;
    };
    const s = snap(x0, z0), t = snap(x1, z1);
    if (s < 0) return null;
    // goal on furniture / in a wall pocket (t < 0): the search ends at the reachable cell closest to it
    const gx = t >= 0 ? t % W : Math.round((x1 - g.x1) / CELL), gz = t >= 0 ? (t / W) | 0 : Math.round((z1 - g.z1) / CELL);
    const G = new Float32Array(W * H).fill(Infinity), from = new Int32Array(W * H).fill(-1), done = new Uint8Array(W * H);
    const heap = [];   // [f, idx]
    const push = (f, k) => { heap.push([f, k]); let c = heap.length - 1; while (c > 0) { const p = (c - 1) >> 1; if (heap[p][0] <= heap[c][0]) break; [heap[p], heap[c]] = [heap[c], heap[p]]; c = p; } };
    const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let c = 0; for (;;) { const l = 2 * c + 1, rr = l + 1; let m = c; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (rr < heap.length && heap[rr][0] < heap[m][0]) m = rr; if (m === c) break; [heap[m], heap[c]] = [heap[c], heap[m]]; c = m; } } return top; };
    const hfn = k => { const dx = Math.abs(k % W - gx), dz = Math.abs(((k / W) | 0) - gz); return Math.max(dx, dz) + 0.4142 * Math.min(dx, dz); };
    G[s] = 0; push(hfn(s), s);
    const N = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.4142], [1, -1, 1.4142], [-1, 1, 1.4142], [-1, -1, 1.4142]];
    let found = false, near = s, nearH = hfn(s);   // unreachable goal (a pocket behind the bed): go as close as possible
    while (heap.length) {
      const [, k] = pop();
      if (done[k]) continue; done[k] = 1;
      if (k === t) { found = true; break; }
      const hk = hfn(k); if (hk < nearH) { nearH = hk; near = k; }
      const i = k % W, j = (k / W) | 0;
      for (const [di, dj, c] of N) {
        const ni = i + di, nj = j + dj;
        if (!ok(ni, nj) || (di && dj && (!ok(i + di, j) || !ok(i, j + dj)))) continue;   // no corner cutting
        const nk = nj * W + ni, ng = G[k] + c;
        if (ng < G[nk]) { G[nk] = ng; from[nk] = k; push(ng + hfn(nk), nk); }
      }
    }
    const end = found ? t : near;
    if (!found) { const ex = g.x1 + (near % W) * CELL, ez = g.z1 + ((near / W) | 0) * CELL; x1 = ex; z1 = ez; }
    const cells = []; for (let k = end; k >= 0; k = from[k]) cells.push({ x: g.x1 + (k % W) * CELL, z: g.z1 + ((k / W) | 0) * CELL });
    cells.reverse();
    const pts = [{ x: x0, z: z0 }, ...cells, { x: x1, z: z1 }];
    // string pulling: from each kept point jump to the furthest point still in straight clear sight
    const out = []; let a = 0;
    while (a < pts.length - 1) {
      let b = pts.length - 1;
      while (b > a + 1 && !segClear(pts[a].x, pts[a].z, pts[b].x, pts[b].z, r * 0.98)) b--;
      out.push(pts[b]); a = b;
    }
    return out;
  }
  return {
    set,
    get rects() { return R; },
    blocked(x, z, r = 0.22, ignoreId) { return !!hit(x, z, r, ignoreId); },
    /** which rect id blocks, or null */
    blocker(x, z, r = 0.22) { const b = hit(x, z, r); return b ? b.id : null; },
    resolve,
    /** a free spot for a circle stuck in something: pushed straight out if that lands on the floor, else the nearest clear spot */
    unstick(x, z, r) {
      const p = resolve(x, z, r);
      if (inside(p.x, p.z) && !hit(p.x, p.z, r)) return p;
      return nearestFree(x, z, r, 2.5) || p;
    },
    inside,
    clearance,
    segClear,
    nearestFree,
    /** waypoints [{x,z}...] (ending at the goal) for a circle of radius r from (x0,z0) to (x1,z1), or null */
    path,
    slide(x0, z0, x1, z1, r = 0.22) {
      const dx = x1 - x0, dz = z1 - z0, dist = Math.hypot(dx, dz);
      const n = Math.max(1, Math.ceil(dist / (r * 0.25)));   // sub-steps well under the thinnest wall (15 cm): no tunnelling
      let x = x0, z = z0;
      for (let i = 1; i <= n; i++) {
        const p = resolve(x0 + (dx * i) / n, z0 + (dz * i) / n, r);
        // keep the resolved position as the new base so sliding accumulates
        x = p.x; z = p.z;
        x0 = x - (dx * i) / n; z0 = z - (dz * i) / n;
      }
      return { x, z };
    },
  };
}
