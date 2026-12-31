import { F1 } from '../core.js';
import { N, kap, ds, cum, L, idxAt } from './track.js';
import { PH, car, pit } from './physics.js';

/* ---------- the ghosts of Eras: cars of other years on the same lap ----------
   The speeds of a ghost's flying lap are worked out once, with the rules of physics.js (which stays the page's own car and knows nothing of this). After that
   the ghost only looks up where it is after a time. It starts beside the page's car and touches neither laps nor times.
   The data are estimates: mass with the driver and a little fuel, power in watts; ClA and CdA were chosen so that the lap stands to that of 2026 as the
   pole laps in Monaco do (1950 1.60, 1986 1.15, 2004 1.03 times as long). No source gives the downforce of these cars. drive: the share of the grip that
   the driven wheels can use at low speed. box: gears and revs of an engine that has its own sound (audio/drivetrain.js), an estimate too. */
const HP = 745.7;
const CARS = {
  1950: { m: 815, P: 350 * HP, ClA: 0, CdA: 0.75, mu: 0.95, drive: 0.55 },
  1986: { m: 635, P: 1300 * HP, ClA: 2.6, CdA: 1.35, mu: 1.40, drive: 0.6 },
  2004: { m: 625, P: 900 * HP, ClA: 3.2, CdA: 1.20, mu: 1.52, drive: 0.64, box: { gears: [105, 145, 186, 228, 270, 312, 352], revs: 19000, low: 6500, cut: 0.025 } },
  2026: PH   /* the page's own car, to compare with */
};
const VMAX = 110, BRK = 0.9;
/* the car drives its flying lap: v, the speed at every point of the racing line, and T, the time until there; T[N] is the lap time; load, the share of the engine's force it needs there, 0 when it brakes */
function lapOf({ m, P, ClA, CdA, mu, drive = PH.trac / PH.mu }) {
  const kL = 0.5 * PH.rho * ClA / m, kD = 0.5 * PH.rho * CdA / m, v = new Float64Array(N + 1), T = new Float64Array(N + 1);
  const acc = u => Math.max(0, Math.min(mu * (drive * PH.g + 0.45 * kL * u * u), P / (m * u)) - kD * u * u), brake = u => mu * (PH.g + kL * u * u) + kD * u * u;
  for (let i = 0; i < N; i++) { const a = Math.abs(kap[i]), k = mu * kL; v[i] = a <= k ? VMAX : Math.min(VMAX, Math.sqrt(mu * PH.g / (a - k))); }
  for (let k = 2 * N - 1; k >= 0; k--) { const i = k % N, u = v[(i + 1) % N]; v[i] = Math.min(v[i], Math.sqrt(u * u + 2 * BRK * brake(u) * ds[i])); }
  for (let k = 0; k < 2 * N; k++) { const i = k % N, j = (i + 1) % N; v[j] = Math.min(v[j], Math.sqrt(v[i] * v[i] + 2 * acc(v[i]) * ds[i])); }
  v[N] = v[0];
  for (let i = 0; i < N; i++) T[i + 1] = T[i] + 2 * ds[i] / (v[i] + v[i + 1]);
  const load = Float64Array.from(ds, (d, i) => { const a = (v[i + 1] ** 2 - v[i] ** 2) / (2 * d), drag = kD * v[i] ** 2; return a < -1.5 ? 0 : Math.min(1, Math.max(0.15, (a + drag) / (acc(v[i]) + drag))); });
  return { v, T, load, time: T[N], top: Math.max(...v) * 3.6 };
}
const laps = {}, lap = year => (laps[year] ??= lapOf(CARS[year]));
const speedAt = (l, s) => { const [i, f] = idxAt(s); return l.v[i] + (l.v[i + 1] - l.v[i]) * f; }, timeAt = (l, s) => { const [i, f] = idxAt(s); return l.T[i] + (l.T[i + 1] - l.T[i]) * f; };
/* the place at a time of the lap */
function placeAt({ T }, t) {
  let lo = 0, hi = N;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (T[m] <= t) lo = m; else hi = m; }
  return cum[lo] + (t - T[lo]) / (T[lo + 1] - T[lo]) * ds[lo];
}

/* on: a ghost has been called. going: it drives; before that it waits for the page's car to be at racing speed (it may stand on the grid or in the pit lane).
   s, v: its place on the lap and its speed; far: metres driven since the start; gap, late: how far it is behind the page's car, in metres and in seconds, as in the timing of a race:
   the time since the page's car was where the ghost is now. Both are negative when the ghost is in front */
const ghost = F1.ghost = { on: false, going: false, year: 0, s: 0, v: 0, far: 0, gap: 0, late: 0, t: 0 };
let from = 0, begun = 0, last = 0, driven = 0, trace = [], mark = 0;
const EVERY = 0.1;   /* seconds between two notes in the trace of the page's car, [time, metres] */
function callGhost(year) { Object.assign(ghost, { on: true, going: false, year, far: 0, gap: 0, late: 0, t: 0 }); }
function dismissGhost() { ghost.on = ghost.going = false; }
function ghostStep(dt) {
  if (!ghost.on) return;
  if (car.mode !== 'race' || pit.on) { ghost.going = false; return; }
  const l = lap(ghost.year);
  let d = car.s - last; if (d < -L / 2) d += L; else if (d > L / 2) d -= L;
  last = car.s;
  if (ghost.going && Math.abs(d) > car.v * dt * 1.5 + 15) ghost.going = false;   /* the page's car has been put somewhere else */
  if (!ghost.going) {
    if (car.v < 0.8 * speedAt(lap(2026), car.s)) return;
    Object.assign(ghost, { going: true, s: car.s, v: speedAt(l, car.s), far: 0, gap: 0, late: 0, t: 0 });
    from = car.s; begun = timeAt(l, from); driven = 0; trace = [[0, 0]]; mark = 0;
    return;
  }
  driven += d; ghost.t += dt;
  const t = begun + ghost.t, n = Math.floor(t / l.time), s = placeAt(l, t - n * l.time);
  Object.assign(ghost, { s, v: speedAt(l, s), far: n * L + s - from }); ghost.gap = driven - ghost.far;
  if (ghost.t - trace.at(-1)[0] >= EVERY) trace.push([ghost.t, driven]);
  if (ghost.gap >= 0) {
    while (mark < trace.length - 1 && trace[mark + 1][1] <= ghost.far) mark++;
    const [t0, d0] = trace[mark], [t1, d1] = trace[mark + 1] || [ghost.t, driven];
    ghost.late = ghost.t - (t0 + (t1 - t0) * (d1 > d0 ? (ghost.far - d0) / (d1 - d0) : 1));
  } else { const u = from + driven, k = Math.floor(u / L); ghost.late = k * l.time + timeAt(l, u - k * L) - t; }
}

/* the ghost's dashboard, for its sound: the same fields as `car` of physics.js */
const dash = { v: 0, gear: 1, rpm: 0, thr: 0, brk: 0, aL: 0, mode: 'race', ers: 'Hold', light: false };
function ghostDash() {
  const { gears, revs, low } = CARS[ghost.year].box, kmh = ghost.v * 3.6, g = gears.findIndex(x => kmh < x * 0.975), thr = lap(ghost.year).load[idxAt(ghost.s)[0]];
  const gear = g < 0 ? gears.length : g + 1;
  return Object.assign(dash, { v: ghost.v, gear, rpm: Math.max(low, revs * kmh / gears[gear - 1]), thr, brk: thr ? 0 : 1 });
}

export { CARS, ghostDash, lap, ghost, callGhost, dismissGhost, ghostStep };
