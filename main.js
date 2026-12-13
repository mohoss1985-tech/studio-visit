// Integrator: wires engine + room + furniture + UI (DESIGN_SPEC §8).
import * as THREE from 'three';
import { createRenderer } from './engine/renderer.js';
import { loadMaterials } from './engine/materials.js';
import { addLighting, addGlbLighting } from './engine/lighting.js';
import { createCollider } from './engine/collide.js';
import { createControls } from './engine/controls.js';
import { createInteractor } from './engine/interact.js';
import { updateDoorLimits, blockedLine, doorPose } from './engine/doors.js';
import { contactShadow } from './engine/fx.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { FACT, LABELS, TIPS, NO_COLLIDE } from './assets/catalog.js';
import { buildRoom, worldFootprint } from './room/buildRoom.js';
import { buildGlbRoom, loadGlb, applyLightmaps } from './room/buildGlbRoom.js';
import { createOverlay } from './ui/overlay.js';
import { createTour, loadStops } from './ui/tour.js';
import { expandSteps } from './ui/steps.js';
import { createFurnish, restoreLayout } from './ui/furnish.js';
import { layoutApartment } from './ui/place.js';
import { setStrings, t } from './ui/i18n.js';
import { createTopView } from './ui/topview.js';

const getJSON = u => fetch(u).then(r => { if (!r.ok) throw new Error(u + ' ' + r.status); return r.json(); });
// which apartment: ?apt=studio|onebed|top1, else the one a shared #l= link was made for, else the first one with the choice cards shown
function whichApartment(list) {
  const ids = list.map(a => a.id), q = new URLSearchParams(location.search).get('apt');
  if (ids.includes(q)) return { apt: q, pick: false };
  const m = /[#&]l=([A-Za-z0-9_-]+)/.exec(location.hash || ''), a = m && layoutApartment(m[1]);
  if (a && ids.includes(a)) return { apt: a, pick: false };
  return { apt: ids[0], pick: true };
}
const aptUrl = id => location.pathname + '?apt=' + encodeURIComponent(id);

async function boot() {
  if (window.__noWebGL) return;
  let R;
  try { R = createRenderer(document.getElementById('c')); }
  catch (e) { document.getElementById('nogl').hidden = false; window.hideBoot && window.hideBoot(); return; }
  const { scene, camera, renderer } = R;
  const apts = await getJSON('data/apartments.json');
  const { apt, pick } = whichApartment(apts), base = 'data/' + apt + '/';
  const [M, plan, layout, rawStops] = await Promise.all([
    loadMaterials('textures/'), getJSON(base + 'room.json'), getJSON(base + 'layout.json'), loadStops(base + 'tour.json'),
  ]);
  const meta = plan.meta || {};
  const ROOM = meta.room || { x1: 0, z1: 0, x2: 2.5, z2: 4.2 };   // the main room: top view frames it
  if (meta.title) document.title = meta.title;
  if (meta.done) setStrings({ 'guide.done': meta.done });

  // room shell, light. A Blender-modelled apartment (meta.glb, Top 1) brings its own look; the others are built from data
  let room, light;
  if (meta.glb) {
    const baked = !!meta.glbBaked;
    const gltf = await loadGlb(meta.glb);
    await applyLightmaps(gltf, meta.lightmap, renderer.capabilities.getMaxAnisotropy());   // sharp tiling textures on uv0 + baked light on uv1, when the export has them
    room = buildGlbRoom(plan, gltf, { baked, maxAniso: renderer.capabilities.getMaxAnisotropy() });
    // AgX like Blender. Baked: the room's atlases already carry AgX + exposure, so its materials opt out (toneMapped false,
    // buildGlbRoom) and only the library furniture goes through AgX: whites keep their shading instead of clipping
    renderer.toneMapping = THREE.AgXToneMapping; renderer.toneMappingExposure = meta.exposure ?? (baked ? 0.9 : 1.05);
    scene.background = new THREE.Color(meta.sky || 0xdfe7ee);
    scene.environmentIntensity = baked ? 0.3 : 0.5;
    light = addGlbLighting(scene, { baked, windowDir: plan.windowDir || { x: 0, z: -1 }, center: meta.lightCenter || { x: 2.4, z: 1.7 }, rooms: meta.glows || [], shadowHalf: meta.shadowHalf || 4.4,
      floors: plan.floors.map(f => f.r) });
  } else {
    room = buildRoom(plan, M);
    light = addLighting(scene, { downlights: room.downlights, windowDir: plan.windowDir, ceilingY: room.ceiling, center: meta.lightCenter || { x: 1.8, z: 2.4 }, shadowHalf: meta.shadowHalf });
  }
  scene.add(room.group);
  // soft daylight from each window: an area light the size of the glass on the wall's room face, shining along the window's rot
  // (rot 0 shines to +z; `face` = window centre to the room face of its wall, 0.105 for the 20 cm wall)
  if (room.windows.length) RectAreaLightUniformsLib.init();
  for (const W of room.windows) {
    const y = W.sill + W.h / 2, r = THREE.MathUtils.degToRad(W.rot || 0), dx = Math.sin(r), dz = Math.cos(r), f = W.face ?? 0.105;
    const day = new THREE.RectAreaLight(0xeef3ff, 7, W.w, W.h);
    day.position.set(W.x + dx * f, y, W.z + dz * f); day.lookAt(W.x + dx * (f + 1), y, W.z + dz * (f + 1)); scene.add(day);
  }
  // LED strip under the wall cabinets of each kitchen run, lighting towards stripFace
  for (const k of Array.isArray(plan.kitchen) ? plan.kitchen : plan.kitchen ? [plan.kitchen] : []) {
    if (k.strip && light.addStrip) { const [a, b, c, d, y] = k.strip; light.addStrip(a, b, c, d, y, { face: k.stripFace || meta.stripFace || meta.lightCenter }); }
  }

  // furniture from the layout (hash / saved layout wins)
  restoreLayout(layout, apt);
  const objs = {}, catalog = {};
  let styled = false;
  for (const it of layout) {
    const make = FACT[it.asset]; if (!make) continue;
    const a = make(M); a.group.name = it.id; a.group.userData.tip = TIPS[it.asset];
    if (!NO_COLLIDE.has(it.asset)) a.group.add(contactShadow(a.size.w, a.size.d, 0.32));
    scene.add(a.group); objs[it.id] = a;
    catalog[it.asset] = { size: a.size, footprint: a.footprint, label: LABELS[it.asset], flat: it.asset === 'rug' };
  }
  const apply = it => {
    const a = objs[it.id]; if (!a) return;
    a.group.visible = !!it.enabled;   // Styled changes the light only, never which pieces are there
    a.group.position.set(it.x, 0, it.z); a.group.rotation.y = THREE.MathUtils.degToRad(it.rot || 0);
  };
  layout.forEach(apply);
  const furnRects = () => layout.filter(o => o.enabled && objs[o.id] && !NO_COLLIDE.has(o.asset))
    .flatMap(o => worldFootprint(objs[o.id], o.x, o.z, o.rot || 0).map(r => ({ ...r, id: o.id })));
  // walking: walls, kitchen and the open room-door leaves keep the eye 28 cm away (controls RADIUS); furniture is low,
  // so its rects let you 6 cm closer (the studio's 60 cm gap between bed and couch stays walkable)
  const roomDoors = (plan.doors || []).map(d => room.openers[d.id]).filter(op => op && op.door && !op.slide);
  const leafRects = () => roomDoors.filter(op => op.deg > 2).flatMap(op => {
    const P = doorPose(op.door), [hx, hz] = P.hinge, [ex, ez] = P.edge(op.deg), n = Math.ceil(Math.hypot(ex - hx, ez - hz) / 0.05);
    return Array.from({ length: n + 1 }, (_, i) => { const x = hx + (ex - hx) * i / n, z = hz + (ez - hz) * i / n; return { x1: x, z1: z, x2: x, z2: z, id: 'door' }; });
  });
  const walkRects = () => [...room.rects, ...furnRects().map(r => ({ ...r, inset: 0.06 })), ...leafRects()];
  const onFloor = (x, z) => plan.floors.some(f => x >= f.r[0] && x <= f.r[2] && z >= f.r[1] && z <= f.r[3]);
  const collider = createCollider(walkRects(), { inside: onFloor });   // walk goals and planned paths stay on the floor
  let leafKey = '';   // re-collide when a room door swings (checked every frame, cheap)
  const leafSync = () => { const k = roomDoors.map(op => Math.round(op.deg)).join(); if (k !== leafKey) { leafKey = k; collider.set(walkRects()); } };

  // interaction: everything with an opener glows and opens on tap
  const interactor = createInteractor({ camera, dom: renderer.domElement, scene });
  // a tap opens or closes that one door; a door that stops below 80° says what is in its way (dock info row)
  const BLOCKERS = { wall: { en: 'Wall' }, kitchen: { en: 'Kitchen units' } };
  const nameOf = id => { const it = layout.find(o => o.id === id), L = it ? LABELS[it.asset] : BLOCKERS[id]; return L ? L.en : String(id); };
  const register = (list, openers, piece) => (list || []).forEach(i => {
    const op = typeof i.opener === 'string' ? openers && openers[i.opener] : i.opener;
    if (i.object) interactor.add(i.object, { label: i.label, onTap: () => {
      if (!op || !op.toggle) return;
      op.toggle();
      const msg = op.isOpen && blockedLine(op, piece ? nameOf(piece) : i.label, nameOf(op.blockedBy));
      if (msg) overlay.toast(msg, 3600);
    } });
  });
  Object.entries(objs).forEach(([id, a]) => register(a.interactive, a.openers, id));
  register(room.interactive, room.openers);
  // hinged doors stop 2° short of whatever stands in their swing; recomputed whenever the layout changes
  // (results on each piece as asset.doorLimits, room doors and kitchen on room.doorLimits)
  const refreshDoors = () => updateDoorLimits([...Object.entries(objs).map(([id, asset]) => ({ id, asset })), { id: 'room', asset: room }],
    [...room.rects.filter(r => r.id !== 'blocked'), ...furnRects().map(r => ({ ...r, h: objs[r.id].size.h }))]);
  refreshDoors();

  const controls = createControls({ camera, dom: renderer.domElement, collider, eye: 1.65, interactor });
  controls.setPose(room.anchors.entrance);
  controls.on('tap-floor', p => controls.walkTo(p.x, p.z));

  // overlay + guide: one "visit" mode, the tour autoplays on top of free exploring
  // (tour.json uses yaw 0 = -z; controls use yaw 0 = +z, so add PI)
  let tour, furnish, topv;
  const overlay = createOverlay({
    apartments: apts, apt, pick, map: meta.map,
    // the shown apartment: keep ?apt= in the address so a reload stays here; the other: reload with its ?apt=
    onPickApt: (id, reload) => { if (reload) location.href = aptUrl(id); else try { history.replaceState(null, '', aptUrl(id) + location.hash); } catch (e) {} },
    onStart: i => { controls.setZoom(1); tour.start(i || 0); },   // from the intro only: the one place zoom resets
    // Explore: the tour waits where it is (no autoplay, no captions). Tour: it resumes from that stop (or starts / replays)
    onExplore: () => { topv.off(true); tour.pause(true); }, onTour: () => { topv.off(true); tour.play(); },   // any guide button first leaves the top view
    onPrev: () => { topv.off(true); tour.prev(); }, onNext: () => { topv.off(true); tour.next(); }, onStep: i => { topv.off(true); tour.goTo(i); },
    onStyled: on => { styled = !!on; light.setMode(styled ? 'styled' : 'real'); R.renderer.shadowMap.needsUpdate = true; },
    onFurnish: () => { topv.off(true); tour.pause(true); furnish.enter(); }, onTop: () => topv.toggle(),
  });
  // one forward tap = one step of <= 80 cm: in-between steps along the planned path (doorways, 28 cm from walls)
  const e0 = room.anchors.entrance, RAD = controls.radius;
  const route = (a, b) => collider.path(a.x, a.z, b.x, b.z, RAD);
  const stops = expandSteps(rawStops, e0 && { x: e0.x, z: e0.z }, route).map(s => ({ ...s, yaw: s.yaw + Math.PI, then: s.then ? { ...s.then, yaw: s.then.yaw + Math.PI } : undefined }));
  const openerByName = n => {
    if (room.openers[n]) return room.openers[n];
    const a = objs[n]; if (!a) return null;
    return a.openers.both || a.openers.left || Object.values(a.openers)[0];
  };
  tour = createTour({ controls, overlay, stops, openers: openerByName });
  // looking around never stops the guide (its dwell waits); walking pauses autoplay and keeps the stop
  controls.on('user-look', () => { tour.onUserInput('look'); overlay.activity('look'); });
  controls.on('user-move', () => { tour.onUserInput('move'); overlay.activity('move'); });
  // the canvas fills the screen; the floating controls cover a band at the bottom: lift the view centre above it
  const syncInset = () => R.setViewInset(overlay.viewInset());
  syncInset(); addEventListener('resize', syncInset);
  controls.on('pinch-back', () => overlay.backSeen());
  controls.on('back-blocked', () => overlay.toast(t('toast.backBlocked'), 2000));
  const planInfo = () => ({ w: (meta.map || {}).w ?? 5.0, d: (meta.map || {}).d ?? 5.0, rects: [...room.fixed.filter(r => r.id !== 'wall'), ...furnRects()], doors: room.doorZones });
  overlay.setPlan(planInfo());
  // top view: rise above the main room, show the gaps between pieces (footprints + wall rects), tap the floor to drop down
  topv = createTopView({
    R, camera, controls, room, bounds: ROOM, furnRects, collider, tour, overlay,
    onFloor,
  });

  furnish = createFurnish({
    renderer: R, scene, camera, layout, catalog, collider, room: ROOM, fixed: room.fixed, doors: room.doorZones,
    apt, view: meta.view, presets: meta.presets || [], presetsNote: meta.presetsNote, title: meta.title,
    floors: plan.floors.map(f => ({ x1: f.r[0], z1: f.r[1], x2: f.r[2], z2: f.r[3] })),   // the real L-shaped floor: hard placement rules read it
    getObject: id => objs[id] && objs[id].group, ceilingHeight: room.ceiling,
    onCamera: c => R.setCamera(c), toast: s => overlay.toast(s),
    onEnter: () => { controls.enabled = false; room.setTopHidden && room.setTopHidden(true); overlay.setMode('furnish'); syncInset(); },
    onExit: () => { controls.enabled = true; room.setTopHidden && room.setTopHidden(false); overlay.setMode('visit'); syncInset(); },
    // "Walk this layout": first person at the entrance, looking into the room, with the new furniture already in the collider
    onWalk: () => { topv.off(true); tour.pause(true); controls.setPose(room.anchors.entrance); overlay.toast('Walking your layout. Open Furnish to change it.', 3600); },
    onChange: lay => { lay.forEach(apply); Object.values(objs).forEach(a => boxes.delete(a.group)); collider.set(walkRects()); refreshDoors(); overlay.setPlan(planInfo()); R.renderer.shadowMap.needsUpdate = true; },
  });

  // shadows: solid opaque surfaces cast, every lit surface receives
  const shadowFlags = root => root.traverse(o => {
    if (!o.isMesh || !o.material || o.userData.noPick && o.material.isMeshBasicMaterial) return;
    const m = Array.isArray(o.material) ? o.material[0] : o.material;
    if (!m.isMeshStandardMaterial) return;
    o.receiveShadow = true;
    o.castShadow = !m.transparent && !o.userData.floor;   // walls cast too: no light leaks from the bathroom
  });
  shadowFlags(scene);
  let frameN = 0, shadowsOn = R.renderer.shadowMap.enabled, slowSecs = 0, lastFpsCheck = 0;
  const gl = R.renderer;

  // ---- name tags: what sits at the centre of the view gets a small tag above it
  const gaze = new THREE.Raycaster(); gaze.far = 5.5; gaze.camera = camera;
  const C0 = new THREE.Vector2(0, 0), tipBox = new THREE.Box3(), tipV = new THREE.Vector3();
  const pickables = [room.group, ...Object.values(objs).map(a => a.group)];
  const shown = o => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; };
  const tagged = o => { for (let p = o; p; p = p.parent) if (p.userData && p.userData.tip) return p; return null; };
  let gazeT = 0, tipObj = null;
  const boxes = new WeakMap();
  furnish.normalize();   // a shared link or old save with a piece in a wall moves it to the nearest valid spot
  const topOf = o => { let b = boxes.get(o); if (!b) { b = new THREE.Box3().setFromObject(o); boxes.set(o, b); } return b; };
  function updateTip(dt) {
    // tags show whenever you are free to look, tour stop included; hidden while the camera glides between stops
    if (overlay.mode !== 'visit' || tour.gliding) { if (tipObj) { tipObj = null; overlay.setTip(null); } return; }
    gazeT += dt;
    if (gazeT > 0.12) {
      gazeT = 0;
      C0.y = R.viewCenterY;   // the aim dot: the centre of the view above the floating controls
      gaze.setFromCamera(C0, camera);
      let hit = null;
      for (const h of gaze.intersectObjects(pickables, true)) {
        if (h.object.userData.noPick || h.object.isSprite || !shown(h.object)) continue;
        hit = h; break;
      }
      tipObj = hit ? tagged(hit.object) : null;
    }
    if (!tipObj) { overlay.setTip(null); return; }
    const b = topOf(tipObj), cv = renderer.domElement;
    tipV.set((b.min.x + b.max.x) / 2, Math.min(b.max.y, room.ceiling - 0.15) + 0.05, (b.min.z + b.max.z) / 2).project(camera);
    if (tipV.z > 1) { overlay.setTip(null); return; }
    const W = cv.clientWidth, H = cv.clientHeight;
    const aimY = H * (1 - R.viewCenterY) / 2;
    const x = THREE.MathUtils.clamp((tipV.x + 1) / 2 * W, 90, W - 90), y = THREE.MathUtils.clamp((1 - tipV.y) / 2 * H, 104, aimY - 14);   // below the apartment chip
    overlay.setTip(tipObj.userData.tip, x, y);
  }

  R.onFrame((dt, t) => {
    updateTip(dt);
    // refresh the shadow map every 3rd frame (doors and furniture move slowly), or at once when a light moved
    frameN++;
    if (shadowsOn && (light.takeShadowDirty() || frameN % 3 === 0)) gl.shadowMap.needsUpdate = true;
    // a phone that still runs below 24 fps at the lowest resolution loses the shadows
    if (shadowsOn && t - lastFpsCheck > 1) {
      lastFpsCheck = t;
      slowSecs = (R.quality.fps && R.quality.fps < 24 && R.quality.pixelRatio <= 1.0) ? slowSecs + 1 : 0;
      if (slowSecs >= 4) { shadowsOn = false; gl.shadowMap.enabled = false; light.spots.forEach(s => (s.castShadow = false)); }
    }
    leafSync();
    controls.update(dt);
    tour.update(dt);
    light.update(camera.position, dt);
    const p = controls.pose; overlay.setPose({ x: p.x, z: p.z, yaw: p.yaw - Math.PI });
  });
  requestAnimationFrame(() => requestAnimationFrame(() => window.hideBoot && window.hideBoot()));
  window.__studio = { apt, R, scene, camera, controls, layout, objs, room, collider, tour, furnish, light };
  // test hook for screenshots: the parent page may set the camera, hide the UI and ask for render stats (nothing else)
  window.addEventListener('message', e => {
    const m = e.data; if (!m || m.studio !== 'debug' || window.parent === window) return;   // only when embedded for testing
    if (m.pose) { tour.pause(true); controls.setPose({ x: +m.pose.x, z: +m.pose.z, yaw: +m.pose.yaw + Math.PI, pitch: +m.pose.pitch || 0 }); }
    if ('ui' in m) { const u = document.getElementById('ui'); if (u) u.style.visibility = m.ui ? '' : 'hidden'; }
    if (m.styled !== undefined) { styled = !!m.styled; light.setMode(styled ? 'styled' : 'real'); R.renderer.shadowMap.needsUpdate = true; }
    if (m.open) { const o = openerByName(m.open); o && o.toggle && o.toggle(); }
    const gl = R.renderer, i = gl.info.render;
    e.source && e.source.postMessage({ studio: 'stats', calls: i.calls, tris: i.triangles, fps: R.quality.fps, pr: R.quality.pixelRatio, shadows: gl.shadowMap.enabled,
      pose: { ...controls.pose }, cam: [camera.position.x, camera.position.y, camera.position.z, camera.rotation.x, camera.rotation.y, camera.rotation.order], fov: camera.fov }, '*');
  });
}

boot().catch(e => {
  console.error(e);
  const b = document.getElementById('boot-t'); if (b) b.textContent = 'Error: ' + e.message;
});
