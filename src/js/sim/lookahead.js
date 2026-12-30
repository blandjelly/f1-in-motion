import { F1, $, lerp, reduce } from '../core.js';
import { N, kap, L, idxAt } from './track.js';
import { PH, aAcc, aBrk, envAt, gripAt, car, pit, pitIn, pitOut, LANE, simStep } from './physics.js';
import { lane } from './pit-lane.js';
import { FROM, begin, end } from './ending.js';

/* ---------- look-ahead: when is the next straight, braking zone or fast corner? ---------- */
const kAt = s => { const [i, f] = idxAt(s); return lerp(kap[i], kap[(i + 1) % N], f); };
/* time until the test next becomes true (a rising edge), no sooner than minT; with `now` it may also be true all the time already */
function predict(test, maxT, minT = 0, now = false) {
  if (car.mode !== 'race') return Infinity;
  let s = car.s, v = car.v, t = 0, prev = true;
  const h = 0.02;
  while (t < maxT) {
    const v0 = v, gr = gripAt(s);
    let nv = v0 + aAcc(v0, gr) * h;
    const lim = envAt(s + v0 * h);
    if (nv > lim) nv = Math.max(lim, v0 - aBrk(v0, gr) * h);
    s += (v0 + nv) / 2 * h; v = nv; t += h;
    const hit = test(s, v, (nv - v0) / h);
    if (hit && (now || !prev) && t >= minT) return t;
    prev = hit;
  }
  return Infinity;
}
/* where the longest full-throttle run of a flying lap begins (the exit of the corner before the long straight) */
const STR = (() => {
  const h = 0.02;
  let s = 0, v = envAt(0), run = null, best = { s0: 0, d: 0 };
  while (s < L * 2.2) {
    const v0 = v, lim = envAt(s + v0 * h);
    let nv = v0 + aAcc(v0) * h;
    const full = nv <= lim;
    if (!full) nv = Math.max(lim, v0 - aBrk(v0) * h);
    s += (v0 + nv) / 2 * h; v = nv;
    if (s < L) continue;
    if (full && !run) run = { s0: s % L, d: 0 };
    if (run) { if (full) run.d += h; else { if (run.d > best.d) best = run; run = null; } }
  }
  return best;
})();
F1.longStraight = STR;
/* where each big stop of a flying lap begins (more than 150 km/h shed) */
const BRKZ = (() => {
  const h = 0.02, out = [];
  let s = 0, v = envAt(0), z = null;
  while (s < L * 2.3) {
    const v0 = v, lim = envAt(s + v0 * h);
    let nv = v0 + aAcc(v0) * h;
    if (nv > lim) nv = Math.max(lim, v0 - aBrk(v0) * h);
    const a = (nv - v0) / h;
    s += (v0 + nv) / 2 * h; v = nv;
    if (s < L) continue;
    if (a < -15) { if (!z) z = { s0: s, v0, vmin: nv }; else z.vmin = Math.min(z.vmin, nv); }
    else if (z && a > 0) { if (z.s0 < L * 2 && z.v0 - z.vmin > 150 / 3.6) out.push(z.s0 - L); z = null; }
  }
  return out;
})();
F1.bigStops = BRKZ;
/* the moment each of these chapters is about, as a test for predict() */
const EV = {
  straight: (s, v, a) => v > 58 && a > aAcc(v, gripAt(s)) * 0.9 && Math.abs(kAt(s)) < 1 / 650 && envAt(s + 140) > v * 0.98,   /* Straight Mode, as in physics.js */
  braking: s => BRKZ.some(b => ((s - b) % L + L) % L < 12),
  corners: (s, v) => v * v * Math.abs(kAt(s)) > 3.6 * PH.g,
  rain: (s, v) => v > 61   /* where the spray is large */
};
const passing = place => s => ((s - place) % L + L) % L < 12;
/* time until the car next drives past a place of the lap, no sooner than minT */
const timeTo = (place, minT = 0) => predict(passing(place), 160, minT);
/* a broadcast-style cut: fast-forward the live lap under a short dark wipe */
const cutEl = $('#cut');
const flash = () => { if (!reduce) { cutEl.classList.remove('go'); void cutEl.offsetWidth; cutEl.classList.add('go'); } };
function skip(t) { while (t > 1e-6) { const h = Math.min(0.02, t); simStep(h); t -= h; } }
/* A visitor who scrolls comes to a chapter at any moment of the lap. If what it is about happens soon, the car drives on. If not, and if it pays,
   the lap is fast-forwarded to `lead` seconds before the place given for the chapter. */
const SOON = 12, SETTLED = 2.5;   /* seconds: how long the visitor may wait, and until the camera has arrived */
function arrive(id, place, lead = 1) {
  if (!EV[id] || car.mode !== 'race') return false;
  const inLane = pit.on; pitOut();
  const wait = predict(EV[id], 140, SETTLED, true);
  if (wait < SOON) { if (inLane) flash(); return false; }   /* out of the pit lane is a jump too */
  const there = timeTo(place, lead), then = predict(EV[id], 280, there + 1, true) - there;
  if (!isFinite(there) || wait < then + 5) return false;
  skip(there - lead); flash();
  return true;
}
F1.arrive = arrive;
/* the Pit stop chapter: fast-forward to the next time the car passes the garages, but in the pit lane. A car that has just passed them, as on
   autopilot, goes in at once */
const LANE_S = lane.at(LANE.from).s;
function pitStop() {
  if (pit.on) return;
  if (((car.s - LANE_S) % L + L) % L > 150) { const t = timeTo(LANE_S); if (!isFinite(t)) return; skip(t); }
  pitIn(); flash();
}
/* the ending: fast-forward to the run-up to the last corner */
function finishLap() {
  end(); pitOut();
  const t = timeTo(FROM); if (isFinite(t)) skip(t);
  begin(); flash();
}
function pitLeave() { if (pit.on) { pitOut(); flash(); } }
F1.pitStop = pitStop;

export { kAt, predict, timeTo, EV, arrive, flash, pitStop, pitLeave, finishLap };
