// Engine A · first-person controls, touch first.
// Yaw convention: yaw 0 looks toward +z (down the long wall). Forward = (sin yaw, cos yaw).
// Positive yaw turns toward +x (a left turn when looking along +z). Pitch + is up. Radians.
import * as THREE from 'three';

const PITCH_MAX = THREE.MathUtils.degToRad(70);
const WALK = 1.1, SPRINT = 1.7, RADIUS = 0.22;
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const wrap = (a) => { a = (a + Math.PI) % (2 * Math.PI); if (a < 0) a += 2 * Math.PI; return a - Math.PI; };

export function createControls({ camera, dom, collider, eye = 1.65, interactor = null, joystick = true }) {
  const reduced = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const pose = { x: 1.25, z: 0.5, yaw: 0, pitch: 0 };
  const handlers = {};
  const emit = (e, a) => (handlers[e] || []).slice().forEach((f) => f(a));
  const api = { pose, enabled: true, eye, radius: RADIUS, lookSpeed: 1, interactor, headBob: !reduced };
  camera.rotation.order = 'YXZ';

  // ---------- state
  const keys = new Set();
  let joy = null;            // {id, ox, oy, dx, dy}
  let looks = new Map();     // pointerId -> {x,y,sx,sy,t,moved}
  let walk = null;           // {tx,tz,d0,travelled,speed,resolve,stall}
  let look = null;           // {y0,p0,y1,p1,t,dur,resolve}
  // zoom: pinch (2 fingers), mouse wheel, + / - keys. camera.zoom narrows the view; 1 = normal eye
  const ZMIN = 1, ZMAX = 2.8;
  let zoom = 1, pinch = null;           // pinch: {a, b, d0, z0}
  const touches = new Map();            // pointerId -> {x, y}
  const ignore = new Set();             // fingers that ended a pinch: no tap, no look
  function setZoom(z) {
    zoom = THREE.MathUtils.clamp(z, ZMIN, ZMAX);
    camera.zoom = zoom; camera.updateProjectionMatrix();
    emit('zoom', zoom);
  }
  const tdist = () => { const [p, q] = [...touches.values()]; return Math.hypot(p.x - q.x, p.y - q.y) || 1; };
  const ld = { x: 0, z: 0 };
  let vel = 0, bobPhase = 0, bobAmt = 0, lastMoveEmit = 0;

  // ---------- joystick visuals (DOM, pointer-events none)
  let ui = null, knob = null;
  if (joystick && typeof document !== 'undefined') {
    ui = document.createElement('div');
    ui.setAttribute('aria-hidden', 'true');
    ui.style.cssText = 'position:fixed;left:0;top:0;width:112px;height:112px;margin:-56px 0 0 -56px;border-radius:50%;' +
      'background:rgba(18,16,14,.28);border:1.5px solid rgba(246,242,234,.38);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);' +
      'pointer-events:none;opacity:0;transition:opacity .18s;z-index:20;touch-action:none;will-change:transform';
    knob = document.createElement('div');
    knob.style.cssText = 'position:absolute;left:50%;top:50%;width:54px;height:54px;margin:-27px 0 0 -27px;border-radius:50%;' +
      'background:rgba(246,242,234,.55);box-shadow:0 2px 10px rgba(0,0,0,.25);will-change:transform';
    ui.appendChild(knob); document.body.appendChild(ui);
  }
  const JR = 52;
  function showJoy(x, y) { if (!ui) return; ui.style.transform = `translate(${x}px,${y}px)`; ui.style.opacity = '1'; knob.style.transform = 'translate(0,0)'; }
  function moveKnob(dx, dy) { if (knob) knob.style.transform = `translate(${dx}px,${dy}px)`; }
  function hideJoy() { if (ui) ui.style.opacity = '0'; }

  // ---------- pointer input
  dom.style.touchAction = 'none';
  dom.style.userSelect = dom.style.webkitUserSelect = 'none';
  dom.style.webkitTouchCallout = 'none';
  const rectOf = () => dom.getBoundingClientRect();

  function cancelLook() { if (look) { const r = look.resolve; look = null; r(false); } }
  function cancelAnims() {
    if (walk) { const r = walk.resolve; walk = null; r(false); }
    cancelLook();
  }
  // The guide (ui/tour.js) listens to these. Looking or zooming takes over only a scripted turn, never the walk;
  // walking cancels both. When something was cancelled the event goes out at once (before the cancelled
  // promise settles) so the guide knows why; otherwise it is throttled.
  let lookEmit = 0, moveEmit = 0;
  function userLook() {
    const had = !!look; cancelLook();
    const n = performance.now(); if (had || n - lookEmit > 80) { lookEmit = n; emit('user-look'); }
  }
  function userMove() {
    const had = !!(walk || look); cancelAnims();
    const n = performance.now(); if (had || n - moveEmit > 120) { moveEmit = n; emit('user-move'); }
  }
  function onDown(e) {
    if (!api.enabled) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    try { dom.setPointerCapture(e.pointerId); } catch (_) {}
    const r = rectOf();
    const inLeft = (e.clientX - r.left) < r.width * 0.45;
    const isTouch = e.pointerType !== 'mouse';
    if (isTouch) {
      touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const walking = joy && joy.moved && performance.now() - joy.t > 250;
      if (touches.size === 2 && !walking) {
        if (joy) { joy = null; hideJoy(); }
        looks.clear(); userLook();   // a pinch is a look: it may stop a scripted turn, never a walk
        const [a, b] = [...touches.keys()];
        pinch = { a, b, d0: tdist(), z0: zoom };
        e.preventDefault(); return;
      }
      if (pinch) { ignore.add(e.pointerId); e.preventDefault(); return; }
    }
    if (isTouch && inLeft && !joy && joystick) {
      joy = { id: e.pointerId, ox: e.clientX, oy: e.clientY, dx: 0, dy: 0, t: performance.now(), sx: e.clientX, sy: e.clientY, moved: false };
      showJoy(e.clientX, e.clientY);
    } else {
      looks.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, t: performance.now(), moved: false });
    }
    e.preventDefault();
  }
  function onMove(e) {
    if (touches.has(e.pointerId)) touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch && (e.pointerId === pinch.a || e.pointerId === pinch.b)) {
      if (touches.size >= 2) { setZoom(pinch.z0 * tdist() / pinch.d0); userLook(); }
      e.preventDefault(); return;
    }
    if (ignore.has(e.pointerId)) { e.preventDefault(); return; }
    if (joy && e.pointerId === joy.id) {
      let dx = e.clientX - joy.ox, dy = e.clientY - joy.oy;
      const d = Math.hypot(dx, dy);
      if (d > 8) { joy.moved = true; userMove(); }   // past the dead zone: the visitor walks
      if (d > JR) { dx *= JR / d; dy *= JR / d; }
      joy.dx = dx; joy.dy = dy; moveKnob(dx, dy);
      e.preventDefault(); return;
    }
    const l = looks.get(e.pointerId);
    if (!l) return;
    const dx = e.clientX - l.x, dy = e.clientY - l.y;
    l.x = e.clientX; l.y = e.clientY;
    if (!l.moved && Math.hypot(e.clientX - l.sx, e.clientY - l.sy) > 8) l.moved = true;
    if (l.moved && api.enabled) {
      userLook();   // cancels only a scripted turn: a walk in progress (tour glide, tap-to-walk) carries on
      const k = 0.0042 * api.lookSpeed / zoom;
      pose.yaw = wrap(pose.yaw - dx * k);
      pose.pitch = THREE.MathUtils.clamp(pose.pitch - dy * k, -PITCH_MAX, PITCH_MAX);
    }
    e.preventDefault();
  }
  function onUp(e) {
    try { dom.releasePointerCapture(e.pointerId); } catch (_) {}
    touches.delete(e.pointerId);
    if (pinch && (e.pointerId === pinch.a || e.pointerId === pinch.b)) {
      ignore.add(pinch.a === e.pointerId ? pinch.b : pinch.a);   // the other finger lifts later: no tap
      pinch = null; return;
    }
    if (ignore.has(e.pointerId)) { ignore.delete(e.pointerId); return; }
    if (joy && e.pointerId === joy.id) {
      const tap = !joy.moved && performance.now() - joy.t < 350;
      const sx = joy.sx, sy = joy.sy;
      joy = null; hideJoy();
      if (tap && e.type === 'pointerup') doTap(sx, sy);
      return;
    }
    const l = looks.get(e.pointerId);
    if (!l) return;
    looks.delete(e.pointerId);
    if (e.type === 'pointerup' && !l.moved && performance.now() - l.t < 350) doTap(l.sx, l.sy);
  }
  dom.addEventListener('pointerdown', onDown, { passive: false });
  dom.addEventListener('pointermove', onMove, { passive: false });
  dom.addEventListener('pointerup', onUp, { passive: false });
  dom.addEventListener('pointercancel', onUp, { passive: false });
  const stop = (e) => e.preventDefault();
  dom.addEventListener('contextmenu', stop);
  dom.addEventListener('touchstart', stop, { passive: false });   // blocks scroll / pinch zoom / long-press on iOS
  dom.addEventListener('touchmove', stop, { passive: false });
  for (const g of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(g, stop, { passive: false });
  dom.addEventListener('wheel', (e) => { e.preventDefault(); if (api.enabled) { setZoom(zoom * Math.exp(-e.deltaY * 0.0015)); userLook(); } }, { passive: false });

  // ---------- keyboard (e.code: physical keys, so WASD also works as ZQSD on AZERTY)
  const KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight', 'KeyQ', 'KeyE']);
  const MOVE_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown']);   // the rest turn (a look) or sprint
  const kd = (e) => {
    if (!KEYS.has(e.code) || /^(INPUT|TEXTAREA|SELECT)$/.test((e.target || {}).tagName || '')) return;
    keys.add(e.code); if (e.code.startsWith('Arrow')) e.preventDefault();
    if (!api.enabled) return;
    if (MOVE_KEYS.has(e.code)) userMove(); else if (!e.code.startsWith('Shift')) userLook();
  };
  const ku = (e) => keys.delete(e.code);
  const blur = () => { keys.clear(); };
  const kz = (e) => {
    if (!api.enabled || /^(INPUT|TEXTAREA|SELECT)$/.test((e.target || {}).tagName || '')) return;
    const z = e.key === '+' || e.key === '=' ? zoom * 1.2 : e.key === '-' || e.key === '_' ? zoom / 1.2 : e.key === '0' ? 1 : null;
    if (z !== null) { setZoom(z); userLook(); }
  };
  window.addEventListener('keydown', kz);
  window.addEventListener('keydown', kd); window.addEventListener('keyup', ku); window.addEventListener('blur', blur);

  // ---------- taps
  const ray = new THREE.Raycaster(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hitV = new THREE.Vector3();
  function ndc(cx, cy) { const r = rectOf(); return new THREE.Vector2(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1); }
  function doTap(cx, cy) {
    if (!api.enabled) return;
    const it = api.interactor;
    if (it) {
      const h = it.pick(cx, cy);
      if (h) { emit('tap-object', h); if (h.meta && h.meta.onTap) h.meta.onTap(h.object); return; }
    }
    camera.updateMatrixWorld();
    ray.setFromCamera(ndc(cx, cy), camera);
    if (ray.ray.intersectPlane(plane, hitV) && hitV.distanceTo(camera.position) < 12) {
      emit('user-move');   // first, so the guide lets go before the integrator starts this walk
      emit('tap-floor', { x: hitV.x, z: hitV.z });
    }
  }

  // ---------- movement
  function tryMove(nx, nz) {
    if (collider) { const p = collider.slide(pose.x, pose.z, nx, nz, RADIUS); nx = p.x; nz = p.z; }
    const moved = Math.hypot(nx - pose.x, nz - pose.z);
    pose.x = nx; pose.z = nz; return moved;
  }

  api.update = function (dt) {
    dt = Math.min(dt, 0.1);
    let moved = 0;
    // input vector (strafe, forward)
    let fx = 0, fz = 0, turn = 0, boost = 1;
    if (api.enabled) {
      if (joy) {
        let mx = joy.dx / JR, my = joy.dy / JR; const m = Math.hypot(mx, my);
        if (m > 0.12) { const s = Math.min(1, (m - 0.12) / 0.88); fx = (mx / m) * s; fz = (-my / m) * s; }
      }
      if (keys.has('KeyW') || keys.has('ArrowUp')) fz += 1;
      if (keys.has('KeyS') || keys.has('ArrowDown')) fz -= 1;
      if (keys.has('KeyD')) fx += 1;
      if (keys.has('KeyA')) fx -= 1;
      if (keys.has('ArrowLeft') || keys.has('KeyQ')) turn += 1;
      if (keys.has('ArrowRight') || keys.has('KeyE')) turn -= 1;
      if (keys.has('ShiftLeft') || keys.has('ShiftRight')) boost = SPRINT / WALK;
    }
    if (turn) { userLook(); pose.yaw = wrap(pose.yaw + turn * 1.8 * dt); }   // turn keys are a look: the walk goes on
    const m = Math.hypot(fx, fz);
    if (m > 1) { fx /= m; fz /= m; }
    const target = Math.min(1, m);
    if (m > 0.001) userMove();
    vel += (target - vel) * Math.min(1, dt * 12);              // light smoothing
    if (m > 0.001) { const sy = Math.sin(pose.yaw), cy = Math.cos(pose.yaw); ld.x = sy * fz - cy * fx; ld.z = cy * fz + sy * fx; const l = Math.hypot(ld.x, ld.z) || 1; ld.x /= l; ld.z /= l; }
    if (vel > 0.01) { const sp = WALK * boost * vel * dt; moved += tryMove(pose.x + ld.x * sp, pose.z + ld.z * sp); }
    // walkTo
    if (walk) {
      const dx = walk.tx - pose.x, dz = walk.tz - pose.z, d = Math.hypot(dx, dz);
      if (d < 0.06) { const r = walk.resolve; walk = null; r(true); }
      else {
        walk.t += dt;
        const ramp = Math.min(1, walk.t / 0.35, d / 0.5 + 0.25);
        const step = Math.min(d, walk.speed * ramp * dt);
        const mv = tryMove(pose.x + (dx / d) * step, pose.z + (dz / d) * step);
        moved += mv;
        if (mv < step * 0.25) { walk.stall += dt; if (walk.stall > 0.5) { const r = walk.resolve; walk = null; r(false); } } else walk.stall = 0;
        if (walk && walk.face) pose.yaw = wrap(pose.yaw + THREE.MathUtils.clamp(wrap(Math.atan2(dx, dz) - pose.yaw), -walk.face * dt, walk.face * dt));
      }
    }
    // lookTo
    if (look) {
      look.t += dt;
      const k = ease(Math.min(1, look.t / look.dur));
      pose.yaw = wrap(look.y0 + look.dy * k);
      pose.pitch = look.p0 + (look.p1 - look.p0) * k;
      if (look.t >= look.dur) { const r = look.resolve; look = null; r(true); }
    }
    // head bob: 1 cm, only while actually moving
    const speed = moved / Math.max(dt, 1e-4);
    bobAmt += ((api.headBob && !reduced && speed > 0.05 ? 1 : 0) - bobAmt) * Math.min(1, dt * 8);
    bobPhase += speed * dt * 5.2;
    camera.position.set(pose.x, eye + Math.sin(bobPhase) * 0.01 * bobAmt, pose.z);
    camera.rotation.set(pose.pitch, pose.yaw + Math.PI, 0);
    if (moved > 0 || look) {
      const now = performance.now();
      if (now - lastMoveEmit > 100) { lastMoveEmit = now; emit('move', pose); }
    }
  };

  api.setPose = function (p = {}) {
    cancelAnims();
    if (p.x !== undefined) pose.x = p.x;
    if (p.z !== undefined) pose.z = p.z;
    if (p.yaw !== undefined) pose.yaw = wrap(p.yaw);
    if (p.pitch !== undefined) pose.pitch = THREE.MathUtils.clamp(p.pitch, -PITCH_MAX, PITCH_MAX);
    camera.position.set(pose.x, eye, pose.z);
    camera.rotation.set(pose.pitch, pose.yaw + Math.PI, 0);
  };

  /** Straight-line walk with collision. Resolves true on arrival, false if cancelled or stuck.
   *  opts: {speed=1.1, turn=0 (rad/s to face walking direction; 0 = keep looking where you look), snap} */
  api.walkTo = function (x, z, opts = {}) {
    cancelAnims();
    if (reduced || opts.snap) { tryMove(x, z); return Promise.resolve(true); }
    return new Promise((resolve) => {
      walk = { tx: x, tz: z, speed: opts.speed || WALK, t: 0, stall: 0, face: opts.turn || 0, resolve };
    });
  };
  /** Ease camera to yaw/pitch (radians) over dur seconds, shortest arc. */
  api.lookTo = function (yaw, pitch, dur = 0.8) {
    if (look) { const r = look.resolve; look = null; r(false); }
    pitch = THREE.MathUtils.clamp(pitch, -PITCH_MAX, PITCH_MAX);
    if (reduced || dur <= 0) { pose.yaw = wrap(yaw); pose.pitch = pitch; return Promise.resolve(true); }
    return new Promise((resolve) => {
      look = { y0: pose.yaw, dy: wrap(yaw - pose.yaw), p0: pose.pitch, p1: pitch, t: 0, dur, resolve };
    });
  };
  api.setZoom = setZoom;
  Object.defineProperty(api, 'zoom', { get: () => zoom });
  /** true while a look finger (or the mouse button, or a pinch) is down on the view: the guide's dwell waits */
  Object.defineProperty(api, 'holding', { get: () => looks.size > 0 || !!pinch });
  api.on = function (evt, fn) { (handlers[evt] = handlers[evt] || []).push(fn); return () => { handlers[evt] = handlers[evt].filter((f) => f !== fn); }; };
  api.dispose = function () {
    dom.removeEventListener('pointerdown', onDown); dom.removeEventListener('pointermove', onMove);
    dom.removeEventListener('pointerup', onUp); dom.removeEventListener('pointercancel', onUp);
    window.removeEventListener('keydown', kd); window.removeEventListener('keydown', kz); window.removeEventListener('keyup', ku); window.removeEventListener('blur', blur);
    if (ui) ui.remove();
  };
  api.setPose({});
  return api;
}
