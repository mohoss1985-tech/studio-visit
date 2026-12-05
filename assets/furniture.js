// Studio Walkthrough · B1 furniture. make<Name>(M, opts) -> Asset  (see DESIGN_SPEC §8)
// Origin = footprint centre on the floor, front faces +z. Units: metres.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { swingOpener } from '../engine/doors.js';

/* ------------------------------------------------------------------ materials */
const FALLBACK = {
  whiteMatte: ['#F1EFEA', 0.7, 0], whiteLaminate: ['#ECEAE4', 0.55, 0], whiteGloss: ['#F4F3F0', 0.2, 0],
  greyLaminate: ['#8E9094', 0.6, 0], fabricDarkGrey: ['#3F4144', 0.95, 0], fabricLinen: ['#CFC7B8', 0.95, 0],
  sheetWhite: ['#F2F0EA', 0.95, 0], oakLight: ['#D1AE82', 0.55, 0], blackMetal: ['#1F2022', 0.45, 0.8],
  blackMatte: ['#1B1B1D', 0.6, 0], rubberBlack: ['#121214', 0.85, 0], chrome: ['#C8CACC', 0.25, 1],
  ceramic: ['#EDE9E1', 0.2, 0], screenBlack: ['#060608', 0.15, 0], plant: ['#4E6B3B', 0.7, 0],
  emissiveWarm: ['#FFD9A8', 1, 0], artPrint: ['#EEE8DE', 0.8, 0],
};
const _fb = new Map();
function mats(M = {}) {
  return new Proxy(M, {
    get(t, k) {
      if (t[k]) return t[k];
      if (typeof k !== 'string') return undefined;
      if (!_fb.has(k)) {
        const f = FALLBACK[k] || ['#CCCCCC', 0.7, 0];
        _fb.set(k, new THREE.MeshStandardMaterial({ color: f[0], roughness: f[1], metalness: f[2] }));
      }
      return _fb.get(k);
    },
  });
}
const _loc = new Map();
function std(color, rough = 0.9, extra = {}) {
  const k = color + '|' + rough + '|' + JSON.stringify(extra);
  if (!_loc.has(k)) _loc.set(k, new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0, ...extra }));
  return _loc.get(k);
}
const CLOTHES = ['#6A6A6E', '#C9CCD0', '#2F4B3A', '#2B3A56', '#D1AE82', '#8A7F73', '#EEE8DE', '#A9764A'];

