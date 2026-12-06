// Furnish v2: a top-down plan with hard placement rules (ui/place.js), wardrobe door swings, live clearances in cm,
// undo/redo, a pieces library, three layouts and "walk this layout". Everything except the plan itself lives in a solid dock.
import * as THREE from 'three';
import { ensureStyles } from './overlay.js';
import * as P from './place.js';

// saved layout per apartment: the studio keeps 'studio.layout.v5' (v5: plant and lamp are normal pieces), so old saves survive;
// any other apartment saves under 'studio.layout.v5.<id>'
export const storeKey = apt => !apt || apt === 'studio' ? 'studio.layout.v5' : 'studio.layout.v5.' + apt;
const rad = d => (d * Math.PI) / 180;
// what the plan shows (VIEW) comes from the apartment data: room.json meta.view (studio: main room, hall, a margin of wall)

// ---------- layout <-> URL hash (codec in place.js: v:2 links, a piece a link does not name stays off) ----------
const { encodeLayout, decodeLayout } = P;
export { encodeLayout, decodeLayout };
export function layoutHash(layout, apt) { return '#l=' + encodeLayout(layout, apt); }
/** Apply #l=... (priority) or localStorage onto `layout` IN PLACE, for apartment `apt` (a link for another apartment is ignored).
 *  Returns 'hash' | 'saved' | null. */
