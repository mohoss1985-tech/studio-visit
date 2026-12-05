// Hinged doors that stop where something stands in their swing (wardrobes, kitchen, room doors).
// No three.js import: plain maths on matrixWorld elements, so it also runs in Node tests.
//
// A door = a pivot Object3D on the hinge axis; rotation.y = sign * angle opens it toward the
// piece's front (+z). Closed, the leaf is the box [x0,x1] x [y0,y1] x [z0,z1] in pivot space.
// Optional knobs: [{x, y, z}] pivot-space points that stick out of the leaf (a lever handle that would
// hit a wall); each one is only stopped by obstacles taller than its own height.

const D2R = Math.PI / 180;
export const STEP = 0.01;       // the leaf is sampled every 1 cm along its width
export const MARGIN = 2;        // a blocked door stops this many degrees before contact
const EPS = 0.002;              // touching (a flush wall, the neighbour's side panel) is not a collision
const easeOut = u => 1 - Math.pow(1 - u, 3);

export function reducedMotion() {
  try { return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; }
}

/**
 * Animated hinge for one door. open() swings to the current limit, close() back to 0.
 * About 0.7 s ease-out (a short swing is quicker), so a blocked door slows into its stop with no overshoot.
 * Reduced motion: it moves at once. door: {piv, sign, x0, x1, y0, y1, z0, z1, own?}.
 */
export function swingOpener(door, { maxDeg = 100, dur = 0.7, apply } = {}) {
  const set = apply || (d => { door.piv.rotation.y = door.sign * d * D2R; });
  let deg = 0, from = 0, to = 0, t0 = 0, T = 0, raf = 0, open = false, limit = maxDeg;
  const stop = () => { if (raf) { cancelAnimationFrame(raf); raf = 0; } };
  const step = now => {
    const u = Math.min(1, (now - t0) / (T * 1000));
    deg = from + (to - from) * easeOut(u); set(deg);
    raf = u < 1 ? requestAnimationFrame(step) : 0;
  };
  const go = () => {
    stop(); from = deg; to = open ? limit : 0;
    const span = Math.abs(to - from);
    if (span < 0.01 || typeof requestAnimationFrame !== 'function' || reducedMotion()) { deg = to; set(deg); return; }
    T = dur * Math.min(1, Math.max(0.45, Math.sqrt(span / maxDeg)));
    t0 = performance.now(); raf = requestAnimationFrame(step);
  };
  const o = {
    door, maxDeg, hitDeg: null, blockedBy: null,
    open() { open = true; go(); }, close() { open = false; go(); }, toggle() { open = !open; go(); },
    snap(v) { stop(); open = !!v; deg = open ? limit : 0; set(deg); },
    get isOpen() { return open; },
    get deg() { return deg; },
    get t() { return maxDeg ? deg / maxDeg : 0; },
    /** the angle it opens to now (design angle, or less when something is in the way) */
    get limitDeg() { return limit; },
    /** new stop angle; an open door swings to it */
    setLimit(d) { d = Math.max(0, Math.min(maxDeg, d)); if (Math.abs(d - limit) < 0.01) return; limit = d; if (open) go(); },
  };
  set(0);
  return o;
}

/**
 * World pose of a door from its parent's matrixWorld (column-major, 16 numbers) and the pivot position.
 * Returns {hinge:[x,z], r, y0, y1, at(deg) -> [[x,z]...] leaf samples, edge(deg) -> [x,z] free edge, front face}.
 */
export function poseFrom(e, px, py, pz, d) {
  const xs = []; for (let x = d.x0; x < d.x1 - 1e-6; x += STEP) xs.push(x); xs.push(d.x1);
  const zs = d.z1 - d.z0 > 0.012 ? [d.z0, (d.z0 + d.z1) / 2, d.z1] : [d.z0, d.z1];
  const ly = py + (d.y0 + d.y1) / 2;
  const W = (lx, lz) => [e[0] * lx + e[4] * ly + e[8] * lz + e[12], e[2] * lx + e[6] * ly + e[10] * lz + e[14]];
  const rot = (deg, x, z) => { const th = d.sign * deg * D2R, c = Math.cos(th), s = Math.sin(th); return W(px + x * c + z * s, pz - x * s + z * c); };
  const at = deg => { const out = []; for (const x of xs) for (const z of zs) out.push(rot(deg, x, z)); return out; };
  const free = Math.abs(d.x1) > Math.abs(d.x0) ? d.x1 : d.x0;
  const wy = y => e[13] + e[5] * (py + y), ya = wy(d.y0), yb = wy(d.y1);
  const knobs = d.knobs || [];
  return {
    hinge: W(px, pz), at, edge: deg => rot(deg, free, d.z1),
    knobsAt: deg => knobs.map(k => { const p = rot(deg, k.x, k.z); p.y = wy(k.y); return p; }),
    r: Math.hypot(Math.max(Math.abs(d.x0), Math.abs(d.x1), ...knobs.map(k => Math.abs(k.x))), Math.max(Math.abs(d.z0), Math.abs(d.z1), ...knobs.map(k => Math.abs(k.z)))),
    y0: Math.min(ya, yb), y1: Math.max(ya, yb),
  };
}
export function doorPose(door) {
  const P = door.piv.parent;
  if (P.updateWorldMatrix) P.updateWorldMatrix(true, false);
  const p = door.piv.position;
  return poseFrom(P.matrixWorld.elements, p.x, p.y, p.z, door);
}

