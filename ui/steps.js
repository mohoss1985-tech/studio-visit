// Tour steps (pure, shared by main.js and the node tests).
// Mo's rule: one forward tap moves about one step, 60-80 cm, never more. The named stops stay as "chapters" (title +
// caption); between two chapters captionless in-between steps are added every <= 80 cm along the planned walk path
// (through doorways, 28 cm from walls), each looking the way you walk.
export const STEP_MAX = 0.8;   // m, never more per forward tap
export const STEP_MIN = 0.6;   // m, the aim when a leg is long enough to split

const yawAlong = (dx, dz) => Math.atan2(-dx, -dz);   // tour.json yaw: 0 looks -z, forward = (-sin, -cos)

/** polyline [a, ...] -> point and heading at arc length t */
function at(pl, t) {
  let acc = 0;
  for (let i = 1; i < pl.length; i++) {
    const a = pl[i - 1], b = pl[i], L = Math.hypot(b.x - a.x, b.z - a.z);
    if (acc + L >= t || i === pl.length - 1) {
      const u = L ? Math.min(1, (t - acc) / L) : 0;
      return { x: a.x + (b.x - a.x) * u, z: a.z + (b.z - a.z) * u };
    }
    acc += L;
  }
  return { ...pl[pl.length - 1] };
}
const arcLen = pl => pl.slice(1).reduce((s, p, i) => s + Math.hypot(p.x - pl[i].x, p.z - pl[i].z), 0);

/**
 * stops: tour.json stops (tour yaw convention). start: where the visit begins ({x, z}) or null.
 * route(a, b): planned points from a to b, without a (collider.path), or null for a straight line.
 * Returns steps: every chapter stop gets {chapter: k}; in-between steps {id, x, z, yaw, pitch, dwell, sub: true, chapter: k}.
 */
export function expandSteps(stops, start, route, { max = STEP_MAX } = {}) {
  const out = [];
  let prev = start;
  stops.forEach((s, k) => {
    if (prev) {
      const pts = (route && route(prev, s)) || [{ x: s.x, z: s.z }];
      const pl = [{ x: prev.x, z: prev.z }, ...pts.map(p => ({ x: p.x, z: p.z }))];
      const last = pl[pl.length - 1];
      if (Math.hypot(last.x - s.x, last.z - s.z) > 0.01) pl.push({ x: s.x, z: s.z });
      const L = arcLen(pl), n = Math.ceil(L / max - 1e-9);
      for (let j = 1; j < n; j++) {
        const p = at(pl, (L * j) / n), q = at(pl, Math.min(L, (L * j) / n + 0.5));   // look half a metre ahead along the path
        out.push({ id: `${s.id}~${j}`, x: +p.x.toFixed(3), z: +p.z.toFixed(3), yaw: yawAlong(q.x - p.x, q.z - p.z), pitch: -0.05, dwell: 0.9, sub: true, chapter: k });
      }
    }
    out.push({ ...s, chapter: k });
    prev = s;
  });
  return out;
}

/** straight-line lengths of each forward step (chapter-to-chapter moves under 5 cm are turns in place, left out) */
export function stepLengths(steps, start) {
  const pts = start ? [start, ...steps] : steps, out = [];
  for (let i = 1; i < pts.length; i++) { const d = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z); if (d >= 0.05) out.push(d); }
  return out;
}
