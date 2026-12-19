import { $, $$ } from '../core.js';
import { AP, apStop } from './autopilot.js';

/* ---------- reaction game ---------- */
const rxLamps = $$('#rxPad span'), rxMsg = $('#rxMsg'), rxSub = $('#rxSub');
const rx = { st: 'idle', timers: [], t0: 0 };
let rxBest = null;
try { const b = parseFloat(localStorage.getItem('f1m-rx-best')); if (b > 0) rxBest = b; } catch (e) { /* storage unavailable */ }
const rxBestText = () => `Your best: ${rxBest ? rxBest.toFixed(3) + ' s' : 'none yet'}. Your time includes your screen and mouse delay.`;
rxSub.textContent = rxBestText();
const rxSet = n => rxLamps.forEach((el, i) => el.classList.toggle('on', i < n));
function rxActive() { return rx.st === 'seq' || rx.st === 'hold' || rx.st === 'go'; }
function rxClear() { rx.timers.forEach(clearTimeout); rx.timers = []; }
function rxAbort() { rxClear(); rx.st = 'idle'; rxSet(0); rxMsg.textContent = 'Click the lights to start'; }
function rxStart() {
  if (AP.on) apStop('Autopilot paused for the reaction test');
  rxClear(); rx.st = 'seq'; rxSet(0);
  rxMsg.textContent = 'Wait for lights out…';
  for (let k = 1; k <= 5; k++) rx.timers.push(setTimeout(() => {
    rxSet(k);
    if (k === 5) { rx.st = 'hold'; rx.timers.push(setTimeout(() => { rxSet(0); rx.st = 'go'; rx.t0 = performance.now(); }, 200 + Math.random() * 2800)); }
  }, 700 + (k - 1) * 1000));
}
function rxHit() {
  if (rx.st === 'idle' || rx.st === 'done') { rxStart(); return; }
  if (rx.st === 'seq' || rx.st === 'hold') { rxClear(); rx.st = 'done'; rxSet(0); rxMsg.textContent = 'Jump start! Click to try again.'; return; }
  if (rx.st === 'go') {
    const t = (performance.now() - rx.t0) / 1000;
    rx.st = 'done';
    const verdict = t < 0.12 ? 'Suspiciously quick. Lucky guess?' : t < 0.22 ? 'Race-driver quick.' : t < 0.32 ? 'Solid start.' : 'The pack is gone.';
    rxMsg.textContent = `${t.toFixed(3)} s. ${verdict}`;
    if (t >= 0.08 && (!rxBest || t < rxBest)) { rxBest = t; try { localStorage.setItem('f1m-rx-best', String(t)); } catch (e) { /* storage unavailable */ } }
    rxSub.textContent = rxBestText();
  }
}
$('#rxPad').addEventListener('pointerdown', e => { if (e.button !== 0) return; e.preventDefault(); e.currentTarget.focus({ preventScroll: true }); rxHit(); });

export { rxActive, rxAbort, rxHit };
