// Placement rules for Furnish: pure functions, no DOM and no three.js, so Node can test them (dev/test-placement.mjs).
// Units: metres and degrees. A "rect" is {x1,z1,x2,z2}. rot maps local (x,z) to (x cos + z sin, -x sin + z cos);
// local +z is the front of a piece, local -z its back.
import { poseFrom, maxSwing } from '../engine/doors.js';

export const GRID = 0.05;        // drag grid
export const EDGE_SNAP = 0.08;   // pull to a neighbouring edge
export const BACK_SNAP = 0.15;   // a wardrobe or TV pulls its back flush to a wall from this far
export const TOL = 0.01;         // 1 cm: a skirting-thin overlap is not a collision
export const WALK_MIN = 0.6;
const D2R = Math.PI / 180;

// What the catalog cannot say: which pieces lean on a wall, how high a wall TV hangs, soft = no collision.
export const TRAITS = {
  pax: { back: true }, platsa: { back: true },
  bergsbo200: { back: true, slide: 2 }, bergsbo200s: { back: true, slide: 2 }, bergsbo150: { back: true, slide: 2 },   // PAX + BERGSBO sliding doors: 2 leaves, no swing
  otis: { back: true, slide: 2 },                                                // Home Centre Otis: 2 sliding doors, no swing
  tv: { back: true, low: 0.92, soft: true },   // hangs at 1.2 m: low furniture goes under it
  bed: { top: 0.5 },                            // frame height; the headboard stays out of the TV's way
  rug: { soft: true },
};
// Hinged wardrobe leaves, from assets/furniture.js hingedWardrobe(): same numbers, so the plan and the 3D doors agree
export const WARD = { pax: { w: 1.0, d: 0.58, h: 2.01, plinth: 0.06 }, platsa: { w: 1.2, d: 0.42, h: 1.23, plinth: 0.04 } };
export const DOOR_DEG = 100;    // the model's design angle (doors.js stops it earlier when something is in the way)
export const USE_DEG = 90;      // a leaf at 90 degrees is fully open for people; the arc is drawn this wide
export const FREE_DEG = 85;     // from this angle up a door counts as 100% free (a wall right beside it stops it near 90)

export const clean = rot => ((Math.round(rot) % 360) + 360) % 360;
const r3 = v => Math.round(v * 1000) / 1000;

export function rotRect(r, deg) {
  const c = Math.round(Math.cos(deg * D2R)), s = Math.round(Math.sin(deg * D2R));
  const p = [[r.x1, r.z1], [r.x2, r.z2]].map(([x, z]) => [x * c + z * s, -x * s + z * c]);
  return { x1: Math.min(p[0][0], p[1][0]), x2: Math.max(p[0][0], p[1][0]), z1: Math.min(p[0][1], p[1][1]), z2: Math.max(p[0][1], p[1][1]) };
}
export const worldRects = (rects, x, z, rot) => rects.map(r => { const q = rotRect(r, rot); return { x1: q.x1 + x, x2: q.x2 + x, z1: q.z1 + z, z2: q.z2 + z }; });
export const hit = (a, b, e = 0) => a.x1 < b.x2 - e && a.x2 > b.x1 + e && a.z1 < b.z2 - e && a.z2 > b.z1 + e;
export const bbox = rs => rs.reduce((b, r) => ({ x1: Math.min(b.x1, r.x1), z1: Math.min(b.z1, r.z1), x2: Math.max(b.x2, r.x2), z2: Math.max(b.z2, r.z2) }), { x1: 1e9, z1: 1e9, x2: -1e9, z2: -1e9 });
const shrink = (r, e) => ({ x1: r.x1 + e, z1: r.z1 + e, x2: r.x2 - e, z2: r.z2 - e });

/** area = {floors:[rect], solids:[rect+id] (walls, kitchen, bathroom block), zones:[rect+id] (door zones to keep clear)} */
export function makeArea({ floors = [], fixed = [], zones = [] }) {
  return { floors, solids: fixed.filter(f => f.id !== 'blocked'), zones };
}

