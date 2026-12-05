// Furnish mode: top-down orthographic plan view. Drag, rotate 90 deg, toggle optional pieces,
// snap to 5 cm + walls, red outline on overlaps / blocked doors / walkways < 60 cm.
import * as THREE from 'three';
import { t, pick, onLang } from './i18n.js';
import { ensureStyles } from './overlay.js';

const STORE = 'studio.layout.v2';   // v2: Mo's plan (couch bottom-left, corridor bottom-right); old saved layouts are ignored
const SNAP = 0.05, WALL_SNAP = 0.08, WALK_MIN = 0.6, EPS = 0.004;
const rad = d => (d * Math.PI) / 180;

// ---------- layout <-> URL hash ---------------------------------------------
const b64u = s => btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = s => atob(s.replace(/-/g, '+').replace(/_/g, '/'));
/** Compact JSON {v:1,i:[[id,xcm,zcm,rot,enabled01],...]} as base64url. */
export function encodeLayout(layout) {
  return b64u(JSON.stringify({ v: 1, i: layout.map(o => [o.id, Math.round(o.x * 100), Math.round(o.z * 100), o.rot | 0, o.enabled ? 1 : 0]) }));
}
/** Merge an encoded layout into `base` (by id). Returns a new array, or null when invalid. */
export function decodeLayout(str, base) {
  try {
    const j = JSON.parse(unb64u(str)); const m = new Map(j.i.map(a => [a[0], a]));
    return base.map(o => { const a = m.get(o.id); return a ? { ...o, x: a[1] / 100, z: a[2] / 100, rot: a[3], enabled: !!a[4] } : { ...o }; });
  } catch (e) { return null; }
}
export function layoutHash(layout) { return '#l=' + encodeLayout(layout); }
/** Apply #l=... (priority) or localStorage onto `layout` IN PLACE. Returns 'hash' | 'saved' | null. */
export function restoreLayout(layout) {
  let src = null, r = null;
  const m = /[#&]l=([A-Za-z0-9_-]+)/.exec(location.hash || '');
  if (m) { r = decodeLayout(m[1], layout); src = 'hash'; }
  if (!r) { try { const s = localStorage.getItem(STORE); if (s) { r = decodeLayout(s, layout); src = 'saved'; } } catch (e) {} }
  if (!r) return null;
  r.forEach((o, i) => Object.assign(layout[i], o));
  return src;
}

// ---------- geometry ---------------------------------------------------------
// three.js rotation.y = th maps local (x,z) -> (x cos + z sin, -x sin + z cos)
function rotRect(r, deg) {
  const c = Math.round(Math.cos(rad(deg))), s = Math.round(Math.sin(rad(deg)));
  const p = [[r.x1, r.z1], [r.x2, r.z2]].map(([x, z]) => [x * c + z * s, -x * s + z * c]);
  return { x1: Math.min(p[0][0], p[1][0]), x2: Math.max(p[0][0], p[1][0]), z1: Math.min(p[0][1], p[1][1]), z2: Math.max(p[0][1], p[1][1]) };
}
const hit = (a, b, e = EPS) => a.x1 < b.x2 - e && a.x2 > b.x1 + e && a.z1 < b.z2 - e && a.z2 > b.z1 + e;
const bbox = rs => rs.reduce((b, r) => ({ x1: Math.min(b.x1, r.x1), z1: Math.min(b.z1, r.z1), x2: Math.max(b.x2, r.x2), z2: Math.max(b.z2, r.z2) }), { x1: 1e9, z1: 1e9, x2: -1e9, z2: -1e9 });

function rotIcon() { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 12a8 8 0 1 1-2.6-5.9"/><path d="M20 4v5h-5"/></svg>'; }

function injectCSS() {
  if (document.getElementById('fz-css')) return;
  const s = document.createElement('style'); s.id = 'fz-css'; s.textContent = `
  .fz{position:absolute;inset:0;transition:opacity .35s}
  .fz-hud{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
  .fz-hit{position:absolute;inset:0;pointer-events:auto;touch-action:none}
  .fz-top{position:absolute;top:calc(var(--sat) + 12px);left:12px;right:12px;padding:10px 16px;display:flex;flex-direction:column;gap:1px;pointer-events:none}
  .fz-top b{font-size:17px;font-weight:600;color:var(--gold)}.fz-hint{font-size:14px;color:var(--tx2)}
  .fz-status{position:absolute;left:50%;transform:translateX(-50%);top:calc(var(--sat) + 90px);padding:8px 16px;border-radius:20px;font-size:15px;font-weight:600;white-space:nowrap;pointer-events:none}
  .fz-status.ok{color:var(--ok)}.fz-status.bad{color:#FF8A7D;border-color:rgba(229,88,75,.55)}
  .fz-sheet{position:absolute;left:12px;right:12px;bottom:calc(var(--sab) + 12px);padding:12px 12px 10px;border-radius:22px;max-width:520px;margin:0 auto}
  .fz-lab{font-size:12.5px;letter-spacing:.1em;text-transform:uppercase;color:var(--tx2);margin:0 4px 8px}
  #ui[dir=rtl] .fz-lab{letter-spacing:0;font-size:14px}
  .fz-tray{display:flex;gap:8px;overflow-x:auto;padding:2px 2px 10px;scrollbar-width:none}.fz-tray::-webkit-scrollbar{display:none}
  #ui .fz-chip{flex:none;min-height:44px;padding:0 14px 0 8px;border-radius:22px;display:flex;align-items:center;gap:8px;font-size:15px;border:1px solid var(--glass-line);background:rgba(246,242,234,.06);color:var(--tx2)}
  .fz-chip .sw{width:26px;height:26px;border-radius:50%;border:1.5px solid var(--tx2);display:grid;place-items:center;font-size:15px;line-height:1}
  #ui .fz-chip.on{color:var(--tx);border-color:rgba(200,146,90,.7);background:rgba(200,146,90,.16)}
  .fz-chip.on .sw{background:var(--gold);border-color:var(--gold);color:#1b130b}
  .fz-btns{display:flex;gap:8px}
  #ui .fz-btns button{flex:1;min-height:48px;border-radius:15px;background:rgba(246,242,234,.08);display:flex;align-items:center;justify-content:center;gap:6px;font-size:15px;font-weight:500}
  #ui .fz-btns button:active{background:rgba(246,242,234,.18)}.fz-btns i svg{width:20px;height:20px;display:block}
  #ui .fz-btns .go{flex:1.3;background:linear-gradient(145deg,#D9A56C,#B67A42);color:#1b130b;font-weight:700}
  #ui .fz-btns button:disabled{opacity:.4}
  `;
  document.head.appendChild(s);
}

/**
 * createFurnish({renderer, scene, camera, layout, catalog, collider, onChange, ...})
 *   renderer : the object from createRenderer(), or a THREE.WebGLRenderer (not used for drawing)
 *   layout   : [{id, asset, x, z, rot(deg 0/90/180/270), enabled, optional}] mutated in place
 *   catalog  : { [asset]: {size:{w,d,h}, footprint:[{x1,z1,x2,z2}] (local), label:{en,ar}, flat?:true, locked?:true} }
 *   Extra options: room {x1,z1,x2,z2} (default 0..2.5 x 0..4.2), fixed [{x1,z1,x2,z2,id}] (walls/kitchen/bath),
 *     doors [{id,x1,z1,x2,z2}] swing zones to keep clear, getObject(id) -> Object3D (default scene.getObjectByName(id)),
 *     onCamera(cam|null): called with the ORTHOGRAPHIC camera on enter() and null on exit(); main must render with it,
 *     toast(str), onEnter(), onExit(), ceilingHeight (default 2.4).
 * Returns {enter, exit, active, camera, select, rotateSelected, getLayout, reset, refresh, check}
 */
export function createFurnish(opts) {
  const { scene, layout, catalog = {}, onChange } = opts;
  const room = opts.room || { x1: 0, z1: 0, x2: 2.5, z2: 4.2 };
  const fixed = opts.fixed || [], doors = opts.doors || [];
  const getObj = opts.getObject || (id => scene.getObjectByName(id));
  const initial = layout.map(o => ({ ...o }));
  ensureStyles(); injectCSS();

  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.3, 6);
  let active = false, sel = null, drag = null, W = 1, H = 1, S = 100, cx = 0, cz = 0, raf = 0, moved = false;
  const ptrs = new Map(); let twist = null;

  // ---------- DOM
  const ui = document.getElementById('ui');
  const el = document.createElement('div'); el.className = 'fz hid';
  el.innerHTML = `
    <canvas class="fz-hud"></canvas><div class="fz-hit" data-tour-ui></div>
    <div class="fz-top glass"><b data-k="fz.title"></b><span class="fz-hint"></span></div>
    <div class="fz-status glass hid"></div>
    <div class="fz-sheet glass">
      <div class="fz-lab" data-k="fz.optional"></div>
      <div class="fz-tray"></div>
      <div class="fz-btns">
        <button data-a="rot"><i>${rotIcon()}</i><span data-k="fz.rotate"></span></button>
        <button data-a="reset"><span data-k="fz.reset"></span></button>
        <button data-a="share"><span data-k="fz.share"></span></button>
        <button data-a="done" class="go"><span data-k="fz.done"></span></button>
      </div>
    </div>`;
  (ui || document.body).appendChild(el);
  const $ = s => el.querySelector(s);
  const hud = $('.fz-hud'), hitEl = $('.fz-hit'), status = $('.fz-status'), tray = $('.fz-tray'), hint = $('.fz-hint');
  const g = hud.getContext('2d');

  function texts() {
    el.querySelectorAll('[data-k]').forEach(n => (n.textContent = t(n.dataset.k)));
    hint.textContent = t(sel ? 'fz.hint' : 'fz.hintEmpty');
    buildTray(); draw();
  }
  onLang(() => active && texts());

  // ---------- item model
  const cat = it => catalog[it.asset] || {};
  const label = it => pick(cat(it).label) || t('item.' + it.asset) || it.id;
  function localRects(it) {
    const c = cat(it);
    if (c.footprint && c.footprint.length) return c.footprint;
    const w = c.size ? c.size.w : 0.6, d = c.size ? c.size.d : 0.6;
    return [{ x1: -w / 2, z1: -d / 2, x2: w / 2, z2: d / 2 }];
  }
  const worldRects = (it, x = it.x, z = it.z, rot = it.rot) => localRects(it).map(r => { const q = rotRect(r, rot); return { x1: q.x1 + x, x2: q.x2 + x, z1: q.z1 + z, z2: q.z2 + z }; });
  const isFlat = it => !!cat(it).flat;
  const live = () => layout.filter(o => o.enabled);

  function blockers(except) {
    const out = fixed.map(f => ({ ...f, kind: 'fixed' }));
    live().forEach(o => { if (o !== except && !isFlat(o)) worldRects(o).forEach(r => out.push({ ...r, kind: 'item', id: o.id })); });
    return out;
  }
  /** nearest gaps (m) from the item's bounding box to a blocker or wall in each direction */
  function gaps(it, x = it.x, z = it.z, rot = it.rot) {
    const b = bbox(worldRects(it, x, z, rot)); const bl = blockers(it);
    const res = { l: b.x1 - room.x1, r: room.x2 - b.x2, u: b.z1 - room.z1, d: room.z2 - b.z2 };
    bl.forEach(o => {
      const zo = o.z1 < b.z2 - EPS && o.z2 > b.z1 + EPS, xo = o.x1 < b.x2 - EPS && o.x2 > b.x1 + EPS;
      if (zo) { if (o.x1 >= b.x2 - EPS) res.r = Math.min(res.r, o.x1 - b.x2); if (o.x2 <= b.x1 + EPS) res.l = Math.min(res.l, b.x1 - o.x2); }
      if (xo) { if (o.z1 >= b.z2 - EPS) res.d = Math.min(res.d, o.z1 - b.z2); if (o.z2 <= b.z1 + EPS) res.u = Math.min(res.u, b.z1 - o.z2); }
    });
    return { g: res, b };
  }
  /** returns {ok, reason: 'outside'|'overlap'|'door'|'walk'|undefined} */
  function check(it) {
    const rs = worldRects(it), bb = bbox(rs);
    if (bb.x1 < room.x1 - EPS || bb.x2 > room.x2 + EPS || bb.z1 < room.z1 - EPS || bb.z2 > room.z2 + EPS) return { ok: false, reason: 'outside' };
    if (isFlat(it)) return { ok: true };
    for (const b of blockers(it)) if (rs.some(r => hit(r, b))) return { ok: false, reason: 'overlap' };
    if (doors.some(d => rs.some(r => hit(r, d)))) return { ok: false, reason: 'door' };
    const { g: gp } = gaps(it);
    for (const k in gp) if (gp[k] > 0.02 && gp[k] < WALK_MIN - 0.0001) return { ok: false, reason: 'walk' };
    return { ok: true };
  }

  // ---------- snapping: 5 cm grid, then pull to wall / neighbour edges within 8 cm
  function snap(it, x, z) {
    x = Math.round(x / SNAP) * SNAP; z = Math.round(z / SNAP) * SNAP;
    const rs = bbox(worldRects(it, 0, 0, it.rot));
    const ex = [room.x1, room.x2], ez = [room.z1, room.z2];
    blockers(it).forEach(o => { ex.push(o.x1, o.x2); ez.push(o.z1, o.z2); });
    let bx = WALL_SNAP, bz = WALL_SNAP, nx = x, nz = z;
    ex.forEach(e => [rs.x1, rs.x2].forEach(off => { const d = e - (x + off); if (Math.abs(d) < bx) { bx = Math.abs(d); nx = x + d; } }));
    ez.forEach(e => [rs.z1, rs.z2].forEach(off => { const d = e - (z + off); if (Math.abs(d) < bz) { bz = Math.abs(d); nz = z + d; } }));
    return { x: Math.round(nx * 1000) / 1000, z: Math.round(nz * 1000) / 1000 };
  }

  // ---------- view mapping (ortho top-down, -z is up the screen)
  function layoutView() {
    W = innerWidth; H = innerHeight;
    const top = 120, bot = ($('.fz-sheet').offsetHeight || 190) + 30;
    const rw = room.x2 - room.x1 + 0.3, rd = room.z2 - room.z1 + 0.3;
    S = Math.min((W - 24) / rw, (H - top - bot) / rd);
    const dpx = (top - bot) / 2; // plan centre sits dpx below the viewport centre
    cx = (room.x1 + room.x2) / 2; cz = (room.z1 + room.z2) / 2 - dpx / S;
    cam.left = -W / 2 / S; cam.right = W / 2 / S; cam.top = H / 2 / S; cam.bottom = -H / 2 / S; cam.updateProjectionMatrix();
    cam.up.set(0, 0, -1); cam.position.set(cx, (opts.ceilingHeight || 2.4) - 0.1, cz); cam.lookAt(cx, 0, cz); cam.updateMatrixWorld();
    const dpr = Math.min(devicePixelRatio || 1, 2);
    hud.width = W * dpr; hud.height = H * dpr; g.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  const w2s = (x, z) => [W / 2 + (x - cx) * S, H / 2 + (z - cz) * S];
  const s2w = (px, py) => [cx + (px - W / 2) / S, cz + (py - H / 2) / S];

  // ---------- apply to 3D objects
  function applyObj(it) {
    const o = getObj(it.id); if (!o) return;
    o.visible = !!it.enabled; o.position.x = it.x; o.position.z = it.z; o.rotation.y = rad(it.rot);
  }
  const applyAll = () => layout.forEach(applyObj);

  // ---------- drawing
  function roundRect(x, y, w, h, r) { r = Math.max(0, Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2)); g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
  function rectPath(r, fill, stroke, lw, rr = 2) {
    const [a, b] = w2s(r.x1, r.z1), [c, d] = w2s(r.x2, r.z2);
    roundRect(a, b, c - a, d - b, rr); g.fillStyle = fill; g.fill(); g.strokeStyle = stroke; g.lineWidth = lw; g.stroke();
  }
  function draw() {
    if (!active) return;
    g.clearRect(0, 0, W, H);
    const [rx1, rz1] = w2s(room.x1, room.z1), [rx2, rz2] = w2s(room.x2, room.z2);
    g.strokeStyle = 'rgba(246,242,234,.08)'; g.lineWidth = 1; g.beginPath();
    for (let x = Math.ceil(room.x1 * 2) / 2; x < room.x2; x += 0.5) { const [px] = w2s(x, 0); g.moveTo(px, rz1); g.lineTo(px, rz2); }
    for (let z = Math.ceil(room.z1 * 2) / 2; z < room.z2; z += 0.5) { const [, pz] = w2s(0, z); g.moveTo(rx1, pz); g.lineTo(rx2, pz); }
    g.stroke();
    g.strokeStyle = 'rgba(246,242,234,.85)'; g.lineWidth = 2.5; g.strokeRect(rx1, rz1, rx2 - rx1, rz2 - rz1);
    fixed.forEach(f => rectPath(f, 'rgba(246,242,234,.08)', 'rgba(246,242,234,.35)', 1));
    doors.forEach(d => {
      const [a, b] = w2s(d.x1, d.z1), [c, e] = w2s(d.x2, d.z2);
      g.fillStyle = 'rgba(200,146,90,.1)'; g.setLineDash([5, 4]); g.strokeStyle = 'rgba(200,146,90,.7)'; g.lineWidth = 1.2;
      g.fillRect(a, b, c - a, e - b); g.strokeRect(a, b, c - a, e - b); g.setLineDash([]);
    });
    live().slice().sort((a, b) => (isFlat(b) ? 1 : 0) - (isFlat(a) ? 1 : 0)).forEach(it => {
      const c = check(it), isSel = it === sel;
      const stroke = !c.ok ? '#FF5A4A' : isSel ? '#C8925A' : 'rgba(246,242,234,.55)';
      const fill = !c.ok ? 'rgba(229,88,75,.22)' : isSel ? 'rgba(200,146,90,.16)' : 'rgba(246,242,234,.05)';
      worldRects(it).forEach(r => rectPath(r, fill, stroke, isSel || !c.ok ? 3 : 1.5, 5));
      const bb = bbox(worldRects(it)); const [lx, lz] = w2s((bb.x1 + bb.x2) / 2, (bb.z1 + bb.z2) / 2);
      g.fillStyle = 'rgba(246,242,234,.92)'; g.font = '600 12px "IBM Plex Sans Arabic",Inter,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.shadowColor = 'rgba(0,0,0,.7)'; g.shadowBlur = 4; g.fillText(label(it), lx, lz); g.shadowBlur = 0;
      if (isSel) { // front marker: local +z rotated
        const th = rad(it.rot), fx = Math.sin(th), fz = Math.cos(th), b2 = bbox(worldRects(it));
        const ex = fx ? (fx > 0 ? b2.x2 : b2.x1) : (b2.x1 + b2.x2) / 2, ez = fz ? (fz > 0 ? b2.z2 : b2.z1) : (b2.z1 + b2.z2) / 2;
        const [px, pz] = w2s(ex, ez); g.fillStyle = stroke; g.beginPath(); g.arc(px, pz, 4, 0, 7); g.fill();
      }
    });
    if (drag && sel) { // live gap readout
      const { g: gp, b } = gaps(sel); const mx = (b.x1 + b.x2) / 2, mz = (b.z1 + b.z2) / 2;
      const seg = (k, x1, z1, x2, z2) => {
        const v = gp[k]; if (v > 3 || v < 0.005) return; const [a, c] = w2s(x1, z1), [d, e] = w2s(x2, z2);
        const bad = v > 0.02 && v < WALK_MIN, col = bad ? '#FF8A7D' : '#EAD3B5';
        g.strokeStyle = col; g.lineWidth = 1.5; g.setLineDash([4, 3]); g.beginPath(); g.moveTo(a, c); g.lineTo(d, e); g.stroke(); g.setLineDash([]);
        const txt = t('fz.gap', { n: Math.round(v * 100) }); g.font = '700 13px Inter,"IBM Plex Sans Arabic",sans-serif';
        const tw = g.measureText(txt).width + 14, tx = (a + d) / 2, tz = (c + e) / 2;
        g.fillStyle = 'rgba(18,16,14,.88)'; roundRect(tx - tw / 2, tz - 11, tw, 22, 11); g.fill(); g.fillStyle = col; g.textAlign = 'center'; g.fillText(txt, tx, tz + 1);
      };
      seg('l', b.x1, mz, b.x1 - gp.l, mz); seg('r', b.x2, mz, b.x2 + gp.r, mz); seg('u', mx, b.z1, mx, b.z1 - gp.u); seg('d', mx, b.z2, mx, b.z2 + gp.d);
    }
    updateStatus();
  }
  function updateStatus() {
    if (!sel || !sel.enabled) { status.classList.add('hid'); return; }
    const c = cat(sel).locked ? { ok: true, locked: true } : check(sel);
    status.className = 'fz-status glass ' + (c.ok ? 'ok' : 'bad');
    status.textContent = c.locked ? t('fz.locked') : label(sel) + ' · ' + (c.ok ? t('fz.fits') : t({ outside: 'fz.outside', overlap: 'fz.overlap', door: 'fz.door', walk: 'fz.walk' }[c.reason]));
  }
  function loop() { if (!active) return; draw(); raf = requestAnimationFrame(loop); }

  // ---------- tray
  function buildTray() {
    tray.innerHTML = '';
    layout.filter(o => o.optional).forEach(it => {
      const b = document.createElement('button'); b.className = 'fz-chip' + (it.enabled ? ' on' : '');
      b.innerHTML = `<span class="sw">${it.enabled ? '✓' : '+'}</span><span>${label(it)}</span>`;
      b.onclick = () => { it.enabled = !it.enabled; sel = it.enabled ? it : (sel === it ? null : sel); applyObj(it); commit(); };
      tray.appendChild(b);
    });
    $('.fz-lab').style.display = tray.children.length ? '' : 'none';
    $('[data-a=rot]').disabled = !sel;
    hint.textContent = t(sel ? 'fz.hint' : 'fz.hintEmpty');
  }

  // ---------- interaction
  const pos = e => { const r = hitEl.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  function pickAt(px, py) {
    const [x, z] = s2w(px, py);
    const c = live().filter(it => worldRects(it).some(r => x >= r.x1 - 0.03 && x <= r.x2 + 0.03 && z >= r.z1 - 0.03 && z <= r.z2 + 0.03));
    c.sort((a, b) => (isFlat(a) ? 1 : 0) - (isFlat(b) ? 1 : 0)); // solid pieces win over rugs
    return c[0] || null;
  }
  hitEl.addEventListener('pointerdown', e => {
    try { hitEl.setPointerCapture(e.pointerId); } catch (x) {}
    ptrs.set(e.pointerId, pos(e));
    if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; twist = { ang: Math.atan2(b[1] - a[1], b[0] - a[0]), acc: 0 }; drag = null; return; }
    const [px, py] = pos(e); const it = pickAt(px, py); sel = it; moved = false;
    if (it && !cat(it).locked) { const [wx, wz] = s2w(px, py); drag = { it, ox: it.x - wx, oz: it.z - wz }; }
    buildTray();
  });
  hitEl.addEventListener('pointermove', e => {
    if (!ptrs.has(e.pointerId)) return; ptrs.set(e.pointerId, pos(e));
    if (twist && ptrs.size === 2 && sel) {
      const [a, b] = [...ptrs.values()]; const ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
      let d = ang - twist.ang; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
      twist.ang = ang; twist.acc += d;
      if (Math.abs(twist.acc) > rad(40)) { rotateSelected(twist.acc > 0 ? 1 : -1); twist.acc = 0; }
      return;
    }
    if (!drag) return; const [px, py] = pos(e), [wx, wz] = s2w(px, py);
    const n = snap(drag.it, wx + drag.ox, wz + drag.oz);
    if (n.x !== drag.it.x || n.z !== drag.it.z) { moved = true; drag.it.x = n.x; drag.it.z = n.z; applyObj(drag.it); }
  });
  const up = e => {
    ptrs.delete(e.pointerId); if (ptrs.size < 2) twist = null;
    if (ptrs.size === 0 && drag) { drag = null; if (moved) commit(); }
  };
  hitEl.addEventListener('pointerup', up); hitEl.addEventListener('pointercancel', up);
  hitEl.addEventListener('wheel', e => { if (sel) { e.preventDefault(); rotateSelected(e.deltaY > 0 ? 1 : -1); } }, { passive: false });

  function rotateSelected(dir = 1) {
    if (!sel) return;
    const keep = { x: sel.x, z: sel.z }; sel.rot = (((sel.rot + 90 * dir) % 360) + 360) % 360;
    const n = snap(sel, keep.x, keep.z); sel.x = n.x; sel.z = n.z; applyObj(sel); commit();
  }
  function commit() { try { onChange && onChange(layout); } catch (e) { console.error(e); } buildTray(); }
  function persist() {
    try { localStorage.setItem(STORE, encodeLayout(layout)); } catch (e) {}
    try { history.replaceState(null, '', location.pathname + location.search + layoutHash(layout)); } catch (e) { try { location.hash = layoutHash(layout).slice(1); } catch (e2) {} }
  }
  const say = s => opts.toast && opts.toast(s);

  el.addEventListener('click', async e => {
    const b = e.target.closest('[data-a]'); if (!b) return; const a = b.dataset.a;
    if (a === 'rot') rotateSelected(1);
    else if (a === 'reset') { api.reset(); say(t('toast.reset')); }
    else if (a === 'done') { persist(); commit(); api.exit(); say(t('toast.saved')); }
    else if (a === 'share') {
      persist(); const url = location.href;
      try { if (navigator.share) await navigator.share({ title: t('brand'), url }); else { await navigator.clipboard.writeText(url); say(t('toast.copied')); } }
      catch (err) { if (!err || err.name !== 'AbortError') { try { await navigator.clipboard.writeText(url); say(t('toast.copied')); } catch (e2) { say(t('toast.shareFail')); } } }
    }
  });
  addEventListener('resize', () => { if (active) layoutView(); });

  // ---------- public
  const api = {
    get active() { return active; },
    camera: cam,
    enter() {
      if (active) return; active = true; sel = null; drag = null;
      applyAll(); el.classList.remove('hid');
      if (ui) { ui.dataset.prevMode = ui.dataset.mode; ui.dataset.mode = 'furnish'; }
      texts(); layoutView(); opts.onCamera && opts.onCamera(cam); opts.onEnter && opts.onEnter(); loop();
    },
    exit() {
      if (!active) return; active = false; cancelAnimationFrame(raf); el.classList.add('hid');
      if (ui) ui.dataset.mode = ui.dataset.prevMode && ui.dataset.prevMode !== 'furnish' && ui.dataset.prevMode !== 'intro' ? ui.dataset.prevMode : 'visit';
      opts.onCamera && opts.onCamera(null); opts.onExit && opts.onExit();
    },
    select(id) { sel = layout.find(o => o.id === id) || null; buildTray(); },
    rotateSelected, getLayout: () => layout,
    reset() { initial.forEach((o, i) => Object.assign(layout[i], o)); sel = null; applyAll(); commit(); },
    refresh: applyAll, check, encodeLayout: () => encodeLayout(layout)
  };
  return api;
}
