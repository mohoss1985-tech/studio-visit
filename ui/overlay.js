// UI v2: one solid dock under the 3D view (info line + mini-map + buttons). Nothing is drawn over the room.
import { t, getLang, setLang, toggleLang, onLang, isRTL, STR } from './i18n.js';

export const CSS = `
:root{--glass:rgba(18,16,14,.55);--glass-line:rgba(246,242,234,.14);--tx:#F6F2EA;--tx2:#BDB5A8;--gold:#C8925A;--red:#E5584B;--ok:#8FBF8A;
--sat:env(safe-area-inset-top,0px);--sab:env(safe-area-inset-bottom,0px);--sal:env(safe-area-inset-left,0px);--sar:env(safe-area-inset-right,0px)}
#ui,#ui *{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
#ui{position:fixed;inset:0;z-index:10;pointer-events:none;color:var(--tx);font:500 16px/1.45 "IBM Plex Sans Arabic","Inter",system-ui,sans-serif;
 -webkit-user-select:none;user-select:none;overflow:hidden}
:where(#ui) button{font:inherit;color:inherit;background:none;border:0;padding:0;cursor:pointer;pointer-events:auto;touch-action:manipulation}
.glass{background:var(--glass);-webkit-backdrop-filter:blur(14px) saturate(1.2);backdrop-filter:blur(14px) saturate(1.2);
 border:1px solid var(--glass-line);border-radius:14px;box-shadow:0 10px 30px rgba(0,0,0,.28),inset 0 1px 0 rgba(255,255,255,.06)}
.hid{opacity:0!important;pointer-events:none!important;visibility:hidden}
/* ---- dock: a solid panel UNDER the 3D view (the canvas stops above it), never over the room */
.dock{position:absolute;left:0;right:0;bottom:0;height:var(--dock-h);padding:6px calc(var(--sar) + 10px) calc(var(--sab) + 6px) calc(var(--sal) + 10px);
 background:#15120F;border-top:1px solid rgba(246,242,234,.1);pointer-events:auto;display:flex;flex-direction:column;gap:4px}
.prog{position:absolute;left:0;top:-1px;height:2px;background:var(--gold);transition:width .5s cubic-bezier(.2,.8,.2,1);width:0}
.info{height:56px;display:flex;align-items:center;gap:8px;min-width:0}
.map{flex:none;width:52px;height:56px;border-radius:7px;overflow:hidden;background:rgba(246,242,234,.05)}
.map canvas{display:block;width:100%;height:100%}
.txt{flex:1;min-width:0;display:flex;flex-direction:column;justify-content:center;gap:1px}
.count{font-size:12.5px;line-height:1.2;color:var(--gold);font-weight:600;letter-spacing:.03em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#ui[dir=rtl] .count{letter-spacing:0}
.cap{font-size:16px;line-height:1.3;color:var(--tx);display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;transition:opacity .3s}
.cap.soft{color:var(--tx2);font-size:14.5px}
.nb{flex:none;width:40px;height:44px;border-radius:50%;display:grid;place-items:center;background:rgba(246,242,234,.08)}
.nb:active{background:rgba(246,242,234,.2)}.nb svg{width:22px;height:22px}
#ui[dir=rtl] .nb svg{transform:scaleX(-1)}
.bar{height:48px;display:flex;gap:6px}
.bar button{flex:1;min-width:0;border-radius:14px;display:flex;align-items:center;justify-content:center;gap:7px;font-size:15px;font-weight:600;color:var(--tx2);
 background:rgba(246,242,234,.06);transition:background .2s,color .2s;white-space:nowrap}
.bar button i{display:grid;place-items:center}.bar button svg{width:21px;height:21px}
.bar button.on{background:rgba(200,146,90,.2);color:var(--gold)}
.bar button:active{background:rgba(246,242,234,.16)}
.bar .lang{flex:.62;font-weight:700}
.bar .b-start{flex:1.7;color:#1b130b;background:linear-gradient(145deg,#D9A56C,#B67A42)}
.bar .b-start svg{width:18px;height:18px}
#ui[dir=rtl] .b-start svg{transform:scaleX(-1)}
@media (max-width:360px){.bar button{font-size:14px;gap:5px}.bar button svg{width:19px;height:19px}}
/* name tag of what you look at + a small aim dot at the centre of the 3D view */
.tip{position:absolute;left:0;top:0;transform:translate(-50%,-100%);display:flex;align-items:baseline;gap:7px;max-width:min(320px,86vw);padding:6px 12px;border-radius:999px;
 background:rgba(18,16,14,.74);-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px);border:1px solid rgba(246,242,234,.16);
 white-space:nowrap;pointer-events:none;opacity:0;transition:opacity .25s ease;will-change:transform}
.tip.show{opacity:1}
.tip b{font-size:14.5px;font-weight:600;color:var(--tx)}
.tip span{font-size:13px;color:var(--tx2);overflow:hidden;text-overflow:ellipsis}
.aim{position:absolute;left:50%;top:calc((100% - var(--dock-h)) / 2);width:6px;height:6px;margin:-3px 0 0 -3px;border-radius:50%;
 background:rgba(255,255,255,.7);box-shadow:0 0 0 1.5px rgba(0,0,0,.25);pointer-events:none;transition:opacity .3s}
#ui:not([data-mode=visit]) .aim,#ui:not([data-mode=visit]) .tip{opacity:0}
/* modes */
#ui:not([data-mode=tour]) .nb,#ui:not([data-mode=tour]) .prog{display:none}
#ui[data-mode=intro] .b-tour,#ui[data-mode=intro] .b-styled,#ui[data-mode=intro] .b-furnish{display:none}
#ui:not([data-mode=intro]) .b-start,#ui:not([data-mode=intro]) .b-free{display:none}
#ui[data-mode=furnish] .dock{display:none}
@media (prefers-reduced-motion:reduce){*{transition-duration:.01s!important}}
`;