/** what Furnish needs to know about one asset. cat = {size:{w,d,h}, footprint:[rect], flat?} */
export function makeDef(asset, cat = {}) {
  const w = cat.size ? cat.size.w : 0.6, d = cat.size ? cat.size.d : 0.6, tr = TRAITS[asset] || {};
  const flat = !!cat.flat;
  return {
    asset, flat, back: !!tr.back, soft: flat || !!tr.soft, slide: tr.slide || 0,
    rects: cat.footprint && cat.footprint.length ? cat.footprint : [{ x1: -w / 2, z1: -d / 2, x2: w / 2, z2: d / 2 }],
    low: tr.low || 0, top: tr.top || (cat.size ? cat.size.h : 1),
  };
}
/** a placed piece as the others see it */
export const otherOf = (it, def) => ({ id: it.id, asset: it.asset, rects: worldRects(def.rects, it.x, it.z, it.rot), flat: def.flat, soft: def.soft, low: def.low, top: def.top });

// is the rect fully on floor? (coordinate compression: every cell of the rect must sit inside some floor rect)
function covered(r, floors) {
  const xs = [r.x1, r.x2], zs = [r.z1, r.z2];
  for (const f of floors) {
    for (const x of [f.x1, f.x2]) if (x > r.x1 && x < r.x2) xs.push(x);
    for (const z of [f.z1, f.z2]) if (z > r.z1 && z < r.z2) zs.push(z);
  }
  xs.sort((a, b) => a - b); zs.sort((a, b) => a - b);
  for (let i = 0; i < xs.length - 1; i++) for (let j = 0; j < zs.length - 1; j++) {
    if (xs[i + 1] - xs[i] < 1e-9 || zs[j + 1] - zs[j] < 1e-9) continue;
    const cx = (xs[i] + xs[i + 1]) / 2, cz = (zs[j] + zs[j + 1]) / 2;
    if (!floors.some(f => cx > f.x1 && cx < f.x2 && cz > f.z1 && cz < f.z2)) return false;
  }
  return true;
}

/** {ok} or {ok:false, reason:'wall'|'kitchen'|'bathroom'|'outside'|'door'|'overlap', by?} */
export function check(area, def, x, z, rot, others = []) {
  const rs = worldRects(def.rects, x, z, rot).map(r => shrink(r, TOL));
  const s = area.solids.find(b => rs.some(r => hit(r, b)));
  if (s) return { ok: false, reason: s.id === 'wall' || s.id === 'kitchen' || s.id === 'bathroom' ? s.id : 'wall', by: s.id };
  if (rs.some(r => !covered(r, area.floors))) return { ok: false, reason: 'outside' };
  const zn = area.zones.find(b => rs.some(r => hit(r, b)));
  if (zn) return { ok: false, reason: 'door', by: zn.id };
  if (!def.flat) for (const o of others) {
    if (o.flat || !(def.low < o.top && o.low < def.top)) continue;
    if (rs.some(r => o.rects.some(q => hit(r, q)))) return { ok: false, reason: 'overlap', by: o.id };
  }
  return { ok: true };
}

/** 5 cm grid, then edge to edge within 8 cm, then wardrobes and the TV pull their back flush to a wall within 15 cm */
export function snapPos(area, def, x, z, rot, others = []) {
  x = Math.round(x / GRID) * GRID; z = Math.round(z / GRID) * GRID;
  const b = bbox(worldRects(def.rects, 0, 0, rot));
  // opposing faces only for walls and zones (a piece never snaps onto the far face of a wall)
  const faces = [...area.solids, ...area.zones, ...others.filter(o => !o.flat).flatMap(o => o.rects)];
  const alike = others.filter(o => !o.flat).flatMap(o => o.rects);   // neighbours also align edge to same edge
  let bx = EDGE_SNAP, bz = EDGE_SNAP, nx = x, nz = z;
  const tryX = (e, off) => { const d = e - (x + off); if (Math.abs(d) < bx) { bx = Math.abs(d); nx = x + d; } };
  const tryZ = (e, off) => { const d = e - (z + off); if (Math.abs(d) < bz) { bz = Math.abs(d); nz = z + d; } };
  for (const f of faces) { tryX(f.x2, b.x1); tryX(f.x1, b.x2); tryZ(f.z2, b.z1); tryZ(f.z1, b.z2); }
  for (const f of alike) { tryX(f.x1, b.x1); tryX(f.x2, b.x2); tryZ(f.z1, b.z1); tryZ(f.z2, b.z2); }
  x = nx; z = nz;
  if (def.back) { const p = backSnap(area, b, x, z, rot); x = p.x; z = p.z; }
  return { x: r3(x), z: r3(z) };
}

