// UI v3: one solid dock under the 3D view (steps bar + info line + mini-map + buttons). Nothing is drawn over the room.
// One mode after the intro: "visit". The guide (ui/tour.js) feeds the steps bar and the info line through setGuide().
import { t } from './i18n.js';

export const CSS = `
:root{--glass:rgba(18,16,14,.55);--glass-line:rgba(246,242,234,.14);--tx:#F6F2EA;--tx2:#BDB5A8;--gold:#C8925A;--red:#E5584B;--ok:#8FBF8A;
--line:rgba(246,242,234,.16);--sat:env(safe-area-inset-top,0px);--sab:env(safe-area-inset-bottom,0px);--sal:env(safe-area-inset-left,0px);--sar:env(safe-area-inset-right,0px)}
#ui,#ui *{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
#ui{position:fixed;inset:0;z-index:10;pointer-events:none;color:var(--tx);font:500 16px/1.45 "Inter",system-ui,sans-serif;
 -webkit-user-select:none;user-select:none;overflow:hidden}
:where(#ui) button{font:inherit;color:inherit;background:none;border:0;padding:0;cursor:pointer;pointer-events:auto;touch-action:manipulation}
.glass{background:var(--glass);-webkit-backdrop-filter:blur(14px) saturate(1.2);backdrop-filter:blur(14px) saturate(1.2);
 border:1px solid var(--glass-line);border-radius:14px;box-shadow:0 10px 30px rgba(0,0,0,.28),inset 0 1px 0 rgba(255,255,255,.06)}
.hid{opacity:0!important;pointer-events:none!important;visibility:hidden}
/* ---- dock: a solid panel UNDER the 3D view (the canvas stops above it), never over the room */
.dock{position:absolute;left:0;right:0;bottom:0;height:var(--dock-h);padding:0 calc(var(--sar) + 10px) calc(var(--sab) + 6px) calc(var(--sal) + 10px);
 background:#15120F;border-top:1px solid rgba(246,242,234,.1);pointer-events:auto;display:flex;flex-direction:column;gap:2px}
/* steps bar: one segment per stop. The visible bar is 5 px; each segment's tap target is the full 28 px row and its share of the width */
.srow{flex:none;height:28px;display:flex;align-items:center;gap:6px}
.steps{flex:1;min-width:0;height:28px;display:flex;margin:0 -3px}
.steps button{flex:1;min-width:0;height:28px;position:relative}
.steps i{position:absolute;left:3px;right:3px;top:11px;height:5px;border-radius:3px;overflow:hidden;background:var(--line);transition:background .25s,transform .25s}
.steps b{position:absolute;inset:0;background:var(--gold);transform-origin:0 50%;transform:scaleX(0);transition:transform .45s cubic-bezier(.2,.8,.2,1)}
.steps .cur i{background:rgba(246,242,234,.4);transform:scaleY(1.4)}
.steps .cur b{transition:none}
.steps button:active i{background:rgba(246,242,234,.55)}
#ui[data-mode=intro] .steps{opacity:.55}
.info{flex:none;height:56px;display:flex;align-items:center;gap:8px;min-width:0}
.map{flex:none;width:52px;height:52px;border-radius:7px;overflow:hidden;background:rgba(246,242,234,.05)}
.map canvas{display:block;width:100%;height:100%}
.txt{flex:1;min-width:0;display:flex;flex-direction:column;justify-content:center;gap:1px;transition:opacity .15s ease}
.count{font-size:13px;line-height:1.15;color:var(--gold);font-weight:600;letter-spacing:.02em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.cap{font-size:16px;line-height:1.25;color:var(--tx);display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.cap.soft{color:var(--tx2);font-size:14.5px}
.nb{flex:none;width:40px;height:44px;border-radius:50%;display:grid;place-items:center;background:rgba(246,242,234,.08);transition:opacity .2s}
.nb:active{background:rgba(246,242,234,.2)}.nb svg{width:22px;height:22px}
.nb[disabled]{opacity:.28;cursor:default}
.bar{flex:none;height:46px;display:flex;gap:6px}
.bar button{flex:1;min-width:0;padding:0 8px;border-radius:14px;display:flex;align-items:center;justify-content:center;gap:7px;font-size:15px;font-weight:600;color:var(--tx2);
 background:rgba(246,242,234,.06);transition:background .2s,color .2s;white-space:nowrap}
.bar button span{min-width:0;overflow:hidden;text-overflow:ellipsis}
.bar button i{display:grid;place-items:center}.bar button svg{width:21px;height:21px}
.bar button.on{background:rgba(200,146,90,.2);color:var(--gold)}
.bar button:active{background:rgba(246,242,234,.16)}
/* gold = the one thing to press next: start in the intro, play when the guide is not running */
.bar .b-start{flex:1.15}
.bar .b-play{flex:1.3}
.bar .b-start,.bar .b-play.go{color:#1b130b;background:linear-gradient(145deg,#D9A56C,#B67A42)}
.bar .b-start:active,.bar .b-play.go:active{background:linear-gradient(145deg,#C99862,#A66E3A)}
.bar .b-start svg,.bar .b-play svg{width:18px;height:18px}
/* secondary accent: gold outline + tint (Furnish, Rearrange). Becomes the gold primary once the tour is done */
.bar .b-furnish,.bar .b-rearr{position:relative;color:var(--gold);background:rgba(200,146,90,.14);box-shadow:inset 0 0 0 1.5px rgba(200,146,90,.7)}
.bar .b-furnish:active,.bar .b-rearr:active{background:rgba(200,146,90,.28)}
#ui[data-done] .b-furnish{color:#1b130b;background:linear-gradient(145deg,#D9A56C,#B67A42);box-shadow:none}
#ui[data-done] .b-furnish:active{background:linear-gradient(145deg,#C99862,#A66E3A)}
#ui[data-done] .b-play{color:var(--tx2);background:rgba(246,242,234,.06)}
.bar .b-rearr svg{width:19px;height:19px}
/* intro: three actions share the row, labels wrap to two lines instead of being cut */
#ui[data-mode=intro] .bar button{padding:0 6px;gap:5px;font-size:14px;line-height:1.1;white-space:normal;text-align:center}
#ui[data-mode=intro] .bar .b-start{flex:1 1 0}#ui[data-mode=intro] .bar .b-free{flex:.85 1 0}#ui[data-mode=intro] .bar .b-rearr{flex:1.25 1 0}
#ui[data-mode=intro] .bar button span{overflow:visible;text-overflow:clip}
#ui[data-mode=intro] .bar .b-start svg,#ui[data-mode=intro] .bar .b-rearr svg{width:17px;height:17px;flex:none}
.fdot{position:absolute;top:5px;right:5px;width:10px;height:10px;border-radius:50%;background:var(--gold);box-shadow:0 0 0 0 rgba(200,146,90,.7);animation:fpulse 1.8s ease-out infinite;pointer-events:none}
#ui[data-done] .fdot{background:#fff}
#ui[data-seen] .fdot,#ui[data-mode=intro] .fdot{display:none}
@keyframes fpulse{0%{box-shadow:0 0 0 0 rgba(200,146,90,.75)}80%,100%{box-shadow:0 0 0 9px rgba(200,146,90,0)}}
@media (prefers-reduced-motion:reduce){.fdot{animation:none}}
@media (max-width:360px){.bar button{font-size:14px;gap:5px;padding:0 6px}.bar button svg{width:19px;height:19px}}
/* name tag of what you look at + a small aim dot at the centre of the 3D view */
.tip{position:absolute;left:0;top:0;transform:translate(-50%,-100%);display:flex;flex-wrap:wrap;justify-content:center;align-items:baseline;column-gap:7px;row-gap:1px;max-width:min(360px,92vw);padding:6px 12px;border-radius:999px;
 background:rgba(18,16,14,.74);-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px);border:1px solid rgba(246,242,234,.16);
 white-space:nowrap;pointer-events:none;opacity:0;transition:opacity .25s ease;will-change:transform}
.tip.show{opacity:1}
.tip b{font-size:14.5px;font-weight:600;color:var(--tx)}
.tip span{font-size:13px;color:var(--tx2);overflow:hidden;text-overflow:ellipsis}
.aim{position:absolute;left:50%;top:calc((100% - var(--dock-h)) / 2);width:6px;height:6px;margin:-3px 0 0 -3px;border-radius:50%;
 background:rgba(255,255,255,.7);box-shadow:0 0 0 1.5px rgba(0,0,0,.25);pointer-events:none;transition:opacity .3s}
#ui:not([data-mode=visit]) .aim,#ui:not([data-mode=visit]) .tip{opacity:0}
/* modes: intro | visit | furnish. Arrows only once the guide has a stop */
#ui:not([data-mode=visit]) .nb,#ui[data-guide=off] .nb{display:none}
#ui[data-mode=intro] .b-play,#ui[data-mode=intro] .b-styled,#ui[data-mode=intro] .b-furnish,#ui[data-mode=intro] .b-top{display:none}
#ui:not([data-mode=intro]) .b-rearr{display:none}
/* visit has 4 buttons: size them to their content so labels are never cut at 393 px */
#ui[data-mode=visit] .bar button{flex:1 1 auto;padding:0 5px;gap:5px}
#ui[data-mode=visit] .bar button svg{width:19px;height:19px}
@media (max-width:420px){#ui[data-mode=visit] .bar button{font-size:14px}}
/* top view: the aim dot and name tag belong to first person */
#ui[data-top] .aim,#ui[data-top] .tip{opacity:0}
#ui:not([data-mode=intro]) .b-start,#ui:not([data-mode=intro]) .b-free{display:none}
#ui[data-mode=furnish] .dock{display:none}
/* apartment: a small switch chip at the end of the steps row; on the first screen two cards to choose from */
.sw{flex:none;height:24px;padding:0 9px 0 7px;border-radius:999px;display:flex;align-items:center;gap:5px;font-size:12.5px;font-weight:600;color:var(--tx2);
 background:rgba(246,242,234,.07);box-shadow:inset 0 0 0 1px rgba(246,242,234,.14);white-space:nowrap}
.sw svg{width:14px;height:14px;flex:none}.sw:active{background:rgba(246,242,234,.18)}
.sw::before{content:"";position:absolute;inset:-10px -4px}
.sw{position:relative}
.bar .b-apt{display:none}
#ui[data-pick] .bar .b-apt{display:flex;flex:1 1 0;flex-direction:column;align-items:flex-start;justify-content:center;gap:1px;padding:0 12px;text-align:start;line-height:1.15;
 color:var(--tx);background:rgba(246,242,234,.07);box-shadow:inset 0 0 0 1.5px rgba(200,146,90,.55)}
#ui[data-pick] .bar .b-apt b{font-size:15px;font-weight:600;color:var(--gold)}
#ui[data-pick] .bar .b-apt small{font-size:12px;font-weight:500;color:var(--tx2);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%}
#ui[data-pick] .bar .b-apt:active{background:rgba(200,146,90,.22)}
#ui[data-pick] .bar button:not(.b-apt){display:none}
#ui[data-pick] .steps,#ui[data-pick] .sw{visibility:hidden}
@media (prefers-reduced-motion:reduce){*{transition-duration:.01s!important}}
`;

