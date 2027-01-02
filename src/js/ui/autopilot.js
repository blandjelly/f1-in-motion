import { F1, $, $$, clamp, reduce } from '../core.js';
import { car } from '../sim/physics.js';
import { flash, timeTo } from '../sim/lookahead.js';
import { ending } from '../sim/ending.js';
import { secs, chapter, anchors, measure } from './scroll.js';
import { start, startSequence, toGrid, loaded } from './start-lights.js';
import { rxActive, rxHit } from './reaction-game.js';
import { roomHere } from './rooms.js';

/* ---------- autopilot: the page scrolls itself like a camera move ----------
   It leaves a chapter when the text can have been read (data-dwell) and the car comes to the place where the next chapter begins (data-from,
   metres of the lap). So the car never has to jump, and whatever happened before evens out.
   AP.mode: idle; glide: scrolling to a chapter; dwell: staying in one; lights: waiting for the car to start, in Reflexes or in Launch;
   tour: in the garage or the wind tunnel, which have a tour of their own (ui/rooms.js); it also takes the page from one to the other and to the grid. It runs
   only on autopilot: whoever stops the autopilot there stops the tour */
const autoBtns = $$('[data-auto]'), nextEl = $('#next'), toastEl = $('#toast');
const AP = { on: false, mode: 'idle', i: 0, t0: 0, from: 0, to: 0, dur: 1, dwell: 1, leave: 0, check: 0, hand: false, onEnd: null, done: false };
const ease = t => (t < 0.5 ? 4 * t * t * t : 1 - ((-2 * t + 2) ** 3) / 2);
let toastT = 0;
function toast(msg, ms = 2200) { toastEl.textContent = msg; toastEl.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => toastEl.classList.remove('show'), ms); }
function apUI() {
  autoBtns.forEach(b => {
    b.setAttribute('aria-pressed', AP.on ? 'true' : 'false');
    const l = b.querySelector('.lbl');
    if (b.id === 'auto') l.textContent = AP.on ? 'Pause' : AP.done ? 'Ride again' : 'Autopilot';
    else if (b.classList.contains('big')) l.textContent = AP.on ? 'Pause autopilot' : 'Ride along on autopilot';
    else l.textContent = AP.on ? 'Pause autopilot' : 'Ride again on autopilot';
  });
  if (!AP.on) { nextEl.textContent = ''; autoBtns.forEach(b => b.style.setProperty('--w', '0%')); }
}
const glideMs = (y, ms) => Math.min(ms || clamp(1300 + Math.abs(y - scrollY) / innerHeight * 700, 1400, 3600), reduce ? 600 : Infinity);
/* hand: the visitor asked for this move, so the car may be anywhere on the lap when it arrives (see arrivals() in scroll.js) */
function glideTo(y, onEnd, ms, hand = true) {
  AP.mode = 'glide'; AP.from = scrollY; AP.to = y; AP.t0 = performance.now(); AP.onEnd = onEnd || null; AP.dur = glideMs(y, ms); AP.hand = hand;
}
function dwellAt(i) { AP.mode = roomHere(i) ? 'tour' : 'dwell'; AP.i = i; AP.t0 = performance.now(); AP.dwell = (+secs[i].dataset.dwell || 8) * 1000; AP.check = 0; }
const driveTo = i => { nextEl.textContent = `Driving to ${secs[i].dataset.name}`; glideTo(anchors[i], () => dwellAt(i), +secs[i].dataset.glide, false); };
/* when to leave the chapter. Pit stop takes the car over halfway through the scroll, the others when the camera has arrived */
function leaveAt(now) {
  const read = Math.max(0, AP.t0 + AP.dwell - now) / 1000, next = secs[AP.i + 1];
  if (!next || !next.dataset.from) return now + read * 1000;
  const glide = glideMs(anchors[AP.i + 1], +next.dataset.glide) / 1000, lead = next.id === 'pit' ? glide / 2 + 0.2 : glide;
  return now + (timeTo(+next.dataset.from, read + lead) - lead) * 1000;
}
function fromGrid() { const again = car.mode === 'race'; if (again) { toGrid(); flash(); } if (!roomHere(0)) { driveTo(1); return; } dwellAt(0); if (again && F1.rooms) F1.rooms.play(0); }
function apStart() {
  measure(); AP.on = true; AP.done = false; apUI();
  const y = scrollY;
  if (y >= anchors[anchors.length - 1] - 4) { glideTo(0, fromGrid, 2600); return; }
  if (y < anchors[1] * 0.4) { if (y > 4) glideTo(0, fromGrid, 900); else fromGrid(); return; }
  const cur = anchors.findIndex(a => Math.abs(a - y) <= 6);
  if (cur >= 0) { dwellAt(cur); AP.t0 -= AP.dwell * 0.4; if (start.st !== 'idle') AP.mode = 'lights'; return; }
  const i = anchors.findIndex(a => a > y);
  glideTo(anchors[i], () => dwellAt(i));
}
function apStop(msg) { const r = F1.rooms; if (r && r.film) r.pause();
  AP.on = false; AP.mode = 'idle'; apUI(); if (msg) toast(msg); }
