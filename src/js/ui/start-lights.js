import { F1, $, $$ } from '../core.js';
import { ui } from '../state.js';
import { car, resetCar, launchCar, simStep } from '../sim/physics.js';
import { anchors, chapter } from './scroll.js';
import { AP, glideTo } from './autopilot.js';

/* ---------- start lights ----------
   The car waits on the grid until the visitor scrolls, starts the autopilot or asks for the start (begun), and the lights
   wait until the 3D view is there, or is known not to come */
const heroLights = $$('#lights span'), statusEl = $('#status'), relaunch = $('#relaunch');
function setStatus(t, short) { statusEl.textContent = t; relaunch.textContent = short || 'Watch the start again'; }
let seqTimers = [], begun = false;
const loaded = () => !!F1.ready3d || document.body.classList.contains('no3d');
F1.lights = 0; F1.lightsOut = false;
function setHeroLights(n) { heroLights.forEach((el, i) => el.classList.toggle('on', i < n)); F1.lights = n; }
function startSequence() {
  seqTimers.forEach(clearTimeout); seqTimers = []; begun = true;
  resetCar(true); ui.lapsDirty = true;
  F1.lightsOut = false; setHeroLights(0);
  if (!loaded()) { setStatus('Waiting for the circuit to load', 'Loading…'); return; }   /* F1.onReady carries on */
  setStatus('Engines running', 'Engines running…');
  for (let k = 1; k <= 5; k++) seqTimers.push(setTimeout(() => {
    setHeroLights(k); car.revs = true;
    setStatus(k < 5 ? `Light ${k} of 5` : 'All five lights on', `Light ${k} of 5…`);
    if (k === 5) seqTimers.push(setTimeout(lightsOut, 400 + Math.random() * 2400));
  }, 1400 + (k - 1) * 1000));
}
function lightsOut() {
  setHeroLights(0); F1.lightsOut = true; launchCar();
  setStatus('Lights out. Away we go!');
  seqTimers.push(setTimeout(() => { statusEl.textContent = 'Racing: the lap is live'; }, 4500));
}
/* a chapter that needs a racing car does not wait for the lights */
function skipStart() {
  if (car.mode === 'race') return;
  seqTimers.forEach(clearTimeout); seqTimers = []; begun = true;
  setHeroLights(0); F1.lightsOut = true; launchCar();
  setStatus('Racing: the lap is live');
}
F1.restart = startSequence;
relaunch.addEventListener('click', () => {
  startSequence();
  if (!AP.on) return;
  const i = chapter('launch'), hold = () => { AP.mode = 'relaunch'; AP.i = i; };
  if (Math.abs(scrollY - anchors[i]) > 6) glideTo(anchors[i], hold, 900); else hold();
});
F1.onReady = () => { if (begun && car.mode === 'grid') startSequence(); };
addEventListener('scroll', () => { if (!begun && car.mode === 'grid' && scrollY > 4) startSequence(); }, { passive: true });
F1.simStep = simStep;

export { startSequence, skipStart, loaded };
