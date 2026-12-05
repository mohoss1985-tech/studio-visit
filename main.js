// Integrator: wires engine + room + furniture + UI (DESIGN_SPEC §8).
import * as THREE from 'three';
import { createRenderer } from './engine/renderer.js';
import { loadMaterials } from './engine/materials.js';
import { addLighting } from './engine/lighting.js';
import { createCollider } from './engine/collide.js';
import { createControls } from './engine/controls.js';
import { createInteractor } from './engine/interact.js';
import { updateDoorLimits, blockedLine } from './engine/doors.js';
import { contactShadow } from './engine/fx.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import * as F from './assets/furniture.js';
import { buildRoom, worldFootprint } from './room/buildRoom.js';
import { createOverlay } from './ui/overlay.js';
import { createTour, loadStops } from './ui/tour.js';
import { createFurnish, restoreLayout } from './ui/furnish.js';
import { createTopView } from './ui/topview.js';

const getJSON = u => fetch(u).then(r => { if (!r.ok) throw new Error(u + ' ' + r.status); return r.json(); });
// couch: back against the south wall (rot 180), so chaise 'right' puts the chaise along the west wall (Mo's plan)
const FACT = {
  pax: M => F.makeWardrobePAX(M), platsa: M => F.makeWardrobePLATSA(M), bed: M => F.makeBedMALM(M, { w: 1.85, mattress: [1.8, 2.0] }),
  sofa: M => F.makeSofaFRIHETEN(M, { chaise: 'right' }), chest: M => F.makeChestMALM2(M), table: M => F.makeTableBURVIK(M),
  rug: M => F.makeRug(M, { kind: 'fur', w: 1.0, l: 1.5 }), tv: M => F.makeTV55(M, { wall: true, y: 1.2, w: 0.96, h: 0.56 }),
  plant: M => F.makePlant(M, { h: 0.9 }), lamp: M => F.makeFloorLamp(M),
  // pieces to try (off by default): PAX + BERGSBO sliding doors in two IKEA sizes (one builder), SANDSBERG table and 2 chairs
  bergsbo200: M => F.makeWardrobeBERGSBO(M, { w: 2.0, h: 2.36, label: 'Sliding wardrobe 200' }),
  bergsbo200s: M => F.makeWardrobeBERGSBO(M, { w: 2.0, h: 2.01, label: 'Sliding wardrobe 200 x 201' }),
  bergsbo150: M => F.makeWardrobeBERGSBO(M, { w: 1.5, h: 2.01, label: 'Sliding wardrobe 150' }),
  sandsberg: M => F.makeTableSetSANDSBERG(M),
  otis: M => F.makeWardrobeOTIS(M), mulig: M => F.makeRackMULIG(M),   // Home Centre Otis (sliding, like BERGSBO), IKEA MULIG rack
};
const LABELS = {
  pax: { en: 'Wardrobe C2' }, platsa: { en: 'Wardrobe C1' }, bed: { en: 'Bed' }, sofa: { en: 'Couch' }, chest: { en: 'Bedside chest' },
  table: { en: 'Side table' }, rug: { en: 'Rug' }, tv: { en: 'TV' }, plant: { en: 'Plant' }, lamp: { en: 'Floor lamp' },
  bergsbo200: { en: 'Sliding wardrobe 200 x 236' }, bergsbo200s: { en: 'Sliding wardrobe 200 x 201' }, bergsbo150: { en: 'Sliding wardrobe 150' }, sandsberg: { en: 'Table and 2 chairs' },
  otis: { en: 'Sliding wardrobe Otis' }, mulig: { en: 'Clothes rack' },
};
const NO_COLLIDE = new Set(['rug', 'tv']);   // flat or wall-hung: you walk over / past them. Plant and lamp are solid now.
// name tag shown when you look at a piece (sizes are Mo's own numbers)
const TIPS = {   // all sizes: width × height × depth
  pax: { name: 'Wardrobe C2', detail: 'IKEA PAX · 100 × 201 × 58 cm, 2 doors' }, platsa: { name: 'Wardrobe C1', detail: 'IKEA PLATSA · 120 × 123 × 42 cm, lower' },
  bed: { name: 'Bed', detail: '180 × 200 mattress, white frame 185 × 100 × 209 cm' }, sofa: { name: 'L couch', detail: 'IKEA FRIHETEN · 230 × 86 × 151 cm' },
  tv: { name: 'TV', detail: '43 inch · 96 × 56 × 5 cm' }, chest: { name: 'Bedside chest', detail: 'IKEA MALM · 40 × 55 × 48 cm' },
  table: { name: 'Side table', detail: 'IKEA BURVIK · Ø 38 × 55 cm' }, rug: { name: 'Rug', detail: '100 × 3 × 150 cm' },
  plant: { name: 'Plant', detail: '50 × 90 × 50 cm' }, lamp: { name: 'Floor lamp', detail: '32 × 170 × 32 cm' },
  bergsbo200: { name: 'Sliding wardrobe (BERGSBO)', detail: '200 × 236 × 66 cm' }, bergsbo200s: { name: 'Sliding wardrobe (BERGSBO)', detail: '200 × 201 × 66 cm' }, bergsbo150: { name: 'Sliding wardrobe (BERGSBO)', detail: '150 × 201 × 66 cm' },
  sandsberg: { name: 'Table and 2 chairs (SANDSBERG)', detail: 'table 67 × 75 × 67 cm, chairs 39 × 77 × 47 cm' },
  otis: { name: 'Sliding wardrobe (Otis)', detail: '192 × 200 × 53 cm' }, mulig: { name: 'Clothes rack (MULIG)', detail: '99 × 152 × 46 cm' },
};
const ROOM = { x1: 0, z1: 0, x2: 2.5, z2: 4.2 };