export function ensureStyles() {
  if (document.getElementById('ui-css')) return;
  const s = document.createElement('style'); s.id = 'ui-css'; s.textContent = CSS; document.head.appendChild(s);
}

const I = {
  play: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 4.6v14.8a1 1 0 0 0 1.5.86l12-7.4a1 1 0 0 0 0-1.72l-12-7.4A1 1 0 0 0 7 4.6z"/></svg>',
  pause: '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4.5" width="4.2" height="15" rx="1.4"/><rect x="13.8" y="4.5" width="4.2" height="15" rx="1.4"/></svg>',
  styled: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="8.2"/><path d="M12 3.8a8.2 8.2 0 0 1 0 16.4z" fill="currentColor"/></svg>',
  furnish: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><rect x="3.5" y="3.5" width="17" height="17" rx="2.5"/><path d="M3.5 11h7v9.5M14 3.5v4.5h6.5"/></svg>',
  prev: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>',
  next: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5l7 7-7 7"/></svg>',
  top: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><rect x="3.5" y="3.5" width="17" height="17" rx="2.5"/><circle cx="12" cy="12" r="2.6" fill="currentColor"/><path d="M12 7.5V5.8M12 18.2v-1.7M7.5 12H5.8M18.2 12h-1.7" stroke-linecap="round"/></svg>',
  swap: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8h14l-3.5-3.5M20 16H6l3.5 3.5"/></svg>',
  close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>'
};
export const ICONS = I;

