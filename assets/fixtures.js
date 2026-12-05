// fixtures.js (B2): kitchen run, doors, window, bathroom interior, split AC, downlight, switch plates.
// All make<Name>(M, opts) -> Asset per DESIGN_SPEC §8. Units: metres. Origin = footprint centre on the floor, front = +z.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { swingOpener } from '../engine/doors.js';

const TEX = 1.2;                      // texture covers 120 cm
const ease = (t) => 1 - Math.pow(1 - t, 3);   // easeOutCubic, 0.6 s

// ---------- helpers ----------
let _seed = 7;
const rnd = () => { _seed = (_seed * 16807) % 2147483647; return _seed / 2147483647; };

const mk = (M, k, fb) => M[k] || (fb && M[fb]) || M.whiteMatte || new THREE.MeshStandardMaterial({ color: 0xcccccc });

// World/local box-projected UVs (so grain stays vertical, tile scale is real) with optional per-panel offset.
function boxUV(geo, offx = 0, offy = 0) {
  const p = geo.attributes.position, n = geo.attributes.normal;
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    let u, v;
    if (ay >= ax && ay >= az) { u = x; v = z; } else if (ax >= az) { u = z; v = y; } else { u = x; v = y; }
    uv[i * 2] = u / TEX + offx; uv[i * 2 + 1] = v / TEX + offy;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

// Builder: collects static geometry per material and merges into one mesh per material (draw-call budget).
class B {
  constructor(group) { this.g = group; this.buckets = new Map(); }
  add(geo, mat, x = 0, y = 0, z = 0, o = {}) {
    let g = geo.index ? geo.toNonIndexed() : geo;
    if (o.rx) g.rotateX(o.rx); if (o.ry) g.rotateY(o.ry); if (o.rz) g.rotateZ(o.rz);
    g.translate(x, y, z);
    if (!g.attributes.normal) g.computeVertexNormals();
    if (o.grain) boxUV(g, rnd(), rnd()); else boxUV(g);
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k);
    let b = this.buckets.get(mat.uuid);
    if (!b) { b = { mat, list: [] }; this.buckets.set(mat.uuid, b); }
    b.list.push(g);
    return this;
  }
  box(w, h, d, mat, x, y, z, o = {}) {   // x,y,z = centre
    const r = Math.min(o.r ?? 0.003, Math.min(w, h, d) / 2 - 1e-4);
    return this.add(new RoundedBoxGeometry(w, h, d, o.seg ?? 1, Math.max(r, 1e-4)), mat, x, y, z, o);
  }
  // box from its min corner
  boxA(x1, y1, z1, x2, y2, z2, mat, o = {}) {
    return this.box(x2 - x1, y2 - y1, z2 - z1, mat, (x1 + x2) / 2, (y1 + y2) / 2, (z1 + z2) / 2, o);
  }
  cyl(r, h, mat, x, y, z, o = {}) { return this.add(new THREE.CylinderGeometry(r, o.r2 ?? r, h, o.seg ?? 16), mat, x, y, z, o); }
  finish() {
    for (const { mat, list } of this.buckets.values()) {
      const geo = mergeGeometries(list, false);
      const m = new THREE.Mesh(geo, mat);
      this.g.add(m);
      list.forEach((l) => l.dispose());
    }
    this.buckets.clear();
    return this.g;
  }
}