/* ------------------------------------------------------------------ helpers */
const tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), tmpE = new THREE.Euler(), tmpP = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
function rbGeo(w, h, d, r = 0.003, seg = 2) {
  const rr = Math.min(r, Math.min(w, h, d) / 2 - 1e-4);
  return new RoundedBoxGeometry(w, h, d, rr > 0.006 ? seg : 1, Math.max(rr, 1e-4));
}
/** Collects static geometry per material and merges it into one mesh per material. */
class Merger {
  constructor() { this.map = new Map(); }
  push(mat, geo, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    tmpM.compose(tmpP.set(x, y, z), tmpQ.setFromEuler(tmpE.set(rx, ry, rz)), one);
    geo.applyMatrix4(tmpM);
    if (geo.index) geo = geo.toNonIndexed();
    for (const k of Object.keys(geo.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') geo.deleteAttribute(k);
    if (!this.map.has(mat)) this.map.set(mat, []);
    this.map.get(mat).push(geo);
    return this;
  }
  /** box by bounds */
  bx(mat, x1, x2, y1, y2, z1, z2, r = 0.003, seg = 2) {
    return this.push(mat, rbGeo(x2 - x1, y2 - y1, z2 - z1, r, seg), (x1 + x2) / 2, (y1 + y2) / 2, (z1 + z2) / 2);
  }
  cyl(mat, rTop, rBot, h, x, y, z, rx = 0, ry = 0, rz = 0, seg = 10) {
    return this.push(mat, new THREE.CylinderGeometry(rTop, rBot, h, seg), x, y, z, rx, ry, rz);
  }
  build(parent, name = '') {
    const out = [];
    for (const [mat, geos] of this.map) {
      const g = geos.length === 1 ? geos[0] : mergeGeometries(geos, false);
      const m = new THREE.Mesh(g, mat); m.name = name; parent.add(m); out.push(m);
    }
    this.map.clear();
    return out;
  }
}
const ease = (u) => 1 - Math.pow(1 - u, 3);
/** Animated opener: apply(e) with e in 0..1 (eased). 0.6 s ease-out by default. */
function makeOpener(apply, dur = 0.6) {
  let t = 0, target = 0, raf = 0, last = 0;
  const raq = typeof requestAnimationFrame === 'function';
  const tick = (now) => {
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000)); last = now;
    const step = dt / dur;
    if (Math.abs(target - t) <= step) t = target; else t += Math.sign(target - t) * step;
    apply(ease(t));
    raf = t !== target ? requestAnimationFrame(tick) : 0;
  };
  const go = (v) => {
    target = v;
    if (!raq) { t = v; apply(ease(t)); return; }
    if (!raf) { last = performance.now(); raf = requestAnimationFrame(tick); }
  };
  const o = {
    open() { go(1); }, close() { go(0); }, toggle() { go(target ? 0 : 1); },
    snap(v) { target = t = v ? 1 : 0; apply(ease(t)); },
    get isOpen() { return target === 1; },
    get t() { return t; },
  };
  apply(0);
  return o;
}
function combine(...os) {
  return {
    open() { os.forEach((o) => o.open()); }, close() { os.forEach((o) => o.close()); },
    toggle() { (os.every((o) => o.isOpen) ? this.close : this.open).call(this); },
    snap(v) { os.forEach((o) => o.snap(v)); },
    get isOpen() { return os.every((o) => o.isOpen); },
  };
}
function mulberry(seed) { let a = seed >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
function canvasTex(w, h, draw, srgb = true) {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
function heightfield(xs, zs, fn) {
  const pos = [], uv = [], idx = [], nx = xs.length, nz = zs.length;
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    pos.push(xs[i], fn(xs[i], zs[j]), zs[j]);
    uv.push((xs[i] - xs[0]) / (xs[nx - 1] - xs[0]), (zs[j] - zs[0]) / (zs[nz - 1] - zs[0]));
  }
  for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const a = j * nx + i, b = a + 1, c = a + nx, d = c + 1;
    idx.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}
function axis(a, b, step, dense = []) { // 1D sample list, denser inside the `dense` [lo,hi,step] ranges
  const s = new Set();
  for (let v = a; v <= b + 1e-9; v += step) s.add(+v.toFixed(4));
  for (const [lo, hi, st] of dense) for (let v = lo; v <= hi + 1e-9; v += st) s.add(+v.toFixed(4));
  s.add(a); s.add(b);
  return [...s].filter((v) => v >= a - 1e-9 && v <= b + 1e-9).sort((p, q) => p - q);
}
function baseAsset(group, size, footprint) {
  return { group, size, footprint, openers: {}, interactive: [] };
}
const DOOR_OPEN_DEG = 100;   // wardrobe doors swing up to 100° when nothing is in the way

/* ------------------------------------------------------------------ hinged wardrobe (shared) */
function hingedWardrobe(M, o) {
  const m = mats(M);
  const { w, d, h, plinthH } = o;
  const body = m[o.bodyKey || 'whiteLaminate'], doorM = m[o.doorKey || 'whiteMatte'];
  const t = 0.016, dt = 0.018, gap = 0.003;
  const dd = d - dt - gap;                // carcass depth
  const zBack = -d / 2, zCF = zBack + dd; // carcass front
  const group = new THREE.Group();
  const mg = new Merger();
  const y0 = plinthH, y1 = h - 0.004;
  // carcass
  mg.bx(body, -w / 2, -w / 2 + t, y0, h - 0.004, zBack, zCF, 0.002);
  mg.bx(body, w / 2 - t, w / 2, y0, h - 0.004, zBack, zCF, 0.002);
  mg.bx(body, -w / 2 + t, w / 2 - t, h - 0.004 - t, h - 0.004, zBack, zCF, 0.002);
  mg.bx(body, -w / 2 + t, w / 2 - t, y0, y0 + t, zBack, zCF, 0.002);
  mg.bx(body, -w / 2 + t, w / 2 - t, y0 + t, h - 0.004 - t, zBack, zBack + 0.004, 0.0005, 1);
  // plinth: dark recessed band + two feet read as shadow
  mg.bx(m.rubberBlack, -w / 2 + 0.02, w / 2 - 0.02, 0, y0, zBack + 0.03, zCF - 0.035, 0.002);
  const ctx = { mg, m, inL: -w / 2 + t, inR: w / 2 - t, inW: w - 2 * t, yB: y0 + t, yT: h - 0.004 - t, zBack: zBack + 0.004, zFront: zCF, dd, body, rand: mulberry(o.seed || 7) };
  o.interior(ctx);
  mg.build(group, 'carcass');

  // doors: hinge on each outer edge at the front face; the leaf sits just behind it and swings out to +z
  const dw = (w - 0.002) / 2 - gap / 2, dh = y1 - (y0 + 0.003);
  const doors = [], specs = [];
  const hand = o.handle || 'bar';
  for (const side of [-1, 1]) { // -1 left, +1 right
    const piv = new THREE.Group();
    piv.position.set(side * (w / 2 - 0.001), 0, d / 2);
    const leaf = new THREE.Group(); leaf.position.z = -dt / 2; piv.add(leaf);   // leaf parts below are centred on its thickness
    const dm = new Merger();
    const x0 = side < 0 ? 0 : -dw, x1 = side < 0 ? dw : 0;
    dm.bx(doorM, x0, x1, y0 + 0.003, y1, -dt / 2, dt / 2, 0.003, 2);
    const hx = side < 0 ? dw - 0.045 : -dw + 0.045;
    if (hand === 'bar') {
      const hy = 0.95;
      dm.cyl(m.blackMetal, 0.006, 0.006, 0.26, hx, hy, dt / 2 + 0.03, 0, 0, 0, 8);
      dm.cyl(m.blackMetal, 0.005, 0.005, 0.03, hx, hy + 0.11, dt / 2 + 0.014, Math.PI / 2, 0, 0, 8);
      dm.cyl(m.blackMetal, 0.005, 0.005, 0.03, hx, hy - 0.11, dt / 2 + 0.014, Math.PI / 2, 0, 0, 8);
    } else { // top bar for low PLATSA doors
      const hy = y1 - 0.2;
      dm.cyl(m.chrome, 0.005, 0.005, 0.16, hx, hy, dt / 2 + 0.024, 0, 0, 0, 8);
      dm.cyl(m.chrome, 0.004, 0.004, 0.024, hx, hy + 0.065, dt / 2 + 0.012, Math.PI / 2, 0, 0, 8);
      dm.cyl(m.chrome, 0.004, 0.004, 0.024, hx, hy - 0.065, dt / 2 + 0.012, Math.PI / 2, 0, 0, 8);
    }
    // visible hinge cups/knuckles on the back of the outer edge
    const hys = h > 1.6 ? [0.25, 1.0, 1.75] : [0.2, h - 0.2];
    for (const hy of hys) {
      dm.cyl(m.chrome, 0.0065, 0.0065, 0.04, side * -0.0, hy, -dt / 2 - 0.002, 0, 0, 0, 8);
      dm.bx(m.chrome, Math.min(0, side * -0.03), Math.max(0, side * -0.03), hy - 0.02, hy + 0.02, -dt / 2 - 0.004, -dt / 2, 0.001, 1);
    }
    dm.build(leaf, 'door');
    group.add(piv); doors.push(piv);
    // left leaf spans +x from its hinge and opens with a negative turn, the right one mirrors it
    specs.push({ piv, sign: side, x0: side < 0 ? 0 : -dw, x1: side < 0 ? dw : 0, y0: y0 + 0.003, y1, z0: -dt, z1: 0 });
  }
  const oL = swingOpener(specs[0], { maxDeg: DOOR_OPEN_DEG }), oR = swingOpener(specs[1], { maxDeg: DOOR_OPEN_DEG });
  const a = baseAsset(group, { w, d, h }, [{ x1: -w / 2, z1: -d / 2, x2: w / 2, z2: d / 2 }]);
  a.openers = { left: oL, right: oR, both: combine(oL, oR) };
  a.interactive = [
    { object: doors[0], label: o.label + ' (left door)', opener: 'left' },
    { object: doors[1], label: o.label + ' (right door)', opener: 'right' },
  ];
  a.group.name = o.name;
  return a;
}

function folded(mg, rand, x, y, z, w, dpt, n, palette = CLOTHES) {
  let yy = y;
  for (let i = 0; i < n; i++) {
    const ht = 0.032 + rand() * 0.02, col = palette[Math.floor(rand() * palette.length)];
    const ww = w * (0.93 + rand() * 0.07), dx = (rand() - 0.5) * 0.012;
    mg.push(std(col, 0.95), rbGeo(ww, ht, dpt, 0.012, 1), x + dx, yy + ht / 2, z + (rand() - 0.5) * 0.01, 0, (rand() - 0.5) * 0.06, 0);
    yy += ht;
  }
  return yy;
}

/* ------------------------------------------------------------------ 1 · PAX (C2) */
export function makeWardrobePAX(M, opts = {}) {
  const { w = 1.0, d = 0.58, h = 2.01, color = 'white' } = opts;
  const doorKey = { white: 'whiteMatte', grey: 'greyLaminate', oak: 'oakLight' }[color] || 'whiteMatte';
  return hingedWardrobe(M, {
    w, d, h, plinthH: 0.06, doorKey, handle: 'bar', label: 'Wardrobe C2', name: 'WardrobePAX', seed: 11,
    interior({ mg, m, inL, inR, inW, yT, yB, zBack, zFront, dd, body, rand }) {
      const zc = (zBack + zFront) / 2;
      // top shelf and bottom shelf
      const yTop = yT - 0.28, yBot = yB + 0.36;
      mg.bx(body, inL, inR, yTop - 0.016, yTop, zBack, zFront - 0.012, 0.002);
      mg.bx(body, inL, inR, yBot - 0.016, yBot, zBack, zFront - 0.012, 0.002);
      // rail
      const yR = yTop - 0.075;
      mg.cyl(m.chrome, 0.0125, 0.0125, inW, 0, yR, zc, 0, 0, Math.PI / 2, 12);
      mg.bx(m.chrome, inL, inL + 0.02, yR - 0.02, yR + 0.02, zc - 0.02, zc + 0.02, 0.003);
      mg.bx(m.chrome, inR - 0.02, inR, yR - 0.02, yR + 0.02, zc - 0.02, zc + 0.02, 0.003);
      // hangers + clothes, thin in x, wide in z
      const n = 9, span = inW - 0.1;
      for (let i = 0; i < n; i++) {
        const x = inL + 0.05 + (i + 0.5) * span / n + (rand() - 0.5) * 0.01;
        const col = std(CLOTHES[i % CLOTHES.length], 0.95);
        const longCoat = i % 4 === 1, len = longCoat ? 0.95 : 0.55 + rand() * 0.2, wid = 0.40 + rand() * 0.05;
        const yTopCloth = yR - 0.1;
        mg.push(col, rbGeo(0.036 + rand() * 0.012, len, wid, 0.016, 1), x, yTopCloth - len / 2, zc, 0, 0, 0);
        mg.cyl(m.chrome, 0.0018, 0.0018, 0.04, x, yR - 0.005, zc, 0, 0, 0, 5);
        mg.bx(m.chrome, x - 0.002, x + 0.002, yR - 0.085, yR - 0.075, zc - wid / 2 + 0.03, zc + wid / 2 - 0.03, 0.001, 1);
        mg.push(m.chrome, new THREE.CylinderGeometry(0.002, 0.002, 0.2, 4), x, yR - 0.044, zc - 0.1, 0.5, 0, 0);
        mg.push(m.chrome, new THREE.CylinderGeometry(0.002, 0.002, 0.2, 4), x, yR - 0.044, zc + 0.1, -0.5, 0, 0);
      }
      // bottom area: folded stacks on the bottom shelf, boxes at floor
      folded(mg, rand, inL + 0.2, yBot, zc - 0.03, 0.30, 0.38, 5);
      folded(mg, rand, inR - 0.2, yBot, zc - 0.03, 0.30, 0.38, 4);
      mg.push(std('#B9AE9B', 0.9), rbGeo(0.4, 0.22, 0.42, 0.02, 3), 0, yB + 0.11, zc - 0.03);
      // top shelf: a box and folded items
      mg.push(std('#D8D1C4', 0.9), rbGeo(0.28, 0.17, 0.36, 0.01, 2), inL + 0.2, yTop + 0.085, zc);
      folded(mg, rand, inR - 0.22, yTop, zc, 0.30, 0.36, 3);
    },
  });
}

/* ------------------------------------------------------------------ 2 · PLATSA (C1) */
export function makeWardrobePLATSA(M, opts = {}) {
  const { w = 1.2, d = 0.42, h = 1.23 } = opts;
  return hingedWardrobe(M, {
    w, d, h, plinthH: 0.04, doorKey: 'whiteMatte', handle: 'top', label: 'Wardrobe C1', name: 'WardrobePLATSA', seed: 5,
    interior({ mg, m, inL, inR, yT, yB, zBack, zFront, body, rand }) {
      const zc = (zBack + zFront) / 2;
      const n = 3, hh = (yT - yB) / n;
      const shelves = [yB + hh, yB + 2 * hh];
      for (const y of shelves) mg.bx(body, inL, inR, y - 0.016, y, zBack, zFront - 0.012, 0.002);
      const levels = [yB, ...shelves.map((y) => y)];
      // centre divider in the top compartment only
      mg.bx(body, -0.008, 0.008, shelves[1], yT, zBack, zFront - 0.012, 0.002);
      levels.forEach((y, k) => {
        const zz = zc - 0.01;
        if (k === 0) {
          folded(mg, rand, inL + 0.16, y, zz, 0.26, 0.30, 5);
          mg.push(m.oakLight, rbGeo(0.34, 0.24, 0.30, 0.02, 3), 0.05, y + 0.12, zz);       // basket
          mg.bx(m.rubberBlack, -0.12, 0.22, y + 0.14, y + 0.145, zz + 0.148, zz + 0.153, 0.0005, 1);
          folded(mg, rand, inR - 0.12, y, zz, 0.22, 0.30, 6);
        } else if (k === 1) {
          folded(mg, rand, inL + 0.2, y, zz, 0.30, 0.31, 4);
          folded(mg, rand, 0.0, y, zz, 0.30, 0.31, 6);
          folded(mg, rand, inR - 0.2, y, zz, 0.30, 0.31, 3);
        } else {
          folded(mg, rand, inL + 0.2, y, zz, 0.30, 0.31, 4);
          mg.push(std('#C9C0AE', 0.9), rbGeo(0.28, 0.2, 0.3, 0.015, 2), inR - 0.2, y + 0.1, zz);
        }
      });
    },
  });
}

/* ------------------------------------------------------------------ 3 · MALM bed */
export function makeBedMALM(M, opts = {}) {
  const { w = 1.76, l = 2.09, mattress = [1.6, 2.0], headH = 1.0, sideH = 0.38 } = opts;
  const m = mats(M);
  const group = new THREE.Group(); group.name = 'BedMALM';
  const mg = new Merger();
  const wh = m.whiteMatte, hb = 0.03, rt = 0.025, y0 = 0.05;
  const zH = -l / 2, zF = l / 2;
  // dark inset base + corner legs (frame floats 5 cm on a recessed plinth, no floating parts)
  mg.bx(m.rubberBlack, -w / 2 + 0.07, w / 2 - 0.07, 0, y0 + 0.01, zH + 0.07, zF - 0.07, 0.003);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    mg.bx(wh, sx * (w / 2 - 0.03) - 0.025, sx * (w / 2 - 0.03) + 0.025, 0, y0 + 0.01, sz * (l / 2 - 0.03) - 0.025, sz * (l / 2 - 0.03) + 0.025, 0.003);
  }
  mg.bx(wh, -w / 2, w / 2, y0, headH, zH, zH + hb, 0.004);              // headboard
  mg.bx(wh, -w / 2, -w / 2 + rt, y0, sideH, zH + hb, zF, 0.004);        // side rails
  mg.bx(wh, w / 2 - rt, w / 2, y0, sideH, zH + hb, zF, 0.004);
  mg.bx(wh, -w / 2 + rt, w / 2 - rt, y0, sideH, zF - rt, zF, 0.004);    // foot rail
  mg.bx(m.oakLight, -w / 2 + rt, w / 2 - rt, 0.245, 0.265, zH + hb, zF - rt, 0.003); // slat deck
  // mattress, sheet-white, sits on the deck
  const mW = mattress[0], mL = mattress[1], mT = 0.2, mY0 = 0.265, top = mY0 + mT;
  const mz0 = zH + hb + 0.012, mzc = mz0 + mL / 2;
  mg.push(m.sheetWhite, rbGeo(mW, mT, mL, 0.045, 4), 0, mY0 + mT / 2, mzc);
  mg.build(group, 'frame');

  // soft bedding. The drape is 11.5 cm wide at most and ends 2 cm past the frame, so a mattress nearly as
  // wide as the frame (180 on 185) does not hang its duvet into the wall or a wardrobe next to the bed.
  const hx = mW / 2, hzF = mz0 + mL;
  const kx = Math.max(0.3, Math.min(1, (w / 2 - hx + 0.02) / 0.115)), kz = Math.max(0.3, Math.min(1, (zF - hzF + 0.02) / 0.115));
  const ox = 0.12 * kx, oz = 0.115 * kz, fx = Math.min(0.012, 0.012 * kx * 1.5);
  const sx = axis(-hx - ox, hx + ox, 0.075, [[-hx - ox, -hx + 0.06, fx], [hx - 0.06, hx + ox, fx]]);
  const prof = [[0.12, top + 0.045], [0.0, top + 0.02], [-0.04, 0.43], [-0.065, 0.405], [-0.085, 0.4], [-0.1, 0.33], [-0.115, 0.25]];
  const profile = (s) => {
    if (s >= prof[0][0]) return prof[0][1];
    for (let i = 0; i < prof.length - 1; i++) {
      const [s0, y0p] = prof[i], [s1, y1p] = prof[i + 1];
      if (s <= s0 && s >= s1) return y0p + (y1p - y0p) * sstep(0, 1, (s0 - s) / (s0 - s1));
    }
    return prof[prof.length - 1][1];
  };
  const dk = (v, k) => (v < 0 ? v / k : v);   // outside the mattress: stretch the distance so the drape fits
  const ds = (x, z) => Math.min(dk(hx - Math.abs(x), kx), dk(hzF - z, kz));
  const zd0 = -0.45, zsd = axis(zd0, hzF + oz, 0.075, [[hzF - 0.06, hzF + oz, fx], [zd0, zd0 + 0.1, 0.02]]);
  const fold = (x, z) => {
    const inner = sstep(0.0, 0.12, ds(x, z)) * sstep(zd0, zd0 + 0.1, z) ;
    return inner * (0.011 * Math.sin(x * 8.5 + z * 3.1) + 0.008 * Math.sin(z * 10.5 - x * 4.2 + 1.3) + 0.006 * Math.sin(x * 19 + 2 * z));
  };
  const duvetY = (x, z) => {
    let y = profile(ds(x, z)) + fold(x, z);
    const e = z - zd0;
    y += 0.03 * Math.exp(-Math.pow((e - 0.035) / 0.03, 2)) - 0.03 * (1 - sstep(0, 0.03, e)) * 0 ;
    y -= 0.045 * (1 - sstep(0, 0.07, e));
    return y;
  };
  const duvetM = m.sheetWhite.clone(); duvetM.side = THREE.DoubleSide;
  if (duvetM.color) duvetM.color.set('#F4F2ED');
  const duvet = new THREE.Mesh(heightfield(sx, zsd, duvetY), duvetM); duvet.name = 'duvet'; group.add(duvet);
  const throwZ0 = 0.5, zst = axis(throwZ0, hzF + oz, 0.07, [[hzF - 0.06, hzF + oz, fx], [throwZ0, throwZ0 + 0.08, 0.02]]);
  const throwM = std('#8D9095', 1, { side: THREE.DoubleSide });
  const throwY = (x, z) => {
    const s = ds(x, z);
    const base = profile(s + 0.014) + fold(x * 1.1, z * 0.9 + 1) * 0.8;
    const own = base + 0.01 * sstep(0, 0.05, z - throwZ0) + 0.006 + 0.006 * Math.sin(x * 11 + z * 5) * sstep(0, 0.12, s);
    // always lie at least 1.2 cm above the duvet, so the duvet's folds never poke through (flicker)
    return Math.max(own, duvetY(x, z) + 0.012 + 0.008 * sstep(0, 0.05, z - throwZ0));
  };
  const th = new THREE.Mesh(heightfield(sx, zst, throwY), throwM); th.name = 'throw'; group.add(th);
  // pillows
  const pillowM = m.sheetWhite;
  for (const sxn of [-1, 1]) {
    const g = new RoundedBoxGeometry(0.72, 0.15, 0.46, 6, 0.06);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i) / 0.36, v = p.getZ(i) / 0.23;
      p.setY(i, p.getY(i) * (1 - 0.32 * u * u * v * v) + 0.012 * (1 - u * u) * Math.sign(p.getY(i)));
      p.setX(i, p.getX(i) * (1 - 0.04 * v * v));
    }
    g.computeVertexNormals();
    const pm = new THREE.Mesh(g, pillowM); pm.name = 'pillow';
    pm.position.set(sxn * mW / 4, top + 0.07, mz0 + 0.3); pm.rotation.set(0.2, sxn * 0.04, 0); group.add(pm);
  }
  const a = baseAsset(group, { w, d: l, h: headH }, [{ x1: -w / 2, z1: -l / 2, x2: w / 2, z2: l / 2 }]);
  return a;
}