/** pull the back (local -z) of a piece flush to the nearest wall in front of it, if that wall is within 15 cm */
export function backSnap(area, b, x, z, rot) {
  const th = rot * D2R, bx = -Math.round(Math.sin(th)), bz = -Math.round(Math.cos(th));   // world direction of the back
  const px = x + (bx ? (bx < 0 ? b.x1 : b.x2) : 0), pz = z + (bz ? (bz < 0 ? b.z1 : b.z2) : 0);
  let best = null;
  for (const w of area.solids) {
    if (w.id !== 'wall') continue;
    let gap;
    if (bx) { if (w.z1 >= z + b.z2 - 0.05 || w.z2 <= z + b.z1 + 0.05) continue; gap = bx < 0 ? px - w.x2 : w.x1 - px; }
    else if (bz) { if (w.x1 >= x + b.x2 - 0.05 || w.x2 <= x + b.x1 + 0.05) continue; gap = bz < 0 ? pz - w.z2 : w.z1 - pz; }
    else continue;
    if (gap >= -0.05 && gap <= BACK_SNAP && (!best || Math.abs(gap) < Math.abs(best))) best = gap;
  }
  if (best == null) return { x, z };
  return { x: x + bx * best, z: z + bz * best };
}

// ---------- turning: wall pieces face the room, Rotate never gives up while some orientation fits
const DIRS = [[-1, 0], [1, 0], [0, -1], [0, 1]];
/** world direction [x, z] of the back (local -z) of a piece turned `rot` degrees */
export const backDir = rot => { const th = rot * D2R; return [-Math.round(Math.sin(th)) || 0, -Math.round(Math.cos(th)) || 0]; };
/** the rotation whose back faces world direction (dx, dz): -x 90, +x 270, -z 0, +z 180 */
export const rotForBack = (dx, dz) => (dx < 0 ? 90 : dx > 0 ? 270 : dz < 0 ? 0 : 180);

/** nearest wall on side (dx,dz) of world box b (centre cx,cz) whose face is at most `reach` away: {face, gap} or null.
 *  gap < 0: the box is pushed into that wall (its centre may be inside the wall, never past it). */
function wallOnSide(area, b, cx, cz, dx, dz, reach) {
  let best = null;
  for (const w of area.solids) {
    if (w.id !== 'wall') continue;
    // a: the box along (dx,dz); o: the box across it; v: the wall across it
    const [a1, a2, w1, w2, c, o1, o2, v1, v2] = dx ? [b.x1, b.x2, w.x1, w.x2, cx, b.z1, b.z2, w.z1, w.z2] : [b.z1, b.z2, w.z1, w.z2, cz, b.x1, b.x2, w.x1, w.x2];
    const s = dx || dz, across = Math.min(o2, v2) - Math.max(o1, v1);
    if (across <= 0.05) continue;                                   // same overlap rule as backSnap
    if (s < 0 ? w1 >= c : w2 <= c) continue;                         // the wall is on that side of the centre (or the centre is inside it)
    const face = s < 0 ? w2 : w1, gap = s < 0 ? a1 - face : face - a2;
    if (gap < 0 && -gap >= across) continue;                        // in deeper than the overlap is long: a wall across that side, not behind it
    if (gap <= reach && (!best || gap < best.gap)) best = { face, gap };
  }
  return best;
}

/**
 * A wardrobe or the TV (def.back) dragged within `reach` of a wall turns its back to that wall, so its front and doors face
 * the room. Its back already at a wall: it keeps its rotation (no flip-flop in corners), and a finger that pushes it on
 * into that wall leaves it flush. Away from walls, and for every other piece: unchanged.
 * Returns {x, z, rot, turned}; when turned, (x,z) puts the back flush to that wall. check() still decides if it fits.
 */
export function faceRoom(area, def, x, z, rot, reach = BACK_SNAP) {
  rot = clean(rot);
  if (!def.back) return { x, z, rot, turned: false };
  const b = bbox(worldRects(def.rects, x, z, rot)), [bx, bz] = backDir(rot);
  const own = wallOnSide(area, b, x, z, bx, bz, reach);
  if (own) return own.gap < 0 ? { x: r3(x + bx * own.gap), z: r3(z + bz * own.gap), rot, turned: false } : { x, z, rot, turned: false };
  if (!area.floors.some(f => x > f.x1 && x < f.x2 && z > f.z1 && z < f.z2)) return { x, z, rot, turned: false };   // the finger is off the floor: never turn to a wall beyond it
  let best = null;
  for (const [dx, dz] of DIRS) {
    if (dx === bx && dz === bz) continue;
    const w = wallOnSide(area, b, x, z, dx, dz, reach);
    if (w && (!best || w.gap < best.gap)) best = { ...w, dx, dz };
  }
  if (!best) return { x, z, rot, turned: false };
  const r = rotForBack(best.dx, best.dz), nb = bbox(worldRects(def.rects, 0, 0, r));
  return {
    x: r3(best.dx ? best.face - (best.dx < 0 ? nb.x1 : nb.x2) : x),
    z: r3(best.dz ? best.face - (best.dz < 0 ? nb.z1 : nb.z2) : z),
    rot: r, turned: true,
  };
}

