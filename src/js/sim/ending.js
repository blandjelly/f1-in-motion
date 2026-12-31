import { F1, clamp } from '../core.js';

/* ---------- the ending: the last metres of the last lap ----------
   A cut brings the car to the run-up to the last corner. It crosses the line, slowly for a moment, and then the race is over: it brakes and stands on the straight.
   ui/scroll.js begins and ends it, physics.js drives by it, the scene shows it (scene/ending-shots.js, scene/ending.js).
   on: it runs; line: seconds since the car crossed the line, -1 before that; run: counts the times it was shown; brake: m/s² of the last braking;
   bursts: fireworks that burst, and fountains of sparks that went off (jet: true), since the sound last looked, see scene/fireworks.js and scene/fountains.js */
const ending = F1.ending = { on: false, line: -1, run: 0, brake: 0, bursts: [] };
const FROM = 3130, PARK = 335;                /* metres of the lap where it begins, and where the car stands in the end */
const TEXT = 8.5;                             /* seconds after the line until the panel comes back */
const soft = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
function begin() { Object.assign(ending, { on: true, line: -1 }); ending.run++; }
function end() { ending.on = false; ending.line = -1; }
/* the car crosses the line at v m/s; true when that ends the race */
function crossed(v) { if (!ending.on || ending.line >= 0) return false; ending.line = 0; ending.brake = v * v / 2 / PARK; return true; }
function endingStep(dt) { if (ending.on && ending.line >= 0) ending.line += dt; }
/* the speed it may still have at place s */
const rollOut = s => (ending.line < 0 ? Infinity : s < PARK - 0.02 ? Math.sqrt(2 * ending.brake * (PARK - s)) : 0);
/* how fast time runs, 1 as in life: slow while the car passes under the flag. L: length of the lap */
function tempo(s, L) {
  if (!ending.on || F1.reduce) return 1;
  const d = s > L / 2 ? s - L : s;
  return 1 - 0.72 * soft(-50, -14, d) * (1 - soft(22, 75, d));
}

export { ending, FROM, TEXT, begin, end, crossed, endingStep, rollOut, tempo };
