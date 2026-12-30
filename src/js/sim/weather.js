import { F1, clamp } from '../core.js';

/* ---------- the weather ----------
   wet: how wet the ground is, rain: how hard it rains, both 0 to 1; the car, its tyres and the picture all follow these two. on: it rains, or has just begun to.
   It rains from the pit stop to the end of Rain. It begins under the cut that brings the car into the pit lane (pitIn() in physics.js), so when the car leaves its box
   the road is wet. ui/scroll.js decides the rest, always where nobody sees a jump: under the dark wipe of a cut, or high up on the way to Eras. ?rain=1 in the address makes every chapter wet, for tests and pictures. */
const always = new URLSearchParams(location.search).get('rain') === '1';
const SOAK = 6.2, FIRST = 2.5;   /* seconds until the road is wet, and until it rains as hard as it will */
const weather = F1.weather = { wet: always ? 1 : 0, rain: always ? 1 : 0, on: always, always };
let since = always ? SOAK : 0;
const soft = x => { const t = clamp(x, 0, 1); return t * t * (3 - 2 * t); };
/* now: at once; without it the rain begins with the first drops */
function setRain(on, now) { if (always) return; weather.on = on; since = on && now ? SOAK : 0; }
/* climb: how far the camera is on its way from Rain (0) to Eras (1). The rain ends early on it, the road is dry before the car is out of sight */
function weatherStep(dt, climb) {
  if (always) return;
  if (weather.on) since = Math.min(SOAK, since + dt);
  weather.rain = soft(since / FIRST) * soft((0.5 - climb) / 0.4);
  weather.wet = soft(since / SOAK) * soft((0.68 - climb) / 0.45);
}
/* what the car makes of it. GRIP: a wet lap takes about 116% of a dry one, which is where intermediates belong. TREAD: litres of water a second that one
   intermediate moves aside at 300 km/h; Pirelli says 35 to 40, others 30 */
const GRIP = 0.77, TREAD = 35;
const gripIn = wet => 1 + (GRIP - 1) * wet, waterOut = v => 4 * TREAD * (v * 3.6 / 300) * weather.wet;

export { weather, setRain, weatherStep, gripIn, waterOut };