/** where a dragged piece goes for the finger at (x,z): faceRoom, then snapPos, then check. fx,fz = the turned, unsnapped centre */
export function dragPose(area, def, x, z, rot, others = []) {
  const f = faceRoom(area, def, x, z, rot), p = snapPos(area, def, f.x, f.z, f.rot, others);
  return { x: p.x, z: p.z, rot: f.rot, turned: f.turned, fx: f.x, fz: f.z, res: check(area, def, p.x, p.z, f.rot, others) };
}

/** a valid spot (x,z,rot): a wall piece standing at a wall turns its back to it when the turned piece fits there too. Returns {x, z, rot}. */
export function faceIfFits(area, def, x, z, rot, others = []) {
  const f = faceRoom(area, def, x, z, rot);
  if (f.turned) { const p = snapPos(area, def, f.x, f.z, f.rot, others); if (check(area, def, p.x, p.z, f.rot, others).ok) return { x: p.x, z: p.z, rot: f.rot }; }
  return { x, z, rot: clean(rot) };
}
/** a drop that cannot stay where it is: nearest valid spot within maxR in rotation `rot`, then faceIfFits. null when nothing fits. */
export function settle(area, def, x, z, rot, others = [], maxR = 0.6) {
  const nv = nearestValid(area, def, x, z, [clean(rot)], others, maxR);
  return nv && faceIfFits(area, def, nv.x, nv.z, nv.rot, others);
}

/**
 * Rotate: the next orientation in direction dir (+1 adds 90 degrees, -1 takes 90 off) that fits. Tries 90, 180, then 270 degrees,
 * each in place (snapped) and then at the nearest valid spot within maxR. A wall piece whose quarter turn has no room
 * therefore flips 180 degrees in place. Returns {x, z, rot, k (quarter turns taken, 1 to 3), moved} or null when nothing fits.
 */
export function turn(area, def, x, z, rot, dir = 1, others = [], maxR = 0.8) {
  const s = dir < 0 ? -1 : 1;
  // every turn that fits where the piece stands comes first; only then move it (a wardrobe never jumps off its wall when a flip fits)
  for (let k = 1; k <= 3; k++) {
    const r = clean(rot + 90 * k * s);
    const p = snapPos(area, def, x, z, r, others);
    if (check(area, def, p.x, p.z, r, others).ok) return { x: p.x, z: p.z, rot: r, k, moved: false };
  }
  for (let k = 1; k <= 3; k++) {
    const r = clean(rot + 90 * k * s);
    const nv = nearestValid(area, def, x, z, [r], others, maxR);
    if (nv) return { x: nv.x, z: nv.z, rot: r, k, moved: Math.hypot(nv.x - x, nv.z - z) > GRID + 0.01 };   // more than a grid step
  }
  return null;
}

/** closest valid spot to (x,z) within maxR, trying each rotation in `rots`. null when there is none. */
export function nearestValid(area, def, x, z, rots, others = [], maxR = 0.6) {
  const n = Math.ceil(maxR / GRID), cx = Math.round(x / GRID) * GRID, cz = Math.round(z / GRID) * GRID, cand = [];
  for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) {
    const d = Math.hypot(i, j) * GRID; if (d <= maxR + 1e-9) cand.push([d, cx + i * GRID, cz + j * GRID]);
  }
  cand.sort((a, b) => a[0] - b[0]);
  let best = null;
  for (const rot of rots) {
    for (const [d, px, pz] of cand) {
      if (best && d >= best.d) break;
      for (const p of [snapPos(area, def, px, pz, rot, others), { x: px, z: pz }]) {
        if (!check(area, def, p.x, p.z, rot, others).ok) continue;
        const dd = Math.hypot(p.x - x, p.z - z);
        if (dd <= maxR + 1e-9 && (!best || dd < best.d)) best = { x: p.x, z: p.z, rot, d: dd };
        break;
      }
    }
  }
  return best;
}