function opener(apply, dur = 0.6) {
  let t = 0, raf = 0, from = 0, to = 0, t0 = 0;
  const o = {
    isOpen: false,
    set(v) { t = v; apply(ease(v), v); },
    open() { go(1); }, close() { go(0); }, toggle() { go(o.isOpen ? 0 : 1); },
  };
  function go(target) {
    o.isOpen = target === 1;
    from = t; to = target;
    if (typeof requestAnimationFrame === 'undefined') { o.set(to); return; }
    cancelAnimationFrame(raf);
    t0 = performance.now();
    const step = (now) => {
      const k = Math.min(1, (now - t0) / (dur * 1000));
      t = from + (to - from) * k; apply(ease(t), t);
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
  }
  return o;
}

function newAsset(size, footprint) {
  return { group: new THREE.Group(), size, footprint, openers: {}, interactive: [] };
}
function register(a, name, label, obj, op) {
  a.openers[name] = op;
  a.interactive.push({ object: obj, label, opener: name });
}

// hinged panel: pivot at the hinge edge. Panel built by build(b, w) in pivot space with panel extending toward +x (left hinge)
// or -x (right hinge), front face toward +z.  Opens toward +z.
function hinged(parent, { w, h, t, mat, x, y, z, hinge = 'left', deg = 100, extra }) {
  const piv = new THREE.Group();
  piv.position.set(x, y, z);
  const s = hinge === 'left' ? 1 : -1;
  const b = new B(piv);
  b.box(w, h, t, mat, s * w / 2, h / 2, -t / 2, { r: 0.003, seg: 2, grain: true });
  if (extra) extra(b, s, w, h, t);
  b.finish();
  parent.add(piv);
  // pivot on the hinge edge of the front face; stops short of anything in its swing (engine/doors.js)
  const op = swingOpener({ piv, sign: -s, x0: s > 0 ? 0 : -w, x1: s > 0 ? w : 0, y0: 0, y1: h, z0: -t, z1: 0 }, { maxDeg: deg });
  return { piv, op };
}

// =====================================================================================
// 1 · KITCHEN RUN
// =====================================================================================
// As filmed (research/03, facing the kitchen from the room, left to right): sink base (2 walnut doors), open slot, tall/fridge slot.
export const KITCHEN_DEFAULT = [
  { type: 'fridge', w: 0.45 },
  { type: 'sink', w: 0.6 },
  { type: 'open', w: 0.55 },
];
// Fuller variant that adds Mo's 30 cm hob on a prep unit (2.3 m; fridge 60, washer slot, sink, hob).
export const KITCHEN_FULL = [
  { type: 'fridge', w: 0.6 },
  { type: 'washerSlot', w: 0.6 },
  { type: 'sink', w: 0.6 },
  { type: 'hob', w: 0.5 },
];

export function makeKitchenRun(M, opts = {}) {
  const units = (opts.units || KITCHEN_DEFAULT).map((u) => ({ ...u }));
  const depth = opts.depth ?? 0.6, H = opts.ceilingH ?? 2.4;
  let L = units.reduce((s, u) => s + u.w, 0);
  if (opts.length && Math.abs(opts.length - L) > 1e-3) {      // stretch first flexible unit
    const f = units.find((u) => u.type === 'base' || u.type === 'open' || u.type === 'sink' || u.type === 'hob');
    if (f) { f.w += opts.length - L; L = opts.length; }
  }
  const W = mk(M, 'walnut'), WD = mk(M, 'walnutDark', 'walnut'), Q = mk(M, 'quartz'), BM = mk(M, 'blackMatte', 'blackMetal');
  const WH = mk(M, 'whiteLaminate', 'whiteMatte'), CH = mk(M, 'chrome'), GL = mk(M, 'clearGlass'), CER = mk(M, 'whiteGloss', 'ceramic');
  const steel = CH.clone(); steel.roughness = 0.38; steel.metalness = 0.9;
  const A = newAsset({ w: L, d: depth, h: H }, [{ x1: -L / 2, z1: -depth / 2, x2: L / 2, z2: depth / 2 }]);
  const g = A.group;
  const S = new B(g);

  const PL = 0.10, BT = 0.88, WT = 0.90, T = 0.018, DT = 0.02, GAP = 0.003;
  const zf = depth / 2, zc = zf - DT;           // door plane, carcass front
  const WC = 0.35, WB = 1.40;                   // wall cabinet depth, bottom
  let doorN = 0;
  const addDoor = (x, y, w, h, hinge, z = zc + DT, tdoor = DT, deg = 100) => {
    const n = ++doorN;
    const d = hinged(g, { w: w - GAP, h: h - GAP, t: tdoor, mat: W, x: hinge === 'left' ? x - w / 2 + GAP / 2 : x + w / 2 - GAP / 2, y: y + GAP / 2, z, hinge, deg });
    register(A, 'door' + n, 'Cabinet door', d.piv, d.op);
  };
  // fitted door leaves across width w centred at cx
  const doors = (cx, w, y, h, z, tdoor, hingeOverride) => {
    if (w > 0.65) { addDoor(cx - w / 4, y, w / 2, h, 'left', z, tdoor); addDoor(cx + w / 4, y, w / 2, h, 'right', z, tdoor); }
    else addDoor(cx, y, w, h, hingeOverride || 'left', z, tdoor);
  };
  A.unitsLayout = [];

  let x0 = -L / 2;
  const centreX = [];
  units.forEach((u) => { centreX.push(x0 + u.w / 2); x0 += u.w; });

  // ---- carcasses ----
  units.forEach((u, i) => {
    const cx = centreX[i], w = u.w, xl = cx - w / 2, xr = cx + w / 2;
    A.unitsLayout.push({ type: u.type, x1: xl, x2: xr });
    if (u.type === 'tall' || u.type === 'fridge') return;
    // plinth (black matte, set back 4 cm)
    if (u.type !== 'washerSlot') S.boxA(xl, 0, -zf + 0.02, xr, PL, zc - 0.04, BM, { r: 0.001 });
    // sides and top rail (walnut, end sides visible)
    S.boxA(xl, PL, -zf, xl + T, BT, zc, W, { grain: true });
    S.boxA(xr - T, PL, -zf, xr, BT, zc, W, { grain: true });
    S.boxA(xl + T, BT - T, -zf, xr - T, BT, zc, WH);       // top
    if (u.type !== 'washerSlot') S.boxA(xl + T, PL, -zf, xr - T, PL + T, zc, WH);       // bottom
    S.boxA(xl + T, PL, -zf, xr - T, BT, -zf + 0.012, WH);  // back
    if (u.type === 'base' || u.type === 'sink' || u.type === 'hob') {
      doors(cx, w, PL, BT - PL, zc + DT, DT);
      if (u.type !== 'hob') S.boxA(xl + T, PL + 0.35, -zf + 0.012, xr - T, PL + 0.35 + 0.016, zc - 0.02, WH);  // shelf
    }
    if (u.type === 'open') {
      S.boxA(xl + T, 0.50, -zf, xr - T, 0.516, zc, WH);
      S.boxA(xl + T, 0.70, -zf, xr - T, 0.716, zc, WH);
    }
    if (u.type === 'washerSlot') {
      // slot: no plinth, washing machine 60 x 60 x 85 inside, with a walnut filler above
      // (carcass bottom/top kept so the slot reads as a niche; machine sits on the floor)
      const wm = washer(M, w);
      wm.position.set(cx, 0.015, zf - 0.58 / 2 - 0.012);
      g.add(wm);
      register(A, 'washer', 'Washing machine', wm.userData.piv, wm.userData.op);
    }
  });

  // ---- worktop (continuous over non-tall runs, with sink hole) ----
  let seg = [];
  const flush = () => {
    if (!seg.length) return;
    const xa = seg[0].x1, xb = seg[seg.length - 1].x2;
    const sh = new THREE.Shape();
    const zb = -zf, zfw = zf + 0.02;     // 2 cm overhang
    sh.moveTo(xa, -zb); sh.lineTo(xb, -zb); sh.lineTo(xb, -zfw); sh.lineTo(xa, -zfw); sh.closePath();
    seg.filter((s) => s.type === 'sink').forEach((s) => {
      const hx = 0.40, hz = 0.36, cx = s.x1 + 0.03 + hx / 2 + 0.03, cz = -0.03;
      const hole = new THREE.Path();
      const x1 = cx - hx / 2, x2 = cx + hx / 2, y1 = -(cz - hz / 2), y2 = -(cz + hz / 2);
      hole.moveTo(x1, y1); hole.lineTo(x1, y2); hole.lineTo(x2, y2); hole.lineTo(x2, y1); hole.closePath();
      sh.holes.push(hole);
      s.hole = { cx, cz, hx, hz };
    });
    const eg = new THREE.ExtrudeGeometry(sh, { depth: 0.02, bevelEnabled: false });
    eg.rotateX(-Math.PI / 2);
    S.add(eg, Q, 0, WT - 0.02, 0);
    seg.forEach((s) => s.type === 'sink' && sinkBowl(S, s.hole, steel, BM, WT));
    seg.forEach((s) => s.type === 'hob' && hob(S, (s.x1 + s.x2) / 2, WT, BM));
    seg = [];
  };
  A.unitsLayout.forEach((s) => { if (s.type === 'tall' || s.type === 'fridge') flush(); else seg.push(s); });
  flush();

  // ---- wall cabinets, tall units, fridge ----
  units.forEach((u, i) => {
    const cx = centreX[i], w = u.w, xl = cx - w / 2, xr = cx + w / 2;
    const style = u.wall || (u.type === 'sink' || u.type === 'base' || u.type === 'open' ? 'full' : (u.type === 'washerSlot' || u.type === 'hob') ? 'niche' : 'none');
    if (u.type === 'tall') {
      const zT = zc;
      S.boxA(xl, 0, -zf, xl + T, H, zT, W, { grain: true });
      S.boxA(xr - T, 0, -zf, xr, H, zT, W, { grain: true });
      S.boxA(xl + T, 0, -zf, xr - T, H, -zf + 0.012, WH);
      S.boxA(xl + T, 0, -zf, xr - T, 0.1, zT, BM);
      S.boxA(xl + T, 1.0, -zf, xr - T, 1.016, zT - 0.02, WH);
      S.boxA(xl + T, 1.9, -zf, xr - T, 1.916, zT - 0.02, WH);
      const hh = (H - PL) * 0.62;
      doors(cx, w, PL, hh, zc + DT, DT);
      doors(cx, w, PL + hh, H - PL - hh, zc + DT, DT);
      return;
    }
    if (u.type === 'fridge') {
      const fr = fridge(M, A, w, depth, zf, zc, H, steel, W, WH, BM, GL, u.hinge);
      fr.group.position.set(cx, 0, 0); g.add(fr.group);
      register(A, 'fridge', 'Fridge door', fr.piv, fr.op);
      // walnut overhead box above fridge (1.90 to ceiling)
      const y0 = 1.90;
      S.boxA(xl, y0, -zf, xl + T, H, zc, W, { grain: true });
      S.boxA(xr - T, y0, -zf, xr, H, zc, W, { grain: true });
      S.boxA(xl + T, y0, -zf, xr - T, y0 + T, zc, WH);
      S.boxA(xl + T, y0, -zf, xr - T, H, -zf + 0.012, WH);
      S.boxA(xl + T, H - T, -zf, xr - T, H, zc, WH);
      addDoor(cx, y0, w, H - y0, 'left', zc + DT);
      // fridge side panels (walnut) full height of the niche
      S.boxA(xl, 0, -zf, xl + T, y0, zc, W, { grain: true });
      S.boxA(xr - T, 0, -zf, xr, y0, zc, W, { grain: true });
      return;
    }
    if (style === 'none') return;
    const wz2 = -zf + WC;
    let y0 = WB;
    S.boxA(xl, y0, -zf, xl + T, H, wz2 - DT, W, { grain: true });
    S.boxA(xr - T, y0, -zf, xr, H, wz2 - DT, W, { grain: true });
    S.boxA(xl + T, y0, -zf, xr - T, y0 + T, wz2 - DT, WH);
    S.boxA(xl + T, H - T, -zf, xr - T, H, wz2 - DT, WH);
    S.boxA(xl + T, y0, -zf, xr - T, H, -zf + 0.01, WH);
    if (style === 'full') {
      S.boxA(xl + T, 1.90, -zf + 0.01, xr - T, 1.916, wz2 - DT - 0.02, WH);
      doors(cx, w, y0, H - y0, wz2, DT);
    } else {   // niche: open recessed bay with a shelf lip, door above (as filmed)
      const lip = 1.55;
      S.boxA(xl + T, lip, -zf + 0.01, xr - T, lip + T, wz2 - DT, WD);
      doors(cx, w, lip + T, H - lip - T, wz2, DT);
    }
  });

  // tap (black matte) on the sink
  const sk = A.unitsLayout.find((s) => s.type === 'sink');
  if (sk) {
    const si = units.findIndex((u) => u.type === 'sink');
    const cx = sk.x1 + 0.03 + 0.2 + 0.03, tz = -zf + 0.07;
    const tapX = cx;
    S.cyl(0.022, 0.07, BM, tapX, WT + 0.035, tz, { seg: 14 });
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.07, 0), new THREE.Vector3(0, 0.22, 0), new THREE.Vector3(0, 0.30, 0.04), new THREE.Vector3(0, 0.29, 0.14), new THREE.Vector3(0, 0.25, 0.19)]);
    S.add(new THREE.TubeGeometry(curve, 14, 0.011, 8, false), BM, tapX, WT, tz);
    S.box(0.012, 0.012, 0.06, BM, tapX + 0.03, WT + 0.06, tz, { r: 0.004 });
    void si;
  }
  S.finish();
  A.interactive.forEach((i) => { i.object.userData.opener = i.opener; });
  return A;
}