const norm = b => ({ ...b, x1: Math.min(b.x1, b.x2), x2: Math.max(b.x1, b.x2), z1: Math.min(b.z1, b.z2), z2: Math.max(b.z1, b.z2) });
const inside = (p, b) => p[0] > b.x1 + EPS && p[0] < b.x2 - EPS && p[1] > b.z1 + EPS && p[1] < b.z2 - EPS;
function firstHit(pts, obs) { for (const b of obs) for (const p of pts) if ((p.y == null || b.h == null || b.h > p.y) && inside(p, b)) return b; return null; }

/**
 * Widest safe opening of one door among obstacle rects {x1,z1,x2,z2,id,h?} (h = top height, default full height).
 * Skips ids in `ignore`, rects lower than the leaf's bottom edge, and rects the closed leaf already touches
 * (its own frame, the wall it is set in). Sweeps 1° steps, then bisects to the first contact.
 * Returns {maxDeg, hitDeg, blockedBy}: maxDeg = hitDeg - 2° (never below 0), or the design angle when free.
 */
export function maxSwing(pose, designDeg, obstacles, ignore = []) {
  const [hx, hz] = pose.hinge, reach = pose.r + 0.05;
  const sample = deg => (pose.knobsAt ? pose.at(deg).concat(pose.knobsAt(deg)) : pose.at(deg)), closed = sample(0);
  const obs = obstacles.map(norm).filter(b => !ignore.includes(b.id)
    && (b.h == null || b.h > pose.y0 + 0.01)
    && Math.hypot(Math.max(b.x1 - hx, 0, hx - b.x2), Math.max(b.z1 - hz, 0, hz - b.z2)) < reach
    && !firstHit(closed, [b]));
  const free = { maxDeg: designDeg, hitDeg: null, blockedBy: null };
  if (!obs.length) return free;
  let lo = 0, hi = null, by = null;
  for (let a = 1; ; a = Math.min(a + 1, designDeg)) {
    const b = firstHit(sample(a), obs);
    if (b) { hi = a; by = b; break; }
    lo = a; if (a >= designDeg) break;
  }
  if (hi == null) return free;
  for (let i = 0; i < 12; i++) {
    const m = (lo + hi) / 2, b = firstHit(sample(m), obs);
    if (b) { hi = m; by = b; } else lo = m;
  }
  return { maxDeg: Math.max(0, Math.min(designDeg, hi - MARGIN)), hitDeg: hi, blockedBy: by.id };
}

/**
 * Recompute the stop of every hinged door. pieces: [{id, asset}] where asset.openers hold swing openers
 * (op.door); a hidden piece (asset.group.visible false) keeps its last result. The piece's own id and
 * op.door.own are never obstacles. Writes asset.doorLimits = [{door, maxDeg, hitDeg, designDeg, blockedBy,
 * hinge:[x,z], closedEdge:[x,z], openEdge:[x,z]}] (world metres), for plan views to draw swing arcs.
 */
export function updateDoorLimits(pieces, obstacles) {
  for (const { id, asset } of pieces) {
    if (!asset || (asset.group && !asset.group.visible)) continue;
    const out = [];
    for (const [name, op] of Object.entries(asset.openers || {})) {
      if (!op || !op.door || !op.setLimit) continue;
      const pose = doorPose(op.door);
      const r = maxSwing(pose, op.maxDeg, obstacles, [id, op.door.own].filter(Boolean));
      op.hitDeg = r.hitDeg; op.blockedBy = r.blockedBy; op.setLimit(r.maxDeg);
      out.push({ door: name, ...r, designDeg: op.maxDeg, hinge: pose.hinge, closedEdge: pose.edge(0), openEdge: pose.edge(r.maxDeg) });
    }
    asset.doorLimits = out;
  }
}

/**
 * Dock line for a door that was just opened but stops below 80°, else ''.
 * piece: 'Wardrobe C2' / 'Front door'; blocker: 'Bed', 'Wall', 'Wardrobe C1'...
 */
export function blockedLine(op, piece, blocker, lang = 'en') {
  if (!op || !op.door || !op.blockedBy || op.limitDeg >= 80) return '';
  const d = Math.round(op.limitDeg);
  if (lang === 'ar') return d < 1 ? `${piece}: الباب لا يُفتح. ${blocker} يعترضه.` : `${piece}: الباب يُفتح ${d}° فقط. ${blocker} يعترضه.`;
  const who = /^[A-Z][a-z]+ [A-Z0-9]+$/.test(blocker) ? blocker : 'The ' + blocker.charAt(0).toLowerCase() + blocker.slice(1);
  const head = /door$/i.test(piece) ? piece : piece + ': the door';
  return (d < 1 ? `${head} cannot open.` : `${head} opens only ${d}°.`) + ` ${who} is in the way.`;
}
