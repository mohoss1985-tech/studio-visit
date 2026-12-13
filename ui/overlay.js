// UI v4: the 3D view fills the screen. One glass pill floats at the bottom (12 px from the edges, above the home bar);
// a caption card fades in above it at a stop, for tips and for short messages, then fades out.
// While you walk or look, the pill shrinks to a small capsule. Swipe the pill up (or tap the stop name) for the stops,
// Styled and the apartment switch. One mode after the intro: "visit". ui/tour.js feeds it through setGuide().
import { t } from './i18n.js';

export const CSS = `
:root{--glass:rgba(21,18,15,.82);--edge:rgba(246,242,234,.12);--tx:#F6F2EA;--tx2:#BDB5A8;--gold:#C8925A;--goldhi:#D9A56C;--red:#E5584B;--ok:#8FBF8A;
--line:rgba(246,242,234,.16);--sat:env(safe-area-inset-top,0px);--sab:env(safe-area-inset-bottom,0px);--sal:env(safe-area-inset-left,0px);--sar:env(safe-area-inset-right,0px);
--gold-grad:linear-gradient(145deg,#D9A56C,#B67A42);--gold-grad-on:linear-gradient(145deg,#C99862,#A66E3A);
--lift:0 1px 2px rgba(0,0,0,.35),0 6px 16px rgba(0,0,0,.28),0 18px 40px rgba(0,0,0,.22)}
#ui,#ui *{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
#ui{position:fixed;inset:0;z-index:10;pointer-events:none;color:var(--tx);font:500 16px/1.45 "Inter",system-ui,sans-serif;
 -webkit-user-select:none;user-select:none;overflow:hidden}
:where(#ui) button{font:inherit;color:inherit;background:none;border:0;padding:0;cursor:pointer;pointer-events:auto;touch-action:manipulation}
:where(#ui) svg{display:block}
.hid{opacity:0!important;pointer-events:none!important;visibility:hidden}
/* glass: 82 % ink + blur keeps text at 4.5:1 or better over the white floor. A transparent border keeps an edge in forced colours */
.glass{background:var(--glass);-webkit-backdrop-filter:blur(20px) saturate(1.3);backdrop-filter:blur(20px) saturate(1.3);
 border:1px solid transparent;box-shadow:var(--lift),inset 0 0 0 1px var(--edge),inset 0 1px 0 rgba(255,255,255,.07)}
/* ---- the floating controls: a column pinned above the home bar */
.hud{position:absolute;left:calc(var(--sal) + 12px);right:calc(var(--sar) + 12px);bottom:calc(var(--sab) + 12px);display:flex;justify-content:center;pointer-events:none}
.dock{position:relative;width:100%;max-width:480px;border-radius:30px;padding:7px;display:flex;flex-direction:column;gap:8px;pointer-events:auto;touch-action:pan-x;
 transition:width .32s cubic-bezier(.2,.8,.2,1)}
.bar{flex:none;height:44px;display:flex;align-items:center;gap:8px;min-width:0}
.bar button{flex:none;height:44px;min-width:44px;border-radius:22px;padding:0 14px;display:flex;align-items:center;justify-content:center;gap:7px;
 font-size:15px;font-weight:600;color:var(--tx2);background:rgba(246,242,234,.07);white-space:nowrap;transition:background .2s,color .2s}
.bar button span{min-width:0;overflow:hidden;text-overflow:ellipsis}
.bar button i{display:grid;place-items:center}.bar button svg{width:20px;height:20px}
.bar button:active{background:rgba(246,242,234,.16)}
.bar .b-start{color:#1b130b;background:var(--gold-grad);box-shadow:inset 0 1px 0 rgba(255,255,255,.25)}
.bar .b-start:active{background:var(--gold-grad-on)}
.bar .b-start svg{width:18px;height:18px}
/* ---- mode: Tour | Explore. One segmented control, always visible; the lit half is where you are.
   Tour lit = the guide drives (tap it again: the stops sheet). Explore lit = you walk freely, no autoplay, no captions */
.seg{flex:1 1 auto;min-width:0;height:44px;display:flex;border-radius:22px;background:rgba(246,242,234,.07)}
.bar .seg button{flex:1 1 auto;min-width:0;background:none;padding:0 12px;color:var(--tx2);flex-direction:column;gap:4px;line-height:1.1}
.bar .seg button:active{background:rgba(246,242,234,.12)}
.bar .seg .s-tour.on{color:#1b130b;background:var(--gold-grad);box-shadow:inset 0 1px 0 rgba(255,255,255,.25)}
.bar .seg .s-free.on{color:#1b130b;background:var(--tx)}
.steps{display:flex;gap:2px;height:3px;width:100%;max-width:64px}
.steps i{flex:1;min-width:0;position:relative;border-radius:2px;overflow:hidden;background:var(--line)}
.steps b{position:absolute;inset:0;background:var(--gold);transform-origin:0 50%;transform:scaleX(0);transition:transform .45s cubic-bezier(.2,.8,.2,1)}
.steps .cur{background:rgba(246,242,234,.4)}
.steps .cur b{transition:none}
/* 9+ stops (Top 1 has 12): a wider, finer bar so each step stays at least 5 px */
.steps[data-many]{gap:1px;max-width:72px}
.s-tour.on .steps i{background:rgba(27,19,11,.22)}.s-tour.on .steps b{background:#1b130b}
/* ---- apartment: a small segmented chip, top left, in every mode except the picker cards and Furnish */
.apt{position:absolute;top:calc(var(--sat) + 12px);left:calc(var(--sal) + 12px);height:44px;border-radius:22px;display:flex;pointer-events:auto}
.apt button{height:44px;min-width:44px;padding:0 14px;border-radius:22px;font-size:14px;font-weight:600;color:var(--tx2);white-space:nowrap}
.apt button.on{color:#1b130b;background:var(--tx);cursor:default}
.apt button:not(.on):active{background:rgba(246,242,234,.16)}
#ui[data-pick] .apt,#ui[data-mode=furnish] .apt{display:none}
/* mini plan = the Top view button */
.bar .b-top{width:44px;padding:0;overflow:hidden;background:rgba(246,242,234,.06);box-shadow:inset 0 0 0 1px var(--edge)}
.bar .b-top canvas{display:block;width:44px;height:44px}
.bar .b-top.on{box-shadow:inset 0 0 0 2px var(--gold)}
.bar .b-furnish,.bar .b-rearr{position:relative;color:var(--gold);background:rgba(200,146,90,.14);box-shadow:inset 0 0 0 1.5px rgba(200,146,90,.7)}
.bar .b-furnish:active,.bar .b-rearr:active{background:rgba(200,146,90,.28)}
#ui[data-done] .b-furnish{color:#1b130b;background:var(--gold-grad);box-shadow:inset 0 1px 0 rgba(255,255,255,.25)}
#ui[data-done] .b-furnish:active{background:var(--gold-grad-on)}
.fdot{position:absolute;top:2px;right:2px;width:10px;height:10px;border-radius:50%;background:var(--gold);box-shadow:0 0 0 0 rgba(200,146,90,.7);animation:fpulse 1.8s ease-out infinite;pointer-events:none}
#ui[data-done] .fdot{background:#fff}
#ui[data-seen] .fdot,#ui[data-mode=intro] .fdot{display:none}
@keyframes fpulse{0%{box-shadow:0 0 0 0 rgba(200,146,90,.75)}80%,100%{box-shadow:0 0 0 9px rgba(200,146,90,0)}}
/* ---- intro: three actions on one line at 16 px, same names as later (Explore, Furnish) */
#ui[data-mode=intro] .bar button{flex:1 1 auto;font-size:16px;padding:0 8px;gap:6px}
#ui[data-mode=intro] .bar .b-start{padding:0 10px 0 8px}   /* optical: 2 px less on the icon side */
#ui[data-mode=intro] .seg,#ui[data-mode=intro] .b-furnish,#ui[data-mode=intro] .b-top{display:none}
#ui:not([data-mode=intro]) .b-start,#ui:not([data-mode=intro]) .b-free,#ui:not([data-mode=intro]) .b-rearr{display:none}
#ui[data-mode=furnish] .hud{display:none}
/* ---- picker (no ?apt= in the link): two glass cards, no pill behind them */
.bar .b-apt{display:none}
#ui[data-pick] .dock{background:none;-webkit-backdrop-filter:none;backdrop-filter:none;box-shadow:none;padding:0;border-radius:0}
#ui[data-pick] .bar{height:84px}
#ui[data-pick] .bar button:not(.b-apt){display:none}
#ui[data-pick] .bar .b-apt{display:flex;flex:1 1 0;height:84px;border-radius:24px;flex-direction:column;align-items:flex-start;justify-content:center;gap:2px;padding:0 16px;text-align:start;line-height:1.2;white-space:normal;
 color:var(--tx);background:var(--glass);-webkit-backdrop-filter:blur(20px) saturate(1.3);backdrop-filter:blur(20px) saturate(1.3);
 box-shadow:var(--lift),inset 0 0 0 1.5px rgba(200,146,90,.55)}
#ui[data-pick] .bar .b-apt b{font-size:17px;font-weight:600;color:var(--goldhi)}
#ui[data-pick] .bar .b-apt small{font-size:14px;font-weight:500;color:var(--tx2)}
#ui[data-pick] .bar .b-apt:active{background:rgba(60,44,30,.9)}
/* three apartments on a 390 px phone: 117 px cards. 12 px sides and a 16 px name keep "1-Bedroom" on one line; the detail wraps to 2 lines */
#ui[data-pick][data-apts="3"] .bar .b-apt{padding:0 12px}
#ui[data-pick][data-apts="3"] .bar .b-apt b{font-size:16px}
/* ---- capsule: while you walk or look, only play + the stop line stay */
#ui[data-slim] .dock{width:164px}
#ui[data-slim] .b-top,#ui[data-slim] .b-furnish{display:none}
/* ---- sheet: stops to jump to, Styled, apartment switch. Opens above the pill row, inside the same glass */
.sheet{display:none;flex-direction:column;gap:8px}
#ui[data-sheet] .sheet{display:flex}
.handle{width:36px;height:4px;border-radius:2px;background:rgba(246,242,234,.3);margin:2px auto 0}
.strip{display:flex;gap:8px;overflow-x:auto;overscroll-behavior:contain;scrollbar-width:none;margin:0 -7px;padding:0 7px;scroll-padding:0 7px;touch-action:pan-x}
.strip::-webkit-scrollbar{display:none}
.strip button,.opts button{flex:none;height:44px;border-radius:22px;padding:0 14px;display:flex;align-items:center;justify-content:center;gap:7px;font-size:15px;font-weight:600;color:var(--tx2);background:rgba(246,242,234,.07);white-space:nowrap}
.strip button em{font-style:normal;font-size:14px}
.strip button.cur{color:#1b130b;background:var(--gold-grad)}
.strip button:active,.opts button:active{background:rgba(246,242,234,.16)}
.opts{display:flex;gap:8px}
.opts .b-styled{flex:1 1 auto}
.opts .x{width:44px;padding:0}
.opts svg{width:20px;height:20px;flex:none}
.opts .b-styled.on{color:var(--gold);background:rgba(200,146,90,.18)}
/* ---- caption card: above the pill, full width. Stop captions (with back / next), tips, short messages */
.note{position:absolute;left:50%;bottom:calc(100% + 8px);width:100%;max-width:480px;transform:translate(-50%,0);border-radius:28px;padding:6px;min-height:56px;
 display:flex;align-items:center;gap:4px;pointer-events:auto;transition:opacity .25s ease,transform .25s ease,visibility 0s}
.note.off{opacity:0;visibility:hidden;pointer-events:none;transform:translate(-50%,6px);transition:opacity .25s ease,transform .25s ease,visibility 0s .25s}
.txt{flex:1;min-width:0;display:flex;flex-direction:column;justify-content:center;gap:1px;padding:2px 10px;transition:opacity .15s ease}
.count{font-size:14px;line-height:1.2;color:var(--goldhi);font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.cap{font-size:16px;line-height:20px;color:var(--tx);display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.cap.soft{color:var(--tx2)}
.nb{flex:none;width:44px;height:44px;border-radius:22px;display:grid;place-items:center;color:var(--tx);background:rgba(246,242,234,.08);transition:opacity .2s}
.nb:active{background:rgba(246,242,234,.2)}.nb svg{width:22px;height:22px}
.nb[disabled]{opacity:.28;cursor:default}
.note:not([data-nav]) .nb{display:none}
/* ---- name tag of what you look at + a small aim dot at the centre of the visible 3D (above the controls) */
.tip{position:absolute;left:0;top:0;transform:translate(-50%,-100%);display:flex;flex-wrap:wrap;justify-content:center;align-items:baseline;column-gap:7px;row-gap:1px;max-width:min(360px,92vw);padding:6px 12px;border-radius:16px;
 background:rgba(18,16,14,.78);-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px);border:1px solid rgba(246,242,234,.16);
 white-space:nowrap;pointer-events:none;opacity:0;transition:opacity .25s ease;will-change:transform}
.tip.show{opacity:1}
.tip b{font-size:15px;font-weight:600;color:var(--tx)}
.tip span{font-size:14px;line-height:1.3;color:var(--tx2);white-space:normal;text-align:center;overflow-wrap:break-word}   /* long W x H x D wraps to a 2nd line, never cut */
.aim{position:absolute;left:50%;top:calc((100% - var(--view-inset,0px)) / 2);width:6px;height:6px;margin:-3px 0 0 -3px;border-radius:50%;
 background:rgba(255,255,255,.7);box-shadow:0 0 0 1.5px rgba(0,0,0,.25);pointer-events:none;transition:opacity .3s}
#ui:not([data-mode=visit]) .aim,#ui:not([data-mode=visit]) .tip,#ui[data-top] .aim,#ui[data-top] .tip{opacity:0}
@media (max-width:360px){.bar button{font-size:14px;padding:0 10px}#ui[data-mode=intro] .bar button{font-size:14px;padding:0 6px}#ui[data-mode=intro] .bar .b-start svg{display:none}}
@media (prefers-reduced-motion:reduce){*{transition-duration:.01s!important}.fdot{animation:none}}
`;