function sinkBowl(S, h, steel, BM, WT) {
  const { cx, cz, hx, hz } = h, d = 0.17, t = 0.004;
  const bx = hx - 0.01, bz = hz - 0.01;
  S.boxA(cx - bx / 2, WT - 0.02 - d, cz - bz / 2, cx + bx / 2, WT - 0.02 - d + t, cz + bz / 2, steel, { r: 0.001 });
  S.boxA(cx - bx / 2, WT - 0.02 - d, cz - bz / 2, cx + bx / 2, WT - 0.02, cz - bz / 2 + t, steel, { r: 0.001 });
  S.boxA(cx - bx / 2, WT - 0.02 - d, cz + bz / 2 - t, cx + bx / 2, WT - 0.02, cz + bz / 2, steel, { r: 0.001 });
  S.boxA(cx - bx / 2, WT - 0.02 - d, cz - bz / 2, cx - bx / 2 + t, WT - 0.02, cz + bz / 2, steel, { r: 0.001 });
  S.boxA(cx + bx / 2 - t, WT - 0.02 - d, cz - bz / 2, cx + bx / 2, WT - 0.02, cz + bz / 2, steel, { r: 0.001 });
  S.cyl(0.03, 0.004, BM, cx, WT - 0.02 - d + t + 0.002, cz, { seg: 14 });
}

