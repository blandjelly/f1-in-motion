import { F1, clamp, lerp } from '../core.js';
import { ui } from '../state.js';
import { N, kap, ds, cum, L, idxAt, at } from './track.js';
import { lane } from './pit-lane.js';
import { weather, setRain, gripIn } from './weather.js';
import { ending, crossed, endingStep, rollOut } from './ending.js';

/* ---------- physics: quasi-steady point mass ---------- */
const PH = { g: 9.81, m: 850, rho: 1.225, CdA: 1.32, ClA: 3.9, mu: 1.62, P: 760000, trac: 1.06 };
const kL = 0.5 * PH.rho * PH.ClA / PH.m, kD = 0.5 * PH.rho * PH.CdA / PH.m;
const aAcc = (v, gr = 1) => Math.max(0, Math.min(PH.trac * PH.g * gr + PH.mu * gr * kL * v * v * 0.45, PH.P / (PH.m * Math.max(v, 0.5))) - kD * v * v);
const aBrk = (v, gr = 1) => PH.mu * gr * (PH.g + kL * v * v) + kD * v * v;
const VMAX = 100, BRK = 0.9;
F1.phys = { PH, kL, kD };
const grip = new Float64Array(N).fill(1);   /* of the lap's three sectors, times that of the wet road */
let env = null, sectors = [1, 1, 1], soaked = 0;
function envelope() {
  const e = new Float64Array(N);
  for (let i = 0; i < N; i++) {
    const a = Math.abs(kap[i]), mk = PH.mu * grip[i] * kL;
    e[i] = a <= mk ? VMAX : Math.min(VMAX, Math.sqrt(PH.mu * grip[i] * PH.g / (a - mk)));
  }
  for (let k = 2 * N - 1; k >= 0; k--) {
    const i = k % N, j = (i + 1) % N, lim = Math.sqrt(e[j] * e[j] + 2 * BRK * aBrk(e[j], grip[j]) * ds[i]);
    if (lim < e[i]) e[i] = lim;
  }
  return e;
}
function newGrip() {
  sectors = [0, 1, 2].map(() => 1 + (Math.random() - 0.5) * 0.024);
  soak();
}
/* the speeds the road allows, worked out again when it gets wetter or drier */
function soak() {
  soaked = weather.wet;
  for (let i = 0; i < N; i++) grip[i] = sectors[Math.min(2, Math.floor(cum[i] / L * 3))] * gripIn(soaked);
  env = envelope();
}
newGrip();
const gripAt = s => grip[idxAt(s)[0]];
const envAt = s => { const [i, f] = idxAt(s); return lerp(env[i], env[(i + 1) % N], f); };

const GV = [86, 124, 160, 196, 232, 268, 304, 342];
const gearFor = kmh => { const g = GV.findIndex(x => kmh < x * 0.975); return g < 0 ? 8 : g + 1; };
const GRID_S = L - 8;
const DRAIN = 0.39, LIFT = 240e3;   /* the energy store: the share of the electric power that it has to give, watts from the engine in the corners. Every lap swings between about 35 and 70% */
const car = F1.car = {};

/* ---------- the pit stop: the car leaves the racing line and drives through the pit lane once ----------
   d: metres from the box, along the lane. stat: seconds standing. gone: seconds since it drove off (0 before that).
   phase: 0 jacks up, 1 wheels off, 2 wheels on, 3 go, -1 nothing. hold keeps the car in the box (for the tests). */