export function ensureStyles() {
  if (document.getElementById('ui-css')) return;
  const s = document.createElement('style'); s.id = 'ui-css'; s.textContent = CSS; document.head.appendChild(s);
}

// icons: 24 grid, currentColor; strokes ~2 px to sit with the 600-weight labels
const I = {
  play: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 4.6v14.8a1 1 0 0 0 1.5.86l12-7.4a1 1 0 0 0 0-1.72l-12-7.4A1 1 0 0 0 7 4.6z"/></svg>',
  pause: '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4.5" width="4.2" height="15" rx="1.4"/><rect x="13.8" y="4.5" width="4.2" height="15" rx="1.4"/></svg>',
  replay: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3M4.5 4.5v4.2h4.2"/></svg>',
  styled: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="8.2"/><path d="M12 3.8a8.2 8.2 0 0 1 0 16.4z" fill="currentColor"/></svg>',
  furnish: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><rect x="3.5" y="3.5" width="17" height="17" rx="2.5"/><path d="M3.5 11h7v9.5M14 3.5v4.5h6.5"/></svg>',
  prev: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>',
  next: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5l7 7-7 7"/></svg>',
  top: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><rect x="3.5" y="3.5" width="17" height="17" rx="2.5"/><circle cx="12" cy="12" r="2.6" fill="currentColor"/><path d="M12 7.5V5.8M12 18.2v-1.7M7.5 12H5.8M18.2 12h-1.7" stroke-linecap="round"/></svg>',
  swap: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8h14l-3.5-3.5M20 16H6l3.5 3.5"/></svg>',
  close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>'
};
export const ICONS = I;