function hob(S, cx, WT, BM) {
  S.box(0.30, 0.006, 0.52, BM, cx, WT + 0.003, 0.0, { r: 0.002 });
  const ring = new THREE.RingGeometry(0.058, 0.064, 28); ring.rotateX(-Math.PI / 2);
  const ring2 = new THREE.RingGeometry(0.048, 0.054, 28); ring2.rotateX(-Math.PI / 2);
  const red = new THREE.MeshStandardMaterial({ color: 0x777777, roughness: 0.4 });
  S.add(ring, red, cx, WT + 0.0065, -0.11); S.add(ring2, red, cx, WT + 0.0065, 0.11);
  S.box(0.06, 0.0015, 0.01, red, cx, WT + 0.0068, 0.235, { r: 0.0004 });
}

// front-loading washer 60 x 60 x 85, origin at its footprint centre, floor
function washer(M, w) {
  const g = new THREE.Group();
  const CER = mk(M, 'whiteGloss', 'whiteMatte'), BM = mk(M, 'blackMatte', 'blackMetal'), CH = mk(M, 'chrome'), GL = mk(M, 'darkGlass', 'clearGlass');
  const glass = GL.clone(); glass.transparent = true; glass.opacity = 0.55; glass.roughness = 0.05;
  const b = new B(g);
  const ww = Math.min(w - 0.04, 0.595), hh = 0.845, dd = 0.58;
  b.box(ww, hh, dd, CER, 0, hh / 2, 0, { r: 0.006, seg: 2 });
  // control panel strip + display
  b.box(ww - 0.04, 0.05, 0.004, BM, 0, hh - 0.055, dd / 2 + 0.001, { r: 0.001 });
  b.cyl(0.022, 0.012, CH, ww / 2 - 0.08, hh - 0.055, dd / 2 + 0.006, { rx: Math.PI / 2 });
  b.box(0.09, 0.022, 0.003, mk(M, 'emissiveWarm', 'screenBlack'), -0.02, hh - 0.055, dd / 2 + 0.004, { r: 0.0008 });
  // door ring + drum
  const cy = 0.40, R = 0.20;
  const ring = new THREE.TorusGeometry(R, 0.022, 10, 32);
  b.add(ring, CH, 0, cy, dd / 2 + 0.004);
  const drum = new THREE.CircleGeometry(R - 0.01, 32);
  b.add(drum, BM, 0, cy, dd / 2 - 0.02);
  b.cyl(R - 0.01, 0.12, BM, 0, cy, dd / 2 - 0.08, { rx: Math.PI / 2, seg: 24 });
  b.finish();
  // round glass door: pivot at left edge of ring
  const piv = new THREE.Group();
  piv.position.set(-R - 0.01, cy, dd / 2 + 0.008);
  const d = new B(piv);
  d.add(new THREE.TorusGeometry(R - 0.002, 0.026, 10, 32), CER, R + 0.01, 0, 0.0);
  d.finish();
  const disc = new THREE.Mesh(new THREE.CircleGeometry(R - 0.012, 32), glass);
  disc.position.set(R + 0.01, 0, 0.004); piv.add(disc);
  const bowl = new THREE.Mesh(new THREE.SphereGeometry(R - 0.03, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2.4), glass);
  bowl.rotation.x = Math.PI / 2; bowl.position.set(R + 0.01, 0, 0.002); piv.add(bowl);
  g.add(piv);
  g.userData.piv = piv;
  g.userData.op = swingOpener({ piv, sign: -1, x0: 0, x1: 2 * R + 0.034, y0: -R - 0.03, y1: R + 0.03, z0: -0.03, z1: 0.03 }, { maxDeg: 105 });
  g.userData.op.label = 'Washing machine';
  return g;
}

