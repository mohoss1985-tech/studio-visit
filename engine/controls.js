// Engine A · first-person controls, touch first.
// Touch is Matterport-style: drag anywhere to look, tap the floor to walk, tap a glowing dot to open, pinch to zoom.
// Pinching further once fully zoomed out walks you backward (the only way back on a phone; S / down arrow on desktop).
// No joystick: it fought with look and tap on a phone. Desktop adds WASD / arrows.
// Yaw convention: yaw 0 looks toward +z (down the long wall). Forward = (sin yaw, cos yaw).
// Positive yaw turns toward +x (a left turn when looking along +z). Pitch + is up. Radians.
import * as THREE from 'three';

const PITCH_MAX = THREE.MathUtils.degToRad(70);
// RADIUS: the eye never comes closer than this to a wall, kitchen or door leaf (low furniture rects carry an `inset`
// and allow ~6 cm closer). 28 cm keeps the near plane and the narrow portrait view off the wall face, and still passes
// the studio's 70 cm corridor and the 1-bedroom's 85 cm door (75 cm clear past the open leaf).
const WALK = 1.1, SPRINT = 1.7, RADIUS = 0.28;
// Pinch-back: at zoom 1 (fully out), pinching on past a 15 % dead zone walks backward, BACK_PER_LN metres per e-fold of
// finger gap (a full phone pinch, ~250 -> ~80 px, is about 1.5 m). Slower than walking forward, since you cannot see where
// you go. Same collider.slide as every other move, so it stops or slides at walls and never clips.
const BACK_DEAD = 1.15, BACK_PER_LN = 1.5, BACK_SPEED = 0.9;
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const wrap = (a) => { a = (a + Math.PI) % (2 * Math.PI); if (a < 0) a += 2 * Math.PI; return a - Math.PI; };