export function restoreLayout(layout, apt = 'studio') {
  let src = null, r = null;
  const m = /[#&]l=([A-Za-z0-9_-]+)/.exec(location.hash || '');
  if (m) { r = decodeLayout(m[1], layout, apt); src = 'hash'; }
  if (!r) { try { const s = localStorage.getItem(storeKey(apt)); if (s) { r = decodeLayout(s, layout, apt); src = 'saved'; } } catch (e) {} }
  if (!r) return null;
  r.forEach((o, i) => Object.assign(layout[i], o));
  return src;
}

// ---------- small icons --------------------------------------------------------
const svg = (b, vb = 24) => `<svg viewBox="0 0 ${vb} ${vb}" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${b}</svg>`;
const ICON = {
  rot: svg('<path d="M20 12a8 8 0 1 1-2.6-5.9"/><path d="M20 4v5h-5"/>'),
  undo: svg('<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>'),
  redo: svg('<path d="M15 14l5-5-5-5"/><path d="M20 9H10a6 6 0 0 0 0 12h3"/>'),
  walk: svg('<circle cx="13" cy="4.5" r="1.8"/><path d="M12 8l-2.5 4 3 2.5L12 21M12 8l3 2.5 3 .5M9.5 12L6 14"/>'),
  // top-down glyphs of the 15 pieces
  rack: svg('<path d="M5 4.5v15M19 4.5v15M5 12h14"/><path d="M8.5 9.5h7M8.5 14.5h7" stroke-dasharray="1.5 2"/>'),   // two end feet, the rail, the low shelf bars
  slide: svg('<rect x="3" y="4" width="18" height="8" rx="1"/><rect x="3" y="13.4" width="9.6" height="2.4" rx=".6"/><rect x="11.4" y="17.2" width="9.6" height="2.4" rx=".6"/>'),   // body + two leaves on two tracks
  dining: svg('<rect x="6.5" y="7" width="11" height="10" rx="1"/><rect x="9" y="2.5" width="6" height="3" rx="1"/><rect x="9" y="18.5" width="6" height="3" rx="1"/>'),
  sofa: svg('<path d="M3 4h18v10h-7v6H3z"/><path d="M3 9h11"/>'),
  bed: svg('<rect x="5" y="3" width="14" height="18" rx="2"/><rect x="7.2" y="5" width="4" height="4" rx="1"/><rect x="12.8" y="5" width="4" height="4" rx="1"/>'),
  ward: svg('<rect x="3" y="4" width="18" height="6" rx="1"/><path d="M12 4v6M5 10a6 6 0 0 0 6 6M19 10a6 6 0 0 1-6 6"/>'),
  tv: svg('<rect x="2.5" y="8" width="19" height="3.5" rx="1"/><path d="M8 16h8"/>'),
  chest: svg('<rect x="5" y="6" width="14" height="12" rx="1.5"/><path d="M5 12h14M11 9h2M11 15h2"/>'),
  table: svg('<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2.2"/>'),
  rug: svg('<rect x="3" y="6" width="18" height="12" rx="1.5"/><rect x="6" y="9" width="12" height="6" rx=".8" stroke-dasharray="2 2"/>'),
  plant: svg('<g><ellipse cx="12" cy="6.6" rx="2.3" ry="4"/><ellipse cx="12" cy="17.4" rx="2.3" ry="4"/><ellipse cx="6.6" cy="12" rx="4" ry="2.3"/><ellipse cx="17.4" cy="12" rx="4" ry="2.3"/></g><circle cx="12" cy="12" r="1.2"/>'),
  lamp: svg('<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="2.4"/>'),
};
const GLYPH = { pax: 'ward', platsa: 'ward', bergsbo200: 'slide', bergsbo200s: 'slide', bergsbo150: 'slide', otis: 'slide', mulig: 'rack', bed: 'bed', sofa: 'sofa', tv: 'tv', chest: 'chest', table: 'table', sandsberg: 'dining', rug: 'rug', plant: 'plant', lamp: 'lamp' };
// library order: the owner's furniture first, then the pieces to try (sliding wardrobes next to C1/C2), then the loose pieces
const ORDER = ['couch', 'bed', 'C1', 'C2', 'slide200', 'slide200s', 'slide150', 'otis', 'mulig', 'tv', 'chest', 'table', 'dining', 'rug', 'plant', 'lamp'];
const WHY = { wall: 'wall', kitchen: 'kitchen', bathroom: 'bathroom', outside: 'outside the floor', door: 'door zone' };
// the plan shows -z up and +x right, so a turn that looks clockwise on screen takes 90 degrees off rot
const CW = -1;
const ROT_PATHS = ['M20 12a8 8 0 1 1-2.6-5.9', 'M20 4v5h-5'];   // ICON.rot, drawn on the plan as the rotate handle
const HANDLE_R = 16, HANDLE_HIT = 24;   // drawn 32 px, tap area 48 px
let hinted = false;                      // the "how to turn it" tip shows once per page load

function injectCSS() {
  if (document.getElementById('fz-css')) return;
  const s = document.createElement('style'); s.id = 'fz-css'; s.textContent = `
  .fz{position:absolute;inset:0;pointer-events:none}
  .fz-hud{position:absolute;left:0;top:0;width:100%;height:calc(100% - var(--dock-h,0px));display:block;pointer-events:none}
  .fz-hit{position:absolute;left:0;top:0;right:0;bottom:var(--dock-h,0px);pointer-events:auto;touch-action:none}
  .fz-dock{position:absolute;left:0;right:0;bottom:0;padding:6px calc(var(--sar) + 10px) calc(var(--sab) + 6px) calc(var(--sal) + 10px);background:#15120F;
   border-top:1px solid rgba(246,242,234,.1);display:flex;flex-direction:column;gap:4px;pointer-events:auto}
  .fz-msg{height:24px;display:flex;align-items:center;font-size:14px;line-height:1.2;color:var(--tx2);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}
  .fz-msg.ok{color:var(--ok)}.fz-msg.warn{color:#E8B15D}.fz-msg.bad{color:#FF8A7D}
  .fz-r1{display:flex;gap:6px;height:44px}
  #ui .fz-tab{flex:1;min-width:0;border-radius:12px;font-size:15px;font-weight:600;color:var(--tx2);background:rgba(246,242,234,.06);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;padding:0 6px}
  #ui .fz-tab.on{background:rgba(200,146,90,.2);color:var(--gold)}
  #ui .fz-ic{flex:none;width:44px;height:44px;border-radius:12px;display:grid;place-items:center;background:rgba(246,242,234,.06)}
  .fz-ic svg{width:22px;height:22px}#ui .fz-ic:active,#ui .fz-tab:active{background:rgba(246,242,234,.18)}
  #ui .fz-ic:disabled{opacity:.3}
  .fz-body{height:104px;position:relative}
  .fz-rail,.fz-lay{position:absolute;inset:0}
  .fz-rail{display:flex;gap:8px;overflow-x:auto;scrollbar-width:none;scroll-snap-type:x proximity;overscroll-behavior-x:contain}.fz-rail::-webkit-scrollbar{display:none}
  #ui .fz-card{flex:none;width:134px;height:100%;scroll-snap-align:start;border-radius:12px;border:1px dashed rgba(246,242,234,.22);background:transparent;color:var(--tx2);
   display:flex;flex-direction:column;align-items:center;justify-content:flex-start;gap:2px;padding:7px 4px 6px;line-height:1.2;text-align:center;font-family:inherit}
  #ui .fz-card.on{border:1px solid rgba(200,146,90,.55);background:rgba(246,242,234,.07);color:var(--tx)}
  #ui .fz-card.sel{border:2px solid var(--gold);background:rgba(200,146,90,.16)}
  .fz-card svg{width:24px;height:24px;flex:none}
  /* name: up to 2 lines, then an ellipsis; the block keeps a 2-line height so size and action line up across cards */
  .fz-card b{width:100%;min-height:calc(2 * 1.15em);box-sizing:content-box;font-size:13px;font-weight:600;line-height:1.15;overflow-wrap:anywhere;display:flex;align-items:center;justify-content:center}
  .fz-card b span{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;max-width:100%}
  .fz-card small{font-size:11.5px;letter-spacing:-.1px;line-height:1.2;color:var(--tx2);opacity:.85;white-space:nowrap;max-width:100%;overflow:hidden;text-overflow:ellipsis}
  .fz-card em{margin-top:auto;font-style:normal;font-size:12.5px;font-weight:700;color:var(--gold)}.fz-card.on em{color:var(--tx2);font-weight:500}
  .fz-lay{display:none;flex-direction:column;gap:4px}
  /* 4 layouts do not fit side by side at 13 px: the row swipes like the pieces rail, each card as wide as its text (at least) */
  .fz-cards{display:flex;gap:6px;height:60px;overflow-x:auto;scrollbar-width:none;scroll-snap-type:x proximity;overscroll-behavior-x:contain}.fz-cards::-webkit-scrollbar{display:none}
  #ui .fz-pre{flex:1 0 auto;scroll-snap-align:start;border-radius:12px;border:1px solid rgba(246,242,234,.16);background:rgba(246,242,234,.05);color:var(--tx);padding:3px 6px;
   display:flex;flex-direction:column;justify-content:center;align-items:flex-start;text-align:left;line-height:1.2}
  #ui .fz-pre.on{border:2px solid var(--gold);background:rgba(200,146,90,.16)}
  .fz-pre b{font-size:14px;font-weight:700}.fz-pre span{font-size:13px;color:var(--tx2);white-space:nowrap}
  .fz-note{font-size:13px;line-height:1.25;color:var(--tx2);height:30px;overflow:hidden}
  .fz[data-tab=layouts] .fz-rail{display:none}.fz[data-tab=layouts] .fz-lay{display:flex}
  .fz-act{display:flex;gap:6px;height:46px}
  #ui .fz-act button{min-width:0;padding:0 6px;border-radius:14px;background:rgba(246,242,234,.08);display:flex;align-items:center;justify-content:center;gap:6px;font-size:15px;font-weight:600;white-space:nowrap}
  #ui .fz-act button:active{background:rgba(246,242,234,.18)}.fz-act button svg{width:20px;height:20px;flex:none}
  #ui .fz-act button:disabled{opacity:.35}
  #ui .fz-act .go{background:linear-gradient(145deg,#D9A56C,#B67A42);color:#1b130b;font-weight:700}
  `;
  document.head.appendChild(s);
}

/**
 * createFurnish({renderer, scene, camera, layout, catalog, onChange, floors, fixed, doors, ...})
 *   layout  : [{id, asset, x, z, rot(deg, multiples of 90), enabled, optional}] mutated in place
 *   catalog : { [asset]: {size:{w,d,h}, footprint:[{x1,z1,x2,z2}] (local), label:{en}, flat?:true} }
 *   floors  : [{x1,z1,x2,z2}] the real floor (room.json floors); fixed: walls + kitchen + bathroom rects with ids ('wall','kitchen','bathroom');
 *   doors   : door zones to keep clear. getObject(id) -> Object3D. onCamera(cam|null): called with the ortho camera on enter() and null on exit().
 *   onWalk(): called after leaving Furnish through "Walk this layout" (main puts the visitor at the entrance). onEnter/onExit as before.
 * Returns {enter, exit, active, camera, select, rotateSelected, getLayout, reset, refresh, check, normalize, undo, redo, encodeLayout}
 */
export function createFurnish(opts) {
  const { scene, layout, catalog = {}, onChange } = opts;
  const apt = opts.apt || 'studio', STORE = storeKey(apt), PRESETS = opts.presets || [];
  const VIEW = opts.view || { x1: -0.12, z1: -0.12, x2: 4.0, z2: 4.42 };
  const area = P.makeArea({ floors: opts.floors || [], fixed: opts.fixed || [], zones: opts.doors || [] });
  const fb = P.bbox(area.floors);   // floor bounds, so the search for a free spot never wanders off
  const getObj = opts.getObject || (id => scene.getObjectByName(id));
  const initial = layout.map(o => ({ ...o }));
  ensureStyles(); injectCSS();

  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.3, 6);
  let active = false, sel = null, drag = null, W = 1, H = 1, S = 100, cx = 0, cz = 0, raf = 0, anim = null, tab = 'pieces';
  let msg = null, msgT = 0, lastMsg = '', hist = [], hi = 0, cache = { sig: '', sw: null, val: null }, presets = null;
  const ptrs = new Map(); let twist = null, hand = null, wheelT = 0, blank = false;   // hand: a finger down on the rotate handle

  // ---------- DOM
  const ui = document.getElementById('ui');
  const el = document.createElement('div'); el.className = 'fz hid'; el.dataset.tab = tab;
  el.innerHTML = `
    <canvas class="fz-hud"></canvas><div class="fz-hit" data-tour-ui></div>
    <div class="fz-dock" data-tour-ui>
      <div class="fz-msg" aria-live="polite"></div>
      <div class="fz-r1">
        <button class="fz-tab on" data-tab="pieces"></button><button class="fz-tab" data-tab="layouts">Layouts</button>
        <button class="fz-ic" data-a="undo" aria-label="Undo">${ICON.undo}</button><button class="fz-ic" data-a="redo" aria-label="Redo">${ICON.redo}</button>
      </div>
      <div class="fz-body">
        <div class="fz-rail"></div>
        <div class="fz-lay"><div class="fz-cards"></div><div class="fz-note"></div></div>
      </div>
      <div class="fz-act">
        <button data-a="rot" style="flex:1.15">${ICON.rot}<span>Rotate</span></button>
        <button data-a="share" style="flex:.95">Share</button>
        <button data-a="done" style="flex:.9">Done</button>
        <button data-a="walk" class="go" style="flex:2.3">${ICON.walk}<span>Walk this layout</span></button>
      </div>
    </div>`;
  (ui || document.body).appendChild(el);
  const $ = s => el.querySelector(s);
  const hud = $('.fz-hud'), hitEl = $('.fz-hit'), dock = $('.fz-dock'), msgEl = $('.fz-msg'), rail = $('.fz-rail'), cards = $('.fz-cards');
  const g = hud.getContext('2d');
  // the note under the layout cards is the apartment's own (room.json meta.presetsNote)
  $('.fz-note').textContent = opts.presetsNote ?? 'Only the Otis wardrobe (53 cm deep) fits beside the 1.85 m bed with the couch and free doors.';

  // ---------- piece model
  const cat = it => catalog[it.asset] || {};
  const defs = {};
  const def = it => defs[it.asset] || (defs[it.asset] = P.makeDef(it.asset, cat(it)));
  const label = it => { const L = cat(it).label; return (typeof L === 'string' ? L : L && L.en) || it.id; };
  const live = () => layout.filter(o => o.enabled);
  const othersOf = except => live().filter(o => o !== except).map(o => P.otherOf(o, def(o)));
  const wrects = (it, x = it.x, z = it.z, rot = it.rot) => P.worldRects(def(it).rects, x, z, rot);
  function sizeText(it) {
    const c = cat(it), s = c.size; if (!s) return '';
    // always width × height × depth, in cm (the real product's three measures)
    const cm = v => Math.round(v * 100);
    if (it.asset === 'lamp') return '32 × 170 × 32 cm';
    if (it.asset === 'sandsberg') return '67 × 75 × 67 cm table';   // the set's footprint (with the chairs) shows as the plan gaps
    if (it.asset === 'tv') return '96 × 56 × 5 cm';                 // wall-hung 43 inch: catalog h is its top edge, not its height
    return cm(s.w) + ' × ' + cm(s.h) + ' × ' + cm(s.d) + ' cm';
  }
  const rotsFor = it => [P.clean(it.rot), ...[0, 90, 180, 270].filter(r => r !== P.clean(it.rot))];

  // ---------- history: one entry per completed edit, 30 steps
  const snapStr = () => JSON.stringify(layout.map(o => [o.id, Math.round(o.x * 1000), Math.round(o.z * 1000), P.clean(o.rot), o.enabled ? 1 : 0]));
  function record() {
    const s = snapStr(); if (s === hist[hi]) return;
    hist.length = hi + 1; hist.push(s); if (hist.length > 31) hist.shift(); hi = hist.length - 1;
  }
  function loadSnap(s) {
    JSON.parse(s).forEach(([id, x, z, rot, en]) => { const o = layout.find(i => i.id === id); if (o) Object.assign(o, { x: x / 1000, z: z / 1000, rot, enabled: !!en }); });
    if (sel && !sel.enabled) sel = null;
  }
  function undo() { if (hi > 0 && !anim) { hi--; loadSnap(hist[hi]); commit(false); say('Undone'); } }
  function redo() { if (hi < hist.length - 1 && !anim) { hi++; loadSnap(hist[hi]); commit(false); say('Redone'); } }

  // ---------- messages live in the dock, never over the plan
  function say(text, cls = '', ms = 2800) { msg = { text, cls }; clearTimeout(msgT); msgT = setTimeout(() => { msg = null; }, ms); }
  function statusLine() {
    if (msg) return msg;
    if (drag && drag.res && !drag.res.ok) return { text: 'Cannot go here: ' + (drag.res.reason === 'overlap' ? 'it overlaps the ' + nameOf(drag.res.by) : WHY[drag.res.reason] || 'blocked'), cls: 'bad' };
    if (sel) {
      const sw = swingsNow().by[sel.id];
      if (sw && sw.slide) return { text: `${label(sel)}: sliding doors ${sw.pct}% free`, cls: 'ok' };
      if (sw) return { text: `${label(sel)}: doors ${sw.pct}% free`, cls: sw.pct >= 100 ? 'ok' : 'bad' };
      return { text: `${label(sel)} · ${sizeText(sel)}`, cls: '' };
    }
    return { text: 'Tap a piece, drag to move. Dashed areas stay clear.', cls: '' };
  }
  const nameOf = id => { const o = layout.find(i => i.id === id); return o ? label(o) : String(id); };

  // ---------- derived data, recomputed only when a piece moves
  const sigNow = () => layout.map(o => o.enabled ? o.id + ',' + o.x + ',' + o.z + ',' + o.rot : '').join('|');
  function swingsNow() {
    const s = sigNow(); if (cache.sig !== s || !cache.sw) cache = { sig: s, sw: P.layoutSwings(area, layout, defs4()), val: null };
    return cache.sw;
  }
  function defs4() { layout.forEach(def); return defs; }
  function validNow() {
    swingsNow();
    if (!cache.val) cache.val = new Map(live().map(o => [o.id, P.check(area, def(o), o.x, o.z, o.rot, othersOf(o))]));
    return cache.val;
  }

  // ---------- view mapping (ortho top-down, -z is up the screen)
  function fit() {
    const h = Math.round(dock.offsetHeight);
    document.documentElement.style.setProperty('--dock-h', h + 'px');   // the 3D canvas ends where the dock starts
  }
  function layoutView() {
    fit();
    const r = hitEl.getBoundingClientRect(); W = Math.max(1, r.width); H = Math.max(1, r.height);
    const vw = VIEW.x2 - VIEW.x1, vd = VIEW.z2 - VIEW.z1;
    S = Math.min((W - 8) / vw, (H - 6) / vd);
    cx = (VIEW.x1 + VIEW.x2) / 2; cz = (VIEW.z1 + VIEW.z2) / 2;
    cam.left = -W / 2 / S; cam.right = W / 2 / S; cam.top = H / 2 / S; cam.bottom = -H / 2 / S; cam.updateProjectionMatrix();
    cam.up.set(0, 0, -1); cam.position.set(cx, (opts.ceilingHeight || 2.4) - 0.1, cz); cam.lookAt(cx, 0, cz); cam.updateMatrixWorld();
    const dpr = Math.min(devicePixelRatio || 1, 2);
    hud.width = Math.round(W * dpr); hud.height = Math.round(H * dpr); g.setTransform(dpr, 0, 0, dpr, 0, 0);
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
    roundRect(a, b, c - a, d - b, rr); if (fill) { g.fillStyle = fill; g.fill(); } if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw; g.stroke(); }
  }
  function text(str, x, y, color, size = 13, weight = 600) {
    g.font = `${weight} ${size}px Inter,system-ui,sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.shadowColor = 'rgba(0,0,0,.8)'; g.shadowBlur = 3; g.fillStyle = color; g.fillText(str, x, y); g.shadowBlur = 0;
  }
  // sliding doors: no arc, a thin green line along the front (the track), with a tick at each end and where the two leaves meet
  function drawTrack(sw, strong) {
    const [a, b] = w2s(...sw.track[0]), [c, d] = w2s(...sw.track[1]), len = Math.hypot(c - a, d - b) || 1;
    const nx = -(d - b) / len * 3.5, ny = (c - a) / len * 3.5;
    g.save(); g.strokeStyle = `rgba(143,191,138,${strong ? 0.95 : 0.7})`; g.lineWidth = strong ? 2 : 1.5; g.lineCap = 'round'; g.beginPath();
    g.moveTo(a, b); g.lineTo(c, d);
    for (const k of [0, 0.5, 1]) { const x = a + (c - a) * k, y = b + (d - b) * k; g.moveTo(x - nx, y - ny); g.lineTo(x + nx, y + ny); }
    g.stroke(); g.restore();
  }
  function drawSwing(sw, strong) {
    if (sw.slide) return;   // drawn by drawTrack, over the piece
    for (const d of sw.doors) {
      const [hx, hy] = w2s(d.hinge[0], d.hinge[1]), R = d.r * S, a1 = d.a0 + d.da, am = d.a0 + d.da * (d.free / P.USE_DEG), neg = d.da < 0;
      const wedge = (from, to, fill, line) => {
        g.beginPath(); g.moveTo(hx, hy); g.arc(hx, hy, R, from, to, neg); g.closePath();
        g.fillStyle = fill; g.fill(); g.strokeStyle = line; g.lineWidth = strong ? 1.8 : 1.2; g.stroke();
      };
      if (d.free > 0.5) wedge(d.a0, am, `rgba(143,191,138,${strong ? 0.42 : 0.26})`, 'rgba(143,191,138,.9)');
      if (d.free < P.USE_DEG) wedge(am, a1, `rgba(229,88,75,${strong ? 0.5 : 0.34})`, 'rgba(255,138,125,.95)');
    }
  }
  function drawGaps(it) {
    for (const c of P.clearances(area, def(it), it.x, it.z, it.rot, othersOf(it))) {
      if (c.gap < 0.005) continue;
      const [a, b] = w2s(c.x1, c.z1), [d, e] = w2s(c.x2, c.z2);
      const bad = c.gap < P.WALK_MIN, col = bad ? '#E8B15D' : '#EAD3B5';
      g.strokeStyle = col; g.lineWidth = 1.5; g.setLineDash([4, 3]); g.beginPath(); g.moveTo(a, b); g.lineTo(d, e); g.stroke(); g.setLineDash([]);
      const txt = Math.round(c.gap * 100) + ' cm'; g.font = '700 13px Inter,system-ui,sans-serif';
      const tw = g.measureText(txt).width + 12, tx = (a + d) / 2, tz = (b + e) / 2;
      g.fillStyle = 'rgba(18,16,14,.92)'; roundRect(tx - tw / 2, tz - 10, tw, 20, 10); g.fill();
      g.fillStyle = col; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, tx, tz + 1);
    }
  }
  let rotPaths = null;
  function drawHandle() {
    const h = handlePos(); if (!h) return;
    if (!rotPaths && typeof Path2D === 'function') rotPaths = ROT_PATHS.map(d => new Path2D(d));
    g.save();
    g.beginPath(); g.arc(h.x, h.y, HANDLE_R, 0, 2 * Math.PI);
    g.shadowColor = 'rgba(0,0,0,.6)'; g.shadowBlur = 6; g.fillStyle = hand ? 'rgba(200,146,90,.55)' : 'rgba(18,16,14,.94)'; g.fill(); g.shadowBlur = 0;
    g.strokeStyle = '#C8925A'; g.lineWidth = 2; g.stroke();
    if (rotPaths) {
      const k = 0.8; g.translate(h.x - 12 * k, h.y - 12 * k); g.scale(k, k);
      g.strokeStyle = '#EAD3B5'; g.lineWidth = 2.2; g.lineCap = 'round'; g.lineJoin = 'round'; rotPaths.forEach(q => g.stroke(q));
    }
    g.restore();
  }
  function draw() {
    if (!active) return;
    g.clearRect(0, 0, W, H); g.fillStyle = '#17140F'; g.fillRect(0, 0, W, H);
    // floor, grid every 0.5 m
    area.floors.forEach(f => rectPath(f, '#2A241E', null, 0));
    g.strokeStyle = 'rgba(246,242,234,.06)'; g.lineWidth = 1; g.beginPath();
    for (let x = Math.ceil(VIEW.x1 * 2) / 2; x < VIEW.x2; x += 0.5) { const [px] = w2s(x, 0); g.moveTo(px, 0); g.lineTo(px, H); }
    for (let z = Math.ceil(VIEW.z1 * 2) / 2; z < VIEW.z2; z += 0.5) { const [, pz] = w2s(0, z); g.moveTo(0, pz); g.lineTo(W, pz); }
    g.stroke();
    // walls, kitchen, bathroom
    area.solids.forEach(f => rectPath(f, f.id === 'wall' ? '#5B5247' : 'rgba(246,242,234,.13)', null, 0, 0));
    // one name per kind: an L kitchen is two runs but one "Kitchen" (the longer run carries it)
    const named = {}; area.solids.filter(f => f.id !== 'wall').forEach(f => { const A = (f.x2 - f.x1) * (f.z2 - f.z1), o = named[f.id]; if (!o || A > (o.x2 - o.x1) * (o.z2 - o.z1)) named[f.id] = f; });
    Object.values(named).forEach(f => {
      const x = Math.min(Math.max((f.x1 + f.x2) / 2, VIEW.x1 + 0.3), VIEW.x2 - 0.3), z = (f.z1 + f.z2) / 2; if (f.x1 > VIEW.x2 - 0.3) return;
      const [px, pz] = w2s(x, z); text(f.id === 'kitchen' ? 'Kitchen' : 'Bathroom', px, pz, 'rgba(246,242,234,.5)');
    });
    area.zones.forEach(d => { // dashed gold = keep clear
      const [a, b] = w2s(d.x1, d.z1), [c, e] = w2s(d.x2, d.z2);
      g.fillStyle = 'rgba(200,146,90,.1)'; g.setLineDash([5, 4]); g.strokeStyle = 'rgba(200,146,90,.75)'; g.lineWidth = 1.2;
      g.fillRect(a, b, c - a, e - b); g.strokeRect(a, b, c - a, e - b); g.setLineDash([]);
    });
    const sw = swingsNow(), val = validNow(), items = live();
    // flat pieces first, then door swings, then solid pieces on top
    const piece = it => {
      const isSel = it === sel, bad = !anim && val.has(it.id) && !val.get(it.id).ok && !(drag && drag.it === it);
      const stroke = bad ? '#FF5A4A' : isSel ? '#C8925A' : 'rgba(246,242,234,.6)';
      const fill = bad ? 'rgba(229,88,75,.28)' : isSel ? 'rgba(200,146,90,.30)' : def(it).flat ? 'rgba(246,242,234,.08)' : 'rgba(246,242,234,.14)';
      wrects(it).forEach(r => rectPath(r, fill, stroke, isSel || bad ? 2.6 : 1.4, 4));
      const bb = P.bbox(wrects(it)), [lx, lz] = w2s((bb.x1 + bb.x2) / 2, (bb.z1 + bb.z2) / 2);
      text(label(it), lx, lz, 'rgba(246,242,234,.95)');
      if (isSel) { // front marker: local +z rotated
        const th = rad(it.rot), fx = Math.round(Math.sin(th)), fz = Math.round(Math.cos(th));
        const ex = fx ? (fx > 0 ? bb.x2 : bb.x1) : (bb.x1 + bb.x2) / 2, ez = fz ? (fz > 0 ? bb.z2 : bb.z1) : (bb.z1 + bb.z2) / 2;
        const [px, pz] = w2s(ex, ez); g.fillStyle = stroke; g.beginPath(); g.arc(px, pz, 4, 0, 7); g.fill();
      }
    };
    items.filter(it => def(it).flat).forEach(piece);
    Object.entries(sw.by).forEach(([id, s]) => drawSwing(s, !sel || sel.id === id));
    items.filter(it => !def(it).flat).forEach(piece);
    Object.entries(sw.by).forEach(([id, s]) => { if (s.slide) drawTrack(s, !sel || sel.id === id); });
    if (sel && sel.enabled && !anim) drawGaps(sel);
    if (drag && drag.res && !drag.res.ok) { // red ghost under the finger: it cannot go there
      wrects(drag.it, drag.cur.x, drag.cur.z, drag.cur.rot).forEach(r => rectPath(r, 'rgba(229,88,75,.35)', '#FF5A4A', 2.4, 4));
    }
    drawHandle();
    // dock text (only when it changes)
    const s = statusLine(), k = s.cls + '|' + s.text;
    if (k !== lastMsg) { lastMsg = k; msgEl.className = 'fz-msg ' + s.cls; msgEl.textContent = s.text; }
  }
  function loop(now) {
    if (!active) return;
    if (anim) stepAnim(now || performance.now());
    draw(); raf = requestAnimationFrame(loop);
  }

  // ---------- library and layouts (dock)
  function buildRail() {
    // known pieces in ORDER first, then any piece only this apartment has
    const rows = [...ORDER.map(id => layout.find(o => o.id === id)).filter(Boolean), ...layout.filter(o => !ORDER.includes(o.id))], keep = rail.scrollLeft;   // keep the scroll spot when a tap rebuilds the rail
    rail.innerHTML = rows.map(it => `<button class="fz-card${it.enabled ? ' on' : ''}${it === sel ? ' sel' : ''}" data-id="${it.id}" aria-label="${label(it)}, ${it.enabled ? 'placed, tap to remove' : 'not placed, tap to add'}">
      ${ICON[GLYPH[it.asset]] || ''}<b><span>${label(it)}</span></b><small>${sizeText(it).replace(/ table$/, '')}</small><em>${it.enabled ? 'Remove' : '+ Add'}</em></button>`).join('');
    rail.scrollLeft = keep;
    $('[data-tab=pieces]').textContent = `Pieces · ${live().length} of ${rows.length}`;
  }
  const sigRows = rows => rows.map(o => o.enabled ? [o.id, Math.round(o.x * 100), Math.round(o.z * 100), P.clean(o.rot)].join(',') : o.id + '-').join('|');
  function presetStats() {
    if (presets) return presets;
    layout.forEach(def);
    return (presets = PRESETS.map(p => {
      const rows = P.presetRows(p, layout), sw = P.layoutSwings(area, rows, defs), couch = rows.find(r => r.id === 'couch');
      return { p, sig: sigRows(rows), doors: sw.pct, couch: !!(couch && couch.enabled) };
    }));
  }
  function buildCards() {
    const now = sigRows(layout), keep = cards.scrollLeft;   // keep the scroll spot when a tap rebuilds the row
    cards.innerHTML = presetStats().map(s => `<button class="fz-pre${s.sig === now ? ' on' : ''}" data-p="${s.p.id}"><b>${s.p.name}</b><span>${s.doors == null ? 'No wardrobe doors' : `Doors ${s.doors}% free`}</span><span>${s.couch ? 'couch on' : 'couch off'}</span></button>`).join('');
    cards.scrollLeft = keep;
  }
  function refreshUI() {
    buildRail(); buildCards();
    $('[data-a=undo]').disabled = hi <= 0; $('[data-a=redo]').disabled = hi >= hist.length - 1;
    $('[data-a=rot]').disabled = !sel;
  }
  function setTab(t) { tab = t; el.dataset.tab = t; el.querySelectorAll('.fz-tab').forEach(b => b.classList.toggle('on', b.dataset.tab === t)); }

  // ---------- edits
  function commit(rec = true) {
    applyAll();
    try { onChange && onChange(layout); } catch (e) { console.error(e); }
    if (rec) record();
    persist(); refreshUI();
  }
  function persist() {
    try { localStorage.setItem(STORE, encodeLayout(layout, apt)); } catch (e) {}
    try { history.replaceState(null, '', location.pathname + location.search + layoutHash(layout, apt)); } catch (e) { try { location.hash = layoutHash(layout, apt).slice(1); } catch (e2) {} }
  }
  function addPiece(it) {
    const others = othersOf(it), nv = P.nearestValid(area, def(it), it.x, it.z, rotsFor(it), others, 5);
    if (!nv) { say(`No space for the ${label(it).toLowerCase()}: remove something first`, 'bad', 3600); return; }
    const f = P.faceIfFits(area, def(it), nv.x, nv.z, nv.rot, others);   // a wardrobe that lands at a wall turns its doors to the room
    Object.assign(it, { x: f.x, z: f.z, rot: f.rot, enabled: true }); sel = it;
    commit(); say(`${label(it)} added`, 'ok');
  }
  function removePiece(it) {
    it.enabled = false; if (sel === it) sel = null;
    commit(); say(`${label(it)} removed. Undo brings it back.`);
  }
  /** dir +1 adds 90 degrees to rot (counter-clockwise on the plan), -1 (CW) takes 90 off. Skips orientations with no room. */
  function rotateSelected(dir = CW) {
    if (!sel || anim) return;
    const t = P.turn(area, def(sel), sel.x, sel.z, sel.rot, dir, othersOf(sel), 0.8);
    if (!t) { say('No room to turn it here', 'bad'); return; }
    Object.assign(sel, { x: t.x, z: t.z, rot: t.rot }); commit();
    if (t.k === 2) say(t.moved ? 'Turned 180° and moved to fit' : 'Turned 180° (no room for 90°)', 'warn');
    else if (t.k === 3) say('Turned the other way (no room for 90°)', 'warn');
    else if (t.moved) say('Turned and moved to fit', 'warn');
    else msg = null;   // a plain quarter turn: the dock shows the live doors line again
  }
  /** pieces from a link or an old save that sit somewhere impossible: move them to the nearest valid spot, or switch them off */
  function normalize() {
    let changed = false;
    for (const it of layout) {
      it.rot = P.clean(it.rot);
      if (!it.enabled) continue;
      const others = othersOf(it);
      if (P.check(area, def(it), it.x, it.z, it.rot, others).ok) continue;
      const nv = P.nearestValid(area, def(it), it.x, it.z, [it.rot], others, 1.5);
      if (nv) Object.assign(it, { x: nv.x, z: nv.z }); else it.enabled = false;
      changed = true;
    }
    if (changed) { hist = [snapStr()]; hi = 0; applyAll(); try { onChange && onChange(layout); } catch (e) { console.error(e); } }
    return changed;
  }
  // presets slide into place over 300 ms
  function applyPreset(p) {
    if (anim) return;
    const rows = P.presetRows(p, layout), moves = [];
    layout.forEach((it, i) => {
      const r = rows[i];
      if (!r.enabled) { it.enabled = false; return; }
      moves.push({ it, x0: it.enabled ? it.x : r.x, z0: it.enabled ? it.z : r.z, x1: r.x, z1: r.z });
      it.enabled = true; it.rot = r.rot;
    });
    sel = null; anim = { t0: performance.now(), moves, name: p.name };
    if (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches) anim.t0 -= 1000;
  }
  function stepAnim(now) {
    const u = Math.min(1, (now - anim.t0) / 300), e = 1 - Math.pow(1 - u, 3);
    for (const m of anim.moves) { m.it.x = m.x0 + (m.x1 - m.x0) * e; m.it.z = m.z0 + (m.z1 - m.z0) * e; applyObj(m.it); }
    if (u >= 1) { const n = anim.name; anim = null; commit(); say(`Layout: ${n}`, 'ok'); }
  }

  // ---------- interaction
  const pos = e => { const r = hitEl.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  function pickAt(px, py) {
    const [x, z] = s2w(px, py);
    const c = live().filter(it => wrects(it).some(r => x >= r.x1 - 0.03 && x <= r.x2 + 0.03 && z >= r.z1 - 0.03 && z <= r.z2 + 0.03));
    c.sort((a, b) => (def(a).flat ? 1 : 0) - (def(b).flat ? 1 : 0)); // solid pieces win over rugs
    return c[0] || null;
  }
  // rotate handle: a round arrow just outside a free corner of the selected piece (inside the plan, off other pieces if it can)
  function handlePos() {
    if (!sel || !sel.enabled || anim || twist || (drag && drag.live)) return null;
    const bb = P.bbox(wrects(sel)), [ax, ay] = w2s(bb.x1, bb.z1), [bx, by] = w2s(bb.x2, bb.z2), o = 6, m = HANDLE_R + 2;
    const solid = live().filter(q => q !== sel && !def(q).flat).flatMap(q => wrects(q));
    let best = null;
    [[bx + o, ay - o], [bx + o, by + o], [ax - o, ay - o], [ax - o, by + o]].forEach(([x, y], i) => {
      const hx = Math.min(Math.max(x, m), W - m), hy = Math.min(Math.max(y, m), H - m), [wx, wz] = s2w(hx, hy);
      const score = i + (Math.hypot(hx - x, hy - y) > 2 ? 4 : 0) + (solid.some(r => wx > r.x1 && wx < r.x2 && wz > r.z1 && wz < r.z2) ? 5 : 0);
      if (!best || score < best.s) best = { x: hx, y: hy, s: score };
    });
    return best;
  }
  const handleAt = (px, py) => { const h = handlePos(); return h && Math.hypot(px - h.x, py - h.y) <= HANDLE_HIT ? h : null; };
  hitEl.addEventListener('pointerdown', e => {
    if (anim) return;
    try { hitEl.setPointerCapture(e.pointerId); } catch (x) {}
    const [px, py] = pos(e);
    if (hand) return;   // one finger is on the rotate handle: nothing else until it lifts
    // the round arrow at a corner of the selected piece turns it, on release (a slip off the handle does nothing)
    if (!ptrs.size && handleAt(px, py)) { hand = { id: e.pointerId, x: px, y: py }; return; }
    ptrs.set(e.pointerId, [px, py]);
    if (ptrs.size === 2) {
      if (drag && drag.moved) commit();   // keep what the first finger already moved
      const [a, b] = [...ptrs.values()]; twist = { ang: Math.atan2(b[1] - a[1], b[0] - a[0]), acc: 0 }; drag = null; blank = false; return;
    }
    const it = pickAt(px, py); msg = null;
    if (!it && sel) blank = true;   // empty floor: deselect on release, so two fingers around a piece still twist it
    else sel = it;
    if (it) {
      const [wx, wz] = s2w(px, py), rot = P.clean(it.rot);
      drag = { it, px, py, live: false, ox: it.x - wx, oz: it.z - wz, rot, start: { x: it.x, z: it.z, rot: it.rot }, cur: { x: it.x, z: it.z, rot }, res: { ok: true }, others: othersOf(it), moved: false };
    }
    refreshUI();
  });
  hitEl.addEventListener('pointermove', e => {
    if (hand && e.pointerId === hand.id) return;
    if (!ptrs.has(e.pointerId)) return; ptrs.set(e.pointerId, pos(e));
    if (twist && ptrs.size === 2 && sel) {
      const [a, b] = [...ptrs.values()]; const ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
      let d = ang - twist.ang; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
      twist.ang = ang; twist.acc += d;
      // screen angles grow clockwise (y points down): the piece turns the way the fingers do
      if (Math.abs(twist.acc) > rad(40)) { rotateSelected(twist.acc > 0 ? CW : -CW); twist.acc = 0; }
      return;
    }
    if (!drag) return; const [px, py] = pos(e);
    if (!drag.live) { if (Math.hypot(px - drag.px, py - drag.py) < 6) return; drag.live = true; msg = null; }   // a tap that wobbles is still a tap
    const [wx, wz] = s2w(px, py), it = drag.it, fx = wx + drag.ox, fz = wz + drag.oz;
    // a wardrobe or the TV that comes near a wall turns its back to it, live (place.js faceRoom)
    const n = P.dragPose(area, def(it), fx, fz, drag.rot, drag.others);
    if (n.turned) { drag.ox += n.fx - fx; drag.oz += n.fz - fz; }   // re-grab it there, so the finger keeps it against that wall
    drag.rot = n.rot; drag.cur = { x: n.x, z: n.z, rot: n.rot }; drag.res = n.res;
    // the piece follows only while the spot is valid; a red ghost shows where the finger is
    if (n.res.ok && (n.x !== it.x || n.z !== it.z || n.rot !== P.clean(it.rot))) { it.x = n.x; it.z = n.z; it.rot = n.rot; applyObj(it); drag.moved = true; }
  });
  const up = e => {
    if (hand && e.pointerId === hand.id) {
      const h = hand; hand = null; const [px, py] = pos(e);
      if (e.type === 'pointerup' && sel && Math.hypot(px - h.x, py - h.y) < HANDLE_HIT) rotateSelected(CW);
      return;
    }
    ptrs.delete(e.pointerId); if (ptrs.size < 2) twist = null;
    if (ptrs.size > 0) return;
    if (blank) { blank = false; sel = null; refreshUI(); return; }
    if (!drag) return;
    const d = drag; drag = null; const it = d.it;
    if (!d.live) { // a tap: it only selects. The first time, say how to turn it.
      if (!hinted) { hinted = true; say('Tip: tap the round arrow or Rotate to turn it', '', 3600); }
      refreshUI(); return;
    }
    if (!d.res.ok) { // released on a spot that cannot hold it: nearest valid spot (a wall piece faces the room), or back where it was
      const nv = P.settle(area, def(it), d.cur.x, d.cur.z, d.rot, d.others, 0.6);
      if (nv) { Object.assign(it, nv); say('Moved to the nearest spot that fits', 'warn'); }
      else { Object.assign(it, d.start); say('Cannot go here: ' + (d.res.reason === 'overlap' ? 'it overlaps the ' + nameOf(d.res.by) : WHY[d.res.reason] || 'blocked') + '. Put back.', 'bad', 3600); }
      applyObj(it); d.moved = it.x !== d.start.x || it.z !== d.start.z || P.clean(it.rot) !== P.clean(d.start.rot);
    }
    if (!d.moved) { refreshUI(); return; }
    commit();
    if (!msg && def(it).back && P.clean(it.rot) !== P.clean(d.start.rot)) say(`${label(it)} turned to face the room`, 'ok');
  };
  hitEl.addEventListener('pointerup', up); hitEl.addEventListener('pointercancel', up);
  hitEl.addEventListener('wheel', e => {
    if (!sel) return; e.preventDefault();
    const now = performance.now(); if (now - wheelT < 350) return; wheelT = now;   // a trackpad swipe sends dozens of wheel events
    rotateSelected(e.deltaY > 0 ? CW : -CW);
  }, { passive: false });

  el.addEventListener('click', async e => {
    const card = e.target.closest('.fz-card'), pre = e.target.closest('.fz-pre'), tb = e.target.closest('.fz-tab[data-tab]'), b = e.target.closest('[data-a]');
    if (card) { const it = layout.find(o => o.id === card.dataset.id); if (it && !anim) (it.enabled ? removePiece : addPiece)(it); return; }
    if (pre) { const p = PRESETS.find(q => q.id === pre.dataset.p); if (p) applyPreset(p); return; }
    if (tb) { setTab(tb.dataset.tab); return; }
    if (!b) return; const a = b.dataset.a;
    if (a === 'rot') rotateSelected(CW);
    else if (a === 'undo') undo();
    else if (a === 'redo') redo();
    else if (a === 'done') { persist(); api.exit(); }
    else if (a === 'walk') { persist(); api.exit(); opts.onWalk && opts.onWalk(); }
    else if (a === 'share') {
      persist(); const url = location.href;
      try { if (navigator.share) await navigator.share({ title: opts.title || 'Studio visit', url }); else { await navigator.clipboard.writeText(url); say('Link copied', 'ok'); } }
      catch (err) { if (!err || err.name !== 'AbortError') { try { await navigator.clipboard.writeText(url); say('Link copied', 'ok'); } catch (e2) { say('Could not share. Copy the address bar link.', 'bad'); } } }
    }
  });
  const onResize = () => { if (active) layoutView(); };
  addEventListener('resize', onResize); addEventListener('orientationchange', onResize);

  // ---------- public
  const api = {
    get active() { return active; },
    camera: cam,
    enter() {
      if (active) return; active = true; sel = null; drag = null; anim = null; msg = null; lastMsg = ''; hand = null; twist = null; blank = false; ptrs.clear();
      normalize(); applyAll(); setTab('pieces'); refreshUI(); el.classList.remove('hid');
      if (ui) { ui.dataset.prevMode = ui.dataset.mode; ui.dataset.mode = 'furnish'; }
      layoutView(); opts.onCamera && opts.onCamera(cam); opts.onEnter && opts.onEnter(); layoutView(); raf = requestAnimationFrame(loop);
    },
    exit() {
      if (!active) return;
      if (anim) stepAnim(anim.t0 + 1e6);    // a preset still sliding: land it and commit, or the 3D visit keeps the old layout
      if (drag && drag.moved) commit();     // same for a drag cut short
      active = false; cancelAnimationFrame(raf); el.classList.add('hid'); anim = null; drag = null; hand = null; twist = null; ptrs.clear();
      document.documentElement.style.removeProperty('--dock-h');
      if (ui) ui.dataset.mode = ui.dataset.prevMode && ui.dataset.prevMode !== 'furnish' && ui.dataset.prevMode !== 'intro' ? ui.dataset.prevMode : 'visit';
      opts.onCamera && opts.onCamera(null); opts.onExit && opts.onExit();
    },
    select(id) { sel = layout.find(o => o.id === id) || null; refreshUI(); },
    rotateSelected, getLayout: () => layout, normalize, undo, redo,
    reset() { initial.forEach((o, i) => Object.assign(layout[i], o)); sel = null; commit(); },
    refresh: applyAll, encodeLayout: () => encodeLayout(layout, apt),
    check: it => P.check(area, def(it), it.x, it.z, it.rot, othersOf(it)),
  };
  hist = [snapStr()];
  return api;
}
