// Room shell + fixed fixtures from data/room.json. Returns {group, rects, anchors, downlights, openers, interactive, fixed, doorZones}.
import * as THREE from 'three';
import { makeKitchenRun, makeDoorWalnut, makeWindowTall, makeBathroom, makeSplitAC, makeDownlight, makeSwitchPlate } from '../assets/fixtures.js';
import { contactShadow } from '../engine/fx.js';

const deg = d => (d * Math.PI) / 180;

// soft dark band: plane `len` long, `w` wide, darkest on its y=0 edge and fading to nothing at y=w
let _aoTex;
function aoTex() {
  if (_aoTex) return _aoTex;
  const c = document.createElement('canvas'); c.width = 4; c.height = 64;
  const g = c.getContext('2d'), gr = g.createLinearGradient(0, 64, 0, 0);
  gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(0.25, 'rgba(0,0,0,0.5)'); gr.addColorStop(0.6, 'rgba(0,0,0,0.12)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 4, 64);
  return (_aoTex = new THREE.CanvasTexture(c));
}
// soft sky seen through the window: pale blue on top, hazy light grey lower down (brighter than white = glows)
function daylightSky() {
  const c = document.createElement('canvas'); c.width = 4; c.height = 64;
  const g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 64);
  gr.addColorStop(0, '#cfe0f0'); gr.addColorStop(0.6, '#e4ebf0'); gr.addColorStop(1, '#d9dcdc');
  g.fillStyle = gr; g.fillRect(0, 0, 4, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.MeshBasicMaterial({ map: t }); m.color.setScalar(1.35); m.name = 'daylightSky';
  return m;
}
function aoBand(len, w, opacity) {
  const geo = new THREE.PlaneGeometry(len, w); geo.translate(0, w / 2, 0);
  const m = new THREE.MeshBasicMaterial({ map: aoTex(), color: 0x000000, transparent: true, opacity, depthWrite: false, toneMapped: false,
    side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const mesh = new THREE.Mesh(geo, m); mesh.userData.noPick = true; mesh.renderOrder = 1;
  return mesh;
}
const R = ([x1, z1, x2, z2]) => ({ x1, z1, x2, z2 });

function place(asset, p) {
  asset.group.position.set(p.x, p.y || 0, p.z);
  asset.group.rotation.y = deg(p.rot || 0);
  return asset;
}
// footprint (local) -> world rects for a placed asset (rot multiple of 90)
export function worldFootprint(asset, x, z, rotDeg) {
  const c = Math.round(Math.cos(deg(rotDeg))), s = Math.round(Math.sin(deg(rotDeg)));
  return (asset.footprint || []).map(r => {
    const p = [[r.x1, r.z1], [r.x2, r.z2]].map(([a, b]) => [a * c + b * s, -a * s + b * c]);
    return { x1: Math.min(p[0][0], p[1][0]) + x, x2: Math.max(p[0][0], p[1][0]) + x, z1: Math.min(p[0][1], p[1][1]) + z, z2: Math.max(p[0][1], p[1][1]) + z };
  });
}

export function buildRoom(plan, M) {
  const group = new THREE.Group(); group.name = 'room';
  const H = plan.ceiling || 2.4;
  const rects = [], fixed = [], openers = {}, interactive = [];
  const mat = k => M[k] || M.wall;

  // floors
  for (const f of plan.floors) {
    const r = R(f.r), w = r.x2 - r.x1, d = r.z2 - r.z1;
    const m = M.repeat ? M.repeat(mat(f.mat), w, d) : mat(f.mat);
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, d), m);
    mesh.rotation.x = -Math.PI / 2; mesh.position.set(r.x1 + w / 2, 0, r.z1 + d / 2);
    mesh.userData.floor = true; group.add(mesh);
  }
  // ceilings + bulkhead band
  for (const c of plan.ceilings || []) {
    const r = R(c.r), w = r.x2 - r.x1, d = r.z2 - r.z1;
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat('ceiling'));
    mesh.rotation.x = Math.PI / 2; mesh.position.set(r.x1 + w / 2, H, r.z1 + d / 2); mesh.userData.noPick = true; group.add(mesh);
  }
  for (const b of plan.bulkhead || []) {
    const r = R(b.r), w = r.x2 - r.x1, d = r.z2 - r.z1, dr = b.drop || 0.1;
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, dr, d), mat('ceiling'));
    mesh.position.set(r.x1 + w / 2, H - dr / 2, r.z1 + d / 2); mesh.userData.noPick = true; group.add(mesh);
  }
  // walls (solid boxes); only full-height-from-floor pieces block walking
  for (const w of plan.walls) {
    const r = R(w.r), [y1, y2] = w.y || [0, H], sx = r.x2 - r.x1, sz = r.z2 - r.z1;
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(sx, y2 - y1, sz), mat(w.mat || 'wall'));
    mesh.position.set(r.x1 + sx / 2, (y1 + y2) / 2, r.z1 + sz / 2); mesh.name = 'wall-' + w.id; group.add(mesh);
    if (y1 < 0.5) { rects.push({ ...r, id: 'wall' }); fixed.push({ ...r, id: 'wall' }); }
  }
  // skirting 8 cm, grey, sits on the room side of each listed wall line
  const sk = M.skirting || M.wall, T = 0.012, SH = 0.08;
  for (const [x1, z1, x2, z2, side] of plan.skirting || []) {
    const horiz = Math.abs(z2 - z1) < 1e-6, len = horiz ? x2 - x1 : z2 - z1;
    const g = horiz ? new THREE.BoxGeometry(len, SH, T) : new THREE.BoxGeometry(T, SH, len);
    const m = new THREE.Mesh(g, sk);
    const off = { s: [0, T / 2], n: [0, -T / 2], e: [T / 2, 0], w: [-T / 2, 0] }[side] || [0, 0];
    m.position.set((x1 + x2) / 2 + off[0], SH / 2, (z1 + z2) / 2 + off[1]); group.add(m);
  }
  // soft corner shading (fake ambient occlusion): floor along each wall, and up each room corner
  const ROOMDIR = { s: 0, n: Math.PI, e: Math.PI / 2, w: -Math.PI / 2 };   // local +z points into the room
  const ends = [];
  for (const [x1, z1, x2, z2, side] of plan.skirting || []) {
    const len = Math.hypot(x2 - x1, z2 - z1); if (len < 0.1) continue;
    const g = new THREE.Group(); g.position.set((x1 + x2) / 2, 0, (z1 + z2) / 2); g.rotation.y = ROOMDIR[side] || 0;
    const floorBand = aoBand(len, 0.28, 0.2); floorBand.rotation.x = Math.PI / 2; floorBand.position.y = 0.004;
    const wallBand = aoBand(len, 0.35, 0.1); wallBand.position.set(0, SH, 0.0125);
    g.add(floorBand, wallBand); group.add(g);
    ends.push([x1, z1], [x2, z2]);
  }
  // vertical corner bands where two wall lines meet at a right angle
  const seen = new Set();
  for (const [x, z] of ends) {
    const k = x.toFixed(2) + ',' + z.toFixed(2); if (seen.has(k)) continue; seen.add(k);
    const lines = (plan.skirting || []).filter(([a, b, c, d]) => (Math.abs(a - x) < 0.01 && Math.abs(b - z) < 0.01) || (Math.abs(c - x) < 0.01 && Math.abs(d - z) < 0.01));
    if (lines.length < 2) continue;
    for (const [a, b, c, d, side] of lines) {
      const far = Math.abs(a - x) < 0.01 && Math.abs(b - z) < 0.01 ? [c, d] : [a, b];
      const dir = Math.atan2(far[0] - x, far[1] - z);           // group +z runs along the wall, away from the corner
      const w = Math.min(0.22, Math.hypot(far[0] - x, far[1] - z));
      // band: length vertical (Rz), then its width turned onto +z (Ry); dark edge on the corner line
      const band = aoBand(H, w, 0.14); band.rotation.z = -Math.PI / 2; band.rotation.y = -Math.PI / 2;
      const g = new THREE.Group(); g.position.set(x, H / 2, z); g.rotation.y = dir;
      const off = { s: [0, 0.013], n: [0, -0.013], e: [0.013, 0], w: [-0.013, 0] }[side];
      g.position.x += off[0]; g.position.z += off[1];
      g.add(band); group.add(g);
    }
  }
  // windows: windows[] (the old single `window` still works). Each gets its own opener key: w.opener, else 'sash' for the
  // first and 'sash2', 'sash3'... after it. The resolved list comes back as `windows` (main.js adds one daylight per window).
  const wins = plan.windows || (plan.window ? [plan.window] : []), winOut = [];
  wins.forEach((W, i) => {
    const a = place(makeWindowTall(M, W), W); group.add(a.group);
    a.group.userData.tip = W.tip || { name: 'Window', detail: Math.round(W.w * 100) + ' cm wide, opens at the top' };
    // daylight: the clear top sash shows a bright sky, the frosted pane glows milky white
    const sky = daylightSky(), milk = new THREE.MeshStandardMaterial({ color: 0xe6eaec, emissive: 0xdde5ea, emissiveIntensity: 0.85, roughness: 0.6 });
    a.group.traverse(o => { if (!o.isMesh) return; if (o.material === M.darkGlass) o.material = sky; else if (o.material === M.frostedGlass) o.material = milk; });
    const key = W.opener || (i === 0 ? 'sash' : 'sash' + (i + 1));
    openers[key] = a.openers.sash;
    (a.interactive || []).forEach(it => interactive.push({ ...it, opener: it.opener === 'sash' ? key : it.opener }));
    winOut.push({ ...W, opener: key });
  });
  // doors
  for (const d of plan.doors || []) {
    const a = place(makeDoorWalnut(M, d), d); group.add(a.group);
    // tip name from the data (d.name or d.tip); the studio's two doors keep their old names when the data has none
    a.group.userData.tip = d.tip || { name: d.name || (d.id === 'frontDoor' ? 'Front door' : 'Bathroom door'), detail: Math.round(d.w * 100) + ' cm wide' };
    if (a.openers.door) { openers[d.id] = a.openers.door; if (d.open) a.openers.door.open(); }
    // the opener is stored under the door's id, so the tap entry must use that name too
    (a.interactive || []).forEach(i => interactive.push({ ...i, opener: i.opener === 'door' ? d.id : i.opener, label: a.group.userData.tip.name || i.label || d.id }));
  }
  // bathroom interior (seen through its door; you can't walk in). Turn it with rot: its open side faces the door.
  if (plan.bathroom) { const b = plan.bathroom, a = place(makeBathroom(M, b), b); group.add(a.group); a.group.userData.tip = b.tip || { name: 'Bathroom', detail: 'Walk-in shower at the back, WC on the side' }; }
  // kitchen: one run, or a list of runs (an L kitchen = 2 runs). Run 1 keeps the 'k_' opener names, run 2 uses 'k2_', ...
  const kitchens = Array.isArray(plan.kitchen) ? plan.kitchen : plan.kitchen ? [plan.kitchen] : [];
  kitchens.forEach((k, ki) => {
    const pre = ki === 0 ? 'k_' : 'k' + (ki + 1) + '_';
    const a = place(makeKitchenRun(M, { units: k.units, length: k.length, ceilingH: H }), k); group.add(a.group);
    a.group.userData.tip = k.tip || { name: 'Kitchen', detail: k.length.toFixed(2).replace(/0$/, '') + ' m: fridge, sink, prep space, washer' };
    const fp = worldFootprint(a, k.x, k.z, k.rot || 0);
    fp.forEach(r => { rects.push({ ...r, id: 'kitchen' }); fixed.push({ ...r, id: 'kitchen' }); });
    // kitchen openers live under pre + name (k_fridge, k_door1, k_washer...): tap entries use the same names.
    // Their swing never counts the kitchen's own footprint as an obstacle.
    Object.entries(a.openers || {}).forEach(([n, o]) => { openers[pre + n] = o; if (o.door) o.door.own = 'kitchen'; });
    (a.interactive || []).forEach(i => interactive.push({ ...i, opener: pre + i.opener }));
    // contact shadow under the run, turned with it (the studio run is turned -90, its shadow box was always drawn unturned)
    const sh = contactShadow(k.length + 0.1, 0.75, 0.3); sh.position.set(k.x, 0.003, k.z);
    if (k.shadowTurn) sh.rotation.y = deg(k.rot || 0);
    group.add(sh);
  });
  // air conditioners: acs[] (the old single `ac` still works)
  for (const c of plan.acs || (plan.ac ? [plan.ac] : [])) { const a = place(makeSplitAC(M, { y: c.y }), { ...c, y: 0 }); /* height is set inside makeSplitAC, not again on the group */ group.add(a.group); a.group.userData.tip = c.tip || { name: 'Air conditioner', detail: 'Split unit, high on the wall' }; }
  for (const [x, z] of plan.downlights || []) { const a = makeDownlight(M, { y: H }); a.group.position.set(x, 0, z); group.add(a.group); }
  for (const p of plan.plates || []) { const a = makeSwitchPlate(M, { gang: p.gang, kind: p.kind, y: p.y }); a.group.position.set(p.x, 0, p.z); a.group.rotation.y = deg(p.rot || 0); group.add(a.group); }
  // blockers: [x1,z1,x2,z2] (a sealed bathroom: the planner calls it 'bathroom'), or {r, id} to name it (id 'wall' for a doorway)
  for (const b of plan.blockers || []) { const r = Array.isArray(b) ? b : b.r, id = Array.isArray(b) ? 'bathroom' : b.id || 'bathroom'; rects.push({ ...R(r), id: 'blocked' }); fixed.push({ ...R(r), id }); }

  return {
    group, rects, fixed, openers, interactive,
    doorZones: plan.doorZones || [],
    downlights: (plan.downlights || []).map(([x, z]) => ({ x, z })),
    anchors: { entrance: plan.entrance },
    windows: winOut,
    ceiling: H,
  };
}