/* ------------------------------------------------------------------ 4 · FRIHETEN sofa-bed */
export function makeSofaFRIHETEN(M, opts = {}) {
  const { chaise = 'left' } = opts;
  const m = mats(M);
  const root = new THREE.Group(); root.name = 'SofaFRIHETEN';
  const g = new THREE.Group(); root.add(g); if (chaise === 'right') g.scale.x = -1;
  const F = m.fabricDarkGrey, SEAM = m.rubberBlack;
  const X0 = -1.15, X1 = 1.15, XC = -0.41, XA = 0.87, ZB = -0.755, ZM = 0.025, ZC = 0.755;
  const yS = 0.38, yP = 0.44, yBk = 0.66;
  const mg = new Merger();
  // static body
  mg.bx(F, XC, XA, 0.03, yS, ZB, -0.35, 0.025, 3);                 // rear block
  mg.bx(F, XA, X1, 0.03, yBk, ZB, ZM, 0.04, 3);                      // armrest
  mg.bx(F, X0, XA, yS, yBk, ZB, -0.60, 0.04, 3);                     // back rail (L along wall)
  mg.bx(F, XC, XA, yS, yP, ZB + 0.15, -0.35, 0.025, 3);              // rear seat pad
  // chaise shell (hollow storage well)
  mg.bx(F, X0, X0 + 0.045, 0.03, yS + 0.02, ZB, ZC, 0.012, 2);
  mg.bx(F, XC - 0.045, XC, 0.03, yS + 0.02, ZB, ZC, 0.012, 2);
  mg.bx(F, X0, XC, 0.03, yS + 0.02, ZC - 0.045, ZC, 0.012, 2);
  mg.bx(F, X0, XC, 0.03, yS + 0.02, ZB, ZB + 0.045, 0.012, 2);
  mg.bx(SEAM, X0 + 0.04, XC - 0.04, 0.03, 0.075, ZB + 0.04, ZC - 0.04, 0.004, 1); // well floor (dark)
  // feet shadow
  mg.bx(SEAM, X0 + 0.03, X1 - 0.03, 0.0, 0.032, ZB + 0.03, ZM + 0.0, 0.004);
  mg.bx(SEAM, X0 + 0.03, XC - 0.02, 0.0, 0.032, ZM, ZC - 0.03, 0.004);
  // seams (thin darker grooves)
  const seam = (x1, x2, y1, y2, z1, z2) => mg.bx(SEAM, x1, x2, y1, y2, z1, z2, 0.001, 1);
  seam(XA - 0.002, XA + 0.002, 0.05, yP, ZM - 0.001, ZM + 0.003);             // seat/armrest joint on front face
  seam(X1 - 0.001, X1 + 0.001, yS - 0.002, yS + 0.002, ZB + 0.04, ZM - 0.04);  // piping line on armrest outer face
  seam(XA, X1, yS + 0.18, yS + 0.182, ZM - 0.0, ZM + 0.002);
  seam(XC, XA, yS - 0.002, yS + 0.002, ZB + 0.001, ZB + 0.003);
  seam(X0 + 0.02, XA - 0.02, yBk - 0.03, yBk - 0.026, -0.601, -0.598);          // back rail edge piping
  seam(X0, XC, yS - 0.002, yS + 0.002, ZC - 0.002, ZC + 0.002);                 // chaise front piping line
  seam(X0 - 0.002, X0 + 0.002, 0.05, yS, ZC - 0.004, ZC + 0.002);
  seam(XC - 0.002, XC + 0.002, 0.05, yS, ZC - 0.004, ZC + 0.002);
  mg.build(g, 'body');

  // bed void + mattress deck (hidden until the seat slides out)
  const vm = new Merger();
  vm.bx(SEAM, XC + 0.002, XA - 0.002, 0.03, 0.25, -0.35, 0.25, 0.002, 1);
  vm.bx(F, XC + 0.004, XA - 0.004, 0.25, 0.36, -0.35, 0.25, 0.03, 3);
  // the bed deck reaches past the closed seat, so it only shows while the seat slides out (else it reads as a black step)
  const deckG = new THREE.Group(); deckG.name = 'deckGroup'; deckG.visible = false; g.add(deckG);
  vm.build(deckG, 'deck');

  // sliding seat unit (opener 'bed')
  const slider = new THREE.Group(); slider.name = 'seatSlider'; g.add(slider);
  const sm = new Merger();
  sm.bx(F, XC, XA, 0.03, yS, -0.35, ZM, 0.025, 3);
  sm.bx(F, XC + 0.003, XA - 0.003, yS, yP, -0.35, ZM, 0.028, 3);
  sm.bx(SEAM, XC, XA, yS - 0.003, yS + 0.002, ZM - 0.0, ZM + 0.003, 0.0008, 1);
  sm.bx(SEAM, XC - 0.001, XC + 0.002, 0.05, yP - 0.02, ZM - 0.002, ZM + 0.003, 0.0008, 1);
  sm.bx(SEAM, XC + 0.0, XA, yP - 0.002, yP + 0.0, -0.352, -0.349, 0.0005, 1);
  sm.build(slider, 'seat');
  // lid of the chaise (opener 'storage'), hinged on the outer long edge
  const lid = new THREE.Group(); lid.name = 'chaiseLid'; lid.position.set(X0, yS + 0.02, 0); g.add(lid);
  const lm = new Merger();
  lm.bx(F, 0.0, XC - X0, 0.0, 0.04, -0.60, ZC, 0.02, 3);
  lm.bx(SEAM, 0.0, XC - X0, 0.0, 0.004, ZC - 0.004, ZC + 0.0005, 0.0005, 1);
  lm.build(lid, 'lidpad');
  // storage well contents
  const wm = new Merger();
  wm.push(std('#1F4A44', 1), rbGeo(0.5, 0.12, 0.6, 0.04, 3), (X0 + XC) / 2, 0.075 + 0.06, 0.18, 0, 0.12, 0);
  wm.push(std('#C9CCD0', 1), rbGeo(0.36, 0.1, 0.46, 0.04, 3), (X0 + XC) / 2 + 0.02, 0.075 + 0.17, 0.2, 0, -0.1, 0);
  wm.push(std('#B9AE9B', 0.9), rbGeo(0.3, 0.25, 0.3, 0.02, 2), (X0 + XC) / 2 - 0.05, 0.075 + 0.125, -0.28, 0, 0.2, 0);
  wm.build(g, 'well');
  // loose back cushions
  const cushions = [];
  [XC + 0.335, XA - 0.335].forEach((cx, i) => {
    const c = new THREE.Mesh(rbGeo(0.62, 0.42, 0.19, 0.075, 4), F); c.name = 'backCushion';
    g.add(c); c.userData = { cx, i };
    cushions.push(c);
  });
  const lieZ = [0.18, 0.2];
  const oBed = makeOpener((e) => {
    slider.position.z = 0.62 * e; deckG.visible = e > 0.02;
    cushions.forEach((c, i) => {
      const { cx } = c.userData;
      const y0 = yP + 0.21, z0 = ZB + 0.15 + 0.1 + 0.05 * 0, rx0 = -0.19;
      const y1 = 0.36 + 0.095, z1 = lieZ[i] - 0.1;
      c.position.set(cx + (i ? 0.03 : -0.03) * e, y0 + (y1 - y0) * e, z0 + (z1 - z0) * e);
      c.rotation.set(rx0 + (-Math.PI / 2 - rx0) * e * 1.0, 0, 0);
    });
  }, 0.9);
  const oLid = makeOpener((e) => { lid.rotation.z = (97 * Math.PI / 180) * e; }, 0.8);

  const fp = [{ x1: -1.15, z1: ZB, x2: 1.15, z2: ZM }, { x1: -1.15, z1: ZM, x2: -0.41, z2: ZC }];
  const fpm = chaise === 'right' ? fp.map((r) => ({ x1: -r.x2, z1: r.z1, x2: -r.x1, z2: r.z2 })) : fp;
  const a = baseAsset(root, { w: 2.3, d: 1.51, h: 0.86 }, fpm);
  a.openers = { storage: oLid, bed: oBed };
  a.interactive = [
    { object: lid, label: 'Open chaise storage', opener: 'storage' },
    { object: slider, label: 'Pull out the sofa-bed', opener: 'bed' },
  ];
  return a;
}

