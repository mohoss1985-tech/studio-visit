// Engine A · renderer. three r165, no build step.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

// v1.9.1 sharper: up to 2 device pixels per CSS pixel (was 1.5); the adaptive loop still drops to 1.0 when fps falls
const CAPS = { low: 1.0, med: 1.25, high: 2.0 };

export function createRenderer(canvas) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas, antialias: true, alpha: false, powerPreference: 'high-performance',
      stencil: false, preserveDrawingBuffer: false,
    });
    if (!renderer.getContext()) throw new Error('no context');
  } catch (e) {
    const err = new Error('WebGL is not available: ' + (e && e.message));
    err.code = 'NO_WEBGL';
    throw err;
  }
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.82;
  // soft shadows; the map is refreshed by the app (every few frames), not every frame
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xededea);
  const camera = new THREE.PerspectiveCamera(70, 1, 0.05, 30);   // near 5 cm, far 30 m: depth precision for mobile GPUs (no z-fighting on sills)
  camera.rotation.order = 'YXZ';
  scene.add(camera);

  // Environment: RoomEnvironment through PMREM at 0.35
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new RoomEnvironment();
  const envRT = pmrem.fromScene(envScene, 0.04);
  scene.environment = envRT.texture;
  scene.environmentIntensity = 0.22;
  envScene.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
  pmrem.dispose();

  // ---- quality + adaptive pixel ratio
  const dpr = () => Math.min(window.devicePixelRatio || 1, 2);
  const listeners = new Set();
  let level = 'high';
  let pr = Math.min(dpr(), CAPS.high);
  let raiseLockUntil = 0;
  const applyPR = () => {
    renderer.setPixelRatio(pr);
    resize(true);
  };
  const quality = {
    get level() { return level; },
    get pixelRatio() { return pr; },
    set(l) {
      if (!CAPS[l]) return;
      level = l;
      pr = Math.min(dpr(), CAPS[l]);
      applyPR();
      listeners.forEach((f) => f(l));
    },
    on(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  };

  // ---- resize
  // The canvas fills the screen; the floating controls cover a band at the bottom (inset, px). The projection is shifted
  // so the view's centre (and the aim dot) sits in the middle of the part above that band, and the field of view is
  // measured on that visible part: the room looks the same as on a canvas that stopped at the controls.
  let W = 0, H = 0, inset = 0, lastInset = -1;
  function resize(force) {
    const w = canvas.clientWidth || window.innerWidth;
    const h = canvas.clientHeight || window.innerHeight;
    if (!force && w === W && h === H && inset === lastInset) return;
    W = w; H = h; lastInset = inset;
    renderer.setSize(w, h, false);
    const ins = Math.max(0, Math.min(inset, h * 0.4)), hv = Math.max(h - ins, 1);
    const aspect = w / hv;
    camera.aspect = aspect;
    // portrait phones need a taller vertical fov so the room does not feel like a tunnel
    camera.fov = aspect >= 1 ? 66 : 66 + 10 * Math.min(1, (1 - aspect) / 0.5);
    if (ins > 0) camera.setViewOffset(w, hv, 0, 0, w, h); else camera.clearViewOffset();
    camera.updateProjectionMatrix();
  }
  let ro = null;
  if (typeof ResizeObserver !== 'undefined') { ro = new ResizeObserver(() => resize()); ro.observe(canvas); }
  const onWinResize = () => resize();
  window.addEventListener('resize', onWinResize);
  window.addEventListener('orientationchange', onWinResize);
  applyPR();

  // ---- loop
  let activeCam = camera;
  const frameCbs = [];
  let last = performance.now(), winStart = last, winFrames = 0, highSecs = 0, born = last;
  function tick(now) {
    let dt = (now - last) / 1000; last = now;
    if (dt > 0.25) { winStart = now; winFrames = 0; dt = 0.016; }   // tab was hidden
    dt = Math.min(dt, 0.1);
    for (let i = 0; i < frameCbs.length; i++) frameCbs[i](dt, now / 1000);
    renderer.render(scene, activeCam);
    // fps measurement, 1 s windows, skip the first 2 s (shader compile)
    winFrames++;
    if (now - winStart >= 1000) {
      const fps = (winFrames * 1000) / (now - winStart);
      winStart = now; winFrames = 0;
      if (now - born > 2000) {
        if (fps < 28 && pr > 1.0) { pr = 1.0; raiseLockUntil = now + 15000; highSecs = 0; applyPR(); }
        else if (fps > 50) {
          highSecs++;
          const cap = Math.min(dpr(), CAPS[level]);
          if (highSecs >= 3 && now > raiseLockUntil && pr < cap) { pr = Math.min(cap, pr + 0.25); highSecs = 0; applyPR(); }
        } else highSecs = 0;
        quality.fps = fps;
      }
    }
  }
  renderer.setAnimationLoop(tick);

  return {
    renderer, scene, camera, quality,
    setCamera(c) { activeCam = c || camera; },
    onFrame(cb) { frameCbs.push(cb); return () => { const i = frameCbs.indexOf(cb); if (i >= 0) frameCbs.splice(i, 1); }; },
    resize: () => resize(true),
    /** px of the canvas bottom covered by the floating controls (0 = none). */
    setViewInset(px) { px = Math.max(0, Math.round(px || 0)); if (px !== inset) { inset = px; resize(true); } },
    /** the view centre (aim point) in normalised device coordinates: y > 0 when the controls cover the bottom */
    get viewCenterY() { return H ? Math.min(inset, H * 0.4) / H : 0; },
    dispose() {
      renderer.setAnimationLoop(null);
      if (ro) ro.disconnect();
      window.removeEventListener('resize', onWinResize);
      window.removeEventListener('orientationchange', onWinResize);
      envRT.dispose();
      renderer.dispose();
    },
  };
}