function apStep(now) {
  if (AP.mode === 'glide') {
    const t = clamp((now - AP.t0) / AP.dur, 0, 1);
    scrollTo(0, AP.from + (AP.to - AP.from) * ease(t));
    if (t >= 1) { const cb = AP.onEnd; AP.mode = 'idle'; if (cb) cb(); }
  } else if (AP.mode === 'tour' && AP.on) {
    const r = F1.rooms;
    if (!loaded()) { nextEl.textContent = 'Loading'; return; }
    if (!roomHere(AP.i)) { if (AP.i) dwellAt(AP.i); else driveTo(1); return; }   /* the rooms did not come: as without 3D */
    if (!r.on || r.next) return;
    AP.i = r.on === 'garage' ? 0 : 1; if (!r.film) r.resume(); else r.tour = true;
    const left = r.left(); AP.whole = Math.max(left, AP.whole || 0); if (left > AP.last) AP.whole = left; AP.last = left;
    autoBtns.forEach(b => b.style.setProperty('--w', ((1 - left / AP.whole) * 100).toFixed(1) + '%'));
    nextEl.textContent = `Next: ${secs[AP.i + 1].dataset.name} in ${Math.ceil(left)} s`;
  } else if (AP.mode === 'lights' && AP.on) {
    autoBtns.forEach(b => b.style.setProperty('--w', ((F1.lightsOut ? 1 : F1.lights / 5) * 100).toFixed(1) + '%'));
    nextEl.textContent = F1.lightsOut ? 'Away!' : F1.lights ? `Light ${F1.lights} of 5` : 'Waiting for the lights';
    if (car.mode === 'race') { const i = chapter('launch'); if (AP.i === i) dwellAt(i); else driveTo(i); }
  } else if (AP.mode === 'dwell' && AP.on) {
    const here = secs[AP.i].id, nx = secs[AP.i + 1];
    if (start.st !== 'idle') { AP.mode = 'lights'; return; }
    if (now > AP.check && !(AP.leave - now < 1500 && AP.check)) { AP.leave = leaveAt(now); AP.check = now + 500; }   /* close to the end the last estimate counts: past the place, the next one is a lap away */
    const left = Math.max(0, AP.leave - now), k = left ? clamp((now - AP.t0) / (now - AP.t0 + left), 0, 1) : 1;
    autoBtns.forEach(b => b.style.setProperty('--w', (k * 100).toFixed(1) + '%'));
    nextEl.textContent = !nx ? (ending.line < 0 ? 'Last corner' : 'The flag is out') : `${here === 'reflex' ? 'Lights' : `Next: ${nx.dataset.name}`} in ${isFinite(left) ? Math.ceil(left / 1000) : '–'} s`;
    if (left > 0) return;
    if (!nx) { AP.done = true; apStop('Autopilot has reached the finish'); }
    else if (here === 'reflex') { if (car.mode === 'race') flash(); startSequence(); AP.mode = 'lights'; }
    else driveTo(AP.i + 1);
  }
}
/* one more button that starts and pauses the autopilot; ui/rooms.js makes its own */
function autoButton(b) { b.addEventListener('click', () => (AP.on ? apStop() : apStart())); }
autoBtns.forEach(autoButton);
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
$('#regrid').addEventListener('click', () => { takeControl(); glideTo(anchors[chapter('reflex')], () => { toGrid(); flash(); }, 2600); });

export { AP, toast, autoBtns, autoButton, glideTo, dwellAt, apStart, apStop, apStep, takeControl };
