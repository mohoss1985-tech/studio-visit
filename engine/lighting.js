// Engine A · lighting rig (research/04): hemisphere + dim window dir + 2 following spots,
// other downlights = emissive disc + glow sprite + floor light pool.
import * as THREE from 'three';
import { lightPool, glowSprite, poolTexture } from './fx.js';

const REAL = { light: new THREE.Color(0xfff1de), hemiSky: new THREE.Color(0xfff4e6), hemiGround: new THREE.Color(0xbfbbb2), glow: new THREE.Color(0xfff0d8), pool: new THREE.Color(0xffe6c4) };
const STYLED = { light: new THREE.Color(0xffc690), hemiSky: new THREE.Color(0xffe6cc), hemiGround: new THREE.Color(0xb8aa98), glow: new THREE.Color(0xffd0a0), pool: new THREE.Color(0xffcf9c) };

export function addLighting(scene, { downlights = [], windowDir = { x: 1, z: 0 }, ceilingY = 2.4, center = { x: 1.25, z: 2.1 }, shadowHalf = 3.5 } = {}) {
  const group = new THREE.Group(); group.name = 'lighting'; scene.add(group);

  const hemi = new THREE.HemisphereLight(REAL.hemiSky.getHex(), REAL.hemiGround.getHex(), 0.26);
  group.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff0dc, 1.1);
  const wl = Math.hypot(windowDir.x, windowDir.z) || 1;
  sun.position.set(center.x + (windowDir.x / wl) * 5, 2.0, center.z + (windowDir.z / wl) * 5);
  sun.target.position.set(center.x, 0.8, center.z);
  // directional light with soft shadows for contrast (furniture, wardrobes against the walls)
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -shadowHalf, right: shadowHalf, top: shadowHalf, bottom: -shadowHalf, near: 0.5, far: 14 });   // half-size from the apartment data (studio 3.5)
  sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.03; sun.shadow.radius = 3;
  group.add(sun, sun.target);

  // ---- downlight visuals
  const discGeo = new THREE.CircleGeometry(0.045, 20); discGeo.rotateX(Math.PI / 2);
  const trimGeo = new THREE.RingGeometry(0.045, 0.058, 20); trimGeo.rotateX(Math.PI / 2);
  const discMat = new THREE.MeshBasicMaterial({ color: 0xfff6e8, toneMapped: false });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0xeeeeea, roughness: 0.5 });
  const DL = downlights.map((d) => {
    const g = new THREE.Group(); g.position.set(d.x, ceilingY - 0.003, d.z);
    const disc = new THREE.Mesh(discGeo, discMat), trim = new THREE.Mesh(trimGeo, trimMat);
    disc.userData.noPick = trim.userData.noPick = true;
    const glow = glowSprite(0.55); glow.position.y = -0.04;
    const pool = lightPool(0.95); pool.position.set(0, 0.006 - (ceilingY - 0.003), 0);
    g.add(disc, trim, glow, pool);
    group.add(g);
    return { x: d.x, z: d.z, g, glow, pool, glowO: glow.material.opacity, poolO: pool.material.opacity };
  });

  // ---- 2 following spots, smooth crossfade
  const SPOT_I = 16;
  const spots = [0, 1].map(() => {
    const s = new THREE.SpotLight(REAL.light.getHex(), 0, 6, 1.0, 0.9, 2);
    s.visible = false; s.userData.idx = -1; s.userData.k = 0;
    // soft real shadows from the 2 lights nearest to you (furniture, doors, kitchen)
    s.castShadow = true;
    s.shadow.mapSize.set(1024, 1024);
    s.shadow.camera.near = 0.05; s.shadow.camera.far = 6;
    s.shadow.bias = -0.0004; s.shadow.normalBias = 0.025; s.shadow.radius = 4;
    group.add(s, s.target);
    return s;
  });
  let wanted = [-1, -1];
  let shadowDirty = true;
  let mode = 'real', mix = 0, mixTarget = 0;           // mix: 0 real, 1 styled
  let last = performance.now();
  const strips = [], lampPools = [];
  const tmp = new THREE.Color();

  function assign(cam) {
    if (!DL.length) return;
    const order = DL.map((d, i) => ({ i, d2: (d.x - cam.x) ** 2 + (d.z - cam.z) ** 2 })).sort((a, b) => a.d2 - b.d2);
    wanted = order.slice(0, Math.min(2, DL.length)).map((o) => o.i);
  }

  function applyMix() {
    const lerpC = (a, b, out) => out.copy(a).lerp(b, mix);
    lerpC(REAL.hemiSky, STYLED.hemiSky, hemi.color);
    lerpC(REAL.hemiGround, STYLED.hemiGround, hemi.groundColor);
    hemi.intensity = 0.26 - 0.06 * mix;
    sun.intensity = 1.1 - 0.4 * mix;
    sun.color.set(0xfff0dc).lerp(tmp.set(0xffe2c4), mix);
    const lc = lerpC(REAL.light, STYLED.light, new THREE.Color());
    spots.forEach((s) => s.color.copy(lc));
    DL.forEach((d) => {
      d.glow.material.color.copy(lerpC(REAL.glow, STYLED.glow, tmp));
      d.pool.material.color.copy(lerpC(REAL.pool, STYLED.pool, tmp));
    });
    strips.forEach((s) => s.setMix(mix));
    lampPools.forEach((s) => s.setMix(mix));
  }

  function update(cam, dt) {
    const now = performance.now();
    if (dt === undefined) { dt = Math.min(0.1, (now - last) / 1000); }
    last = now;
    if (cam) assign(cam);
    // crossfade: a spot whose downlight is not wanted fades out, then jumps to a free wanted one
    const used = new Set();
    spots.forEach((s) => { if (wanted.includes(s.userData.idx)) used.add(s.userData.idx); });
    spots.forEach((s) => {
      const keep = wanted.includes(s.userData.idx);
      if (!keep) {
        s.userData.k = Math.max(0, s.userData.k - dt * 2.5);
        if (s.userData.k === 0) {
          const free = wanted.find((w) => !used.has(w));
          if (free !== undefined) {
            s.userData.idx = free; used.add(free);
            const d = DL[free];
            s.position.set(d.x, ceilingY - 0.05, d.z); s.target.position.set(d.x, 0, d.z);
            s.target.updateMatrixWorld(); shadowDirty = true;
          }
        }
      } else s.userData.k = Math.min(1, s.userData.k + dt * 2.5);
      const sm = s.userData.k * s.userData.k * (3 - 2 * s.userData.k);
      s.intensity = SPOT_I * sm * (1 + 0.15 * mix);
      s.visible = s.intensity > 0.01;
    });
    // lights that are physically lit by a spot get a little less decal glow so they don't double up
    DL.forEach((d, i) => {
      const s = spots.find((q) => q.userData.idx === i);
      const k = s ? s.userData.k : 0;
      d.pool.material.opacity = d.poolO * (1 - 0.35 * k) * (1 + 0.25 * mix);
    });
    if (Math.abs(mix - mixTarget) > 1e-3) {
      mix += Math.sign(mixTarget - mix) * Math.min(Math.abs(mixTarget - mix), dt / 0.9);
      applyMix();
    }
  }

  function setMode(m) {
    mode = m === 'styled' ? 'styled' : 'real';
    mixTarget = mode === 'styled' ? 1 : 0;
  }

  /** soft warm LED strip under wall cabinets, from (x1,z1) to (x2,z2) at height y. Only visible in styled mode.
   *  opts.face = {x,z} point the strip lights towards (default: room centre). */
  function addStrip(x1, z1, x2, z2, y = 1.45, opts = {}) {
    const len = Math.hypot(x2 - x1, z2 - z1) || 0.01;
    const ang = Math.atan2(z2 - z1, x2 - x1);
    const face = opts.face || center;
    const g = new THREE.Group(); g.position.set((x1 + x2) / 2, y, (z1 + z2) / 2); g.rotation.y = -ang;
    // local +z side = towards the room? decide the sign from the face point
    const nx = Math.sin(ang), nz = Math.cos(ang);       // world dir of local +z
    const side = ((face.x - g.position.x) * nx + (face.z - g.position.z) * nz) >= 0 ? 1 : -1;
    const bar = new THREE.Mesh(new THREE.BoxGeometry(len, 0.01, 0.012), new THREE.MeshBasicMaterial({ color: 0xffd9a8, toneMapped: false }));
    bar.userData.noPick = true;
    // wall-wash: vertical additive gradient just in front of the wall, falling below the bar
    const wash = new THREE.Mesh(new THREE.PlaneGeometry(len, 0.5), new THREE.MeshBasicMaterial({
      map: stripTex(), color: 0xffbf80, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    wash.position.set(0, -0.25, side * 0.02); wash.rotation.y = side > 0 ? 0 : Math.PI; wash.userData.noPick = true; wash.renderOrder = 2;
    // warm haze on the worktop below
    const spill = new THREE.Mesh(new THREE.PlaneGeometry(len * 1.05, 0.55), new THREE.MeshBasicMaterial({
      map: poolTexture(), color: 0xffb870, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    spill.rotation.x = -Math.PI / 2; spill.position.set(0, -(y - 0.92), side * 0.2); spill.userData.noPick = true; spill.renderOrder = 2;
    g.add(bar, wash, spill); group.add(g);
    const s = { group: g, setMix(k) { g.visible = k > 0.01; wash.material.opacity = 0.5 * k; spill.material.opacity = 0.35 * k; bar.material.opacity = 1; } };
    s.setMix(mix); strips.push(s); return g;
  }
  /** floor-lamp style warm pool on the floor, shown in styled mode */
  function addLampPool(x, z, radius = 1.2) {
    const p = lightPool(radius, { color: 0xffbf80, opacity: 0 }); p.position.set(x, 0.007, z);
    const gl = glowSprite(0.7, { color: 0xffc890, opacity: 0 }); gl.position.set(x, 1.45, z);
    group.add(p, gl);
    const s = { setMix(k) { p.visible = gl.visible = k > 0.01; p.material.opacity = 0.34 * k; gl.material.opacity = 0.35 * k; } };
    s.setMix(mix); lampPools.push(s); return p;
  }

  assign({ x: center.x, z: center.z }); update({ x: center.x, z: center.z }, 5);
  /** true once after a spot moved: the caller refreshes the shadow map */
  function takeShadowDirty() { const d = shadowDirty; shadowDirty = false; return d; }
  return { update, setMode, addStrip, addLampPool, takeShadowDirty, group, get mode() { return mode; }, hemi, sun, spots, downlights: DL };
}

let _stripTex;
function stripTex() {
  if (_stripTex) return _stripTex;
  const c = document.createElement('canvas'); c.width = 4; c.height = 64;
  const g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 64);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.3, 'rgba(255,255,255,0.4)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 4, 64);
  return (_stripTex = new THREE.CanvasTexture(c));
}

/**
 * Light for a room that comes from a Blender model (Top 1).
 * baked: the room's surfaces are unlit and carry their own light, so this only lights what the app adds (library
 *   furniture): soft sky fill plus a weak key from the windows, no shadow maps (contact shadows sit under each piece).
 * not baked (flat export colours): a soft daylight rig instead, sun through the north windows with shadows, a warm
 *   ceiling glow per room, so the model still reads as a lit space.
 * Same API as addLighting() for main.js. Styled warms the light a little, like the other apartments.
 */
export function addGlbLighting(scene, { baked = false, windowDir = { x: 0, z: -1 }, center = { x: 2.4, z: 1.7 }, rooms = [], shadowHalf = 4.4, floors = [] } = {}) {
  const group = new THREE.Group(); group.name = 'lighting-glb'; scene.add(group);
  // baked: this light reaches only the library furniture (the room is unlit). Sky from the north windows, warm bounce from
  // the light floor, a key through the windows that casts soft shadows onto an invisible catcher on the floor.
  const SKY = new THREE.Color(0xf4f6f8), SKY_W = new THREE.Color(0xffe7cc), GROUND = new THREE.Color(baked ? 0xd9d2c6 : 0xb7b0a4);
  const H0 = baked ? 0.35 : 0.75;
  const hemi = new THREE.HemisphereLight(SKY.getHex(), GROUND.getHex(), H0);
  group.add(hemi);
  const wl = Math.hypot(windowDir.x, windowDir.z) || 1;
  const sun = new THREE.DirectionalLight(baked ? 0xfff6ec : 0xfff3e4, baked ? 3.0 : 2.4);
  sun.position.set(center.x + (windowDir.x / wl) * 4 - 1.5, baked ? 2.6 : 4.2, center.z + (windowDir.z / wl) * 4);
  sun.target.position.set(center.x, 0, center.z + 0.8);
  group.add(sun, sun.target);
  sun.castShadow = true; sun.shadow.mapSize.set(baked ? 1024 : 2048, baked ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -shadowHalf, right: shadowHalf, top: shadowHalf, bottom: -shadowHalf, near: 0.5, far: 16 });
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03; sun.shadow.radius = baked ? 6 : 4;
  if (baked) {
    // the baked floor is unlit and cannot take a shadow: a transparent catcher just above it shows the furniture's
    const catcher = new THREE.ShadowMaterial({ opacity: 0.3, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });   // 3 mm up + offset: never fights the floor
    for (const [x1, z1, x2, z2] of floors) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(x2 - x1, z2 - z1), catcher);
      m.rotation.x = -Math.PI / 2; m.position.set((x1 + x2) / 2, 0.003, (z1 + z2) / 2);
      m.receiveShadow = true; m.userData.noPick = true; m.renderOrder = 1; group.add(m);
    }
  }
  // warm ceiling glow per room (unbaked only): shadowless point lights just under the ceiling
  const glows = baked ? [] : rooms.map(r => { const p = new THREE.PointLight(0xffe9d2, r.i ?? 1.6, r.reach ?? 5, 1.6); p.position.set(r.x, (r.y ?? 2.6), r.z); group.add(p); return { p, i: p.intensity }; });
  let mix = 0, target = 0, dirty = true;
  const apply = () => {
    hemi.color.copy(SKY).lerp(SKY_W, mix * 0.6);
    hemi.intensity = H0 * (1 - 0.1 * mix);
    glows.forEach(g => { g.p.intensity = g.i * (1 + 0.35 * mix); g.p.color.set(0xffe9d2).lerp(SKY_W, mix); });
  };
  apply();
  return {
    group, hemi, sun, spots: [], downlights: [],
    get mode() { return target ? 'styled' : 'real'; },
    setMode(m) { target = m === 'styled' ? 1 : 0; },
    update(cam, dt = 0.016) { if (Math.abs(mix - target) > 1e-3) { mix += Math.sign(target - mix) * Math.min(Math.abs(target - mix), dt / 0.9); apply(); } },
    takeShadowDirty() { const d = dirty; dirty = false; return d; },
    addStrip() {}, addLampPool() {},
  };
}
