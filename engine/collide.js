// Engine A · circle-vs-rect collision with wall sliding. Metres. rect = {x1,z1,x2,z2,id}
export function createCollider(rects = []) {
  let R = [];
  const norm = (r) => ({
    id: r.id,
    x1: Math.min(r.x1, r.x2), x2: Math.max(r.x1, r.x2),
    z1: Math.min(r.z1, r.z2), z2: Math.max(r.z1, r.z2),
  });
  const set = (rs) => { R = (rs || []).map(norm); };
  set(rects);

  function hit(x, z, r, ignore) {
    for (let i = 0; i < R.length; i++) {
      const b = R[i];
      if (ignore && b.id === ignore) continue;
      const cx = x < b.x1 ? b.x1 : x > b.x2 ? b.x2 : x;
      const cz = z < b.z1 ? b.z1 : z > b.z2 ? b.z2 : z;
      const dx = x - cx, dz = z - cz;
      if (dx * dx + dz * dz < r * r) return b;
    }
    return null;
  }
  // push the circle out of every rect it overlaps (a few passes for corners)
  function resolve(x, z, r) {
    for (let it = 0; it < 4; it++) {
      let moved = false;
      for (let i = 0; i < R.length; i++) {
        const b = R[i];
        const cx = x < b.x1 ? b.x1 : x > b.x2 ? b.x2 : x;
        const cz = z < b.z1 ? b.z1 : z > b.z2 ? b.z2 : z;
        let dx = x - cx, dz = z - cz;
        const d2 = dx * dx + dz * dz;
        if (d2 >= r * r) continue;
        moved = true;
        if (d2 > 1e-10) {
          const d = Math.sqrt(d2), k = (r - d) / d;
          x += dx * k; z += dz * k;
        } else {           // centre inside the rect: leave through the nearest side
          const l = x - b.x1, rt = b.x2 - x, t = z - b.z1, bt = b.z2 - z;
          const m = Math.min(l, rt, t, bt);
          if (m === l) x = b.x1 - r; else if (m === rt) x = b.x2 + r;
          else if (m === t) z = b.z1 - r; else z = b.z2 + r;
        }
      }
      if (!moved) break;
    }
    return { x, z };
  }
  return {
    set,
    get rects() { return R; },
    blocked(x, z, r = 0.22, ignoreId) { return !!hit(x, z, r, ignoreId); },
    /** which rect id blocks, or null */
    blocker(x, z, r = 0.22) { const b = hit(x, z, r); return b ? b.id : null; },
    slide(x0, z0, x1, z1, r = 0.22) {
      const dx = x1 - x0, dz = z1 - z0, dist = Math.hypot(dx, dz);
      const n = Math.max(1, Math.ceil(dist / (r * 0.5)));   // sub-steps, no tunnelling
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