/** gaps (m) from a piece to the nearest wall or piece in each direction: [{k:'l'|'r'|'u'|'d', gap, x1,z1,x2,z2}] */
export function clearances(area, def, x, z, rot, others = [], max = 2) {
  const b = bbox(worldRects(def.rects, x, z, rot));
  const bl = [...area.solids, ...others.filter(o => !o.flat).flatMap(o => o.rects)];
  const best = {};
  for (const o of bl) {
    const zlo = Math.max(b.z1, o.z1), zhi = Math.min(b.z2, o.z2), xlo = Math.max(b.x1, o.x1), xhi = Math.min(b.x2, o.x2);
    const cand = [];
    if (zhi - zlo > 0.04) { const m = (zlo + zhi) / 2; cand.push(['r', o.x1 - b.x2, b.x2, m, o.x1, m], ['l', b.x1 - o.x2, b.x1, m, o.x2, m]); }
    if (xhi - xlo > 0.04) { const m = (xlo + xhi) / 2; cand.push(['d', o.z1 - b.z2, m, b.z2, m, o.z1], ['u', b.z1 - o.z2, m, b.z1, m, o.z2]); }
    for (const [k, gap, x1, z1, x2, z2] of cand) if (gap >= -0.005 && gap <= max && (!best[k] || gap < best[k].gap)) best[k] = { k, gap: Math.max(0, gap), x1, z1, x2, z2 };
  }
  return Object.values(best);
}

/** obstacles for wardrobe doors: walls, kitchen, and every solid piece with its height (same set main.js feeds the 3D doors) */
export const doorObstacles = (area, others) => [...area.solids, ...others.filter(o => !o.soft).flatMap(o => o.rects.map(r => ({ ...r, id: o.id, h: o.top })))];

/**
 * Door swing of one wardrobe. Returns null for other pieces, else {pct, doors:[{hinge, r, a0, da, maxDeg, designDeg, by}]}.
 * a0 = angle (rad, atan2(z,x)) of the closed leaf from its hinge, da = signed sweep to USE_DEG; free sweep = da * free / USE_DEG,
 * where free = how far it opens (USE_DEG when maxDeg >= FREE_DEG). pct = mean of free share of FREE_DEG, capped at 100.
 */
export function swings(it, obstacles) {
  const s = WARD[it.asset]; if (!s) return null;
  const th = it.rot * D2R, c = +Math.cos(th).toFixed(9), sn = +Math.sin(th).toFixed(9);
  const e = [c, 0, -sn, 0, 0, 1, 0, 0, sn, 0, c, 0, it.x, 0, it.z, 1];     // three.js matrixWorld of rotation.y = th
  const dw = (s.w - 0.002) / 2 - 0.0015, dt = 0.018, doors = [];
  for (const side of [-1, 1]) {
    const d = { sign: side, x0: side < 0 ? 0 : -dw, x1: side < 0 ? dw : 0, y0: s.plinth + 0.003, y1: s.h - 0.004, z0: -dt, z1: 0 };
    const pose = poseFrom(e, side * (s.w / 2 - 0.001), 0, s.d / 2, d);
    const r = maxSwing(pose, DOOR_DEG, obstacles, [it.id]);
    const [hx, hz] = pose.hinge, [cx, cz] = pose.edge(0), [fx, fz] = pose.edge(USE_DEG);
    const a0 = Math.atan2(cz - hz, cx - hx);
    let da = Math.atan2(fz - hz, fx - hx) - a0; while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI;
    const free = r.maxDeg >= FREE_DEG ? USE_DEG : r.maxDeg;
    doors.push({ hinge: [hx, hz], r: Math.hypot(cx - hx, cz - hz), a0, da, maxDeg: r.maxDeg, free, share: Math.min(1, r.maxDeg / FREE_DEG), by: r.blockedBy });
  }
  return { pct: Math.round(100 * doors.reduce((a, d) => a + d.share, 0) / doors.length), doors };
}

export const TRACK_IN = 0.04;   // the slide track is drawn 4 cm inside the front of a sliding wardrobe (its rail zone)
/**
 * Sliding doors never swing: every leaf counts as fully free (front access is the normal clearance in front, shown in cm).
 * Returns {slide:true, pct:100, doors:[{share:1, free:USE_DEG, maxDeg:USE_DEG, by:null}...], track:[[x,z],[x,z]]} (world metres),
 * track = a line along the front, inside the footprint, for the plan.
 */