/* ------------------------------------------------------------------ 5 · MALM 2-drawer chest */
export function makeChestMALM2(M, opts = {}) {
  const { w = 0.40, d = 0.48, h = 0.55, color = 'grey' } = opts;
  const m = mats(M);
  const mat = color === 'white' ? m.whiteLaminate : m.greyLaminate;
  const group = new THREE.Group(); group.name = 'ChestMALM2';
  const mg = new Merger();
  const t = 0.016, fy = 0.03, bw = w - 0.02, topT = 0.02, yTop = h - topT;
  const zb = -d / 2 + 0.005, zf = d / 2 - 0.01 - 0.0;
  // legs
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) mg.bx(m.blackMatte, sx * (bw / 2 - 0.03) - 0.014, sx * (bw / 2 - 0.03) + 0.014, 0, fy + 0.002, sz * (d / 2 - 0.06) - 0.014, sz * (d / 2 - 0.06) + 0.014, 0.003);
  mg.bx(mat, -bw / 2, -bw / 2 + t, fy, yTop, zb, zf - 0.016, 0.002);
  mg.bx(mat, bw / 2 - t, bw / 2, fy, yTop, zb, zf - 0.016, 0.002);
  mg.bx(mat, -bw / 2 + t, bw / 2 - t, fy, fy + t, zb, zf - 0.016, 0.002);
  mg.bx(mat, -bw / 2 + t, bw / 2 - t, fy + t, yTop, zb, zb + 0.005, 0.0005, 1);
  mg.bx(mat, -bw / 2 + t, bw / 2 - t, (fy + yTop) / 2 - 0.008, (fy + yTop) / 2 + 0.008, zb, zf - 0.016, 0.002); // divider
  mg.bx(mat, -w / 2, w / 2, yTop, h, -d / 2, d / 2, 0.004, 2); // overhanging top
  mg.build(group, 'carcass');
  const zFr = zf - 0.016;
  const yMid = (fy + yTop) / 2;
  const mkDrawer = (y1, y2, name) => {
    const gr = new THREE.Group(); gr.name = name; group.add(gr);
    const dm = new Merger();
    const fw = bw - 0.006;
    dm.bx(mat, -fw / 2, fw / 2, y1, y2, zFr, zFr + 0.016, 0.002);
    dm.bx(m.blackMatte, -fw / 2 + 0.04, fw / 2 - 0.04, y2 - 0.016, y2 - 0.004, zFr + 0.0155, zFr + 0.0166, 0.0005, 1); // finger-pull slot
    const iw = bw - 2 * t - 0.01, wm = m.whiteLaminate;
    const yb = y1 + 0.012, yh = y2 - 0.03, zz0 = zb + 0.01;
    dm.bx(wm, -iw / 2, iw / 2, yb, yb + 0.008, zz0, zFr, 0.001, 1);
    dm.bx(wm, -iw / 2, -iw / 2 + 0.01, yb, yh, zz0, zFr, 0.001, 1);
    dm.bx(wm, iw / 2 - 0.01, iw / 2, yb, yh, zz0, zFr, 0.001, 1);
    dm.bx(wm, -iw / 2, iw / 2, yb, yh, zz0, zz0 + 0.01, 0.001, 1);
    dm.bx(wm, -iw / 2, iw / 2, yb, yh, zFr - 0.006, zFr, 0.001, 1);
    folded(dm, mulberry(name.length * 3), 0, yb + 0.008, zz0 + 0.2, 0.26, 0.26, 3);
    dm.build(gr, 'drawerParts');
    return gr;
  };
  const dTop = mkDrawer(yMid + 0.004, yTop - 0.002, 'drawerTop'), dBot = mkDrawer(fy + 0.002, yMid - 0.004, 'drawerBottom');
  const slide = 0.3;
  const oT = makeOpener((e) => { dTop.position.z = slide * e; }, 0.5);
  const oB = makeOpener((e) => { dBot.position.z = slide * e; }, 0.5);
  const a = baseAsset(group, { w, d, h }, [{ x1: -w / 2, z1: -d / 2, x2: w / 2, z2: d / 2 }]);
  a.openers = { top: oT, bottom: oB };
  a.interactive = [
    { object: dTop, label: 'Top drawer', opener: 'top' },
    { object: dBot, label: 'Bottom drawer', opener: 'bottom' },
  ];
  return a;
}