const LANE = { v: 80 / 3.6, from: -86, brake: 12, acc: 9, stop: 2.1 }, LONG_AGO = 1e3;
const pit = F1.pit = { on: false, d: 0, v: 0, stat: 0, gone: LONG_AGO, tyre: weather.always ? 'Intermediate' : 'Medium', worn: 'Medium', phase: -1, hold: false };
function pitIn() {
  setRain(true);
  Object.assign(pit, { on: true, d: LANE.from, stat: 0, gone: 0, phase: -1, worn: weather.always ? pit.tyre : 'Medium', tyre: 'Intermediate' });   /* it is about to rain */
  Object.assign(car, { v: LANE.v, s: lane.at(pit.d).s, aL: 0, aeroOpen: false, brakeEv: null });
}
/* cuts the stop short: the car is back on the track */
function pitOut() {
  if (!pit.on) return;
  Object.assign(pit, { on: false, gone: LONG_AGO, phase: -1 });
  car.s = lane.outS; car.v = Math.min(LANE.v * 1.4, envAt(car.s));
}
/* the weather has changed at once: the tyres for it, and no faster than the road now allows. In the pit lane the crew see to the tyres */
function newWeather() {
  soak();
  if (!pit.on) { pit.tyre = weather.on ? 'Intermediate' : 'Medium'; car.v = Math.min(car.v, envAt(car.s)); }
}
function laneStep(h) {
  const v0 = car.v; let v = 0;
  if (pit.d < 0) {
    v = Math.min(LANE.v, Math.sqrt(2 * LANE.brake * -pit.d));
    pit.d += (v0 + v) / 2 * h;
    if (v < 0.1 || pit.d >= 0) { pit.d = 0; v = 0; }
  } else if (pit.stat < LANE.stop) {
    if (!pit.hold || pit.stat < 1.4) pit.stat = Math.min(LANE.stop, pit.stat + h);
    pit.phase = pit.stat < 0.42 ? 0 : pit.stat < 0.8 ? 1 : pit.stat < 1.75 ? 2 : 3;
  } else {
    pit.gone += h;
    v = Math.min(v0 + Math.min(LANE.acc, aAcc(v0, gripIn(soaked))) * h, pit.d < lane.line ? LANE.v : VMAX, Math.sqrt(envAt(lane.outS) ** 2 + 16 * Math.max(0, lane.end - pit.d)));
    pit.d += (v0 + v) / 2 * h;
    if (pit.gone > 2.5) pit.phase = -1;
  }
  car.v = v;
  if (pit.d < lane.line) pit.v = v;
  if (pit.d >= lane.end) { pit.on = false; car.s = lane.outS + pit.d - lane.end; } else car.s = lane.at(pit.d).s;
}
/* where the car is, on the track or in the pit lane: { x, y, tx, ty, k, i } as at() of track.js */
const where = F1.where = () => (pit.on ? lane.at(pit.d) : at(car.s));
function resetCar(keep) {
  const kept = keep && car.laps ? { laps: car.laps, best: car.best, bestSec: car.bestSec, lastLap: car.lastLap, lastBrake: car.lastBrake, top: car.top, peakLat: car.peakLat, peakBrk: car.peakBrk, lapOff: car.laps.length ? car.laps[0].n : 0 } : null;
  Object.assign(car, { s: GRID_S, v: 0, aL: 0, aT: 0, thr: 0, brk: 0, gear: 0, rpm: 4200, mode: 'grid', revs: false, lap: 0, lapT: 0, t: 0,
    temps: [380, 380, 340, 340], soc: 0.72, ersKw: 0, ers: 'Hold', aeroOpen: false, partial: false, wetLap: false, after: false, light: false, peakLat: 0, peakLatLap: 0, peakBrk: 0, top: 0,
    secT: [null, null, null], secStart: 0, lastSec: null, laps: [], best: Infinity, bestSec: [Infinity, Infinity, Infinity], lastLap: null, brakeEv: null, lastBrake: null, lapOff: 0 });
  if (kept) Object.assign(car, kept);
  pit.on = false; pit.gone = LONG_AGO;
  newGrip();
}
resetCar();
function launchCar() { car.mode = 'race'; car.t = 0; car.lapT = 0; }