async function boot() {
  if (window.__noWebGL) return;
  let R;
  try { R = createRenderer(document.getElementById('c')); }
  catch (e) { document.getElementById('nogl').hidden = false; window.hideBoot && window.hideBoot(); return; }
  const { scene, camera, renderer } = R;
  const [M, plan, layout, rawStops] = await Promise.all([
    loadMaterials('textures/'), getJSON('data/room.json'), getJSON('data/layout.json'), loadStops('data/tour.json'),
  ]);

  // room shell, light
  const room = buildRoom(plan, M);
  scene.add(room.group);
  const light = addLighting(scene, { downlights: room.downlights, windowDir: plan.windowDir, ceilingY: room.ceiling, center: { x: 1.8, z: 2.4 } });
  // soft daylight from the window: an area light the size of the glass, shining into the room
  if (plan.window) {
    RectAreaLightUniformsLib.init();
    const W = plan.window, y = W.sill + W.h / 2;
    const day = new THREE.RectAreaLight(0xeef3ff, 7, W.w, W.h);
    day.position.set(W.x, y, 0.005); day.lookAt(W.x, y, 1); scene.add(day);
  }
  if (plan.kitchen && plan.kitchen.strip && light.addStrip) { const [a, b, c, d, y] = plan.kitchen.strip; light.addStrip(a, b, c, d, y, { face: { x: 3.4, z: 3.1 } }); }

  // furniture from the layout (hash / saved layout wins)
  restoreLayout(layout);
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
  const collider = createCollider([...room.rects, ...furnRects()]);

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
    onStart: i => { controls.setZoom(1); tour.start(i || 0); },   // from the intro only: the one place zoom resets
    onExplore: () => {}, onPlay: () => { topv.off(true); tour.toggle(); },   // any guide button first leaves the top view
    onPrev: () => { topv.off(true); tour.prev(); }, onNext: () => { topv.off(true); tour.next(); }, onStep: i => { topv.off(true); tour.goTo(i); },
    onStyled: on => { styled = !!on; light.setMode(styled ? 'styled' : 'real'); R.renderer.shadowMap.needsUpdate = true; },
    onFurnish: () => { topv.off(true); tour.pause(true); furnish.enter(); }, onTop: () => topv.toggle(),
  });
  const stops = rawStops.map(s => ({ ...s, yaw: s.yaw + Math.PI, then: s.then ? { ...s.then, yaw: s.then.yaw + Math.PI } : undefined }));
  const openerByName = n => {
    if (room.openers[n]) return room.openers[n];
    const a = objs[n]; if (!a) return null;
    return a.openers.both || a.openers.left || Object.values(a.openers)[0];
  };
  tour = createTour({ controls, overlay, stops, openers: openerByName });
  // looking around never stops the guide (its dwell waits); walking pauses autoplay and keeps the stop
  controls.on('user-look', () => tour.onUserInput('look'));
  controls.on('user-move', () => tour.onUserInput('move'));
  const planInfo = () => ({ w: 5.0, d: 5.0, rects: [...room.fixed.filter(r => r.id !== 'wall'), ...furnRects()], doors: room.doorZones });
  overlay.setPlan(planInfo());
  // top view: rise above the main room, show the gaps between pieces (footprints + wall rects), tap the floor to drop down
  topv = createTopView({
    R, camera, controls, room, bounds: ROOM, furnRects, collider, tour, overlay,
    onFloor: (x, z) => plan.floors.some(f => x >= f.r[0] && x <= f.r[2] && z >= f.r[1] && z <= f.r[3]),
  });

  furnish = createFurnish({
    renderer: R, scene, camera, layout, catalog, collider, room: ROOM, fixed: room.fixed, doors: room.doorZones,
    floors: plan.floors.map(f => ({ x1: f.r[0], z1: f.r[1], x2: f.r[2], z2: f.r[3] })),   // the real L-shaped floor: hard placement rules read it
    getObject: id => objs[id] && objs[id].group, ceilingHeight: room.ceiling,
    onCamera: c => R.setCamera(c), toast: s => overlay.toast(s),
    onEnter: () => { controls.enabled = false; overlay.setMode('furnish'); },
    onExit: () => { controls.enabled = true; overlay.setMode('visit'); },
    // "Walk this layout": first person at the entrance, looking into the room, with the new furniture already in the collider
    onWalk: () => { topv.off(true); tour.pause(true); controls.setPose(room.anchors.entrance); overlay.toast('Walking your layout. Open Furnish to change it.', 3600); },
    onChange: lay => { lay.forEach(apply); Object.values(objs).forEach(a => boxes.delete(a.group)); collider.set([...room.rects, ...furnRects()]); refreshDoors(); overlay.setPlan(planInfo()); R.renderer.shadowMap.needsUpdate = true; },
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
  let frameN = 0, shadowsOn = true, slowSecs = 0, lastFpsCheck = 0;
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
    const x = THREE.MathUtils.clamp((tipV.x + 1) / 2 * W, 90, W - 90), y = THREE.MathUtils.clamp((1 - tipV.y) / 2 * H, 52, H * 0.5 - 14);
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
    controls.update(dt);
    tour.update(dt);
    light.update(camera.position, dt);
    const p = controls.pose; overlay.setPose({ x: p.x, z: p.z, yaw: p.yaw - Math.PI });
  });
  requestAnimationFrame(() => requestAnimationFrame(() => window.hideBoot && window.hideBoot()));
  window.__studio = { R, scene, camera, controls, layout, objs, room, collider, tour, furnish, light };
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