export function slideDoors(it, def) {
  const b = bbox(def.rects), z = b.z2 - TRACK_IN;
  const track = [[b.x1 + 0.03, z], [b.x2 - 0.03, z]].map(([lx, lz]) => {
    const q = rotRect({ x1: lx, z1: lz, x2: lx, z2: lz }, it.rot); return [r3(q.x1 + it.x), r3(q.z1 + it.z)];
  });
  const doors = Array.from({ length: def.slide }, () => ({ share: 1, free: USE_DEG, maxDeg: USE_DEG, by: null }));
  return { slide: true, pct: 100, doors, track };
}

/** every enabled wardrobe's doors (hinged: swing, sliding: always free), and the mean of all door openings (null when there is no wardrobe) */
export function layoutSwings(area, items, defs) {
  const live = items.filter(i => i.enabled), others = live.map(i => otherOf(i, defs[i.asset]));
  const out = {}; let sum = 0, n = 0;
  for (const i of live) {
    const d = defs[i.asset];
    if (d && d.slide) { const s = slideDoors(i, d); out[i.id] = s; sum += s.pct * s.doors.length; n += s.doors.length; continue; }
    if (!WARD[i.asset]) continue;
    const sw = swings(i, doorObstacles(area, others.filter(o => o.id !== i.id)));
    out[i.id] = sw; sum += sw.pct * sw.doors.length; n += sw.doors.length;
  }
  return { by: out, pct: n ? Math.round(sum / n) : null };
}

// ---------- presets (research/06-furnish-v2.md section 4). Pieces not listed are off. Values: [x, z, rot]
export const PRESETS = [
  { id: 'original', name: 'Original', items: { bed: [0.925, 1.045, 0], C2: [2.21, 1.70, 270], C1: [2.29, 0.60, 270], couch: [1.15, 3.445, 180], tv: [0.02, 2.72, 90] } },
  { id: 'doors', name: 'Doors open', items: { bed: [0.925, 3.155, 180], C1: [0.60, 0.21, 0], C2: [2.00, 0.29, 0], tv: [0.02, 1.70, 90], lamp: [0.20, 1.45, 0], plant: [2.30, 1.60, 0], rug: [0.95, 1.65, 90] } },
  { id: 'wall', name: 'Wardrobe wall', items: { bed: [1.045, 0.925, 90], C2: [0.29, 2.50, 90], C1: [0.21, 3.60, 90], tv: [1.80, 4.175, 180], rug: [1.80, 3.00, 0], plant: [2.30, 2.15, 0], lamp: [2.30, 3.90, 0] } },
  // the default layout with C1 and C2 off and the Otis sliding wardrobe on the right wall, flush in the window corner (12 cm from the bed, 5 cm under the AC)
  { id: 'otis', name: 'Otis wardrobe', items: { bed: [0.925, 1.045, 0], otis: [2.235, 0.96, 270], couch: [1.15, 3.445, 180], tv: [0.02, 2.72, 90] } },
];
/** layout rows for a preset (pieces not listed are switched off but keep their last spot) */
export function presetRows(p, layout) {
  return layout.map(o => { const a = p.items[o.id]; return a ? { ...o, x: a[0], z: a[1], rot: a[2], enabled: true } : { ...o, enabled: false }; });
}

// ---------- layout <-> share link / saved layout (pure, so Node tests it; ui/furnish.js re-exports it)
const b64u = s => btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = s => atob(s.replace(/-/g, '+').replace(/_/g, '/'));
/** Compact JSON {v:2,i:[[id,xcm,zcm,rot,enabled01],...]} as base64url. */
export function encodeLayout(layout) {
  return b64u(JSON.stringify({ v: 2, i: layout.map(o => [o.id, Math.round(o.x * 100), Math.round(o.z * 100), o.rot | 0, o.enabled ? 1 : 0]) }));
}
/** Merge an encoded layout into `base` (by id). Returns a new array, or null when invalid.
 *  A piece the link does not name (a link made before that piece existed) keeps its base row, so it stays off.
 *  Old v1 links: plant and lamp were hidden unless Styled, so they stay off instead of popping up. */
export function decodeLayout(str, base) {
  try {
    const j = JSON.parse(unb64u(str)); if (!Array.isArray(j.i)) return null;
    const m = new Map(j.i.map(a => [a[0], a]));
    return base.map(o => {
      const a = m.get(o.id); if (!a) return { ...o };
      const x = a[1] / 100, z = a[2] / 100, r = +a[3];
      if (!isFinite(x) || !isFinite(z) || !isFinite(r)) return { ...o };
      const old = j.v !== 2 && (o.id === 'plant' || o.id === 'lamp');
      return { ...o, x, z, rot: clean(r), enabled: !!a[4] && !old };
    });
  } catch (e) { return null; }
}