function fridge(M, A, w, depth, zf, zc, H, steel, W, WH, BM, GL, hingeOpt) {
  const group = new THREE.Group();
  const fw = w - 0.036, fh = 1.86, fd = 0.575;           // standard 60 x 186, body ends where the door starts
  const zBack = -zf + 0.012, zFront = zBack + fd - 0.04;
  const b = new B(group);
  const t = 0.02;
  // open-front body shell: white interior
  b.boxA(-fw / 2, 0.02, zBack, -fw / 2 + t, fh + 0.02, zFront, WH);
  b.boxA(fw / 2 - t, 0.02, zBack, fw / 2, fh + 0.02, zFront, WH);
  b.boxA(-fw / 2, fh, zBack, fw / 2, fh + 0.02, zFront, WH);
  b.boxA(-fw / 2, 0.02, zBack, fw / 2, 0.04, zFront, WH);
  b.boxA(-fw / 2, 0.02, zBack, fw / 2, fh + 0.02, zBack + t, WH);
  // shelves (glass) and drawers
  const GLm = GL.clone(); GLm.transparent = true; GLm.opacity = 0.35;
  [0.55, 0.85, 1.15, 1.45].forEach((y) => b.boxA(-fw / 2 + t, y, zBack + t, fw / 2 - t, y + 0.006, zFront - 0.03, GLm, { r: 0.001 }));
  b.boxA(-fw / 2 + t + 0.01, 0.06, zBack + t + 0.05, fw / 2 - t - 0.01, 0.30, zFront - 0.03, GLm, { r: 0.003 });
  // light strip (emissive)
  const em = mk(M, 'emissiveWarm');
  b.boxA(-0.12, fh - 0.015, zBack + 0.15, 0.12, fh, zBack + 0.17, em, { r: 0.001 });
  b.boxA(-fw / 2 + t, 1.0, zBack + 0.02, -fw / 2 + t + 0.004, 1.5, zBack + 0.05, em, { r: 0.001 });
  b.finish();
  // door (top at fh+0.02), 4 cm thick, steel finish with vertical bar handle
  const hinge = hingeOpt || 'left';
  const dw = fw + 0.03, dh = fh + 0.02, dt = 0.04;
  const piv = new THREE.Group();
  const s = hinge === 'left' ? 1 : -1;
  piv.position.set(-s * dw / 2, 0.0, zf);
  const d = new B(piv);
  d.box(dw, dh, dt, steel, s * dw / 2, dh / 2, -dt / 2, { r: 0.004, seg: 2 });
  d.box(0.018, 0.7, 0.025, BM, s * (dw - 0.04), 1.0, 0.045, { r: 0.008 });
  d.boxA(s > 0 ? 0.01 : -dw + 0.01, 0.5, -dt - 0.03, s > 0 ? dw - 0.01 : -0.01, 0.52, -dt, WH);   // inner door shelf lip
  d.finish();
  group.add(piv);
  piv.userData.hinge = s;
  const op = swingOpener({ piv, sign: -s, x0: s > 0 ? 0 : -dw, x1: s > 0 ? dw : 0, y0: 0, y1: dh, z0: -dt, z1: 0 }, { maxDeg: 110 });
  return { group, piv, op };
}

