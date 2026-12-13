// Guide: one "visit" mode with a tour that can autoplay on top of free exploring.
// Looking around never stops it (the dwell just waits); walking pauses autoplay but keeps the stop.
import { pick } from './i18n.js';

const MAX_TURN = (50 * Math.PI) / 180; // rad/s, DESIGN_SPEC section 2
const LOOK_GRACE = 2.5;   // s: the dwell resumes this long after the last look input
const AWAY = 1.2;         // m: further than this from the stop, the dock says "Exploring"
const NEAR = 0.35;        // m: closer than this, ▶ resumes in place instead of walking back
const FACING = 0.8;       // rad (~46°): looked further away than this, ▶ turns you back to the stop
const ACT_DELAY = 0.4;    // s after arrival before a stop's action, so the door opens once you face it
const THEN_TURN = 1.2;    // s for a stop's second look ("then")
const reduced = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } };
const wrap = a => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
const now = () => performance.now() / 1000;

export async function loadStops(url = 'data/tour.json') {
  const j = await (await fetch(url)).json();
  return j.stops || j;
}

/**
 * openers: { name: {open()} } or a function name => opener.
 * The integrator calls update(dt) every frame and forwards controls' 'user-look' / 'user-move' to onUserInput().
 * Guide state goes to overlay.setGuide({index, n, playing, gliding, done, titles, captions, progress, away}).
 */
