// Room from a Blender model (Top 1). The GLB is the look; room.json (made by dev/make-top1.mjs from Mo's spec) is the
// walking: walls, blockers, fixed door leaves, floors. Returns the same shape as buildRoom() so main.js, the top view,
// the mini plan and Furnish work unchanged.
// The GLB is Y-up with the spec's origin (Studio inside NW corner), so glTF (x, y, z) is already this app's (x east, y up, z south).
//
// Phones: the export has ~230 small meshes. They are merged per (tag group, material) into ~40 draw calls; each tag group
// (kitchen, fridge, WC, a door...) stays its own Object3D so the name tag still finds it.
// Baked: when the model carries its light in its textures (meta.glbBaked), every surface becomes unlit (MeshBasicMaterial)
// so nothing lights it twice.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const R = ([x1, z1, x2, z2]) => ({ x1, z1, x2, z2 });

// node name -> tag group. Sizes are W x H x D in cm from Mo's spec (Top 1/research/top1-plan_v2.json).
const GROUPS = [
  [/^(Ceiling|Roof_Slab|CoveLED|Downlight)/, 'top'],
  [/^(Kitchen|Counter|Sink)/, 'kitchen', { name: 'Kitchenette', detail: '150 × 90 × 60 cm, sink, wall units above' }],
  [/^Fridge/, 'fridge', { name: 'Fridge', detail: '60 × 185 × 65 cm' }],
  [/^Washer/, 'washer', { name: 'Washing machine', detail: '60 × 85 × 60 cm' }],
  [/^WC/, 'wc', { name: 'WC', detail: '36 × 80 × 70 cm, bidet spray' }],
  [/^(Vanity|Mirror)/, 'basin', { name: 'Basin and mirror', detail: '45 × 20 × 45 cm, wall-hung' }],
  [/^WaterHeater/, 'heater', { name: 'Water heater', detail: '50 × 50 × 45 cm, above the WC' }],
  [/^(Shower|Floor_Drain_Shower)/, 'shower', { name: 'Shower', detail: 'Open shower, 80 × 80 cm corner' }],
  [/^AC_/, 'ac', { name: 'Air conditioner', detail: 'Split unit, 90 × 30 × 22 cm' }],
  [/^D_front/, 'frontDoor', { name: 'Front door', detail: '95 × 210 cm, opens in' }],
  [/^D_studio/, 'studioDoor', { name: 'Studio door', detail: '90 × 210 cm' }],
  [/^D_bath/, 'bathDoor', { name: 'Bathroom door', detail: '80 × 210 cm, opens in' }],
  [/^W1_/, 'w1', { name: 'Window', detail: '100 × 110 cm, sliding, sill at 100 cm' }],
  [/^W2_/, 'w2', { name: 'Window', detail: '100 × 110 cm, sliding, sill at 100 cm' }],
  [/^W3_/, 'w3', { name: 'Bathroom window', detail: '70 × 80 cm, frosted, sill at 140 cm' }],
];
const groupOf = name => { for (const g of GROUPS) if (g[0].test(name)) return g; return null; };

// leaf as points every 5 cm, hinge -> free edge (dev/test-movement.mjs leafLine is the same)
export function leafRects(leaves = []) {
  return leaves.flatMap(({ hinge: [hx, hz], edge: [ex, ez] }) => {
    // a leaf along x or z (folded flat against a wall) is one thin rect: no gaps between points to be pushed into
    if (Math.abs(hx - ex) < 0.005 || Math.abs(hz - ez) < 0.005) return [{ x1: Math.min(hx, ex), z1: Math.min(hz, ez), x2: Math.max(hx, ex), z2: Math.max(hz, ez), id: 'door' }];
    const n = Math.ceil(Math.hypot(ex - hx, ez - hz) / 0.05);
    return Array.from({ length: n + 1 }, (_, i) => { const x = hx + (ex - hx) * i / n, z = hz + (ez - hz) * i / n; return { x1: x, z1: z, x2: x, z2: z, id: 'door' }; });
  });
}

function toBasic(m) {
  if (m.isMeshBasicMaterial) { m.toneMapped = false; return m; }   // KHR_materials_unlit (the baked export): already unlit and tone-mapped in Blender
  const b = new THREE.MeshBasicMaterial({
    name: m.name, map: m.map || m.emissiveMap || null, lightMap: m.lightMap || null, lightMapIntensity: m.lightMapIntensity ?? 1, color: m.map ? 0xffffff : m.color.clone(),
    transparent: m.transparent, opacity: m.opacity, side: m.side, alphaTest: m.alphaTest, depthWrite: m.depthWrite,
  });
  // an emissive-only surface (cove LED, downlight discs) shows its glow colour
  if (!m.map && m.emissive && m.emissive.getHex() && m.emissiveIntensity > 0) b.color.copy(m.emissive);
  b.toneMapped = false;
  return b;
}