// =====================================================================================
// 2 · DOOR (walnut, 4 cm leaf, frame + architrave)
// =====================================================================================
export function makeDoorWalnut(M, opts = {}) {
  const w = opts.w ?? 0.85, h = opts.h ?? 2.1, frame = opts.frame !== false, swing = opts.swing || 'left', openDeg = opts.openDeg ?? 95;
  const wall = opts.wallT ?? 0.10;
  const W = mk(M, 'walnut'), WD = mk(M, 'walnutDark', 'walnut'), BM = mk(M, 'blackMatte', 'blackMetal');
  const fT = 0.03, aw = 0.07, at = 0.012;
  const tw = w + (frame ? 2 * fT : 0);
  const A = newAsset({ w: tw + (frame ? 2 * aw : 0), d: wall, h: h + (frame ? fT + aw : 0) }, [{ x1: -tw / 2 - (frame ? aw : 0), z1: -wall / 2, x2: tw / 2 + (frame ? aw : 0), z2: wall / 2 }]);
  A.swingRect = swing === 'left' ? { x1: -w / 2, z1: wall / 2, x2: w / 2, z2: wall / 2 + w } : { x1: -w / 2, z1: wall / 2, x2: w / 2, z2: wall / 2 + w };
  const g = A.group, S = new B(g);
  if (frame) {
    // jambs + head, depth = wall thickness
    S.boxA(-w / 2 - fT, 0, -wall / 2, -w / 2, h + fT, wall / 2, WD, { grain: true });
    S.boxA(w / 2, 0, -wall / 2, w / 2 + fT, h + fT, wall / 2, WD, { grain: true });
    S.boxA(-w / 2, h, -wall / 2, w / 2, h + fT, wall / 2, WD, { grain: true });
    // architrave both sides
    for (const sgn of [1, -1]) {
      const z1 = sgn > 0 ? wall / 2 : -wall / 2 - at, z2 = sgn > 0 ? wall / 2 + at : -wall / 2;
      S.boxA(-w / 2 - fT - aw, 0, z1, -w / 2 - fT, h + fT + aw, z2, WD, { grain: true });
      S.boxA(w / 2 + fT, 0, z1, w / 2 + fT + aw, h + fT + aw, z2, WD, { grain: true });
      S.boxA(-w / 2 - fT - aw, h + fT, z1, w / 2 + fT + aw, h + fT + aw, z2, WD, { grain: true });
    }
  }
  S.finish();
  // leaf
  const lw = w - 0.008, lh = h - 0.006, lt = 0.04;
  const s = swing === 'left' ? 1 : -1;
  // pivot on the hinge line at the leaf's face on the swing side (+z), like real butt hinges: open at 90° the
  // leaf stands inside the opening instead of cutting into the jamb. Leaf parts are built centred on its thickness.
  const piv = new THREE.Group();
  piv.position.set(-s * lw / 2 - s * 0.002, 0.003, lt / 2);
  const leaf = new THREE.Group(); leaf.position.z = -lt / 2; piv.add(leaf);
  const b = new B(leaf);
  b.box(lw, lh, lt, W, s * lw / 2, lh / 2, 0, { r: 0.003, seg: 2, grain: true });
  // hinges (3), black matte
  [0.25, lh / 2, lh - 0.25].forEach((y) => b.cyl(0.009, 0.1, BM, 0, y, lt / 2 - 0.003, { seg: 8 }));
  // lever handles both faces, free edge, at 1.0 m
  const hx = s * (lw - 0.06);
  for (const f of [1, -1]) {
    b.cyl(0.026, 0.008, BM, hx, 1.0, f * (lt / 2 + 0.004), { rx: Math.PI / 2, seg: 16 });
    b.box(0.12, 0.016, 0.018, BM, hx - s * 0.05, 1.0, f * (lt / 2 + 0.022), { r: 0.005 });
    b.box(0.02, 0.016, 0.03, BM, hx, 1.0, f * (lt / 2 + 0.016), { r: 0.005 });
  }
  b.finish();
  g.add(piv);
  // plastic wrap toggle (off by default)
  const wrapMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.06, metalness: 0, transparent: true, opacity: 0.1, envMapIntensity: 1.6, depthWrite: false });
  const wrap = new THREE.Mesh(new THREE.PlaneGeometry(lw + 0.003, lh), wrapMat);
  wrap.position.set(s * lw / 2, lh / 2, lt / 2 + 0.002);
  wrap.visible = !!opts.wrap;
  leaf.add(wrap);
  A.setWrap = (v) => { wrap.visible = !!v; };
  A.wrap = !!opts.wrap;
  // the levers (3.1 cm proud of each face, at 1 m) count too: past 90° the room-side one would hit the wall first
  const knobs = [];
  for (const kz of [0.031, -lt - 0.031]) for (const kx of [hx - s * 0.11, hx - s * 0.05, hx + s * 0.01]) knobs.push({ x: kx, y: 1.0, z: kz });
  const op = swingOpener({ piv, sign: -s, x0: s > 0 ? 0 : -lw, x1: s > 0 ? lw : 0, y0: 0, y1: lh, z0: -lt, z1: 0, knobs }, { maxDeg: openDeg });
  register(A, 'door', 'Door', piv, op);
  piv.userData.opener = 'door';
  return A;
}

// =====================================================================================
// 3 · WINDOW (tall black awning)
// =====================================================================================
export function makeWindowTall(M, opts = {}) {
  const w = opts.w ?? 0.6, h = opts.h ?? 1.73, sill = opts.sill ?? 0.53, fd = 0.08, bar = 0.04;
  const BK = mk(M, 'blackMetal', 'blackMatte'), FR = mk(M, 'frostedGlass'), DK = mk(M, 'darkGlass');
  const A = newAsset({ w, d: fd, h: h + sill }, [{ x1: -w / 2, z1: -fd / 2, x2: w / 2, z2: fd / 2 }]);
  A.sill = sill;
  const g = A.group, S = new B(g);
  const y0 = sill, y1 = sill + h;
  S.boxA(-w / 2, y0, -fd / 2, -w / 2 + bar, y1, fd / 2, BK, { r: 0.002 });
  S.boxA(w / 2 - bar, y0, -fd / 2, w / 2, y1, fd / 2, BK, { r: 0.002 });
  S.boxA(-w / 2, y0, -fd / 2, w / 2, y0 + bar, fd / 2, BK, { r: 0.002 });
  S.boxA(-w / 2, y1 - bar, -fd / 2, w / 2, y1, fd / 2, BK, { r: 0.002 });
  const ym = y0 + (h) * 0.64;                       // transom between fixed lower and top sash
  S.boxA(-w / 2, ym - 0.02, -fd / 2, w / 2, ym + 0.02, fd / 2, BK, { r: 0.002 });
  // sill board (white) inside
  S.boxA(-w / 2 - 0.02, y0 - 0.025, -fd / 2, w / 2 + 0.02, y0, fd / 2 + 0.05, mk(M, 'whiteMatte'), { r: 0.003 });
  // frosted lower pane
  S.boxA(-w / 2 + bar, y0 + bar, -0.004, w / 2 - bar, ym - 0.02, 0.004, FR, { r: 0.001 });
  S.finish();
  // top awning sash: hinged along top edge, tilts outward (-z)
  const sw = w - 2 * bar - 0.006, sh = y1 - bar - (ym + 0.02) - 0.004, st = 0.035, sb = 0.025;
  const piv = new THREE.Group();
  piv.position.set(0, y1 - bar - 0.002, -fd / 2 + 0.03);
  const b = new B(piv);
  b.box(sw, sb, st, BK, 0, -sb / 2, 0, { r: 0.002 });
  b.box(sw, sb, st, BK, 0, -sh + sb / 2, 0, { r: 0.002 });
  b.box(sb, sh, st, BK, -sw / 2 + sb / 2, -sh / 2, 0, { r: 0.002 });
  b.box(sb, sh, st, BK, sw / 2 - sb / 2, -sh / 2, 0, { r: 0.002 });
  b.box(sw - 2 * sb, sh - 2 * sb, 0.006, DK, 0, -sh / 2, 0, { r: 0.001 });
  b.finish();
  g.add(piv);
  const op = opener((e) => { piv.rotation.x = THREE.MathUtils.degToRad(38) * e; });  // bottom edge swings out (-z)
  register(A, 'sash', 'Window', piv, op);
  piv.userData.opener = 'sash';
  return A;
}