export function createTour({ controls, overlay, stops, openers = {} }) {
  const n = stops.length;
  let idx = -1, playing = false, gliding = false, done = false;
  let phase = 'idle';            // idle | glide | dwell | done
  let dw = null;                 // dwell at idx: {t (counted s), total, since (s since arrival), acted, thenDone}
  let token = 0;                 // bumped to abandon a glide in flight
  let lastLook = -1e9, looked = false;   // looked: the user took the view at this stop, so skip its scripted second look

  const getOpener = nm => (typeof openers === 'function' ? openers(nm) : openers[nm]);
  // chapters: the named stops (title + caption); captionless in-between steps (sub) lead up to each one (ui/steps.js)
  const chap = stops.map((s, i) => (s.sub ? -1 : i)).filter(i => i >= 0);   // step index of each chapter stop
  const chapOf = i => stops[i].chapter ?? chap.indexOf(i);
  const firstOf = c => (c > 0 ? chap[c - 1] + 1 : 0);                      // first step leading to chapter c
  const titles = chap.map(i => pick(stops[i].title) || stops[i].id);
  const captions = chap.map(i => pick(stops[i].caption));
  const clamp = i => Math.max(0, Math.min(n - 1, i | 0));
  const dist = s => Math.hypot(controls.pose.x - s.x, controls.pose.z - s.z);
  const isAway = () => idx >= 0 && !playing && !gliding && !done && dist(stops[idx]) > AWAY;

  function sync() {
    if (!overlay.setGuide) return;
    const c = idx < 0 ? -1 : chapOf(idx), f = c < 0 ? 0 : firstOf(c), cnt = c < 0 ? 1 : chap[c] - f + 1;
    const own = dw ? Math.min(1, dw.t / dw.total) : 0;
    overlay.setGuide({
      index: c, n: chap.length, playing, gliding, done, titles, captions,
      progress: c < 0 ? 0 : Math.min(1, (idx - f + own) / cnt),   // sub-progress inside the chapter: its steps, then the dwell
      sub: idx >= 0 && !!stops[idx].sub, atEnd: idx >= n - 1, away: isAway()
    });
  }

  function glideTo(i) {
    const my = ++token, s = stops[i];
    idx = i; done = false; phase = 'glide'; gliding = true; dw = null; looked = false;
    if (reduced()) { controls.setPose({ x: s.x, z: s.z, yaw: s.yaw, pitch: s.pitch || 0 }); return arrive(); }
    const dur = Math.max(1.0, Math.abs(wrap(s.yaw - (controls.pose.yaw || 0))) / MAX_TURN);
    const walked = controls.walkTo(s.x, s.z);                   // first: walkTo cancels any running turn
    const turned = controls.lookTo(s.yaw, s.pitch || 0, dur);   // a look drag cancels only this, the walk goes on
    // on arrival, finish the turn unless the user took the view (then the promise is already settled)
    walked.then(() => (my === token ? turned : null)).then(() => { if (my === token) arrive(); });
    sync();
  }

  function arrive() {
    const s = stops[idx];
    gliding = false; phase = 'dwell';
    const act = s.action && s.action.startsWith('open:');
    dw = { t: 0, total: (s.dwell ?? 4) + (s.then ? THEN_TURN : 0), since: 0, acted: !act, thenDone: !s.then };
    sync();
  }

  function finish() {
    token++; playing = false; gliding = false; done = true; phase = 'done'; dw = null;
    sync();
  }

  function update(dt) {
    dt = Math.min(dt || 0, 0.1);
    if (phase === 'dwell' && dw) {
      const s = stops[idx];
      dw.since += dt;
      // the stop's action is part of arriving there, so it runs even when autoplay is paused
      if (!dw.acted && dw.since >= (reduced() ? 0 : ACT_DELAY)) {
        dw.acted = true;
        const o = getOpener(s.action.slice(5));
        if (o && o.open) o.open();
      }
      if (playing) {
        const held = controls.holding || now() - lastLook < LOOK_GRACE;   // a finger is down, or just looked
        if (!held) dw.t += dt;
        if (!dw.thenDone && dw.t >= (dw.total - THEN_TURN) / 2) {
          dw.thenDone = true;
          if (!looked) controls.lookTo(s.then.yaw, s.then.pitch || 0, reduced() ? 0 : THEN_TURN);
        }
        if (dw.t >= dw.total) { if (idx + 1 < n) glideTo(idx + 1); else finish(); }
      }
    }
    sync();
  }

  function start(i = 0) {
    playing = true; lastLook = -1e9;
    const s = stops[clamp(i)];
    // a replay from the far end starts again at the first stop instead of one long walk back
    if (done && i === 0 && dist(s) > 0.8) controls.setPose({ x: s.x, z: s.z, yaw: s.yaw, pitch: s.pitch || 0 });
    glideTo(clamp(i));
  }

  function play() {
    if (idx < 0 || done) return start(0);
    playing = true; lastLook = -1e9;
    if (phase === 'glide') return sync();                 // already on the way: it dwells on arrival
    const s = stops[idx], face = dw && dw.thenDone && s.then ? s.then.yaw : s.yaw;
    if (phase === 'dwell' && dist(s) < NEAR && Math.abs(wrap(controls.pose.yaw - face)) < FACING) return sync();   // still there: resume the countdown
    glideTo(idx);                                         // wandered off: walk back, face the stop, dwell again
  }

  /** hard: also abandon a glide in flight (the user walked). A plain pause lets the glide land, then waits. */
  function pause(hard = false) {
    playing = false;
    if (hard && phase === 'glide') { token++; gliding = false; phase = 'idle'; controls.setPose({}); }   // setPose({}) only cancels the scripted walk + turn
    sync();
  }

  function toggle() { playing ? pause() : play(); }
  function goStep(i) { lastLook = -1e9; glideTo(clamp(i)); }   // keeps the playing state
  function goTo(c) { goStep(chap[Math.max(0, Math.min(chap.length - 1, c | 0))]); }   // a chapter (stops sheet): straight to its named stop
  function next() {
    if (isAway()) return play();                          // exploring: › brings you back to the current stop
    if (done) return;
    if (idx + 1 < n) goStep(idx + 1); else finish();   // one forward tap = one step (<= 80 cm)
  }
  function prev() { goStep(idx <= 0 ? 0 : idx - 1); }

  function onUserInput(kind) {
    if (kind === 'look') { lastLook = now(); looked = true; return; }
    if (kind === 'move' && (playing || phase === 'glide')) pause(true);
  }

  sync();
  return {
    start, play, pause, toggle, goTo, next, prev, update, onUserInput, stops,
    get index() { return idx; }, get chapter() { return idx < 0 ? -1 : chapOf(idx); }, get playing() { return playing; }, get gliding() { return gliding; },
    get done() { return done; }, get away() { return isAway(); }
  };
}
