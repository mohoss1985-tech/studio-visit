// Top view: the camera rises from where you stand to look straight down, ceilings hide, and the clear gap in cm
// between each piece and its nearest neighbour or wall is drawn on the floor. Tap the floor to drop back down there.
// The rise is a dolly zoom: height goes up while the field of view narrows, so the end frame is almost orthographic
// (tall furniture does not lean over the gaps) and the move still reads as "lifting off" from first person.
import * as THREE from 'three';
import { t } from './i18n.js';

const DUR = 0.8, H_TOP = 40, MARGIN = 0.35, MAX_GAP = 1.5, MAX_LABELS = 18;
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const wrap = (a) => { a = (a + Math.PI) % (2 * Math.PI); if (a < 0) a += 2 * Math.PI; return a - Math.PI; };
const lerp = (a, b, k) => a + (b - a) * k;

/**
 * o: {R (renderer wrapper), camera, controls, room, bounds {x1,z1,x2,z2} (the area to frame and label),
 *     furnRects() -> [{x1,z1,x2,z2,id}], collider, onFloor(x,z), tour, overlay}
 * Returns {toggle, on, off(instant), active}.
 */
export function createTopView(o) {
  const { R, camera, controls, room, bounds: B, collider } = o;
  const cv = R.renderer.domElement;
  const reduced = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } };
  const top = new THREE.PerspectiveCamera(60, 1, 0.1, 120); top.rotation.order = 'YXZ';
  let k = 0, goal = 0, hidden = [], sig = '';          // k: 0 = first person, 1 = top
  const cx = (B.x1 + B.x2) / 2, cz = (B.z1 + B.z2) / 2;

  // ---- overlay layer: SVG for lines + view cone, HTML pills for the numbers (14 px). The numbers sit above the floating controls.
  const layer = document.createElement('div');
  layer.setAttribute('aria-hidden', 'true');
  layer.style.cssText = 'position:absolute;left:0;top:0;right:0;bottom:var(--view-inset,0px);pointer-events:none;opacity:0;transition:opacity .25s;overflow:hidden';
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg'); svg.setAttribute('width', '100%'); svg.setAttribute('height', '100%');
  svg.style.cssText = 'position:absolute;left:0;top:0';
  const cone = document.createElementNS(NS, 'path'); cone.setAttribute('fill', 'rgba(200,146,90,.42)');
  const lines = document.createElementNS(NS, 'path');
  lines.setAttribute('fill', 'none'); lines.setAttribute('stroke', '#C8925A'); lines.setAttribute('stroke-width', '1.5'); lines.setAttribute('stroke-linecap', 'round');
  const dot = document.createElementNS(NS, 'circle'); dot.setAttribute('r', '6.5'); dot.setAttribute('fill', '#C8925A'); dot.setAttribute('stroke', '#fff'); dot.setAttribute('stroke-width', '2');
  svg.append(lines, cone, dot); layer.appendChild(svg);
  o.overlay.root.appendChild(layer);
  let gaps = [], pills = [];

  // ---- gaps: for each piece in the area, the nearest blocker in each of the 4 axis directions (overlapping span > 4 cm)
  function computeGaps() {
    const pieces = o.furnRects();
    const seen = new Set(), out = [];
    // blockers: furniture + the fixed rects (walls, kitchen, bathroom block)
    const blockers = [...pieces, ...room.rects];
    for (const a of pieces) {
      const mx = (a.x1 + a.x2) / 2, mz = (a.z1 + a.z2) / 2;
      if (mx < B.x1 || mx > B.x2 || mz < B.z1 || mz > B.z2) continue;
      for (const dir of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const alongX = dir[0] !== 0;
        let best = null, bg = 9, blo = 0, bhi = 0;
        for (const b of blockers) {
          if (b === a || (a.id && b.id === a.id)) continue;
          const lo = alongX ? Math.max(a.z1, b.z1) : Math.max(a.x1, b.x1), hi = alongX ? Math.min(a.z2, b.z2) : Math.min(a.x2, b.x2);
          if (hi - lo < 0.04) continue;
          const g = alongX ? (dir[0] > 0 ? b.x1 - a.x2 : a.x1 - b.x2) : (dir[1] > 0 ? b.z1 - a.z2 : a.z1 - b.z2);
          if (g < -0.005 || g >= bg) continue;
          best = b; bg = g; blo = lo; bhi = hi;
        }
        if (!best || bg < 0.01 || bg > MAX_GAP) continue;   // touching = no gap to show; far = not about spacing
        const mid = (blo + bhi) / 2;
        const p0 = alongX ? (dir[0] > 0 ? a.x2 : a.x1) : (dir[1] > 0 ? a.z2 : a.z1), p1 = p0 + (alongX ? dir[0] : dir[1]) * bg;
        const key = (alongX ? 'x' : 'z') + [Math.min(p0, p1), Math.max(p0, p1), mid].map(v => v.toFixed(2)).join('|');
        if (seen.has(key)) continue; seen.add(key);
        out.push({ alongX, p0, p1, mid, g: bg });
      }
    }
    return out.sort((p, q) => p.g - q.g);
  }
  function rebuild() {
    gaps = computeGaps(); pills.forEach(p => p.el.remove()); pills = [];
    for (const g of gaps) {
      const el = document.createElement('div'); el.textContent = Math.round(g.g * 100) + ' cm';
      el.style.cssText = 'position:absolute;left:0;top:0;padding:1px 6px;border-radius:999px;font:600 14px/1.25 Inter,system-ui,sans-serif;color:#F6F2EA;' +
        'background:rgba(18,16,14,.82);border:1px solid rgba(200,146,90,.7);white-space:nowrap;will-change:transform';
      layer.appendChild(el); pills.push({ el, g, show: true });
    }
  }
  const proj = new THREE.Vector3();
  const toPx = (x, y, z) => { proj.set(x, y, z).project(top); return [(proj.x + 1) / 2 * cv.clientWidth, (1 - proj.y) / 2 * cv.clientHeight]; };
  function drawLayer() {
    const d = [], placed = [];
    for (const p of pills) {
      const g = p.g, [x0, y0] = g.alongX ? toPx(g.p0, 0, g.mid) : toPx(g.mid, 0, g.p0), [x1, y1] = g.alongX ? toPx(g.p1, 0, g.mid) : toPx(g.mid, 0, g.p1);
      const mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
      // smaller gaps come first; a label that would sit on top of an earlier one is skipped (its line stays)
      const clash = placed.length >= MAX_LABELS || placed.some(q => Math.abs(q[0] - mx) < 44 && Math.abs(q[1] - my) < 17);
      p.el.style.visibility = clash ? 'hidden' : '';
      if (clash) continue;
      placed.push([mx, my]);
      p.el.style.transform = `translate(${Math.round(mx)}px,${Math.round(my)}px) translate(-50%,-50%)`;
      const t = 4, ax = g.alongX;   // end ticks across the gap
      d.push(`M${x0} ${y0}L${x1} ${y1}`, ax ? `M${x0} ${y0 - t}V${y0 + t}M${x1} ${y1 - t}V${y1 + t}` : `M${x0 - t} ${y0}H${x0 + t}M${x1 - t} ${y1}H${x1 + t}`);
    }
    lines.setAttribute('d', d.join(''));
    // you: a dot with a view cone. yaw 0 looks +z; on screen +z is down (the top camera has -z up)
    const p = controls.pose, [px, py] = toPx(p.x, 0, p.z), [qx, qy] = toPx(p.x + Math.sin(p.yaw), 0, p.z + Math.cos(p.yaw));
    const L = Math.max(36, Math.hypot(qx - px, qy - py) * 0.9), a0 = Math.atan2(qy - py, qx - px), half = 0.62;
    cone.setAttribute('d', `M${px} ${py}L${px + Math.cos(a0 - half) * L} ${py + Math.sin(a0 - half) * L}A${L} ${L} 0 0 1 ${px + Math.cos(a0 + half) * L} ${py + Math.sin(a0 + half) * L}Z`);
    dot.setAttribute('cx', px); dot.setAttribute('cy', py);
  }

  // ---- camera: k blends first person (the real camera) into the top pose
  function pose() {
    const aspect = camera.aspect || 1;
    const hhT = Math.max((B.z2 - B.z1) / 2 + MARGIN, ((B.x2 - B.x1) / 2 + MARGIN) / aspect);   // half-height of floor to frame
    const e = ease(k), h0 = Math.max(camera.position.y, 0.5);
    const hh0 = h0 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) / camera.zoom;
    const h = h0 * Math.pow(H_TOP / h0, e), hh = lerp(hh0, hhT, e);
    top.aspect = aspect; top.zoom = 1;
    top.fov = THREE.MathUtils.radToDeg(2 * Math.atan(hh / h));
    // same shifted centre as the first-person camera: the framed room sits above the floating controls
    const v = camera.view;
    if (v && v.enabled) top.setViewOffset(v.fullWidth, v.fullHeight, v.offsetX, v.offsetY, v.width, v.height); else { top.clearViewOffset(); top.updateProjectionMatrix(); }
    top.position.set(lerp(camera.position.x, cx, e), h, lerp(camera.position.z, cz, e));
    top.rotation.set(lerp(camera.rotation.x, -Math.PI / 2, e), camera.rotation.y + wrap(0 - camera.rotation.y) * e, 0);
  }

  // ---- ceilings: anything that hangs at the top of the room (ceiling planes, bulkhead, downlight fixtures) hides while we look down
  const box = new THREE.Box3();
  function hideCeilings(on) {
    if (on) {
      if (hidden.length) return;   // already hidden (a rise started during a drop)
      for (const c of room.group.children) { box.setFromObject(c); if ((c.userData.top || box.min.y > room.ceiling - 0.3) && c.visible) { c.visible = false; hidden.push(c); } }
    } else { hidden.forEach(c => { c.visible = true; }); hidden = []; }
    R.renderer.shadowMap.needsUpdate = true;
  }

  const api = {
    get active() { return goal === 1 || k > 0; },
    on() {
      if (goal === 1) return;
      o.tour.pause(true); controls.setPose({});   // autoplay waits; a walk in progress stops where it is
      goal = 1; controls.enabled = false; hideCeilings(true); rebuild(); sig = sigNow();
      o.overlay.setTop(true); o.overlay.toast(t(gaps.length ? 'top.hint' : 'top.hintEmpty'), 5000);
      R.setCamera(top);
      if (reduced()) k = 1; pose();
    },
    /** instant = true: no animation (another button took over). Otherwise rises/drops over 0.8 s. */
    off(instant) {
      if (goal === 0 && k === 0) return;
      goal = 0; layer.style.opacity = '0'; o.overlay.setTop(false);
      if (instant || reduced() || k === 0) { k = 0; finish(); }
    },
    toggle() { goal === 1 ? api.off() : api.on(); },
  };
  function finish() { R.setCamera(null); hideCeilings(false); controls.enabled = true; }
  const sigNow = () => o.furnRects().map(r => [r.id, r.x1, r.z1, r.x2, r.z2].join(',')).join(';');

  // ---- tap the floor: drop back down there (a drag or a long press does nothing)
  let down = null; const ray = new THREE.Raycaster(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit = new THREE.Vector3(), nd = new THREE.Vector2();
  cv.addEventListener('pointerdown', e => { down = goal === 1 && k === 1 ? { x: e.clientX, y: e.clientY, t: performance.now() } : null; });
  cv.addEventListener('pointerup', e => {
    const d = down; down = null;
    if (!d || goal !== 1 || k !== 1 || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 10 || performance.now() - d.t > 600) return;
    const r = cv.getBoundingClientRect(); nd.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    top.updateMatrixWorld(); ray.setFromCamera(nd, top);
    if (!ray.ray.intersectPlane(plane, hit)) return;
    const spot = freeSpot(hit.x, hit.z);
    if (!spot) { o.overlay.toast(t('top.none')); return; }
    controls.setPose({ x: spot.x, z: spot.z });   // the real camera lands first; the drop eases into it
    api.off();
  });
  // the tapped point may sit on furniture or a wall: take the closest free floor within 60 cm
  function freeSpot(x, z) {
    for (const rad of [0, 0.15, 0.3, 0.45, 0.6]) {
      for (let i = 0; i < (rad ? 8 : 1); i++) {
        const a = i * Math.PI / 4, px = x + Math.cos(a) * rad, pz = z + Math.sin(a) * rad;
        if (o.onFloor(px, pz) && !collider.blocked(px, pz, controls.radius)) return { x: px, z: pz };
      }
    }
    return null;
  }

  let fr = 0;
  R.onFrame((dt) => {
    if (k === goal && goal === 0) return;
    const step = dt / DUR;
    k = goal > k ? Math.min(goal, k + step) : Math.max(goal, k - step);
    if (k === 0 && goal === 0) { finish(); return; }
    pose();
    if (k === 1) {
      if (layer.style.opacity !== '1') layer.style.opacity = '1';
      if (++fr % 15 === 0) { const s = sigNow(); if (s !== sig) { sig = s; rebuild(); } }   // styled decor or a layout change: new numbers
      drawLayer();
    } else layer.style.opacity = '0';
  });
  return api;
}