// =====================================================================================
// 4 · BATHROOM INTERIOR
// =====================================================================================
export function makeBathroom(M, opts = {}) {
  const w = opts.w ?? 1.45, d = opts.d ?? 1.7, H = opts.ceilingH ?? 2.4, screen = !!opts.screen;
  const TL = mk(M, 'bathTile'), CER = mk(M, 'ceramic', 'whiteGloss'), BM = mk(M, 'blackMatte', 'blackMetal'), CH = mk(M, 'chrome'), MI = mk(M, 'mirror');
  const GL = mk(M, 'clearGlass'), EM = mk(M, 'emissiveWarm');
  const A = newAsset({ w, d, h: H }, [{ x1: -w / 2, z1: -d / 2, x2: w / 2, z2: d / 2 }]);
  const g = A.group, S = new B(g);
  const t = 0.012, hw = w / 2, hd = d / 2;
  // tiles: floor, left, right, back
  S.boxA(-hw, 0, -hd, hw, t, hd, TL, { r: 0.001 });
  S.boxA(-hw, t, -hd, -hw + t, H, hd, TL, { r: 0.001 });
  S.boxA(hw - t, t, -hd, hw, H, hd, TL, { r: 0.001 });
  S.boxA(-hw + t, t, -hd, hw - t, H, -hd + t, TL, { r: 0.001 });
  // linear drain at foot of back wall
  const dx = -0.3, dl = 0.8;
  S.boxA(dx - dl / 2, t, -hd + 0.07, dx + dl / 2, t + 0.003, -hd + 0.10, CH, { r: 0.0008 });
  S.boxA(dx - dl / 2 + 0.02, t + 0.003, -hd + 0.078, dx + dl / 2 - 0.02, t + 0.0035, -hd + 0.092, BM, { r: 0.0004 });
  // ---- shower (black matte) on back wall, left half ----
  const sx = -0.30, zb = -hd + t;
  S.cyl(0.011, 0.30, BM, sx, 2.05, zb + 0.15, { rx: Math.PI / 2, seg: 10 });                    // arm
  S.box(0.25, 0.012, 0.25, BM, sx, 2.05, zb + 0.34, { r: 0.004, rx: THREE.MathUtils.degToRad(-8) }); // square rain head
  S.cyl(0.012, 1.2, BM, sx, 1.4, zb + 0.03, { seg: 10 });                                        // slide rail
  S.box(0.05, 0.07, 0.05, BM, sx, 1.45, zb + 0.06, { r: 0.012 });                                // hand shower holder
  S.cyl(0.016, 0.2, BM, sx, 1.52, zb + 0.065, { seg: 10 });                                      // hand shower
  const hose = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 1.38, 0.05), new THREE.Vector3(0.05, 1.2, 0.09), new THREE.Vector3(0.06, 1.0, 0.07), new THREE.Vector3(0.01, 0.92, 0.04)]);
  S.add(new THREE.TubeGeometry(hose, 16, 0.006, 6, false), BM, sx, 0, zb);
  S.box(0.12, 0.06, 0.05, BM, sx, 1.05, zb + 0.03, { r: 0.012 });                               // mixer body
  S.box(0.09, 0.014, 0.014, BM, sx + 0.05, 1.05, zb + 0.09, { r: 0.005 });                      // lever
  if (screen) {
    const gm = GL.clone(); gm.transparent = true; gm.opacity = Math.min(gm.opacity ?? 0.2, 0.25);
    S.boxA(0.2 - 0.004, t, -hd, 0.2 + 0.004, 2.0, -hd + 0.9, gm, { r: 0.001 });
  }
  // ---- WC on right wall, cistern against the wall, bowl pointing into the room ----
  const wc = new B(new THREE.Group()), wg = wc.g;
  wc.box(0.34, 0.40, 0.46, CER, 0, 0.20, 0.0, { r: 0.06, seg: 3 });        // pedestal+bowl body
  wc.box(0.37, 0.05, 0.52, CER, 0, 0.425, 0.03, { r: 0.022, seg: 3 });     // seat + lid
  wc.box(0.38, 0.42, 0.18, CER, 0, 0.62, -0.30, { r: 0.015, seg: 2 });      // cistern (top 0.83)
  wc.cyl(0.02, 0.012, CH, 0, 0.84, -0.30, {});
  wc.finish();
  wg.rotation.y = -Math.PI / 2;                                             // cistern (local -z) to the right wall (+x)
  wg.position.set(hw - t - 0.39, 0, -0.35);
  g.add(wg);
  // ---- basin: wall-hung angular trough on right wall nearest the door ----
  const bz = 0.45;
  const bg = new THREE.Group(); const bb = new B(bg);
  bb.box(0.55, 0.14, 0.38, CER, 0, 0, 0, { r: 0.02, seg: 2 });
  bb.box(0.46, 0.012, 0.30, mk(M, 'whiteGloss', 'ceramic'), 0, 0.066, 0.0, { r: 0.004 });
  bb.cyl(0.026, 0.006, BM, 0, 0.074, 0.03, {});
  bb.cyl(0.011, 0.14, BM, 0, 0.1, -0.15, {});
  bb.box(0.015, 0.015, 0.07, BM, 0, 0.17, -0.12, { r: 0.004 });
  bb.finish();
  bg.rotation.y = -Math.PI / 2; bg.position.set(hw - t - 0.19, 0.82, bz);
  g.add(bg);
  S.box(0.05, 0.12, 0.05, CER, hw - t - 0.03, 0.72, bz, { r: 0.01 });
  // mirror above basin, frameless, slightly rounded
  S.box(0.012, 1.0, 0.42, MI, hw - t - 0.006, 1.62, bz, { r: 0.005 });
  // downlight (square black trim)
  const dl_ = new B(g);
  dl_.box(0.11, 0.008, 0.11, BM, 0, H - 0.004, -0.1, { r: 0.002 });
  dl_.box(0.075, 0.004, 0.075, EM, 0, H - 0.009, -0.1, { r: 0.001 });
  dl_.finish();
  S.finish();
  A.downlight = { x: 0, z: -0.1, y: H };
  return A;
}