/* ------------------------------------------------------------------ 6 · BURVIK */
export function makeTableBURVIK(M, opts = {}) {
  const { r = 0.19, h = 0.55 } = opts;
  const m = mats(M);
  const group = new THREE.Group(); group.name = 'TableBURVIK';
  const mg = new Merger();
  const prof = [[0, h - 0.02], [r - 0.006, h - 0.02], [r, h - 0.0145], [r, h - 0.0055], [r - 0.006, h], [0, h]].map(([x, y]) => new THREE.Vector2(x, y));
  mg.push(m.whiteMatte, new THREE.LatheGeometry(prof, 40));
  mg.cyl(m.whiteMatte, 0.12, 0.12, 0.012, 0, h - 0.026, 0, 0, 0, 0, 24);
  for (let i = 0; i < 3; i++) {
    const a = i * Math.PI * 2 / 3 + 0.5;
    const top = new THREE.Vector3(Math.cos(a) * 0.1, h - 0.026, Math.sin(a) * 0.1), bot = new THREE.Vector3(Math.cos(a) * 0.165, 0.004, Math.sin(a) * 0.165);
    const v = bot.clone().sub(top), len = v.length(), c = top.clone().add(bot).multiplyScalar(0.5);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.clone().normalize());
    const geo = new THREE.CylinderGeometry(0.0095, 0.0085, len, 10);
    geo.applyMatrix4(new THREE.Matrix4().compose(c, q, one));
    mg.push(m.whiteMatte, geo);
    mg.cyl(m.blackMatte, 0.0095, 0.0095, 0.006, bot.x, 0.003, bot.z, 0, 0, 0, 8);
  }
  mg.build(group, 'table');
  const e = 0.17;
  return baseAsset(group, { w: 2 * r, d: 2 * r, h }, [{ x1: -e, z1: -e, x2: e, z2: e }]);
}