export function ensureStyles() {
  if (document.getElementById('ui-css')) return;
  const s = document.createElement('style'); s.id = 'ui-css'; s.textContent = CSS; document.head.appendChild(s);
}

const I = {
  play: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 4.6v14.8a1 1 0 0 0 1.5.86l12-7.4a1 1 0 0 0 0-1.72l-12-7.4A1 1 0 0 0 7 4.6z"/></svg>',
  stop: '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="6" width="12" height="12" rx="2.5"/></svg>',
  styled: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="8.2"/><path d="M12 3.8a8.2 8.2 0 0 1 0 16.4z" fill="currentColor"/></svg>',
  furnish: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><rect x="3.5" y="3.5" width="17" height="17" rx="2.5"/><path d="M3.5 11h7v9.5M14 3.5v4.5h6.5"/></svg>',
  prev: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>',
  next: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5l7 7-7 7"/></svg>',
  close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>'
};
export const ICONS = I;

const lsGet = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };

/**
 * handlers: {onStart, onFree, onTour, onTourStop, onStyled(bool), onFurnish, onLang(lang), onPrev, onNext, onExit}
 * Returns {setCaption, setTour, setMode, toast, lang, setStyled, setPlan, setPose, showFallback, root, ...}
 */
export function createOverlay(h = {}) {
  ensureStyles();
  let root = document.getElementById('ui');
  if (!root) { root = document.createElement('div'); root.id = 'ui'; document.body.appendChild(root); }
  root.innerHTML = `
  <div class="aim" aria-hidden="true"></div>
  <div class="tip" aria-live="polite"><b></b><span></span></div>
  <div class="dock" data-tour-ui>
    <div class="prog"></div>
    <div class="info">
      <div class="map" aria-label="Plan"><canvas></canvas></div>
      <button class="nb" data-act="prev" aria-label="Previous">${I.prev}</button>
      <div class="txt"><div class="count"></div><div class="cap"></div></div>
      <button class="nb" data-act="next" aria-label="Next">${I.next}</button>
    </div>
    <nav class="bar">
      <button data-act="start" class="b-start"><i>${I.play}</i><span data-k="intro.play"></span></button>
      <button data-act="free" class="b-free"><span data-k="bar.free"></span></button>
      <button data-act="tour" class="b-tour"><i></i><span></span></button>
      <button data-act="styled" class="b-styled"><i>${I.styled}</i><span></span></button>
      <button data-act="furnish" class="b-furnish"><i>${I.furnish}</i><span></span></button>
    </nav>
  </div>`;
  const $ = s => root.querySelector(s);
  const q = {
    count: $('.count'), cap: $('.cap'), prog: $('.prog'),
    tourIcon: $('.b-tour i'), tourLbl: $('.b-tour span'), styledLbl: $('.b-styled span'),
    furnishLbl: $('.b-furnish span'),
    map: $('.map'), canvas: $('.map canvas'), tip: $('.tip'), tipName: $('.tip b'), tipDetail: $('.tip span')
  };
  let mode = 'intro', styled = false, tourState = null, captionRaw = null, toastRaw = null, toastTimer = null;

  const hintText = () => t(matchMedia('(pointer:coarse)').matches ? 'hint.touch' : 'hint.desktop');
  /** one text line in the dock: toast > tour caption > intro > hint */
  function renderInfo() {
    let top = '', main = '', soft = false;
    if (toastRaw) { main = toastRaw; top = mode === 'tour' && tourState ? t('tour.stop', { i: tourState.i + 1, n: tourState.n }) : ''; }
    else if (mode === 'tour' && tourState) { top = t('tour.stop', { i: tourState.i + 1, n: tourState.n }); main = captionRaw || ''; }
    else if (mode === 'intro') { top = t('intro.eyebrow'); main = t('intro.title'); }
    else { top = t('info.free'); main = hintText(); soft = true; }
    q.count.textContent = top; q.count.style.display = top ? '' : 'none';
    q.cap.textContent = main; q.cap.classList.toggle('soft', soft);
  }
  function refresh() {
    root.dir = isRTL() ? 'rtl' : 'ltr';
    root.lang = getLang();
    root.querySelectorAll('[data-k]').forEach(el => { if (el.dataset.k) el.textContent = t(el.dataset.k); });
    q.tourLbl.textContent = t(mode === 'tour' ? 'bar.tourStop' : 'bar.tour');
    q.tourIcon.innerHTML = mode === 'tour' ? I.stop : I.play;
    q.styledLbl.textContent = t(styled ? 'bar.styled' : 'bar.asis');
    q.furnishLbl.textContent = t('bar.furnish');
    $('.b-tour').classList.toggle('on', mode === 'tour');
    $('.b-styled').classList.toggle('on', styled);
    renderTour(); renderInfo(); drawMap();
  }

  function renderTour() {
    q.prog.style.width = tourState ? ((tourState.i + 1) / tourState.n * 100) + '%' : '0';
  }

  root.addEventListener('click', e => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    const a = b.dataset.act;
    if (a === 'start') { api.setMode('visit'); h.onStart && h.onStart(); }
    else if (a === 'free') { api.setMode('visit'); h.onFree && h.onFree(); }
    else if (a === 'tour') { mode === 'tour' ? (h.onExit && h.onExit()) : (h.onTour ? h.onTour() : h.onStart && h.onStart()); }
    else if (a === 'exit') h.onExit && h.onExit();
    else if (a === 'prev') h.onPrev && h.onPrev();
    else if (a === 'next') h.onNext && h.onNext();
    else if (a === 'styled') { api.setStyled(!styled); h.onStyled && h.onStyled(styled); api.toast(t(styled ? 'toast.styledOn' : 'toast.styledOff')); }
    else if (a === 'furnish') h.onFurnish && h.onFurnish();
    else if (a === 'lang') toggleLang();
  });
  onLang(l => { refresh(); h.onLang && h.onLang(l); });

  // ---- minimap
  let plan = { w: 2.5, d: 4.2, rects: [], doors: [] }, pose = { x: 1.25, z: 3.9, yaw: 0 };
  function drawMap() {
    const c = q.canvas, r = c.getBoundingClientRect(); if (!r.width) return;
    const dpr = Math.min(devicePixelRatio || 1, 2);
    if (c.width !== Math.round(r.width * dpr)) { c.width = Math.round(r.width * dpr); c.height = Math.round(r.height * dpr); }
    const g = c.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, r.width, r.height);
    const pad = 4, s = Math.min((r.width - pad * 2) / plan.w, (r.height - pad * 2) / plan.d);
    const ox = (r.width - plan.w * s) / 2, oy = (r.height - plan.d * s) / 2;
    const X = x => ox + x * s, Z = z => oy + z * s;
    g.fillStyle = 'rgba(246,242,234,.07)'; g.fillRect(X(0), Z(0), plan.w * s, plan.d * s);
    g.fillStyle = 'rgba(200,146,90,.38)';
    plan.rects.forEach(a => g.fillRect(X(a.x1), Z(a.z1), (a.x2 - a.x1) * s, (a.z2 - a.z1) * s));
    g.strokeStyle = 'rgba(246,242,234,.8)'; g.lineWidth = 1.2; g.strokeRect(X(0), Z(0), plan.w * s, plan.d * s);
    g.strokeStyle = 'rgba(200,146,90,.95)'; g.lineWidth = 1.8;
    plan.doors.forEach(d => { g.beginPath(); g.moveTo(X(d.x1), Z(d.z1)); g.lineTo(X(d.x2), Z(d.z2)); g.stroke(); });
    // view cone: yaw 0 looks -z (up), positive yaw turns left
    const px = X(pose.x), pz = Z(pose.z), a = -Math.PI / 2 - pose.yaw, L = Math.max(14, s * 1.1), half = 0.55;
    const gr = g.createRadialGradient(px, pz, 0, px, pz, L); gr.addColorStop(0, 'rgba(200,146,90,.75)'); gr.addColorStop(1, 'rgba(200,146,90,0)');
    g.fillStyle = gr; g.beginPath(); g.moveTo(px, pz); g.arc(px, pz, L, a - half, a + half); g.closePath(); g.fill();
    g.fillStyle = '#C8925A'; g.strokeStyle = '#fff'; g.lineWidth = 1.8; g.beginPath(); g.arc(px, pz, 3.2, 0, 7); g.fill(); g.stroke();
  }
  addEventListener('resize', drawMap);

  const api = {
    root,
    get lang() { return getLang(); },
    get mode() { return mode; },
    setLang,
    setCaption(c) {
      const str = c == null ? null : typeof c === 'string' ? c : (c[getLang()] ?? c.en);
      captionRaw = str;
      q.cap.style.opacity = '0';
      setTimeout(() => { renderInfo(); q.cap.style.opacity = '1'; }, str ? 160 : 0);
    },
    /** setTour(i, n) shows stop i (0-based) of n; setTour(null) clears. */
    setTour(i, n) { tourState = i == null ? null : { i, n }; renderTour(); renderInfo(); },
    setMode(m) {
      mode = m; root.dataset.mode = m; document.documentElement.dataset.mode = m;
      refresh();
    },
    toast(str, ms = 2600) {
      toastRaw = str; renderInfo();
      clearTimeout(toastTimer); toastTimer = setTimeout(() => { toastRaw = null; renderInfo(); }, ms);
    },
    setStyled(on) { styled = !!on; refresh(); },
    /** plan: {w, d, rects:[{x1,z1,x2,z2}], doors:[{x1,z1,x2,z2}]} in metres. */
    setPlan(p) { plan = { w: p.w ?? 2.5, d: p.d ?? 4.2, rects: p.rects || [], doors: p.doors || [] }; drawMap(); },
    /** pose: {x, z, yaw}; cheap, call every frame (redraws at most ~15 Hz). */
    setPose(p) {
      pose = p; const n = performance.now();
      if (n - (api._mt || 0) > 66) { api._mt = n; drawMap(); }
    },
    /** name tag: setTip({name, detail}, x, y) at canvas pixel x,y (tag sits above the point); setTip(null) hides */
    setTip(tip, x, y) {
      if (!tip) { q.tip.classList.remove('show'); api._tip = null; return; }
      if (api._tip !== tip) { api._tip = tip; q.tipName.textContent = tip.name; q.tipDetail.textContent = tip.detail || ''; q.tipDetail.hidden = !tip.detail; }
      q.tip.style.transform = `translate(${Math.round(x)}px,${Math.round(y)}px) translate(-50%,-100%)`;
      q.tip.classList.add('show');
    },
    showFallback(on = true) { const f = document.getElementById('nogl'); if (f) f.hidden = !on; root.style.display = on ? 'none' : ''; }
  };
  root.dataset.mode = 'intro'; document.documentElement.dataset.mode = 'intro';
  refresh();
  requestAnimationFrame(drawMap);
  return api;
}
