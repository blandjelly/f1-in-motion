import { F1, $, $$ } from '../core.js';
import { ui } from '../state.js';
import { car, resetCar, launchCar, simStep } from '../sim/physics.js';
import { anchors, chapter } from './scroll.js';
import { AP, glideTo } from './autopilot.js';
import { inReflexes, rxShow } from './reaction-game.js';

/* ---------- start lights ----------
   One set of lights for the whole page: the panels in Start and Reflexes, the gantry and the dome show the same. The car waits on the grid until
   the lights are asked for: by a click or the autopilot in Reflexes, by coming to Launch, or by "Watch the start again" (begun). They wait until
   the 3D view is there, or is known not to come.
   start.st: idle; seq: the lights come on and hold; jump: a jump start, they begin again; out: they are out and the car waits for the visitor's
   click, up to PATIENCE. Only in Reflexes: anywhere else the car leaves at once */
const panels = [$$('#lights span'), $$('#rxPad span')], statusEl = $('#status'), relaunch = $('#relaunch');
const PATIENCE = 1000, start = { st: 'idle', t0: 0 };
function setStatus(t, short) { statusEl.textContent = t; relaunch.textContent = short || 'Watch the start again'; }
let seqTimers = [], begun = false;
const loaded = () => !!F1.ready3d || document.body.classList.contains('no3d');
const onGrid = () => car.mode === 'grid' && !begun;
const later = (f, ms) => seqTimers.push(setTimeout(f, ms));
function halt() { seqTimers.forEach(clearTimeout); seqTimers = []; start.st = 'idle'; }
F1.lights = 0; F1.lightsOut = false;
function setLights(n) { panels.forEach(p => p.forEach((el, i) => el.classList.toggle('on', i < n))); F1.lights = n; }
/* the car back on the grid, and nothing happens yet */
function toGrid() {
  halt(); begun = false;
  resetCar(true); ui.lapsDirty = true;
  F1.lightsOut = false; setLights(0);
  setStatus('On the grid: scroll on to the start'); rxShow('ready');
}
function startSequence() {
  toGrid(); begun = true; start.st = 'seq'; rxShow('wait');
  if (!loaded()) { setStatus('Waiting for the circuit to load', 'Loading…'); return; }   /* F1.onReady carries on */
  setStatus('Engines running', 'Engines running…');
  for (let k = 1; k <= 5; k++) later(() => {
    setLights(k); car.revs = true;
    setStatus(k < 5 ? `Light ${k} of 5` : 'All five lights on', `Light ${k} of 5…`);
    if (k === 5) later(lightsOut, 400 + Math.random() * 2400);
  }, 1400 + (k - 1) * 1000);
}
function lightsOut() {
  setLights(0); F1.lightsOut = true;
  if (!inReflexes()) { away(); return; }
  start.st = 'out'; start.t0 = performance.now();
  later(() => { away(); rxShow('late'); }, PATIENCE);
}
function away() {
  halt(); launchCar();
  setStatus('Lights out. Away we go!');
  later(() => { statusEl.textContent = 'Racing: the lap is live'; }, 4500);
}
function jumpStart() {
  halt(); start.st = 'jump'; car.revs = false; setLights(0);
  setStatus('Jump start: the lights begin again');
  later(startSequence, 1600);
}
/* a chapter that needs a racing car does not wait for the lights */
function skipStart() {
  if (car.mode === 'race') return;
  halt(); begun = true;
  setLights(0); F1.lightsOut = true; launchCar(); rxShow('ready');
  setStatus('Racing: the lap is live');
}
F1.restart = startSequence;
relaunch.addEventListener('click', () => {
  startSequence();
  if (!AP.on) return;
  const i = chapter('launch'), hold = () => { AP.mode = 'lights'; AP.i = i; };
  if (Math.abs(scrollY - anchors[i]) > 6) glideTo(anchors[i], hold, 900); else hold();
});
F1.onReady = () => { if (begun && car.mode === 'grid') startSequence(); };
F1.simStep = simStep;

export { start, startSequence, skipStart, jumpStart, away, toGrid, onGrid, loaded };