// unbaked fallback: flat colours from the export, made a little more real (glass reads as glass, LEDs glow)
function tune(m) {
  if (/Glass$/.test(m.name) && !/Dark/.test(m.name)) {
    m.transparent = true; m.depthWrite = false;
    if (/Frosted/.test(m.name)) { m.opacity = 0.85; m.color.set(0xeef1f2); m.emissive = new THREE.Color(0xdfe6ea); m.emissiveIntensity = 0.55; m.roughness = 0.6; }
    else { m.opacity = 0.1; m.roughness = 0.04; }
  }
  if (/CoveLED|Downlight/.test(m.name)) { m.emissiveIntensity = 2.2; m.toneMapped = false; }
  if (/Mirror|Chrome|Steel/.test(m.name)) m.envMapIntensity = 1.2;
  // walls are built from abutting boxes: their end faces leave thin shadow lines on the wall unless back faces cast
  if (/WallWhite|Wood|Ceiling|BathTile/.test(m.name)) m.shadowSide = THREE.BackSide;
  if (/FloorTile/.test(m.name)) { m.roughness = 0.18; m.envMapIntensity = 0.9; if (m.map) m.map.anisotropy = 8; }
  return m;
}

export async function loadGlb(url) {
  return new Promise((res, rej) => new GLTFLoader().load(url, res, undefined, rej));
}

/**
 * Lightmap on uv1 (for the reworked export: sharp tiling colour textures on uv0 + baked light on uv1).
 * meta.lightmap = { from: 'occlusion' | 'emissive' | 'files', intensity = 1, files: { <material name or t1_atlas>: url } }
 *   occlusion / emissive: the export carries the light in that glTF slot on TEXCOORD_1; it is moved to lightMap.
 *   files: one image per material (or per t1_atlas), loaded here, sRGB unless meta.lightmap.linear.
 *   web: Top 1/blender/bake/WEB_NOTES.md. { from: 'web', json: <top1_lightmaps.json url> }: lightmaps next to the json, flipY false,
 *     sRGB, uv1, max anisotropy; only on materials with userData.t1_use_lightmap, file from userData.t1_lightmap on the mesh or a
 *     parent; the material is cloned per (material, lightmap) so meshes that share both still merge into one draw call.
 * MeshBasicMaterial shows map x lightMap x intensity, so the surface stays unlit and sharp.
 */
export async function applyLightmaps(gltf, lm = null, maxAniso = 1) {
  if (!lm) return;
  if (lm.from === 'web') return webLightmaps(gltf, lm, maxAniso);
  const loader = new THREE.TextureLoader(), cache = new Map();
  const load = url => { if (!cache.has(url)) cache.set(url, new Promise(r => loader.load(url, t => { t.flipY = false; t.channel = 1; t.colorSpace = lm.linear ? THREE.NoColorSpace : THREE.SRGBColorSpace; r(t); }, undefined, () => r(null)))); return cache.get(url); };
  const jobs = [];
  gltf.scene.traverse(o => {
    if (!o.isMesh) return;
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      if (m.userData.lmDone) continue; m.userData.lmDone = true;
      let t = null;
      if (lm.from === 'occlusion' && m.aoMap) { t = m.aoMap; m.aoMap = null; }
      else if (lm.from === 'emissive' && m.emissiveMap) { t = m.emissiveMap; m.emissiveMap = null; if (m.emissive) m.emissive.set(0); }
      if (t) { t.channel = 1; m.lightMap = t; m.lightMapIntensity = lm.intensity ?? 1; m.needsUpdate = true; continue; }
      const url = lm.from === 'files' && lm.files && (lm.files[m.name] || lm.files[o.userData.t1_atlas]);
      if (url) jobs.push(load(url).then(tex => { if (tex) { m.lightMap = tex; m.lightMapIntensity = lm.intensity ?? 1; m.needsUpdate = true; } }));
    }
  });
  await Promise.all(jobs);
}

async function webLightmaps(gltf, lm, maxAniso) {
  let cfg;
  try { cfg = await (await fetch(lm.json)).json(); } catch (e) { console.warn('lightmaps: no json, flat fallback', e); return; }
  const base = lm.json.replace(/[^/]*$/, ''), loader = new THREE.TextureLoader(), tex = {};
  await Promise.all(Object.keys(cfg.lightmaps || {}).map(f => loader.loadAsync(base + f).then(t => {
    t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.channel = cfg.uv_channel ?? 1; t.anisotropy = maxAniso; tex[f] = t;
  }, e => console.warn('lightmap failed', f, e))));
  const intensity = lm.intensity ?? cfg.lightMapIntensity ?? 1.5 * Math.PI, clones = new Map();
  gltf.scene.traverse(o => {
    if (!o.isMesh || Array.isArray(o.material) || !o.material.userData.t1_use_lightmap) return;
    let n = o, f; while (n && !(f = n.userData.t1_lightmap)) n = n.parent;   // multi-material nodes: extras sit on the parent Group
    if (!f || !tex[f]) return;
    const k = o.material.uuid + '|' + f;
    if (!clones.has(k)) { const m = o.material.clone(); m.lightMap = tex[f]; m.lightMapIntensity = intensity; clones.set(k, m); }
    o.material = clones.get(k);
  });
}