function lapDone() {
  const after = car.after; car.after = crossed(car.v);   /* the lap after the flag has the parked car in it and does not count */
  if (!after && car.lap > 0 && car.secT[0] != null && car.secT[1] != null) {
    car.secT[2] = car.t - car.secStart;
    const time = car.secT[0] + car.secT[1] + car.secT[2];
    const rec = { n: car.lap + car.lapOff, sec: car.secT.slice(), time, wet: car.wetLap, best: false, cls: ['y', 'y', 'y'] };
    if (!rec.wet) {   /* a lap on a wet road is no best lap, even when it is the first */
      rec.cls = rec.sec.map((x, k) => (x <= car.bestSec[k] ? 'p' : 'y'));
      rec.sec.forEach((x, k) => { car.bestSec[k] = Math.min(car.bestSec[k], x); });
      rec.best = time <= car.best;
      car.best = Math.min(car.best, time);
    }
    car.laps.unshift(rec);
    car.lastLap = rec;
    ui.lapsDirty = true;
  }
  car.lap++;
  car.lapT = 0;
  car.secT = [null, null, null];
  car.secStart = car.t;
  car.peakLatLap = 0; car.wetLap = false;
  newGrip();
}
function simStep(dt) {
  if (car.mode === 'grid') {
    car.v = 0; car.aL = 0; car.aT = 0; car.thr = car.revs ? 0.35 : 0; car.brk = car.revs ? 0 : 0.3; car.gear = car.revs ? 1 : 0;
    const target = car.revs ? 10400 + Math.sin(performance.now() / 90) * 500 : 4300 + Math.sin(performance.now() / 300) * 120;
    car.rpm += (target - car.rpm) * Math.min(1, dt * 6);
    return;
  }
  if (!(dt > 0)) return;   /* two frames can carry the same time stamp, and the acceleration is a change divided by time */
  if (Math.abs(weather.wet - soaked) > 0.02 || (weather.wet !== soaked && (weather.wet === 0 || weather.wet === 1))) soak();
  if (soaked > 0.1) car.wetLap = true;
  const n = Math.max(1, Math.ceil(dt / 0.005)), h = dt / n;
  let aSum = 0;
  if (!pit.on) pit.gone += dt;
  endingStep(dt);
  for (let k = 0; k < n; k++) {
    const v0 = car.v;
    if (pit.on) { laneStep(h); car.t += h; car.lapT += h; aSum += (car.v - v0) / h; continue; }
    const gr = gripAt(car.s);
    let v = v0 + aAcc(v0, gr) * h;
    const lim = Math.min(envAt(car.s + v0 * h), rollOut(car.s));
    if (v > lim) v = Math.max(lim, v0 - aBrk(v0, gr) * h);
    const s0 = car.s;
    car.s += (v0 + v) / 2 * h;
    car.v = v;
    car.t += h; car.lapT += h;
    aSum += (v - v0) / h;
    const b1 = L / 3, b2 = 2 * L / 3;
    if (car.lap > 0) {
      if (s0 < b1 && car.s >= b1 && car.secT[0] == null) { car.secT[0] = car.t - car.secStart; car.secStart = car.t; }
      if (s0 < b2 && car.s >= b2 && car.secT[1] == null) { car.secT[1] = car.t - car.secStart; car.secStart = car.t; }
    }
    if (car.s >= L) { car.s -= L; lapDone(); }
  }
  const aL = aSum / n, v = car.v;
  car.aL += (aL - car.aL) * Math.min(1, dt * 12);
  const tr = where();
  car.aT = v * v * tr.k;
  const gr = gripAt(car.s), aa = aAcc(v, gr), ab = aBrk(v, gr);
  if (car.aL < -1.5) { car.brk = clamp(-car.aL / ab, 0, 1); car.thr = 0; }
  else if (car.aL > aa * 0.95) { car.thr = 1; car.brk = 0; }
  else { car.thr = clamp(0.25 + 0.75 * Math.max(0, car.aL) / Math.max(aa, 0.1), 0.18, 1); car.brk = 0; }
  const kmh = v * 3.6;
  car.gear = gearFor(kmh);
  car.clutch = pit.on && v === 0;   /* standing in the box: the revs rise before the lights turn green */
  if (car.clutch) car.rpm += ((pit.stat > 1.3 ? 10000 : 4600) - car.rpm) * Math.min(1, dt * 7);
  else car.rpm = Math.max(5200, 11800 * kmh / GV[car.gear - 1]);
  car.top = Math.max(car.top, kmh);
  const latG = Math.abs(car.aT) / PH.g, brkG = Math.max(0, -car.aL) / PH.g;
  car.peakLatLap = Math.max(car.peakLatLap, latG);
  car.peakLat = Math.max(car.peakLat, latG);
  car.peakBrk = Math.max(car.peakBrk, brkG);
  /* braking zones */
  if (car.brk > 0.2 && !car.brakeEv && !pit.on) car.brakeEv = { v0: kmh, s0: car.s, t0: car.t, peak: 0, quiet: 0 };
  if (car.brakeEv) {
    const e = car.brakeEv;
    e.peak = Math.max(e.peak, brkG);
    e.quiet = car.brk < 0.05 ? e.quiet + dt : 0;
    if (e.quiet > 0.12) {
      const dist = ((car.s - e.s0) % L + L) % L;
      if (e.v0 - kmh > 40) car.lastBrake = { v0: e.v0, v1: kmh, dt: car.t - e.t0 - e.quiet, dist, peak: e.peak };
      car.brakeEv = null;
    }
  }
  /* brake temperatures */
  const heat = car.brk * PH.m * ab * v / 1e6 * 92;
  car.temps = car.temps.map((T, w) => T + (heat * (w < 2 ? 1.12 : 0.82) - (T - 180) * (0.03 + v * 0.0011)) * dt);
  /* energy store, 4 MJ. It charges under braking and, more slowly, in the corners, where the engine has power to spare. On the straights the motor gives what
     the rules allow at this speed, and less when the store runs low, so a lap ends about where it began */
  const E = 4e6, allowed = Math.min(350, 1800 - 5 * kmh, 6900 - 20 * kmh) * 1e3, spare = clamp((car.soc - 0.15) / 0.15, 0, 1);
  const boost = car.thr > 0.95 && v > 25 ? Math.max(0, allowed) * spare : 0;
  if (car.brk > 0.08) { const p = Math.min(350e3, car.brk * PH.m * ab * v * 0.45); car.soc = Math.min(1, car.soc + p * dt / E); car.ersKw = -p / 1000; car.ers = 'Harvest'; }
  else if (boost > 5e3) { car.soc = Math.max(0, car.soc - boost * dt / E * DRAIN); car.ersKw = boost / 1000; car.ers = 'Deploy'; }
  else if (car.thr <= 0.95 && v > 12 && !pit.on) { const p = LIFT * (1 - car.soc); car.soc += p * dt / E; car.ersKw = -p / 1000; car.ers = 'Harvest'; }
  else { car.ersKw = 0; car.ers = 'Hold'; }
  car.light = car.ers === 'Deploy' && car.ersKw < 330;
  /* active aero with hysteresis. partial: on a wet road only the front wing opens */
  car.partial = weather.wet > 0.3;
  const ahead = envAt(car.s + 140);
  if (!car.aeroOpen && v > 58 && car.thr > 0.95 && Math.abs(tr.k) < 1 / 650 && ahead > v * 0.98) car.aeroOpen = true;
  else if (car.aeroOpen && (car.brk > 0.02 || Math.abs(tr.k) > 1 / 450 || ahead < v * 0.9)) car.aeroOpen = false;
}

export { PH, kL, kD, aAcc, aBrk, envAt, gripAt, newWeather, GV, gearFor, car, pit, pitIn, pitOut, where, LANE, resetCar, launchCar, simStep };
