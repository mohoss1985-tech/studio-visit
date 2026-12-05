// Guided tour: walks the stops in data/tour.json, shows captions, any touch interrupts.
import { t, pick, onLang } from './i18n.js';

const MAX_TURN = (50 * Math.PI) / 180; // rad/s, DESIGN_SPEC section 2
const reduced = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } };
const wrap = a => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
const sleep = ms => new Promise(r => setTimeout(r, ms));

export async function loadStops(url = 'data/tour.json') {
  const j = await (await fetch(url)).json();
  return j.stops || j;
}

/**
 * openers: { name: {open()} }  (e.g. {C2, bathDoor}) or a function name => opener.
 * Interrupt: any pointerdown/touchstart/wheel/keydown outside [data-tour-ui] stops the tour.
 */
export function createTour({ controls, overlay, stops, openers = {} }) {
  let running = false, idx = -1, token = 0, timer = null;
  const api = { start, stop, next, prev, goTo, get running() { return running; }, get index() { return idx; }, stops };

  const getOpener = n => (typeof openers === 'function' ? openers(n) : openers[n]);
  const caption = () => { const s = stops[idx]; overlay.setCaption(s ? pick(s.caption) : null); };
  onLang(() => { if (running) caption(); });

  function interrupt(e) {
    if (!running) return;
    if (e.target && e.target.closest && e.target.closest('[data-tour-ui]')) return;
    stop(true);
  }
  const evs = ['pointerdown', 'touchstart', 'wheel', 'keydown'];
  function listen(on) { evs.forEach(n => (on ? addEventListener : removeEventListener)(n, interrupt, { capture: true, passive: true })); }

  async function runStop(i, my) {
    const s = stops[i];
    idx = i;
    overlay.setTour(i, stops.length);
    caption();
    const alive = () => running && my === token;
    if (reduced()) {
      controls.setPose({ x: s.x, z: s.z, yaw: s.yaw, pitch: s.pitch || 0 });
    } else {
      const cur = controls.pose || { yaw: 0 };
      const dur = Math.max(1.0, Math.abs(wrap(s.yaw - (cur.yaw || 0))) / MAX_TURN);
      await Promise.all([controls.walkTo(s.x, s.z), controls.lookTo(s.yaw, s.pitch || 0, dur)]);
    }
    if (!alive()) return;
    if (s.action && s.action.startsWith('open:')) {
      const o = getOpener(s.action.slice(5));
      if (o && o.open) { await sleep(reduced() ? 0 : 400); if (alive()) o.open(); }
    }
    const dwell = (s.dwell ?? 4) * 1000;
    if (s.then) {
      await sleep(dwell / 2); if (!alive()) return;
      if (reduced()) controls.setPose({ x: s.x, z: s.z, yaw: s.then.yaw, pitch: s.then.pitch || 0 });
      else await controls.lookTo(s.then.yaw, s.then.pitch || 0, 1.2);
      if (!alive()) return;
      await sleep(dwell / 2);
    } else await sleep(dwell);
    if (!alive()) return;
    if (i + 1 < stops.length) return runStop(i + 1, my);
    finish();
  }

  function finish() {
    running = false; token++; listen(false);
    overlay.setTour(null); overlay.setCaption(null); overlay.setMode('visit');
    overlay.toast(t('tour.done'));
  }

  function goTo(i) {
    i = Math.max(0, Math.min(stops.length - 1, i));
    token++; clearTimeout(timer);
    controls.stop && controls.stop();
    if (!running) { running = true; listen(true); overlay.setMode('tour'); }
    runStop(i, token);
  }
  function start() { goTo(0); }
  function next() { if (idx + 1 >= stops.length) return finish(); goTo(idx + 1); }
  function prev() { goTo(Math.max(0, idx - 1)); }
  function stop(byTouch) {
    if (!running) return;
    running = false; token++; listen(false);
    controls.stop && controls.stop();
    overlay.setTour(null); overlay.setCaption(null); overlay.setMode('visit');
    if (byTouch) overlay.toast(t('tour.interrupted'));
  }
  return api;
}