// =====================================================================================
// 5 · SPLIT AC
// =====================================================================================
export function makeSplitAC(M, opts = {}) {
  const w = 0.85, h = 0.28, dd = 0.20, y = opts.y ?? 2.05;
  const WM = mk(M, 'whiteGloss', 'whiteMatte'), BM = mk(M, 'blackMatte', 'blackMetal'), EM = mk(M, 'emissiveWarm');
  const A = newAsset({ w, d: dd, h: y + h }, [{ x1: -w / 2, z1: -dd / 2, x2: w / 2, z2: dd / 2 }]);
  const S = new B(A.group);
  S.box(w, h, dd, WM, 0, y + h / 2, 0, { r: 0.03, seg: 3 });
  S.box(w - 0.06, 0.025, 0.012, BM, 0, y + 0.065, dd / 2 - 0.02, { r: 0.004 });                       // outlet vent
  S.box(w - 0.1, 0.004, 0.002, BM, 0, y + 0.115, dd / 2 - 0.002, { r: 0.001 });                         // panel line
  S.box(0.05, 0.014, 0.003, EM, w / 2 - 0.1, y + 0.17, dd / 2 - 0.003, { r: 0.002 });                   // display
  S.box(0.012, 0.012, 0.003, EM, w / 2 - 0.145, y + 0.17, dd / 2 - 0.003, { r: 0.002 });
  S.finish();
  return A;
}

// =====================================================================================
// 6 · DOWNLIGHT
// =====================================================================================
export function makeDownlight(M, opts = {}) {
  const dia = opts.d ?? 0.09, y = opts.y ?? 2.4;
  const A = newAsset({ w: dia, d: dia, h: y }, []);
  const WM = mk(M, 'whiteMatte'), EM = mk(M, 'emissiveWarm');
  const b = new B(A.group);
  const ring = new THREE.RingGeometry(dia * 0.4, dia / 2, 32); ring.rotateX(Math.PI / 2);
  b.add(ring, WM, 0, y - 0.001, 0);
  const wall = new THREE.CylinderGeometry(dia * 0.4, dia * 0.36, 0.03, 24, 1, true);
  b.add(wall, WM, 0, y + 0.014, 0);
  const disc = new THREE.CircleGeometry(dia * 0.37, 24); disc.rotateX(Math.PI / 2);
  b.add(disc, EM, 0, y + 0.004, 0);
  b.finish();
  return A;
}

// =====================================================================================
// 7 · SWITCH PLATE
// =====================================================================================
export function makeSwitchPlate(M, opts = {}) {
  const gang = opts.gang ?? 1, kind = opts.kind || 'switch', y = opts.y ?? 1.2, s = 0.086, gap = 0.002, th = 0.008;
  const BM = mk(M, 'blackMatte'), BK = mk(M, 'blackMetal', 'blackMatte');
  const tw = gang * s + (gang - 1) * gap;
  const A = newAsset({ w: tw, d: th, h: y + s }, [{ x1: -tw / 2, z1: -0.004, x2: tw / 2, z2: th }]);
  const dark = new THREE.MeshStandardMaterial({ color: 0x050505, roughness: 0.8 });
  const b = new B(A.group);
  for (let i = 0; i < gang; i++) {
    const cx = -tw / 2 + s / 2 + i * (s + gap);
    b.box(s, s, th, BM, cx, y + s / 2, th / 2, { r: 0.004, seg: 2 });
    if (kind === 'switch') {
      b.box(0.034, 0.05, 0.005, BK, cx, y + s / 2, th + 0.002, { r: 0.003 });
    } else {
      b.box(0.058, 0.058, 0.002, BK, cx, y + s / 2, th + 0.0005, { r: 0.004 });
      [-0.0095, 0.0095].forEach((dxx) => b.cyl(0.0035, 0.002, dark, cx + dxx, y + s / 2 + 0.002, th + 0.0016, { rx: Math.PI / 2, seg: 8 }));
      b.cyl(0.0035, 0.002, dark, cx, y + s / 2 - 0.016, th + 0.0016, { rx: Math.PI / 2, seg: 8 });
    }
  }
  b.finish();
  return A;
}
