import { F1, $, $$, clamp, reduce } from '../core.js';
import { car } from '../sim/physics.js';
import { secs, chapter, anchors, measure } from './scroll.js';
import { startSequence } from './start-lights.js';
import { rxActive, rxHit } from './reaction-game.js';

/* ---------- autopilot: the page scrolls itself like a camera move ---------- */
const autoBtns = $$('[data-auto]'), nextEl = $('#next'), toastEl = $('#toast');
const AP = { on: false, mode: 'idle', i: 0, t0: 0, from: 0, to: 0, dur: 1, dwell: 1, onEnd: null, done: false };
const ease = t => (t < 0.5 ? 4 * t * t * t : 1 - ((-2 * t + 2) ** 3) / 2);
let toastT = 0;
function toast(msg, ms = 2200) { toastEl.textContent = msg; toastEl.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => toastEl.classList.remove('show'), ms); }
function apUI() {
  autoBtns.forEach(b => {
    b.setAttribute('aria-pressed', AP.on ? 'true' : 'false');
    const l = b.querySelector('.lbl');
    if (b.id === 'auto') l.textContent = AP.on ? 'Pause' : AP.done ? 'Ride again' : 'Autopilot';
    else if (b.classList.contains('big')) l.textContent = AP.on ? 'Pause autopilot' : 'Ride the lap on autopilot';
    else l.textContent = AP.on ? 'Pause autopilot' : 'Ride again on autopilot';
  });
  if (!AP.on) { nextEl.textContent = ''; autoBtns.forEach(b => b.style.setProperty('--w', '0%')); }
}
function glideTo(y, onEnd, ms) {
  AP.mode = 'glide'; AP.from = scrollY; AP.to = y; AP.t0 = performance.now(); AP.onEnd = onEnd || null;
  AP.dur = ms || clamp(1300 + Math.abs(y - scrollY) / innerHeight * 700, 1400, 3600);
  if (reduce) AP.dur = Math.min(AP.dur, 600);
}
function dwellAt(i) { AP.mode = 'dwell'; AP.i = i; AP.t0 = performance.now(); AP.dwell = (+secs[i].dataset.dwell || 8) * 1000; }
function beginFromGrid() { startSequence(); AP.mode = 'launch'; AP.i = 0; AP.t0 = performance.now(); }
function apStart() {
  measure(); AP.on = true; AP.done = false; apUI();
  const y = scrollY;
  if (y >= anchors[anchors.length - 1] - 4) { glideTo(0, beginFromGrid, 2600); return; }
  if (y < anchors[1] * 0.4) { if (y > 4) glideTo(0, beginFromGrid, 900); else beginFromGrid(); return; }
  const cur = anchors.findIndex(a => Math.abs(a - y) <= 6);
  if (cur >= 0) { dwellAt(cur); AP.t0 -= AP.dwell * 0.4; return; }
  const i = anchors.findIndex(a => a > y);
  glideTo(anchors[i], () => dwellAt(i));
}
function apStop(msg) { AP.on = false; AP.mode = 'idle'; apUI(); if (msg) toast(msg); }
function apStep(now) {
  if (AP.mode === 'glide') {
    const t = clamp((now - AP.t0) / AP.dur, 0, 1);
    scrollTo(0, AP.from + (AP.to - AP.from) * ease(t));
    if (t >= 1) { const cb = AP.onEnd; AP.mode = 'idle'; if (cb) cb(); }
  } else if (AP.mode === 'launch' && AP.on) {
    autoBtns.forEach(b => b.style.setProperty('--w', ((F1.lightsOut ? 1 : F1.lights / 5) * 100).toFixed(1) + '%'));
    nextEl.textContent = F1.lightsOut ? 'Away!' : F1.lights ? `Light ${F1.lights} of 5` : 'Waiting for the lights';
    if (F1.lightsOut && car.t > 2.4) { const i = chapter('launch'); nextEl.textContent = `Driving to ${secs[i].dataset.name}`; glideTo(anchors[i], () => dwellAt(i)); }
  } else if (AP.mode === 'relaunch' && AP.on) {
    autoBtns.forEach(b => b.style.setProperty('--w', ((F1.lightsOut ? 1 : F1.lights / 5) * 100).toFixed(1) + '%'));
    nextEl.textContent = F1.lightsOut ? 'Away!' : F1.lights ? `Light ${F1.lights} of 5` : 'Waiting for the lights';
    if (F1.lightsOut && car.t > 3.5) { dwellAt(chapter('launch')); AP.dwell = 5000; }
  } else if (AP.mode === 'dwell' && AP.on) {
    const k = clamp((now - AP.t0) / AP.dwell, 0, 1);
    autoBtns.forEach(b => b.style.setProperty('--w', (k * 100).toFixed(1) + '%'));
    const nx = secs[AP.i + 1];
    nextEl.textContent = nx ? `Next: ${nx.dataset.name} in ${Math.ceil((1 - k) * AP.dwell / 1000)} s` : 'Lap complete';
    if (k >= 1) {
      if (AP.i >= secs.length - 1) { AP.done = true; apStop('Autopilot finished the lap'); }
      else { const i = AP.i + 1; nextEl.textContent = `Driving to ${secs[i].dataset.name}`; glideTo(anchors[i], () => dwellAt(i), +secs[i].dataset.glide); }
    }
  }
}
autoBtns.forEach(b => b.addEventListener('click', () => (AP.on ? apStop() : apStart())));
function takeControl() { if (AP.mode !== 'idle' || AP.on) { const was = AP.on; AP.mode = 'idle'; if (was) apStop('Autopilot off: you have control'); } }
addEventListener('wheel', takeControl, { passive: true });
addEventListener('touchstart', takeControl, { passive: true });
addEventListener('pointerdown', e => { if (e.clientX >= document.documentElement.clientWidth) takeControl(); });
addEventListener('keydown', e => {
  const tag = (e.target.tagName || '').toLowerCase();
  if (tag === 'input' || tag === 'textarea' || e.metaKey || e.ctrlKey || e.altKey) return;
  const act = e.code === 'Space' || e.code === 'Enter', btn = e.target.closest ? e.target.closest('button,a') : null;
  if (act && ((btn && btn.id === 'rxPad') || rxActive())) { e.preventDefault(); if (!e.repeat) rxHit(); return; }
  if (act && btn) return;
  if (e.key === 'a' || e.key === 'A') { e.preventDefault(); if (AP.on) apStop(); else apStart(); return; }
  if (['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'Home', 'End', ' '].includes(e.key)) takeControl();
});
$('.brand').addEventListener('click', e => { e.preventDefault(); takeControl(); glideTo(0, null); });
$('#regrid').addEventListener('click', () => { takeControl(); glideTo(0, () => startSequence(), 2600); });

export { AP, toast, glideTo, dwellAt, apStart, apStop, apStep, takeControl };