export function createControls({ camera, dom, collider, eye = 1.65, interactor = null }) {
  const reduced = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const pose = { x: 1.25, z: 0.5, yaw: 0, pitch: 0 };
  const handlers = {};
  const emit = (e, a) => (handlers[e] || []).slice().forEach((f) => f(a));
  const api = { pose, enabled: true, eye, radius: RADIUS, lookSpeed: 1, interactor, headBob: !reduced };
  camera.rotation.order = 'YXZ';

  // ---------- state
  const keys = new Set();
  let looks = new Map();     // pointerId -> {x,y,sx,sy,t,moved}
  let walk = null;           // {pts:[{x,z}] waypoints left (last = goal), tx,tz (current waypoint), speed, resolve, stall}
  let look = null;           // {y0,p0,y1,p1,t,dur,resolve}
  // zoom: pinch (2 fingers), mouse wheel, + / - keys. camera.zoom narrows the view; 1 = normal eye
  const ZMIN = 1, ZMAX = 2.8;
  let zoom = 1, pinch = null;           // pinch: {a, b, d0, z0, dMin, want}: want = metres of walk-back this pinch asks for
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
  const back = { left: 0, stall: 0 };   // pinch-back: metres still owed to the pinch

  // ---------- floor rings (DOM, pointer-events none): one under the finger, one at the walk destination.
  // Flattened ellipses read as lying on the floor.
  const mkRing = (w) => {
    if (typeof document === 'undefined') return null;
    const d = document.createElement('div'); d.setAttribute('aria-hidden', 'true');
    d.style.cssText = `position:fixed;left:0;top:0;width:${w}px;height:${w / 2}px;margin:-${w / 4}px 0 0 -${w / 2}px;border-radius:50%;` +
      'border:2px solid rgba(246,242,234,.92);background:rgba(200,146,90,.28);box-shadow:0 0 0 1px rgba(0,0,0,.25),0 0 10px rgba(200,146,90,.55);' +
      'pointer-events:none;opacity:0;transition:opacity .18s;z-index:5;will-change:transform';
    document.body.appendChild(d); return d;
  };
  const fingerRing = mkRing(68), destRing = mkRing(46);
  const showRing = (el, x, y) => { if (el) { el.style.transform = `translate(${x}px,${y}px)`; el.style.opacity = '1'; } };
  const hideRing = (el) => { if (el === fingerRing) clearTimeout(ringT); if (el) el.style.opacity = '0'; };
  // the finger ring waits 120 ms: a quick drag (a look) or a second finger (a pinch) never flashes it
  let ringT = 0;
  const RING_DELAY = 120;
  let destOn = false, userWalk = false;
  const rv = new THREE.Vector3();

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
    const isTouch = e.pointerType !== 'mouse';
    if (isTouch) {
      touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (touches.size === 2) {
        hideRing(fingerRing); looks.clear(); userLook();   // a pinch is a look: it may stop a scripted turn, never a walk
        const [a, b] = [...touches.keys()], d = tdist();
        pinch = { a, b, d0: d, z0: zoom, dMin: d, want: 0 };
        e.preventDefault(); return;
      }
      if (pinch) { ignore.add(e.pointerId); e.preventDefault(); return; }
    }
    looks.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, t: performance.now(), moved: false });
    if (isTouch) {   // a tap here will walk: show where, once the touch has held still for RING_DELAY
      const id = e.pointerId, x = e.clientX, y = e.clientY;
      clearTimeout(ringT);
      ringT = setTimeout(() => { const l = looks.get(id); if (l && !l.moved && !pinch) showRing(fingerRing, x, y); }, RING_DELAY);
    }
    e.preventDefault();
  }
  function onMove(e) {
    if (touches.has(e.pointerId)) touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch && (e.pointerId === pinch.a || e.pointerId === pinch.b)) {
      if (touches.size >= 2) {
        const d = tdist(), want = pinch.z0 * d / pinch.d0;
        if (want >= ZMIN) { setZoom(want); userLook(); }
        else {
          // past full zoom-out: the gap at zoom 1 is dEdge; after a 15 % dead zone the rest of the pinch walks back
          if (zoom > ZMIN) setZoom(ZMIN);
          const dStart = pinch.d0 * ZMIN / pinch.z0 / BACK_DEAD;
          if (d < pinch.dMin) pinch.dMin = d;
          if (d > pinch.dMin + 6 && pinch.want > 0) {
            // fingers opening again after a walk-back: zoom in from here at once (no forward walk, no dead stretch)
            pinch.d0 = d; pinch.z0 = ZMIN; pinch.dMin = d; pinch.want = 0; back.left = 0;
          } else if (d < dStart && api.enabled) {
            const w = BACK_PER_LN * Math.log(dStart / d);
            if (w > pinch.want) {
              if (!pinch.want) { userMove(); emit('pinch-back'); back.stall = 0; back.blocked = false; }
              back.left += w - pinch.want; pinch.want = w;
            }
          } else userLook();
        }
      }
      e.preventDefault(); return;
    }
    if (ignore.has(e.pointerId)) { e.preventDefault(); return; }
    const l = looks.get(e.pointerId);
    if (!l) return;
    const dx = e.clientX - l.x, dy = e.clientY - l.y;
    l.x = e.clientX; l.y = e.clientY;
    if (!l.moved && Math.hypot(e.clientX - l.sx, e.clientY - l.sy) > 8) l.moved = true;
    if (l.moved) hideRing(fingerRing);   // it is a drag: a look, not a walk target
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
    touches.delete(e.pointerId); hideRing(fingerRing);
    if (pinch && (e.pointerId === pinch.a || e.pointerId === pinch.b)) {
      ignore.add(pinch.a === e.pointerId ? pinch.b : pinch.a);   // the other finger lifts later: no tap
      pinch = null; return;
    }
    if (ignore.has(e.pointerId)) { ignore.delete(e.pointerId); return; }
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
      userWalk = true;   // walkTo() reads it: only the visitor's own walks get a destination ring
      emit('user-move');   // first, so the guide lets go before the integrator starts this walk
      emit('tap-floor', { x: hitV.x, z: hitV.z });
      userWalk = false;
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
    // step back: straight away from where you look, only while no key moves you (keys win, no fighting)
    const backing = api.enabled && m <= 0.001 && back.left > 0.005;
    if (!api.enabled || m > 0.001) back.left = 0;
    // the pinch-back eases out over its last 20 cm, so it stops where the fingers asked, not a stride later
    vel += ((backing ? Math.min(1, back.left / 0.2 + 0.1) : target) - vel) * Math.min(1, dt * 12);   // light smoothing
    if (backing) { userMove(); ld.x = -Math.sin(pose.yaw); ld.z = -Math.cos(pose.yaw); boost = BACK_SPEED / WALK; }
    else if (m > 0.001) { const sy = Math.sin(pose.yaw), cy = Math.cos(pose.yaw); ld.x = sy * fz - cy * fx; ld.z = cy * fz + sy * fx; const l = Math.hypot(ld.x, ld.z) || 1; ld.x /= l; ld.z /= l; }
    else if (back.slow) boost = BACK_SPEED / WALK;   // the ease-out after a step back keeps its own speed
    if (vel > 0.01) {
      const sp = WALK * boost * vel * dt, mv = tryMove(pose.x + ld.x * sp, pose.z + ld.z * sp); moved += mv;
      if (backing) {
        back.left = Math.max(0, back.left - mv);
        // a wall or furniture right behind: slid to a stop. End the step and say so once
        if (mv < sp * 0.25) { back.stall += dt; if (back.stall > 0.25) { back.left = 0; if (!back.blocked) { back.blocked = true; emit('back-blocked'); } } }
        else { back.stall = 0; back.blocked = false; }
      }
    }
    back.slow = backing || (back.slow && vel > 0.01 && m <= 0.001);
    // walkTo
    if (walk) {
      // reached an intermediate waypoint (a corner of the planned path): head for the next one without slowing
      while (walk.pts.length > 1 && Math.hypot(walk.pts[0].x - pose.x, walk.pts[0].z - pose.z) < 0.12) walk.pts.shift();
      walk.tx = walk.pts[0].x; walk.tz = walk.pts[0].z;
      const dx = walk.tx - pose.x, dz = walk.tz - pose.z, d = Math.hypot(dx, dz);
      let left = d; for (let i = 1; i < walk.pts.length; i++) left += Math.hypot(walk.pts[i].x - walk.pts[i - 1].x, walk.pts[i].z - walk.pts[i - 1].z);
      if (left < 0.06) { const r = walk.resolve; walk = null; r(true); }
      else {
        walk.t += dt;
        const ramp = Math.min(1, walk.t / 0.35, left / 0.5 + 0.25);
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
    // a door leaf may have swung onto where you stand: step out of it
    if (collider && !walk && collider.blocked(pose.x, pose.z, RADIUS)) { const p = collider.unstick(pose.x, pose.z, RADIUS); pose.x = p.x; pose.z = p.z; }
    // head bob: 1 cm, only while actually moving
    const speed = moved / Math.max(dt, 1e-4);
    bobAmt += ((api.headBob && !reduced && speed > 0.05 ? 1 : 0) - bobAmt) * Math.min(1, dt * 8);
    bobPhase += speed * dt * 5.2;
    camera.position.set(pose.x, eye + Math.sin(bobPhase) * 0.01 * bobAmt, pose.z);
    camera.rotation.set(pose.pitch, pose.yaw + Math.PI, 0);
    // destination ring: pinned to the floor point, so it slides across the screen as you turn or walk
    if (walk && walk.ring && destRing) {
      camera.updateMatrixWorld(); rv.set(walk.gx, 0.02, walk.gz).project(camera);
      const r = rectOf();
      if (rv.z < 1) { showRing(destRing, r.left + (rv.x + 1) / 2 * r.width, r.top + (1 - rv.y) / 2 * r.height); destOn = true; }
      else if (destOn) { hideRing(destRing); destOn = false; }
    } else if (destOn) { hideRing(destRing); destOn = false; }
    if (moved > 0 || look) {
      const now = performance.now();
      if (now - lastMoveEmit > 100) { lastMoveEmit = now; emit('move', pose); }
    }
  };

  api.setPose = function (p = {}) {
    cancelAnims(); back.left = 0;
    if (p.x !== undefined) pose.x = p.x;
    if (p.z !== undefined) pose.z = p.z;
    if (collider && collider.blocked(pose.x, pose.z, RADIUS)) {   // a pose against or in a wall: the nearest spot clear of it
      const f = collider.unstick(pose.x, pose.z, RADIUS); pose.x = f.x; pose.z = f.z;
    }
    if (p.yaw !== undefined) pose.yaw = wrap(p.yaw);
    if (p.pitch !== undefined) pose.pitch = THREE.MathUtils.clamp(p.pitch, -PITCH_MAX, PITCH_MAX);
    camera.position.set(pose.x, eye, pose.z);
    camera.rotation.set(pose.pitch, pose.yaw + Math.PI, 0);
  };

  /** Walk with collision. A goal against a wall or furniture moves to the nearest clear spot; when the straight line
   *  is blocked (a door, the corridor corner) it follows a planned path around, so it never grinds along a wall.
   *  Resolves true on arrival, false if cancelled or stuck.
   *  opts: {speed=1.1, turn=0 (rad/s to face walking direction; 0 = keep looking where you look), snap} */
  api.walkTo = function (x, z, opts = {}) {
    cancelAnims(); back.left = 0;
    let pts = [{ x, z }];
    if (collider) {
      const g = collider.nearestFree(x, z, RADIUS, 0.8) || { x, z };   // a tap right at a wall: stop 28 cm short of it
      x = g.x; z = g.z;
      pts = collider.path(pose.x, pose.z, x, z, RADIUS) || [{ x, z }];
      const e = pts[pts.length - 1]; x = e.x; z = e.z;   // unreachable (on the bed): the closest spot you can stand
    }
    if (reduced || opts.snap) { for (const p of pts) tryMove(p.x, p.z); return Promise.resolve(true); }
    return new Promise((resolve) => {
      walk = { ring: userWalk, pts, tx: pts[0].x, tz: pts[0].z, gx: x, gz: z, speed: opts.speed || WALK, t: 0, stall: 0, face: opts.turn || 0, resolve };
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
  /** true while a pinch-back is still walking you backward */
  Object.defineProperty(api, 'backing', { get: () => back.left > 0.005 || (back.slow && vel > 0.01) });
  api.setZoom = setZoom;
  Object.defineProperty(api, 'zoom', { get: () => zoom });
  /** true while a look finger (or the mouse button, or a pinch) is down on the view: the guide's dwell waits */
  Object.defineProperty(api, 'holding', { get: () => looks.size > 0 || !!pinch });
  api.on = function (evt, fn) { (handlers[evt] = handlers[evt] || []).push(fn); return () => { handlers[evt] = handlers[evt].filter((f) => f !== fn); }; };
  api.dispose = function () {
    dom.removeEventListener('pointerdown', onDown); dom.removeEventListener('pointermove', onMove);
    dom.removeEventListener('pointerup', onUp); dom.removeEventListener('pointercancel', onUp);
    window.removeEventListener('keydown', kd); window.removeEventListener('keydown', kz); window.removeEventListener('keyup', ku); window.removeEventListener('blur', blur);
    if (fingerRing) fingerRing.remove();
    if (destRing) destRing.remove();
  };
  api.setPose({});
  return api;
}
