// Engine A · renderer. three r165, no build step.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const CAPS = { low: 1.0, med: 1.25, high: 1.5 };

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
  const camera = new THREE.PerspectiveCamera(70, 1, 0.05, 40);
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
  const dpr = () => Math.min(window.devicePixelRatio || 1, 1.5);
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
  let W = 0, H = 0;
  function resize(force) {
    const w = canvas.clientWidth || window.innerWidth;
    const h = canvas.clientHeight || window.innerHeight;
    if (!force && w === W && h === H) return;
    W = w; H = h;
    renderer.setSize(w, h, false);
    const aspect = w / Math.max(h, 1);
    camera.aspect = aspect;
    // portrait phones need a taller vertical fov so the room does not feel like a tunnel
    camera.fov = aspect >= 1 ? 66 : 66 + 18 * Math.min(1, (1 - aspect) / 0.5);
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