export function buildGlbRoom(plan, gltf, { baked = false, maxAniso = 4 } = {}) {
  const meta = plan.meta || {}, H = plan.ceiling || 2.8;
  const src = gltf.scene; src.updateMatrixWorld(true);

  // ---- collect meshes by (tag group, material, attribute set), world transforms baked in
  const buckets = new Map(), mats = new Map();
  src.traverse(o => {
    if (!o.isMesh || !o.geometry) return;
    // the baked export tags what hides from above (userData.t1_hide_in_top_view); older exports go by name
    const g = o.userData.t1_hide_in_top_view ? [null, 'top'] : groupOf(o.name) || [null, 'shell'], key0 = g[1];
    let m = Array.isArray(o.material) ? o.material[0] : o.material;
    if (!mats.has(m)) mats.set(m, baked ? toBasic(m) : tune(m));
    m = mats.get(m);
    const geo = o.geometry.clone().applyMatrix4(o.matrixWorld);
    for (const k of Object.keys(geo.attributes)) if (!/^(position|normal|uv|uv1|color)$/.test(k)) geo.deleteAttribute(k);
    if (geo.attributes.color) m.vertexColors = true;   // COLOR_0 (the Top 1 WC: flat white + vertex-colour AO, no lightmap)
    if (!geo.index) geo.setIndex([...Array(geo.attributes.position.count).keys()]);
    const sig = key0 + '|' + m.uuid + '|' + Object.keys(geo.attributes).sort().join(',');
    if (!buckets.has(sig)) buckets.set(sig, { key: key0, tag: g[2], mat: m, geos: [] });
    buckets.get(sig).geos.push(geo);
  });

  const group = new THREE.Group(); group.name = 'room';
  const parts = {};
  for (const b of buckets.values()) {
    let part = parts[b.key];
    if (!part) {
      part = parts[b.key] = new THREE.Group(); part.name = 'glb-' + b.key;
      if (b.tag) part.userData.tip = b.tag;
      if (b.key === 'top') part.userData.top = true;
      group.add(part);
    }
    const geo = b.geos.length > 1 ? mergeGeometries(b.geos, false) : b.geos[0];
    b.geos.forEach(g => g !== geo && g.dispose());
    const mesh = new THREE.Mesh(geo, b.mat);
    mesh.name = b.key + ':' + b.mat.name; mesh.matrixAutoUpdate = false;
    if (/FloorTile/.test(b.mat.name)) mesh.userData.floor = true;   // receives, never casts (main.js shadowFlags)
    if (b.mat.transparent) mesh.renderOrder = 2;
    if (b.key === 'top' || b.mat.transparent || /CoveLED|Downlight/.test(b.mat.name)) mesh.userData.noPick = true;
    part.add(mesh);
  }
  // sharp textures: every map at the GPU's maximum anisotropy, trilinear mipmaps, never resized by the loader
  const SLOTS = ['map', 'emissiveMap', 'lightMap', 'aoMap', 'alphaMap'];
  for (const m of mats.values()) for (const s of SLOTS) {
    const t = m[s]; if (!t) continue;
    t.anisotropy = maxAniso; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  }
  src.traverse(o => { if (o.isMesh) o.geometry.dispose(); });

  // ---- walking: full-height walls, fixtures and the sealed bathroom; fixed leaves come in via main.js leafRects
  const rects = [], fixed = [];
  for (const w of plan.walls) if ((w.y ? w.y[0] : 0) < 0.5) { rects.push({ ...R(w.r), id: 'wall' }); fixed.push({ ...R(w.r), id: 'wall' }); }
  for (const b of plan.blockers || []) {
    const r = R(b.r);
    // kitchen units count as kitchen for doors and Furnish; the rest just blocks walking
    rects.push({ ...r, id: b.id === 'kitchen' ? 'kitchen' : 'blocked' }); fixed.push({ ...r, id: b.id });
  }
  const leaves = leafRects(plan.leaves);
  rects.push(...leaves);

  const top = parts.top ? [parts.top] : [];
  return {
    group, rects, fixed, openers: {}, interactive: [],
    doorZones: plan.doorZones || [], downlights: [], windows: [],
    anchors: { entrance: plan.entrance }, ceiling: H, baked, parts,
    /** ceilings, roof slab, cove LEDs and downlights hide for any view from above (top view, Furnish plan) */
    setTopHidden(on) { top.forEach(p => { p.visible = !on; }); },
    stats: { meshes: group.children.reduce((n, p) => n + p.children.length, 0), materials: mats.size },
  };
}