const reducedMotion = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } };
const coarse = () => { try { return matchMedia('(pointer:coarse)').matches; } catch (e) { return false; } };

const CAP_MS = 7000;    // a stop caption stays this long after arrival, then the card fades
const HINT_MS = 6000;   // the how-to line when you explore without the tour
const DONE_MS = 9000;
const SLIM_MS = 3000;   // walking or looking this long (no control touched) shrinks the pill to the capsule
const PILL_H = 60, GAP = 12;   // the band the view centre is lifted above (pill + its margin; the safe area is added)

/**
 * handlers: {onStart(i), onExplore, onTour, onPrev, onNext, onStep(i), onStyled(bool), onFurnish, onTop, onPickApt(id, reload)}
 *   options: apartments [{id,name,detail}], apt (shown one), pick (show the apartment cards first), map {w,d}
 *   onStart(i): the intro's start button (i = 0) or a stop picked in the intro (i = that stop).
 * Returns {setGuide, setMode, toast, setStyled, setTop, setPlan, setPose, setTip, activity, viewInset, backSeen, showFallback, mode, root}
 */
export function createOverlay(h = {}) {
  ensureStyles();
  const apts = h.apartments || [], ci = apts.findIndex(a => a.id === h.apt), cur = apts[ci] || { name: '' };
  let pick = !!h.pick && apts.length > 1;
  let root = document.getElementById('ui');
  if (!root) { root = document.createElement('div'); root.id = 'ui'; document.body.appendChild(root); }
  root.innerHTML = `
  <div class="aim" aria-hidden="true"></div>
  <div class="tip" aria-live="polite"><b></b><span></span></div>
  ${apts.length > 1 ? `<div class="apt glass" role="group" aria-label="${t('apt.label')}">${apts.map(a => `<button data-act="goapt" data-id="${a.id}"${a.id === h.apt ? ' class="on" aria-current="true"' : ''}>${a.name}</button>`).join('')}</div>` : ''}
  <div class="hud">
    <div class="note glass off">
        <button class="nb" data-act="prev">${I.prev}</button>
        <div class="txt" aria-live="polite"><div class="count"></div><div class="cap"></div></div>
        <button class="nb" data-act="next">${I.next}</button>
    </div>
    <div class="dock glass" data-tour-ui>
      <div class="sheet" id="ui-sheet">
        <div class="handle" aria-hidden="true"></div>
        <div class="strip" role="group"></div>
        <div class="opts">
          <button data-act="styled" class="b-styled" aria-pressed="false"><i>${I.styled}</i><span></span></button>
          <button class="x" data-act="close" aria-label="${t('sheet.close')}">${I.close}</button>
        </div>
      </div>
      <nav class="bar">
        ${apts.map(a => `<button data-act="apt" data-id="${a.id}" class="b-apt"><b>${a.name}</b><small>${a.detail || ''}</small></button>`).join('')}
        <button data-act="start" class="b-start"><i>${I.play}</i><span data-k="intro.play"></span></button>
        <button data-act="explore" class="b-free"><span data-k="intro.free"></span></button>
        <button data-act="rearrange" class="b-rearr"><i>${I.furnish}</i><span data-k="bar.furnish"></span></button>
        <div class="seg" role="group">
          <button data-act="tour" class="s-tour" aria-pressed="false" aria-controls="ui-sheet"><span data-k="mode.tour"></span><span class="steps" aria-hidden="true"></span></button>
          <button data-act="free" class="s-free" aria-pressed="false"><span data-k="mode.explore"></span></button>
        </div>
        <button data-act="top" class="b-top" aria-pressed="false"><canvas></canvas></button>
        <button data-act="furnish" class="b-furnish"><i>${I.furnish}</i><span></span><em class="fdot" aria-hidden="true"></em></button>
      </nav>
    </div>
  </div>`;
  const $ = s => root.querySelector(s);
  const q = {
    dock: $('.dock'), note: $('.note'), steps: $('.steps'), strip: $('.strip'), txt: $('.txt'), count: $('.count'), cap: $('.cap'),
    prev: $('.nb[data-act=prev]'), next: $('.nb[data-act=next]'),
    tourB: $('.s-tour'), freeB: $('.s-free'), seg: $('.seg'),
    styled: $('.b-styled'), styledLbl: $('.b-styled span'), furnishLbl: $('.b-furnish span'),
    top: $('.b-top'), canvas: $('.b-top canvas'), tip: $('.tip'), tipName: $('.tip b'), tipDetail: $('.tip span')
  };
  const SEEN_KEY = 'studio.furnishSeen', BACK_KEY = 'studio.backSeen';
  let seen = false, tipShown = false, backSeen = false;
  try { seen = localStorage.getItem(SEEN_KEY) === '1'; backSeen = localStorage.getItem(BACK_KEY) === '1'; } catch (e) {}
  let mode = 'intro', styled = false, toastRaw = null, toastTimer = null;
  let free = false;   // Explore: the visitor walks on their own; the tour waits, its captions stay quiet
  // guide state, pushed by ui/tour.js every frame (only changes touch the DOM)
  let gs = { index: -1, n: 0, playing: false, gliding: false, done: false, titles: [], captions: [], progress: 0, away: false };
  let gKey = '', segs = [], fills = [], chips = [], shownProg = -1;
  let showUntil = 0, showTimer = 0, hintOn = false;   // the caption card's own clock (stop caption, explore hint, tour done)

  const hintText = () => t(coarse() ? 'hint.touch' : 'hint.desktop');
  const now = () => performance.now();
  function showFor(ms, hint = false) {
    hintOn = hint; showUntil = now() + ms; clearTimeout(showTimer);
    showTimer = setTimeout(() => { infoKey = null; renderInfo(); }, ms + 20);
  }

  /** what the caption card says: [eyebrow, text, soft, nav] or null (card hidden) */
  function infoParts() {
    const i = gs.index, live = now() < showUntil;
    if (mode === 'intro' && pick) return [t('pick.eyebrow'), toastRaw || t('pick.lead'), false, false];
    if (mode === 'intro') return ['', toastRaw || t('intro.lead', { n: gs.n }), false, false];
    if (mode !== 'visit') return null;
    if (toastRaw) return ['', toastRaw, false, false];
    if (free || i < 0) return live && hintOn ? ['', hintText(), true, false] : null;
    if (gs.done) return live ? [t('guide.doneTop'), t('guide.done'), false, false] : null;
    if (gs.gliding || gs.away || gs.sub || !live) return null;   // in-between steps have no caption
    return [t('guide.stopShort', { title: gs.titles[i] || '', i: i + 1, n: gs.n }), gs.captions[i] || '', false, true];
  }
  // a short cross-fade whenever the text changes, so a new stop reads as a new line rather than a flicker
  let infoKey = null, fadeT = 0;
  function renderInfo() {
    const p = infoParts(), k = p ? p.join('\u0001') : '';
    if (k === infoKey) return;
    const first = infoKey === null || q.note.classList.contains('off');
    infoKey = k; clearTimeout(fadeT);
    if (!p) { q.note.classList.add('off'); return; }
    const write = () => {
      q.count.textContent = p[0]; q.count.style.display = p[0] ? '' : 'none';
      q.cap.textContent = p[1]; q.cap.classList.toggle('soft', p[2]);
      if (p[3]) q.note.dataset.nav = ''; else delete q.note.dataset.nav;
      q.txt.style.opacity = '1'; q.note.classList.remove('off');
    };
    if (first || reducedMotion()) return write();
    q.txt.style.opacity = '0'; fadeT = setTimeout(write, 150);
  }

  function buildSteps() {
    q.steps.textContent = ''; q.strip.textContent = '';
    segs = gs.titles.map(() => { const s = document.createElement('i'); s.appendChild(document.createElement('b')); q.steps.appendChild(s); return s; });
    fills = segs.map(s => s.firstChild);
    if (segs.length > 8) q.steps.dataset.many = ''; else delete q.steps.dataset.many;
    chips = gs.titles.map((title, k) => {
      const b = document.createElement('button');
      b.dataset.act = 'step'; b.dataset.i = k;
      b.setAttribute('aria-label', t('guide.stepLabel', { i: k + 1, title }));
      b.innerHTML = `<em></em><span></span>`; b.firstChild.textContent = k + 1; b.lastChild.textContent = title;
      q.strip.appendChild(b); return b;
    });
    q.strip.setAttribute('aria-label', t('guide.steps'));
  }
  /** done stops full gold, the current one filling with the dwell, the rest empty */
  function paintSteps() {
    const { index: i, done, progress } = gs;
    segs.forEach((el, k) => {
      const c = !done && k === i;
      el.classList.toggle('cur', c);
      fills[k].style.transform = `scaleX(${done || k < i ? 1 : c ? progress : 0})`;
      chips[k].classList.toggle('cur', c);
      if (c) chips[k].setAttribute('aria-current', 'step'); else chips[k].removeAttribute('aria-current');
    });
    shownProg = progress;
  }
  function renderGuide() {
    const i = gs.index, title = gs.titles[i] || '';
    root.dataset.guide = i < 0 ? 'off' : 'on';
    q.prev.disabled = i <= 0;
    q.next.disabled = gs.done || (gs.atEnd ?? i >= gs.n - 1);
    if (gs.done) { root.dataset.done = ''; setSlim(false); } else delete root.dataset.done;
    paintMode();
    paintSteps(); renderInfo();
  }

  function paintMode() {
    const i = gs.index;
    q.tourB.classList.toggle('on', !free); q.freeB.classList.toggle('on', free);
    q.tourB.setAttribute('aria-pressed', free ? 'false' : 'true'); q.freeB.setAttribute('aria-pressed', free ? 'true' : 'false');
    q.tourB.setAttribute('aria-label', free ? t('mode.tourGo') : gs.done ? t('guide.doneTop') : i < 0 ? t('mode.tour') : t('mode.tourAt', { i: i + 1, n: gs.n, title: gs.titles[i] || '' }));
    q.seg.setAttribute('aria-label', t('mode.label'));
  }
  function setFree(on) {
    on = !!on; if (on === free) return;
    free = on; if (on) { setSheet(false); showFor(HINT_MS, true); } else hintOn = false;
    infoKey = null; paintMode(); renderInfo();
  }
  function refresh() {
    root.querySelectorAll('[data-k]').forEach(el => { if (el.dataset.k) el.textContent = t(el.dataset.k); });
    q.prev.setAttribute('aria-label', t('tour.prev')); q.next.setAttribute('aria-label', t('tour.next'));
    q.top.setAttribute('aria-label', t('bar.top'));
    q.styledLbl.textContent = t(styled ? 'bar.styled' : 'bar.asis');
    q.styled.classList.toggle('on', styled); q.styled.setAttribute('aria-pressed', styled ? 'true' : 'false');
    q.furnishLbl.textContent = t('bar.furnish');
    infoKey = null; renderGuide(); drawMap();
  }

  // ---- capsule and sheet
  let slim = false, slimT = 0, lastAct = 0, sheet = false;
  function setSlim(on) {
    clearTimeout(slimT); slimT = 0;
    on = !!on && mode === 'visit' && !sheet && !gs.done && !root.hasAttribute('data-top');
    if (on === slim) return;
    slim = on; if (on) root.dataset.slim = ''; else delete root.dataset.slim;
  }
  function setSheet(on) {
    sheet = !!on && mode === 'visit';
    if (sheet) { setSlim(false); root.dataset.sheet = ''; } else delete root.dataset.sheet;
    q.tourB.setAttribute('aria-expanded', sheet ? 'true' : 'false');
    if (sheet) { const c = chips[Math.max(0, gs.index)]; if (c) c.scrollIntoView({ inline: 'center', block: 'nearest' }); }
  }

  function markSeen() {
    seen = true; root.dataset.seen = '';
    try { localStorage.setItem(SEEN_KEY, '1'); } catch (e) {}
  }
  if (seen) root.dataset.seen = '';

  // swipe the pill up: the sheet; down: closed. A swipe never also counts as a tap
  let sw = null, swallow = false;
  q.dock.addEventListener('pointerdown', e => { sw = { y: e.clientY, x: e.clientX, id: e.pointerId, inStrip: !!e.target.closest('.strip') }; });
  q.dock.addEventListener('pointerup', e => {
    const s = sw; sw = null; if (!s || s.id !== e.pointerId || mode !== 'visit') return;
    const dy = e.clientY - s.y, dx = e.clientX - s.x;
    if (Math.abs(dy) < 24 || Math.abs(dy) < Math.abs(dx) || s.inStrip) return;
    swallow = true; setTimeout(() => { swallow = false; }, 350);
    setSheet(dy < 0);
  });
  q.dock.addEventListener('pointercancel', () => { sw = null; });

  root.addEventListener('click', e => {
    if (swallow) { swallow = false; return; }
    const b = e.target.closest('[data-act]'); if (!b || b.disabled) return;
    const a = b.dataset.act;
    if (slim && q.dock.contains(b) && a !== 'tour' && a !== 'free') { setSlim(false); return; }   // a tap on the capsule opens the pill
    if (a === 'apt') {   // first screen: the shown apartment just goes on; the other one reloads with ?apt=
      if (b.dataset.id === h.apt) { pick = false; delete root.dataset.pick; infoKey = null; renderInfo(); h.onPickApt && h.onPickApt(b.dataset.id, false); }
      else h.onPickApt && h.onPickApt(b.dataset.id, true);
      return;
    }
    if (a === 'goapt') { if (b.dataset.id !== h.apt) h.onPickApt && h.onPickApt(b.dataset.id, true); return; }
    if (a === 'tour') { const was = slim; setSlim(false); if (!free) { if (!was) setSheet(!sheet); return; } setFree(false); h.onTour && h.onTour(); return; }   // lit: the stops sheet; else back to the tour
    if (a === 'free') { setSlim(false); if (!free) { setFree(true); h.onExplore && h.onExplore(); } return; }
    if (a === 'close') { setSheet(false); return; }
    if (a === 'rearrange') { markSeen(); api.setMode('visit'); h.onFurnish && h.onFurnish(); }
    else if (a === 'start') { free = false; api.setMode('visit'); h.onStart && h.onStart(0); }
    else if (a === 'explore') { api.setMode('visit'); setFree(true); h.onExplore && h.onExplore(); }
    else if (a === 'step') { setSheet(false); setFree(false); h.onStep && h.onStep(+b.dataset.i); }
    else if (a === 'prev') h.onPrev && h.onPrev();
    else if (a === 'next') h.onNext && h.onNext();
    else if (a === 'styled') { api.setStyled(!styled); h.onStyled && h.onStyled(styled); api.toast(t(styled ? 'toast.styledOn' : 'toast.styledOff')); }
    else if (a === 'furnish') { setSheet(false); markSeen(); h.onFurnish && h.onFurnish(); }
    else if (a === 'top') { setSheet(false); h.onTop && h.onTop(); }
  });

  // ---- minimap (inside the round Top view button: the plan is drawn inside the circle)
  const m0 = h.map || { w: 2.5, d: 4.2 };   // plan size from the apartment data (room.json meta.map)
  let plan = { w: m0.w, d: m0.d, rects: [], doors: [] }, pose = { x: m0.w / 2, z: m0.d * 0.9, yaw: 0 };
  function drawMap() {
    const c = q.canvas, r = c.getBoundingClientRect(); if (!r.width) return;
    const dpr = Math.min(devicePixelRatio || 1, 2);
    if (c.width !== Math.round(r.width * dpr)) { c.width = Math.round(r.width * dpr); c.height = Math.round(r.height * dpr); }
    const g = c.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, r.width, r.height);
    const pad = 8, s = Math.min((r.width - pad * 2) / plan.w, (r.height - pad * 2) / plan.d);
    const ox = (r.width - plan.w * s) / 2, oy = (r.height - plan.d * s) / 2;
    const X = x => ox + x * s, Z = z => oy + z * s;
    g.fillStyle = 'rgba(246,242,234,.07)'; g.fillRect(X(0), Z(0), plan.w * s, plan.d * s);
    g.fillStyle = 'rgba(200,146,90,.38)';
    plan.rects.forEach(a => g.fillRect(X(a.x1), Z(a.z1), (a.x2 - a.x1) * s, (a.z2 - a.z1) * s));
    g.strokeStyle = 'rgba(246,242,234,.8)'; g.lineWidth = 1.2; g.strokeRect(X(0), Z(0), plan.w * s, plan.d * s);
    g.strokeStyle = 'rgba(200,146,90,.95)'; g.lineWidth = 1.8;
    plan.doors.forEach(d => { g.beginPath(); g.moveTo(X(d.x1), Z(d.z1)); g.lineTo(X(d.x2), Z(d.z2)); g.stroke(); });
    // view cone: yaw 0 looks -z (up), positive yaw turns left
    const px = X(pose.x), pz = Z(pose.z), a = -Math.PI / 2 - pose.yaw, L = Math.max(12, s * 1.1), half = 0.55;
    const gr = g.createRadialGradient(px, pz, 0, px, pz, L); gr.addColorStop(0, 'rgba(200,146,90,.75)'); gr.addColorStop(1, 'rgba(200,146,90,0)');
    g.fillStyle = gr; g.beginPath(); g.moveTo(px, pz); g.arc(px, pz, L, a - half, a + half); g.closePath(); g.fill();
    g.fillStyle = '#C8925A'; g.strokeStyle = '#fff'; g.lineWidth = 1.6; g.beginPath(); g.arc(px, pz, 3, 0, 7); g.fill(); g.stroke();
  }

  // ---- the band at the bottom the controls cover: the renderer lifts the view centre above it
  const probe = document.createElement('div');
  probe.style.cssText = 'position:fixed;left:0;bottom:0;width:0;height:env(safe-area-inset-bottom,0px);visibility:hidden;pointer-events:none';
  root.appendChild(probe);
  function viewInset() { return mode === 'furnish' ? 0 : Math.round(PILL_H + GAP + probe.offsetHeight); }
  function syncInset() { document.documentElement.style.setProperty('--view-inset', viewInset() + 'px'); }
  addEventListener('resize', () => { syncInset(); drawMap(); });

  const api = {
    root,
    get mode() { return mode; },
    /**
     * Guide state from ui/tour.js: {index (-1 = not started), n, playing, gliding, done, titles[], captions[], progress 0..1, away}.
     * Cheap to call every frame: the DOM changes only when the state does; the dwell fill updates alone.
     */
    setGuide(s) {
      const was = gs;
      gs = { ...gs, ...s };
      if (gs.titles.length !== segs.length) { buildSteps(); gKey = ''; }
      if (!seen && !tipShown && mode === 'visit' && gs.index >= 2) { tipShown = true; api.toast(t('toast.furnishTip'), 4000); }
      // the step-back gesture is invisible: say it once, on the caption card, when the first stop is reached (touch only)
      else if (!backSeen && mode === 'visit' && gs.index >= 0 && !gs.gliding && coarse()) { api.backSeen(); api.toast(t('hint.back'), 4500); }
      const key = [gs.index, gs.n, gs.playing, gs.gliding, gs.done, gs.away, gs.sub, gs.atEnd].join('|');
      if (key !== gKey) {
        gKey = key;
        if (gs.playing && free) { free = false; hintOn = false; }   // the guide took over (a stop picked, next / back)
        // a new arrival (or the end) starts the caption card's clock
        if ((gs.done && !was.done) || (!gs.gliding && gs.index >= 0 && (was.gliding || was.index !== gs.index))) showFor(gs.done ? DONE_MS : CAP_MS);
        renderGuide(); return;
      }
      const i = gs.index;
      if (!gs.done && fills[i] && Math.abs(gs.progress - shownProg) > 0.002) { fills[i].style.transform = `scaleX(${gs.progress})`; shownProg = gs.progress; }
    },
    setMode(m) {
      mode = m; root.dataset.mode = m; document.documentElement.dataset.mode = m;
      if (m !== 'visit') { setSheet(false); setSlim(false); }
      syncInset(); refresh();
    },
    toast(str, ms = 2600) {
      toastRaw = str; renderInfo();
      clearTimeout(toastTimer); toastTimer = setTimeout(() => { toastRaw = null; renderInfo(); }, ms);
    },
    /** the visitor walks or looks (controls' user-look / user-move): after SLIM_MS of it the pill becomes the capsule */
    activity(kind) {
      if (mode === 'visit' && kind === 'move') setFree(true);   // walking on your own is exploring: the switch says so
      if (mode !== 'visit' || sheet || slim) return;
      const n = now();
      if (n - lastAct > 1500) { clearTimeout(slimT); slimT = 0; }   // a new stretch of walking or looking
      lastAct = n;
      if (!slimT) slimT = setTimeout(() => { slimT = 0; if (now() - lastAct < 1500) setSlim(true); }, SLIM_MS);
    },
    /** px at the bottom of the canvas the controls cover (the renderer lifts the view centre above it) */
    viewInset,
    /** top view on/off: lights the plan button and hides the aim dot and name tag */
    setTop(on) { q.top.classList.toggle('on', !!on); q.top.setAttribute('aria-pressed', on ? 'true' : 'false'); if (on) { root.dataset.top = ''; setSlim(false); } else delete root.dataset.top; },
    setStyled(on) { styled = !!on; refresh(); },
    /** the step-back tip has been shown, or the visitor already pinched back: never show it again */
    backSeen() { backSeen = true; try { localStorage.setItem(BACK_KEY, '1'); } catch (e) {} },
    /** plan: {w, d, rects:[{x1,z1,x2,z2}], doors:[{x1,z1,x2,z2}]} in metres. */
    setPlan(p) { plan = { w: p.w ?? m0.w, d: p.d ?? m0.d, rects: p.rects || [], doors: p.doors || [] }; drawMap(); },
    /** pose: {x, z, yaw}; cheap, call every frame (redraws at most ~15 Hz). */
    setPose(p) {
      pose = p; const n = now();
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
  root.dataset.apts = String(apts.length);
  if (pick) root.dataset.pick = '';
  syncInset(); refresh();
  requestAnimationFrame(drawMap);
  return api;
}