/* ------------------------------------------------------------------ 7 · rugs */
export function makeRug(M, opts = {}) {
  const { w = 1.6, l = 2.3, kind = 'fur' } = opts;
  const group = new THREE.Group(); group.name = 'Rug_' + kind;
  if (kind === 'fur') {
    const rand = mulberry(42);
    const n2 = (x, z) => { const v = Math.sin(x * 127.1 + z * 311.7 + 7.3) * 43758.5453; return v - Math.floor(v); };
    const hx = w / 2, hz = l / 2;
    const xs = axis(-hx, hx, 0.04, [[-hx, -hx + 0.07, 0.015], [hx - 0.07, hx, 0.015]]);
    const zs = axis(-hz, hz, 0.04, [[-hz, -hz + 0.07, 0.015], [hz - 0.07, hz, 0.015]]);
    const rr = 0.1;
    const edge = (x, z) => { // rounded-rect inner distance
      const dx = hx - Math.abs(x), dz = hz - Math.abs(z);
      if (dx < rr && dz < rr) return rr - Math.hypot(rr - dx, rr - dz);
      return Math.min(dx, dz);
    };
    const geo = heightfield(xs, zs, (x, z) => 0.003 + 0.022 * sstep(0, 0.05, edge(x, z)) + 0.006 * n2(x, z) * sstep(0, 0.05, edge(x, z)));
    // pull corner verts onto the rounded outline
    const p = geo.attributes.position, col = [];
    for (let i = 0; i < p.count; i++) {
      let x = p.getX(i), z = p.getZ(i);
      const dx = hx - Math.abs(x), dz = hz - Math.abs(z);
      if (dx < rr && dz < rr) {
        const cx = Math.sign(x) * (hx - rr), cz = Math.sign(z) * (hz - rr);
        const vx = x - cx, vz = z - cz, len = Math.hypot(vx, vz), k = Math.min(len, rr) / (len || 1) ;
        x = cx + vx * k; z = cz + vz * k; p.setX(i, x); p.setZ(i, z);
      }
      const c = 0.93 + 0.07 * n2(x * 3, z * 3) + 0.04 * Math.sin(x * 2.1 + z * 1.7);
      col.push(0.86 * c, 0.80 * c, 0.71 * c);
    }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.computeVertexNormals();
    const bump = canvasTex(256, 256, (ctx, W, H) => {
      ctx.fillStyle = '#808080'; ctx.fillRect(0, 0, W, H);
      for (let i = 0; i < 9000; i++) { const g = 60 + rand() * 140 | 0; ctx.fillStyle = `rgb(${g},${g},${g})`; ctx.fillRect(rand() * W, rand() * H, 1 + rand() * 1.5, 1 + rand() * 1.5); }
    }, false);
    if (bump) { bump.wrapS = bump.wrapT = THREE.RepeatWrapping; bump.repeat.set(w * 3, l * 3); }
    const fm = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 1, bumpMap: bump, bumpScale: 1.2 });
    group.add(new THREE.Mesh(geo, fm));
  } else {
    const wm = std('#E6DFD0', 1), t = 0.012;
    const body = new THREE.Mesh(rbGeo(w, t, l, 0.004, 2), wm); body.position.y = t / 2; group.add(body);
    const px = 400, py = Math.round(400 * l / w);
    const tex = canvasTex(px, py, (c, W, H) => {
      c.fillStyle = '#E6DFD0'; c.fillRect(0, 0, W, H);
      const B = W * 0.045;
      c.fillStyle = '#2B3A56'; c.fillRect(B, B, W - 2 * B, H - 2 * B);
      c.fillStyle = '#E6DFD0'; c.fillRect(B * 1.6, B * 1.6, W - 3.2 * B, H - 3.2 * B);
      const cell = W / 5, cols = ['#9A9CA0', '#2B3A56', '#D8A23E', '#C9CCD0'];
      c.save(); c.beginPath(); c.rect(B * 1.6, B * 1.6, W - 3.2 * B, H - 3.2 * B); c.clip();
      for (let j = -1; j < H / cell * 2 + 1; j++) for (let i = -1; i < 11; i++) {
        const cx = i * cell / 2 + (j % 2 ? cell / 4 : 0) + cell / 4, cy = j * cell / 2 + cell / 4;
        c.fillStyle = cols[(i + j * 2 + 8) % 4 === 0 ? 2 : ((i + j) % 3 === 0 ? 1 : 0)];
        c.beginPath(); c.moveTo(cx, cy - cell * 0.26); c.lineTo(cx + cell * 0.2, cy); c.lineTo(cx, cy + cell * 0.26); c.lineTo(cx - cell * 0.2, cy); c.closePath(); c.fill();
      }
      c.restore();
      c.strokeStyle = '#D8A23E'; c.lineWidth = W * 0.01; c.strokeRect(B * 1.25, B * 1.25, W - 2.5 * B, H - 2.5 * B);
    });
    const top = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.004, l - 0.004).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: tex, roughness: 1 }));
    top.position.y = t + 0.0006; group.add(top);
    const ftex = canvasTex(512, 64, (c, W, H) => {
      c.clearRect(0, 0, W, H); c.strokeStyle = '#D9D0BE'; c.lineWidth = 3;
      const r = mulberry(9);
      for (let i = 0; i < 90; i++) { const x = (i + 0.5) * W / 90; c.beginPath(); c.moveTo(x, 0); c.quadraticCurveTo(x + (r() - 0.5) * 6, H * 0.5, x + (r() - 0.5) * 10, H); c.stroke(); }
    });
    const fm = new THREE.MeshStandardMaterial({ map: ftex, transparent: true, alphaTest: 0.4, roughness: 1, side: THREE.DoubleSide });
    for (const s of [-1, 1]) {
      const f = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.02, 0.07).rotateX(-Math.PI / 2), fm);
      f.position.set(0, 0.004, s * (l / 2 + 0.035 - 0.002)); group.add(f);
    }
  }
  const a = baseAsset(group, { w, d: l, h: 0.03 }, []); // rugs never block the walker
  return a;
}

/* ------------------------------------------------------------------ 8 · TV 55" */
export function makeTV55(M, opts = {}) {
  const { wall = true, y = 1.2 } = opts;
  const m = mats(M);
  const group = new THREE.Group(); group.name = 'TV55';
  const W = opts.w ?? 1.23, H = opts.h ?? 0.71, T = 0.03;
  const cy = wall ? y : 0.09 + H / 2;
  const bw = Math.min(0.35, W / 2 - 0.08), bh = Math.min(0.3, H / 2 - 0.04);
  const mg = new Merger();
  mg.bx(m.blackMatte, -W / 2, W / 2, cy - H / 2, cy + H / 2, -0.005, -0.005 + T, 0.004, 2);
  mg.bx(m.blackMatte, -bw, bw, cy - bh, cy + bh, -0.005 - 0.012, -0.005, 0.01, 2); // thicker electronics bulge
  if (wall) {
    mg.bx(m.blackMetal, -0.12, 0.12, cy - 0.12, cy + 0.12, -0.03, -0.022, 0.002, 1);       // wall plate
    mg.bx(m.blackMetal, -0.06, 0.06, cy - 0.05, cy + 0.05, -0.024, -0.016, 0.002, 1);      // arm
    mg.bx(m.blackMetal, -0.1, 0.1, cy - 0.1, cy + 0.1, -0.0215, -0.0175, 0.001, 1);        // VESA plate
  } else {
    for (const s of [-1, 1]) mg.bx(m.blackMetal, s * 0.42 - 0.03, s * 0.42 + 0.03, 0, 0.09, -0.07, 0.07, 0.004);
    mg.bx(m.blackMetal, -0.42, 0.42, 0.0, 0.012, 0.045, 0.07, 0.002, 1);
  }
  mg.bx(std('#ffffff', 0.5, { emissive: '#ffffff', emissiveIntensity: 0.4 }), 0.0, 0.006, cy - H / 2 + 0.004, cy - H / 2 + 0.009, T - 0.0052, T - 0.0042, 0.0003, 1); // standby LED
  mg.build(group, 'tv');
  const grad = canvasTex(256, 144, (c, W2, H2) => {
    const g = c.createLinearGradient(0, 0, W2, H2);
    g.addColorStop(0, '#2a2d33'); g.addColorStop(0.22, '#14161a'); g.addColorStop(0.5, '#0a0b0d'); g.addColorStop(0.62, '#15171b'); g.addColorStop(0.7, '#08090b'); g.addColorStop(1, '#050507');
    c.fillStyle = g; c.fillRect(0, 0, W2, H2);
  });
  const glassM = new THREE.MeshStandardMaterial({ map: grad, roughness: 0.07, metalness: 0.2 });
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.012, H - 0.012), glassM);
  glass.position.set(0, cy, -0.005 + T + 0.0004); glass.name = 'screen'; group.add(glass);
  const a = baseAsset(group, { w: W, d: wall ? 0.05 : 0.14, h: cy + H / 2 }, wall ? [] : [{ x1: -0.45, z1: -0.07, x2: 0.45, z2: 0.07 }]);
  return a;
}

