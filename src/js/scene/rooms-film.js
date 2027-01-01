/* ---------- the views and the film of the test of the garage and the wind tunnel (rooms.js) ----------
   p, t: camera and target in car axes: nose +x, up +y, the driver's right +z; fov: vertical. While a view is held the camera drifts to `to`, its target to
   `aim`, its lens to `zoom`. sh: share of the width the picture is shifted by; dim: how bright the room is; tail: the work lamp behind the car. act(t): what the car does, t seconds after the camera has come. In the garage the car stands 0.23 m higher */
const lerp = (a, b, t) => a + (b - a) * t, sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };   /* not from util.js: the page logic reads this file too, and it has no Three.js */

const wave = (t, from = 0.4, long = 3) => t > from && (t - from) % (long * 2) < long;
export const PLACES = [
  { name: 'Front wing', text: 'The first part to meet the air. In Straight Mode its flaps lie flat, and back up before the corner.', p: [4.3, 1.15, 1.75], to: [4.15, 1.0, 1.35], t: [2.4, 0.5, 0.1], fov: 38, act: t => ({ open: wave(t, 0.3, 2) && 'front' }) },
  { name: 'Front wheel and brake', text: 'Behind the rim a carbon disc turns 300 km/h into heat of more than 1,000 °C.', p: [2.75, 0.8, 2.3], to: [2.4, 0.75, 2.4], t: [1.66, 0.6, 0.75], fov: 34, act: t => ({ turn: -0.085 * sstep(0, 1.2, t), hot: t > 0.6 }) },
  { name: 'Halo and cockpit', text: 'A titanium hoop that has to hold about 12 tonnes, as much as a double-decker bus. Below it: a wheel full of switches.', p: [1.15, 1.95, 1.3], to: [0.9, 2.05, 1.05], t: [0.12, 0.98, 0], fov: 40, act: t => ({ turn: 0.06 * Math.sin(t * 1.5) }) },
  { name: 'Sidepod', text: 'The inlet feeds the radiators; the bodywork behind it is shaped to guide the air to the rear.', p: [1.7, 1.2, 2.3], to: [1.1, 1.25, 2.45], t: [-0.35, 0.75, 0.4], fov: 42 },
  { name: 'Floor and diffuser', text: 'The air under the car speeds up and sucks it to the road: downforce that costs very little drag.', p: [-3.0, 0.42, 1.9], to: [-3.05, 0.34, 1.6], t: [-2.2, 0.5, 0], fov: 50, tail: 1 },
  { name: 'Rear wing', text: 'On the straights it opens and lets the air through.', p: [-3.55, 1.75, 1.5], to: [-3.6, 1.65, 1.15], t: [-1.9, 1.0, 0], fov: 46, act: t => ({ open: wave(t, 0.3, 2) }) },
  { name: 'Power unit', text: 'Under the cover: a 1.6-litre V6 turbo, the battery and the electric motor.', p: [-1.5, 1.95, 2.4], to: [-0.9, 2.0, 2.45], t: [-0.75, 0.7, 0], fov: 46, dim: 0.22, act: () => ({ xray: 1 }) }
];
export const TUNNEL_VIEWS = [
  { name: 'Wind tunnel', text: 'Here the road and the air move, and the car stands still.', p: [1.4, 1.5, 7.3], to: [0.3, 1.4, 6.9], t: [0, 0.62, 0], fov: 40, sh: 0, air: true },
  { name: 'From the front', text: 'The nose and the front wing split the air: some over the car, some under it.', p: [6.9, 1.35, 3.1], to: [6.5, 1.2, 2.5], t: [0.6, 0.6, 0], fov: 38, air: true },
  { name: 'Over the car', text: 'Smoke shows where the air goes: over the cover to the rear wing, around the sidepods to the diffuser.', p: [3.1, 3.5, 3.4], to: [1.6, 3.7, 3.3], t: [-0.9, 0.5, 0], fov: 42, air: true },
  { name: 'The wake', text: 'Wing and diffuser throw the air upwards, and that pushes the car down.', p: [-7.4, 1.5, 3.2], to: [-7.0, 1.7, 2.5], t: [-0.9, 0.8, 0], fov: 40, air: true }
];
const OPENING = { p: [5.7, 0.6, 2.3], to: [4.9, 0.85, 2.0], t: [0.9, 0.7, 0], aim: [1.0, 0.68, 0], fov: 42, sh: -0.14 };
const EYES = { p: [-0.36, 1.27, 0], t: [14, 0.62, 0], fov: 72, sh: -0.17 };   /* as `onboard` in car-model.js */
const mix = (a, b, f) => a.map((x, i) => lerp(x, b[i], f));
/* into the cockpit: from behind and above forward over the engine cover */
const into = (a, b, f) => { const via = { p: [-4.6, 2.4, 0], t: [6, 0.8, 0] }, g = sstep(0, 0.6, f), k = sstep(0.4, 1, f); return { p: mix(mix(a.p, via.p, g), b.p, k), t: mix(mix(a.t, via.t, g), b.t, k), fov: lerp(a.fov, b.fov, k), sh: lerp(a.sh, b.sh, f) }; };

/* on: which room; time: seconds; move: how many of them the camera needs to come from the view before (none: a cut); light(t, k): of lamp k, from the tail of
   the car (garage) or from the nozzle (tunnel); speed(t): share of 300 km/h; colours(t): 0 white smoke, 1 coloured by speed */
const on = (t, k, first, step) => { const a = t - first - k * step; return a < 0 ? 0 : a < 0.05 ? 0.7 : a < 0.12 ? 0.15 : sstep(0.1, 0.5, a); };   /* a lamp that flashes once before it burns */
export const FILM = [
  { on: 'garage', time: 12, view: OPENING, light: (t, k) => on(t, k, 1.2, 0.85), title: t => sstep(5, 6.4, t) * (1 - sstep(11, 11.9, t)) },
  ...PLACES.map((view, k) => ({ on: 'garage', time: k === 6 ? 6.5 : 6, view, move: 1.9 })),
  { on: 'garage', time: 1.8, view: { ...PLACES[6], name: '', text: '', act: null, p: PLACES[6].to, to: undefined }, light: (t, k) => 1 - sstep(0.2 + k * 0.25, 0.4 + k * 0.25, t) },
  { on: 'tunnel', time: 11, view: TUNNEL_VIEWS[0], light: (t, k) => on(t, k, 0.5, 0.45), speed: t => sstep(2.6, 10.5, t), colours: () => 0 },
  { on: 'tunnel', time: 7, view: TUNNEL_VIEWS[1], move: 2.6, speed: () => 1 },
  { on: 'tunnel', time: 8, view: TUNNEL_VIEWS[2], move: 2.6, speed: () => 1, colours: t => sstep(3, 4.6, t) },
  { on: 'tunnel', time: 8, view: TUNNEL_VIEWS[3], move: 3, speed: () => 1, colours: () => 1 },
  { on: 'tunnel', time: 5, view: EYES, move: 3.8, into, speed: t => 1 - sstep(0.5, 4.6, t), colours: t => 1 - sstep(0, 2, t) },
  { on: null, time: 1e9 }
];
