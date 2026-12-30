import { F1, clamp } from '../core.js';

/* ---------- the ending: the last metres of the last lap ----------
   A cut brings the car to the run-up to the last corner. It crosses the line, slowly for a moment, and then the race is over: it rolls out. ui/scroll.js begins
   and ends it, physics.js drives by it, the scene shows it (scene/ending-shots.js, scene/ending.js).
   on: it runs; t: seconds since the cut; line: seconds since the car crossed the line, -1 before that; run: counts the times it was shown.
   shot, last: the camera up to the line, and after it; slow: slow motion at the line. ?end=helmet,parked,fast in the address changes them, ?end=test shows buttons for it (ui/ending-test.js) */
const SHOTS = { chase: 'Behind the car', helmet: 'On the helmet', onboard: 'Above the airbox', tv: 'TV mix' }, LASTS = { rise: 'Crane', orbit: 'Around the car', parked: 'Parked' };
const wish = (new URLSearchParams(location.search).get('end') || '').split(','), pick = (of, other) => wish.find(w => w in of) || other;
const ending = F1.ending = { on: false, t: 0, line: -1, run: 0, shot: pick(SHOTS, 'tv'), last: pick(LASTS, 'parked'), slow: !wish.includes('fast'), brake: 0 };
const FROM = 3130, PARK = 335, ROLL = 55;     /* metres of the lap where it begins, and where the parked car stands; m/s of a car that rolls out */
const TEXT = 8.5;                             /* seconds after the line until the panel comes back */
const soft = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
function begin() { Object.assign(ending, { on: true, t: 0, line: -1 }); ending.run++; }
function end() { ending.on = false; ending.line = -1; }
/* the car crosses the line at v m/s */
function crossed(v) { if (ending.on && ending.line < 0) { ending.line = 0; ending.brake = v * v / 2 / PARK; } }
function endingStep(dt) { if (!ending.on) return; ending.t += dt; if (ending.line >= 0) ending.line += dt; }
/* the speed it may still have, h seconds after it drove v at place s */
function rollOut(s, v, h) {
  if (ending.line < 0) return Infinity;
  if (ending.last === 'parked') return s < PARK - 0.02 ? Math.sqrt(2 * ending.brake * (PARK - s)) : 0;
  return Math.max(ROLL, v - 6 * h);
}
/* how fast time runs, 1 as in life: slow while the car passes under the flag. L: length of the lap */
function tempo(s, L) {
  if (!ending.on || !ending.slow || F1.reduce) return 1;
  const d = s > L / 2 ? s - L : s;
  return 1 - 0.72 * soft(-50, -14, d) * (1 - soft(22, 75, d));
}

export { ending, SHOTS, LASTS, FROM, TEXT, begin, end, crossed, endingStep, rollOut, tempo };