/* ------------------------------------------------------------------ 9 · styled decor */
function lathe(pts, seg = 20) { return new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg); }
function leafGeo(len, wid) {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.bezierCurveTo(wid * 0.9, len * 0.06, wid * 0.7, len * 0.78, 0, len);
  s.bezierCurveTo(-wid * 0.7, len * 0.78, -wid * 0.9, len * 0.06, 0, 0);
  return new THREE.ShapeGeometry(s, 4);
}
function leafCluster(mg, mat, rand, leaves) { // leaves: [{p:Vector3, dir:Vector3, len, wid, tone}]
  const colored = [];
  for (const L of leaves) {
    const g = leafGeo(L.len, L.wid);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), L.dir.clone().normalize());
    const tw = new THREE.Quaternion().setFromAxisAngle(L.dir.clone().normalize(), rand() * 6.28);
    g.applyMatrix4(new THREE.Matrix4().compose(L.p, tw.multiply(q), one));
    const n = g.attributes.position.count, c = [], t = L.tone;
    for (let i = 0; i < n; i++) c.push(t * 0.85, t, t * 0.8);
    g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
    colored.push(g);
  }
  return colored;
}
function plantMat(m) {
  const pm = m.plant.clone(); pm.vertexColors = true; pm.side = THREE.DoubleSide; pm.color.set('#7FA060'); return pm;
}
export function makePlant(M, opts = {}) {
  const { h = 0.9, pot = 0.26 } = opts;
  const m = mats(M), rand = mulberry(3);
  const group = new THREE.Group(); group.name = 'Plant';
  const mg = new Merger();
  const pr = 0.12;
  mg.push(std('#E7E1D6', 0.55), lathe([[0, 0.012], [pr - 0.02, 0.0], [pr - 0.006, 0.01], [pr + 0.004, pot * 0.55], [pr + 0.018, pot - 0.012], [pr + 0.018, pot], [pr + 0.008, pot], [pr - 0.004, pot - 0.02], [0, pot - 0.02]], 28));
  mg.push(std('#2B2119', 1), new THREE.CylinderGeometry(pr - 0.004, pr - 0.004, 0.004, 24), 0, pot - 0.03, 0);
  mg.bx(std('#D9D0BE', 0.8), -0.015, 0.015, 0, 0.008, -0.1, 0.1, 0.002, 1);
  const stem = std('#52633F', 0.8), leaves = [];
  const n = 13, base = pot - 0.03;
  for (let i = 0; i < n; i++) {
    const az = i * 2.4 + rand() * 0.5, lean = 0.12 + rand() * 0.55;
    const len = (h - pot) * (0.45 + rand() * 0.55) * 0.9;
    const dir = new THREE.Vector3(Math.sin(lean) * Math.cos(az), Math.cos(lean), Math.sin(lean) * Math.sin(az));
    const p0 = new THREE.Vector3(Math.cos(az) * 0.025, base, Math.sin(az) * 0.025);
    const tip = p0.clone().addScaledVector(dir, len);
    const c = p0.clone().add(tip).multiplyScalar(0.5);
    const geo = new THREE.CylinderGeometry(0.0035, 0.0055, len, 5);
    geo.applyMatrix4(new THREE.Matrix4().compose(c, new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir), one));
    mg.push(stem, geo);
    const ldir = new THREE.Vector3(dir.x * 1.6 + Math.cos(az) * 0.5, 0.55 + rand() * 0.3, dir.z * 1.6 + Math.sin(az) * 0.5);
    const ll = 0.17 + rand() * 0.08;
    leaves.push({ p: tip, dir: ldir, len: ll, wid: ll * 0.5, tone: 0.8 + rand() * 0.3 });
    if (rand() > 0.35) leaves.push({ p: tip.clone().addScaledVector(dir, -0.1), dir: new THREE.Vector3(-dir.z * 1.2 + dir.x, 0.5, dir.x * 1.2 + dir.z), len: ll * 0.8, wid: ll * 0.42, tone: 0.75 + rand() * 0.3 });
  }
  mg.build(group, 'pot');
  const lg = mergeGeometries(leafCluster(mg, null, rand, leaves), false);
  const lm = new THREE.Mesh(lg, plantMat(m)); lm.name = 'leaves'; group.add(lm);
  const e = pr + 0.02;
  return baseAsset(group, { w: 0.5, d: 0.5, h }, [{ x1: -e, z1: -e, x2: e, z2: e }]);
}