const reducedMotion = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } };

/**
 * handlers: {onStart(i), onExplore, onPlay, onPrev, onNext, onStep(i), onStyled(bool), onFurnish, onTop, onPickApt(id, reload), onSwitchApt}
 *   options: apartments [{id,name,detail}], apt (shown one), pick (show the apartment cards first), map {w,d}
 *   onStart(i): the intro's start button (i = 0) or a step tapped in the intro (i = that stop).
 * Returns {setGuide, setMode, toast, setStyled, setPlan, setPose, setTip, showFallback, mode, root}
 */
export function createOverlay(h = {}) {
  ensureStyles();
  // apartments: [{id, name, detail}], h.apt = the one shown, h.pick = show the two cards first (no ?apt= in the link)
  const apts = h.apartments || [], cur = apts.find(a => a.id === h.apt) || { name: '' };
  let pick = !!h.pick && apts.length > 1;
  let root = document.getElementById('ui');
  if (!root) { root = document.createElement('div'); root.id = 'ui'; document.body.appendChild(root); }
  root.innerHTML = `
  <div class="aim" aria-hidden="true"></div>
  <div class="tip" aria-live="polite"><b></b><span></span></div>
  <div class="dock" data-tour-ui>
    <div class="srow"><div class="steps" role="group"></div>${apts.length > 1 ? `<button class="sw" data-act="switch" aria-label="Switch apartment (now: ${cur.name})">${I.swap}<span>${cur.name}</span></button>` : ''}</div>
    <div class="info">
      <div class="map" aria-label="Plan"><canvas></canvas></div>
      <button class="nb" data-act="prev">${I.prev}</button>
      <div class="txt" aria-live="polite"><div class="count"></div><div class="cap"></div></div>
      <button class="nb" data-act="next">${I.next}</button>
    </div>
    <nav class="bar">
      ${apts.map(a => `<button data-act="apt" data-id="${a.id}" class="b-apt"><b>${a.name}</b><small>${a.detail || ''}</small></button>`).join('')}
      <button data-act="start" class="b-start"><i>${I.play}</i><span data-k="intro.play"></span></button>
      <button data-act="explore" class="b-free"><span data-k="intro.free"></span></button>
      <button data-act="rearrange" class="b-rearr"><i>${I.furnish}</i><span data-k="intro.rearrange"></span></button>
      <button data-act="play" class="b-play"><i></i><span></span></button>
      <button data-act="styled" class="b-styled"><i>${I.styled}</i><span></span></button>
      <button data-act="furnish" class="b-furnish"><i>${I.furnish}</i><span></span><em class="fdot" aria-hidden="true"></em></button>
      <button data-act="top" class="b-top" aria-pressed="false"><i>${I.top}</i><span data-k="bar.top"></span></button>
    </nav>
  </div>`;
  const $ = s => root.querySelector(s);
  const q = {
    steps: $('.steps'), txt: $('.txt'), count: $('.count'), cap: $('.cap'), prev: $('.nb[data-act=prev]'), next: $('.nb[data-act=next]'),
    play: $('.b-play'), playIcon: $('.b-play i'), playLbl: $('.b-play span'), styledLbl: $('.b-styled span'), furnishLbl: $('.b-furnish span'),
    map: $('.map'), canvas: $('.map canvas'), tip: $('.tip'), tipName: $('.tip b'), tipDetail: $('.tip span')
  };
  const SEEN_KEY = 'studio.furnishSeen';
  let seen = false, tipShown = false;
  try { seen = localStorage.getItem(SEEN_KEY) === '1'; } catch (e) {}
  let mode = 'intro', styled = false, toastRaw = null, toastTimer = null;
  // guide state, pushed by ui/tour.js every frame (only changes touch the DOM)
  let gs = { index: -1, n: 0, playing: false, gliding: false, done: false, titles: [], captions: [], progress: 0, away: false };
  let gKey = '', stepEls = [], fills = [], shownProg = -1;

  const hintText = () => t(matchMedia('(pointer:coarse)').matches ? 'hint.touch' : 'hint.desktop');

  /** [eyebrow, caption, soft] for the info line: toast > done > exploring > stop caption > explore hint */
  function infoParts() {
    const i = gs.index, title = gs.titles[i] || '';
    if (mode === 'intro' && pick) return [t('pick.eyebrow'), toastRaw || t('pick.lead'), false];
    if (mode === 'intro') return [t('intro.eyebrow'), toastRaw || t('intro.lead', { n: gs.n }), false];
    const top = i < 0 ? t('guide.explore') : gs.done ? t('guide.doneTop') : t('guide.stop', { i: i + 1, n: gs.n, title });
    if (toastRaw) return [top, toastRaw, false];
    if (i < 0) return [top, hintText(), true];
    if (gs.done) return [top, t('guide.done'), false];
    if (gs.away) return [top, t('guide.away', { title }), true];
    return [top, gs.captions[i] || '', false];
  }
  // a short cross-fade whenever the text changes, so a new stop reads as a new line rather than a flicker
  let infoKey = null, fadeT = 0;
  function renderInfo() {
    const p = infoParts(), k = p.join('\u0001');
    if (k === infoKey) return;
    const first = infoKey === null;
    infoKey = k; clearTimeout(fadeT);
    const write = () => {
      q.count.textContent = p[0]; q.count.style.display = p[0] ? '' : 'none';
      q.cap.textContent = p[1]; q.cap.classList.toggle('soft', p[2]);
      q.txt.style.opacity = '1';
    };
    if (first || reducedMotion()) return write();
    q.txt.style.opacity = '0'; fadeT = setTimeout(write, 150);
  }

  function buildSteps() {
    q.steps.textContent = '';
    stepEls = gs.titles.map((title, k) => {
      const b = document.createElement('button');
      b.dataset.act = 'step'; b.dataset.i = k;
      b.setAttribute('aria-label', t('guide.stepLabel', { i: k + 1, title }));
      b.title = (k + 1) + ' · ' + title;
      b.innerHTML = '<i><b></b></i>';
      q.steps.appendChild(b); return b;
    });
    fills = stepEls.map(b => b.querySelector('b'));
    q.steps.setAttribute('aria-label', t('guide.steps'));
  }
  /** done stops full gold, the current one highlighted and filling with the dwell, the rest empty */
  function paintSteps() {
    const { index: i, done, progress } = gs;
    stepEls.forEach((el, k) => {
      const cur = !done && k === i;
      el.classList.toggle('cur', cur);
      if (cur) el.setAttribute('aria-current', 'step'); else el.removeAttribute('aria-current');
      fills[k].style.transform = `scaleX(${done || k < i ? 1 : cur ? progress : 0})`;
    });
    shownProg = progress;
  }
  function renderGuide() {
    root.dataset.guide = gs.index < 0 ? 'off' : 'on';
    q.prev.disabled = gs.index <= 0 && !gs.away;
    q.next.disabled = gs.done;
    q.playIcon.innerHTML = gs.playing ? I.pause : I.play;
    q.playLbl.textContent = t(gs.playing ? 'bar.pause' : gs.done ? 'bar.replay' : 'bar.play');
    if (gs.done) root.dataset.done = ''; else delete root.dataset.done;
    q.play.classList.toggle('on', gs.playing); q.play.classList.toggle('go', !gs.playing && !gs.done);
    paintSteps(); renderInfo();
  }

  function refresh() {
    root.querySelectorAll('[data-k]').forEach(el => { if (el.dataset.k) el.textContent = t(el.dataset.k); });
    q.prev.setAttribute('aria-label', t('tour.prev')); q.next.setAttribute('aria-label', t('tour.next'));
    q.styledLbl.textContent = t(styled ? 'bar.styled' : 'bar.asis');
    q.furnishLbl.textContent = t('bar.furnish');
    $('.b-styled').classList.toggle('on', styled);
    renderGuide(); drawMap();
  }

  function markSeen() {
    seen = true; root.dataset.seen = '';
    try { localStorage.setItem(SEEN_KEY, '1'); } catch (e) {}
  }
  if (seen) root.dataset.seen = '';

  root.addEventListener('click', e => {
    const b = e.target.closest('[data-act]'); if (!b || b.disabled) return;
    const a = b.dataset.act;
    if (a === 'apt') {   // first screen: the shown apartment just goes on; the other one reloads with ?apt=
      if (b.dataset.id === h.apt) { pick = false; delete root.dataset.pick; infoKey = null; renderInfo(); h.onPickApt && h.onPickApt(b.dataset.id, false); }
      else h.onPickApt && h.onPickApt(b.dataset.id, true);
      return;
    }
    if (a === 'switch') { h.onSwitchApt && h.onSwitchApt(); return; }
    if (a === 'rearrange') { markSeen(); api.setMode('visit'); h.onFurnish && h.onFurnish(); }
    else if (a === 'start') { api.setMode('visit'); h.onStart && h.onStart(0); }
    else if (a === 'explore') { api.setMode('visit'); (h.onExplore || h.onFree || (() => {}))(); }
    else if (a === 'play') h.onPlay && h.onPlay();
    else if (a === 'step') {
      const i = +b.dataset.i;
      if (mode === 'intro') { api.setMode('visit'); h.onStart && h.onStart(i); }   // a stop tapped on the first screen starts the visit there
      else h.onStep && h.onStep(i);
    }
    else if (a === 'prev') h.onPrev && h.onPrev();
    else if (a === 'next') h.onNext && h.onNext();
    else if (a === 'styled') { api.setStyled(!styled); h.onStyled && h.onStyled(styled); api.toast(t(styled ? 'toast.styledOn' : 'toast.styledOff')); }
    else if (a === 'furnish') { markSeen(); h.onFurnish && h.onFurnish(); }
    else if (a === 'top') h.onTop && h.onTop();
  });

  // ---- minimap
  const m0 = h.map || { w: 2.5, d: 4.2 };   // plan size from the apartment data (room.json meta.map)
  let plan = { w: m0.w, d: m0.d, rects: [], doors: [] }, pose = { x: m0.w / 2, z: m0.d * 0.9, yaw: 0 };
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
    get mode() { return mode; },
    /**
     * Guide state from ui/tour.js: {index (-1 = not started), n, playing, gliding, done, titles[], captions[], progress 0..1, away}.
     * Cheap to call every frame: the DOM changes only when the state does; the dwell fill updates alone.
     */
    setGuide(s) {
      gs = { ...gs, ...s };
      if (gs.titles.length !== stepEls.length) { buildSteps(); gKey = ''; }
      if (!seen && !tipShown && mode === 'visit' && gs.index >= 2) { tipShown = true; api.toast(t('toast.furnishTip'), 4000); }
      const key = [gs.index, gs.n, gs.playing, gs.gliding, gs.done, gs.away].join('|');
      if (key !== gKey) { gKey = key; renderGuide(); return; }
      const i = gs.index;
      if (!gs.done && fills[i] && Math.abs(gs.progress - shownProg) > 0.002) { fills[i].style.transform = `scaleX(${gs.progress})`; shownProg = gs.progress; }
    },
    setMode(m) {
      mode = m; root.dataset.mode = m; document.documentElement.dataset.mode = m;
      refresh();
    },
    toast(str, ms = 2600) {
      toastRaw = str; renderInfo();
      clearTimeout(toastTimer); toastTimer = setTimeout(() => { toastRaw = null; renderInfo(); }, ms);
    },
    /** top view on/off: lights the dock button and hides the aim dot and name tag */
    setTop(on) { $('.b-top').classList.toggle('on', !!on); $('.b-top').setAttribute('aria-pressed', on ? 'true' : 'false'); if (on) root.dataset.top = ''; else delete root.dataset.top; },
    setStyled(on) { styled = !!on; refresh(); },
    /** plan: {w, d, rects:[{x1,z1,x2,z2}], doors:[{x1,z1,x2,z2}]} in metres. */
    setPlan(p) { plan = { w: p.w ?? m0.w, d: p.d ?? m0.d, rects: p.rects || [], doors: p.doors || [] }; drawMap(); },
    /** pose: {x, z, yaw}; cheap, call every frame (redraws at most ~15 Hz). */
    setPose(p) {
      pose = p; const n = performance.now();
      if (n - (api._mt || 0) > 66) { api._mt = n; drawMap(); }
    },
    /** name tag: setTip({name, detail}, x, y) at canvas pixel x,y (tag sits above the point); setTip(null) hides */
    setTip(tip, x, y) {
      if (!tip) { q.tip.classList.remove('show'); api._tip = null; return; }
      if (api._tip !== tip) { api._tip = tip; q.tipName.textContent = tip.name; q.tipDetail.textContent = tip.detail || ''; q.tipDetail.hidden = !tip.detail; api._tipW = q.tip.offsetWidth; }
      // a long tag (the detail wraps to a 2nd line past the max width) stays fully on screen: clamp its centre by its real width
      const W = q.tip.parentElement ? q.tip.parentElement.clientWidth : 0, half = (api._tipW || 0) / 2 + 8;
      if (W > 2 * half) x = Math.min(Math.max(x, half), W - half);
      q.tip.style.transform = `translate(${Math.round(x)}px,${Math.round(y)}px) translate(-50%,-100%)`;
      q.tip.classList.add('show');
    },
    showFallback(on = true) { const f = document.getElementById('nogl'); if (f) f.hidden = !on; root.style.display = on ? 'none' : ''; }
  };
  root.dataset.mode = 'intro'; document.documentElement.dataset.mode = 'intro';
  if (pick) root.dataset.pick = '';
  refresh();
  requestAnimationFrame(drawMap);
  return api;
}
