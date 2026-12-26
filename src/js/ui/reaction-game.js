import { F1, $ } from '../core.js';
import { car } from '../sim/physics.js';
import { flash } from '../sim/lookahead.js';
import { AP, glideTo, toast } from './autopilot.js';
import { view, chapter, anchors } from './scroll.js';
import { start, startSequence, jumpStart, away } from './start-lights.js';

/* ---------- reaction game: the visitor's click after lights out starts the page's car ----------
   The lights and the car are those of start-lights.js; here are the click, its time and the texts. Afterwards the page goes to Launch by
   itself, so that the launch is not missed, and shows the result there too. */
const rxMsg = $('#rxMsg'), rxSub = $('#rxSub'), rxLaunch = $('#rxLaunch');
let rxBest = null;
try { const b = parseFloat(localStorage.getItem('f1m-rx-best')); if (b > 0) rxBest = b; } catch (e) { /* storage unavailable */ }
const rxBestText = () => `Your best: ${rxBest ? rxBest.toFixed(3) + ' s' : 'none yet'}. Your time includes your screen and mouse delay.`;
rxSub.textContent = rxBestText();
const inReflexes = () => view.ids[Math.round(view.p)] === 'reflex';
/* the keys belong to the game while its lights are on */
const rxActive = () => start.st !== 'idle' && inReflexes();
function rxShow(what, text) {
  rxMsg.textContent = { ready: 'Click the lights to start', wait: 'Wait for lights out…', jump: 'Jump start! The lights begin again.', late: 'Too late: the car went without you.', done: text }[what];
  rxLaunch.hidden = what !== 'done';
  if (what === 'done') { rxLaunch.textContent = `Your start: ${text}`; toast(text, 3000); }
  if ((what === 'done' || what === 'late') && !AP.on && inReflexes()) glideTo(anchors[chapter('launch')], null);   /* the autopilot goes there anyway */
}
function rxHit() {
  if (start.st === 'idle') {
    if (car.mode === 'race') flash();   /* the car comes back to the grid */
    startSequence();
    if (AP.on) { AP.mode = 'lights'; AP.i = chapter('reflex'); }
  } else if (start.st === 'seq' && F1.lights) { jumpStart(); rxShow('jump'); }
  else if (start.st === 'out') {
    const t = (performance.now() - start.t0) / 1000;
    away();
    const verdict = t < 0.12 ? 'Suspiciously quick. Lucky guess?' : t < 0.22 ? 'Race-driver quick.' : t < 0.32 ? 'Solid start.' : 'The pack is gone.';
    if (t >= 0.08 && (!rxBest || t < rxBest)) { rxBest = t; try { localStorage.setItem('f1m-rx-best', String(t)); } catch (e) { /* storage unavailable */ } }
    rxSub.textContent = rxBestText();
    rxShow('done', `${t.toFixed(3)} s. ${verdict}`);
  }
}
$('#rxPad').addEventListener('pointerdown', e => { if (e.button !== 0) return; e.preventDefault(); e.currentTarget.focus({ preventScroll: true }); rxHit(); });

export { inReflexes, rxActive, rxShow, rxHit };