let _artCache = null;
function artTexture(seed = 1) {
  return canvasTex(400, 560, (c, W, H) => {
    const r = mulberry(seed * 77);
    c.fillStyle = '#EEE8DE'; c.fillRect(0, 0, W, H);
    // large sun / arch
    c.fillStyle = '#D1AE82'; c.beginPath(); c.arc(W * 0.5, H * 0.46, W * 0.3, Math.PI, 0); c.lineTo(W * 0.8, H * 0.72); c.lineTo(W * 0.2, H * 0.72); c.closePath(); c.fill();
    c.fillStyle = '#2B3A56'; c.beginPath(); c.arc(W * 0.66, H * 0.3, W * 0.12, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#6E8467'; c.fillRect(W * 0.14, H * 0.72, W * 0.72, H * 0.09);
    c.fillStyle = '#4A4D52'; c.fillRect(W * 0.14, H * 0.83, W * 0.4, H * 0.025);
    c.fillStyle = '#D8A23E'; c.beginPath(); c.arc(W * 0.28, H * 0.2, W * 0.045, 0, Math.PI * 2); c.fill();
    c.strokeStyle = '#1B1B1D'; c.lineWidth = 3; c.beginPath(); c.moveTo(W * 0.14, H * 0.9); c.bezierCurveTo(W * 0.4, H * 0.84 + r() * 20, W * 0.6, H * 0.96, W * 0.86, H * 0.89); c.stroke();
    // paper grain
    for (let i = 0; i < 2500; i++) { c.fillStyle = `rgba(80,70,60,${0.02 + r() * 0.04})`; c.fillRect(r() * W, r() * H, 2, 2); }
  });
}
export function makeArtFrame(M, opts = {}) {
  const { w = 0.5, h = 0.7, y = 1.5, seed = 1 } = opts;
  const m = mats(M);
  const group = new THREE.Group(); group.name = 'ArtFrame';
  const f = 0.022, dp = 0.022, mt = Math.min(w, h) * 0.09;
  const mg = new Merger();
  const cy = y;
  mg.bx(m.blackMatte, -w / 2, w / 2, cy + h / 2 - f, cy + h / 2, -dp / 2, dp / 2, 0.002, 1);
  mg.bx(m.blackMatte, -w / 2, w / 2, cy - h / 2, cy - h / 2 + f, -dp / 2, dp / 2, 0.002, 1);
  mg.bx(m.blackMatte, -w / 2, -w / 2 + f, cy - h / 2 + f, cy + h / 2 - f, -dp / 2, dp / 2, 0.002, 1);
  mg.bx(m.blackMatte, w / 2 - f, w / 2, cy - h / 2 + f, cy + h / 2 - f, -dp / 2, dp / 2, 0.002, 1);
  mg.bx(m.whiteMatte, -w / 2 + f, w / 2 - f, cy - h / 2 + f, cy + h / 2 - f, -dp / 2 + 0.002, dp / 2 - 0.012, 0.0005, 1); // mat + backing
  mg.build(group, 'frame');
  const pw = w - 2 * f - 2 * mt, ph = h - 2 * f - 2 * mt;
  const print = new THREE.Mesh(new THREE.PlaneGeometry(pw, ph), new THREE.MeshStandardMaterial({ map: artTexture(seed), roughness: 0.75 }));
  print.position.set(0, cy, dp / 2 - 0.0095); print.name = 'print'; group.add(print);
  return baseAsset(group, { w, d: dp, h: y + h / 2 }, []);
}

export function makeShelfOak(M, opts = {}) {
  const { w = 1.2, y = 1.55 } = opts;
  const m = mats(M), rand = mulberry(8);
  const group = new THREE.Group(); group.name = 'ShelfOak';
  const mg = new Merger();
  const D = 0.2, T = 0.04;
  mg.bx(m.oakLight, -w / 2, w / 2, y - T, y, -D / 2, D / 2, 0.004, 2);
  mg.bx(m.blackMetal, -w / 2 + 0.1, -w / 2 + 0.103, y - T - 0.12, y - T, -D / 2, -D / 2 + 0.003, 0.0005, 1); // hidden bracket hint
  // books
  const bk = ['#2B3A56', '#EEE8DE', '#6E8467', '#D8A23E', '#4A4D52'];
  let by = y;
  for (let i = 0; i < 5; i++) { const hh = 0.028 + rand() * 0.012; mg.push(std(bk[i], 0.8), rbGeo(0.22 - rand() * 0.03, hh, 0.16, 0.003, 1), -w / 2 + 0.2 + (rand() - 0.5) * 0.01, by + hh / 2, 0.0, 0, (rand() - 0.5) * 0.08, 0); by += hh; }
  mg.push(std('#D1AE82', 0.5), new THREE.CylinderGeometry(0.045, 0.045, 0.012, 20), -w / 2 + 0.2, by + 0.006, 0);
  for (let i = 0; i < 4; i++) { const hh = 0.19 + rand() * 0.03; mg.push(std(bk[(i + 2) % 5], 0.8), rbGeo(0.026, hh, 0.15, 0.003, 1), -w / 2 + 0.44 + i * 0.03, y + hh / 2, 0.0, 0, 0, i === 3 ? -0.18 : 0); }
  // vase + bowl
  mg.push(std('#E7E1D6', 0.35), lathe([[0, 0], [0.04, 0], [0.058, 0.07], [0.04, 0.15], [0.02, 0.2], [0.026, 0.23], [0.018, 0.23], [0.012, 0.2], [0.03, 0.15], [0.048, 0.07], [0, 0.008]], 20), 0.1, y, 0.0);
  mg.push(std('#6A6A6E', 0.6), lathe([[0, 0], [0.05, 0], [0.09, 0.05], [0.088, 0.052], [0.048, 0.008], [0, 0.008]], 20), 0.3, y, 0.0);
  // pothos in small pot with trailing leaves
  const px = w / 2 - 0.16;
  mg.push(std('#2A2A2C', 0.7), lathe([[0, 0], [0.048, 0], [0.058, 0.1], [0.052, 0.1], [0.042, 0.008], [0, 0.008]], 18), px, y, 0.0);
  mg.push(std('#2B2119', 1), new THREE.CylinderGeometry(0.052, 0.052, 0.004, 16), px, y + 0.095, 0);
  const leaves = [];
  for (let i = 0; i < 22; i++) {
    const s = i < 9 ? 1 : (i < 15 ? -1 : 0), t = rand();
    const p = new THREE.Vector3(px + (rand() - 0.5) * 0.08 + s * 0.05 * (i < 15), y + 0.1 + (i < 15 ? -t * 0.26 : t * 0.12), (rand() - 0.5) * 0.1 + (i < 15 ? 0.08 : 0));
    leaves.push({ p, dir: new THREE.Vector3((rand() - 0.5) * 0.8, i < 15 ? -0.4 : 0.8, rand() * 0.8), len: 0.05 + rand() * 0.03, wid: 0.03, tone: 0.8 + rand() * 0.3 });
  }
  mg.build(group, 'shelf');
  const lm = new THREE.Mesh(mergeGeometries(leafCluster(mg, null, rand, leaves), false), plantMat(m)); lm.name = 'pothos'; group.add(lm);
  // leaning mini print on the shelf
  const mini = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.22), new THREE.MeshStandardMaterial({ map: artTexture(4), roughness: 0.8 }));
  mini.position.set(0.0 + 0.25, y + 0.11, 0.0 - 0.01); mini.rotation.x = -0.14; group.add(mini);
  const mf = new THREE.Mesh(rbGeo(0.175, 0.235, 0.012, 0.002, 1), m.blackMatte); mf.position.copy(mini.position).add(new THREE.Vector3(0, 0, -0.008)); mf.rotation.x = -0.14; group.add(mf);
  return baseAsset(group, { w, d: D, h: y + 0.3 }, []);
}

export function makeFloorLamp(M, opts = {}) {
  const { h = 1.7, reach = 0.65 } = opts;
  const m = mats(M);
  const group = new THREE.Group(); group.name = 'FloorLamp';
  const mg = new Merger();
  mg.push(m.blackMatte, lathe([[0, 0], [0.15, 0], [0.155, 0.004], [0.155, 0.026], [0.15, 0.03], [0, 0.03]], 32));
  const curve = new THREE.CatmullRomCurve3([[0, 0.03, 0], [0, 0.5, 0], [0, 1.1, 0.0], [0, h - 0.18, 0.12], [0, h, 0.38], [0, h - 0.05, reach]].map((p) => new THREE.Vector3(...p)));
  mg.push(m.blackMatte, new THREE.TubeGeometry(curve, 44, 0.009, 8, false));
  const sy = h - 0.12, sr = 0.14;
  const shell = [], inner = [];
  for (let i = 0; i <= 10; i++) { const a = i / 10 * Math.PI / 2; shell.push([Math.sin(a) * sr, Math.cos(a) * sr * 0.9 + 0.0]); inner.push([Math.sin(a) * (sr - 0.004), Math.cos(a) * (sr - 0.004) * 0.9]); }
  const shadeM = m.blackMatte.clone(); shadeM.side = THREE.DoubleSide;
  const sh = new THREE.Mesh(lathe([[sr, 0], ...shell.slice().reverse().map(([x, y]) => [x, y])].map(([x, y]) => [x, y]), 28), shadeM);
  sh.position.set(0, sy + 0.0 - 0.0, reach); sh.name = 'shade'; group.add(sh);
  mg.cyl(m.blackMatte, 0.012, 0.012, 0.06, 0, h - 0.05, reach, 0, 0, 0, 8);
  mg.build(group, 'lamp');
  const bulbOn = new THREE.MeshBasicMaterial({ color: 0xffe2b8, side: THREE.DoubleSide });
  const glow = new THREE.Mesh(lathe([[sr - 0.006, 0], ...inner.slice().reverse().map(([x, y]) => [x, y])].map(([x, y]) => [x, y]).slice(0, 12).map(([x, y]) => [x * 0.98, y]), 28), bulbOn);
  glow.position.copy(sh.position); glow.position.y -= 0.0; glow.scale.setScalar(0.97); glow.name = 'shadeGlow'; group.add(glow);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.03, 12, 8), new THREE.MeshBasicMaterial({ color: 0xfff1d8 }));
  bulb.position.set(0, sy + 0.04, reach); group.add(bulb);
  const oLight = makeOpener((e) => {
    bulbOn.color.set(e < 0.5 ? 0x3a3835 : 0xffe2b8); bulb.material.color.set(e < 0.5 ? 0x555350 : 0xfff1d8);
  }, 0.01);
  oLight.snap(1);
  const a = baseAsset(group, { w: 0.32, d: reach + 0.3, h }, [{ x1: -0.16, z1: -0.16, x2: 0.16, z2: 0.16 }]);
  a.openers = { light: oLight };
  a.interactive = [{ object: sh, label: 'Floor lamp', opener: 'light' }];
  return a;
}
