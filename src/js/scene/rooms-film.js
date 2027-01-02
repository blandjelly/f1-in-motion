/* ---------- the views and the tour of the garage and the wind tunnel (rooms.js) ----------
   Plain data, also read by the page logic (ui/rooms.js), so it imports nothing.
   Camera places in car axes: nose +x, up +y, the driver's right +z, metres above the floor (in the garage the car stands 0.23 m higher).
   A view:  name, text        what the card says; fact: one line in larger type
            mark              the point of the car it is about, in the car's own axes: the button on the car, the end of the card's line, and what the lens focuses on
            spot              where its button sits while the whole car is on show, for a part that is hidden from there; left: its name stands on the left
            way               the camera: the first place is where it arrives; each other one is reached `move` seconds after it has waited `wait` seconds.
                              { p, t, fov }: camera, target, vertical field of view
            hold, move        how long the tour stays there, and how long it takes to come from the view before (MOVE when not given)
            act(s)            what the car does, s seconds after the camera has come: open (flaps: true, 'front'), turn (curvature the wheels are steered for), hot 0..1,
                              up 0..1 (the tunnel: on its way to the ceiling)
            inlets            only the air that goes into the car and out of it is drawn at full strength
            sharp             metres around the mark that are fully sharp; lamp: { p, aim, full } a work lamp for this view only
   sh: share of the width the picture is shifted by, to leave room for the card */
const lerp = (a, b, t) => a + (b - a) * t, sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };   /* not from util.js: that one needs Three.js */
const wave = (s, from, long) => s > from && (s - from) % (long * 2) < long;

/* where the camera rests, with the whole car in the picture */
export const HOME = { garage: { p: [4.95, 0.95, 2.05], t: [0.95, 0.68, 0], fov: 42, sh: -0.12 }, tunnel: { p: [3.9, 1.75, 6.6], t: [0.1, 0.72, 0], fov: 42, sh: 0.05 } };

export const PLACES = [
  { name: 'Front wing', text: 'The first part to meet the air. On the straights its flaps lie flat; before a corner they stand up again and press the nose down.', fact: 'Corner Mode and Straight Mode', mark: [2.62, 0.2, 0.42], hold: 5.2,
    way: [{ p: [4.25, 1.1, 1.75], t: [2.35, 0.45, 0.12], fov: 36 }, { wait: 0.6, move: 5, p: [4.2, 0.82, 0.95], t: [2.42, 0.42, 0.1], fov: 34 }], act: s => ({ open: wave(s, 0.5, 2) && 'front' }), sharp: 1.1 },
  { name: 'Front wheel and brake', text: 'Behind the spokes a carbon disc turns the speed of the car into heat. Every braking from 300 km/h makes it glow.', fact: 'More than 1,000 °C', mark: [1.7, 0.36, 0.93], hold: 4.8,
    way: [{ p: [3.0, 0.86, 2.15], t: [1.72, 0.6, 0.82], fov: 33 }, { wait: 0.2, move: 5, p: [2.5, 0.76, 2.1], t: [1.72, 0.6, 0.82], fov: 31 }], act: s => ({ turn: 0.085 * sstep(-1, 1, s), hot: sstep(0.3, 1.6, s) * (1 - 0.55 * sstep(3.2, 6.5, s)) }), sharp: 0.7 },
  { name: 'Halo', text: 'A titanium hoop around the driver’s head. It has to hold the weight of a double-decker bus.', fact: 'Holds about 12 tonnes', mark: [0.5, 0.9, 0.06], hold: 5,
    way: [{ p: [2.15, 1.22, 1.0], t: [0.12, 1.17, 0], fov: 36 }, { wait: 0.2, move: 5.4, p: [1.05, 1.27, 1.72], t: [0.1, 1.2, 0], fov: 34 }], act: s => ({ turn: 0.05 * Math.sin(Math.max(0, s) * 1.1) }), sharp: 0.9 },
  { name: 'Sidepod inlet', text: 'Air streams in here and cools the engine, the battery and the electronics. What is left over follows the bodywork to the rear.', fact: 'One inlet on each side', mark: [0.44, 0.62, 0.6], hold: 6.4,
    way: [{ p: [1.0, 1.2, 2.25], t: [-0.3, 0.78, 0.4], fov: 42 }, { wait: 1.1, move: 3.6, p: [1.55, 0.98, 1.12], t: [0.38, 0.86, 0.54], fov: 30 }], lamp: { p: [2.3, 1.9, 1.5], aim: [0.4, 0.85, 0.55], full: 9 }, sharp: 0.8 },
  { name: 'Floor and diffuser', text: 'Under the car the air speeds up and sucks it onto the road. This is where most of the grip in fast corners comes from.', fact: 'Downforce for very little drag', mark: [-2.3, 0.2, 0.3], spot: [-0.75, 0.14, 0.78], left: true, hold: 5, move: 4.6,
    way: [{ p: [-2.98, 0.46, 0.85], t: [-2.1, 0.45, 0.05], fov: 58 }, { wait: 0.2, move: 5.2, p: [-3.02, 0.36, 0], t: [-2, 0.5, 0], fov: 66 }], lamp: { p: [-3.05, 0.95, 1.15], aim: [-2.2, 0.3, 0], full: 22 }, sharp: 0.9 },
  { name: 'Rear wing', text: 'In corners it presses the rear wheels onto the road. On the straights it opens, lets the air through, and the car runs free.', fact: 'Opens on every long straight', mark: [-2.35, 0.9, 0], spot: [-2.45, 0.95, 0.5], hold: 9, move: 3.4,
    way: [{ p: [-3.3, 1.72, 1.45], t: [-2.1, 1.04, 0], fov: 46 }, { wait: 1.4, move: 5.2, p: [-0.5, 1.55, 1.75], t: [-2.2, 1.0, 0], fov: 42 }], act: s => ({ open: wave(s, 1.4, 2.4) }), sharp: 1 }
];
export const TUNNEL_VIEWS = [
  { name: 'Wind tunnel', text: 'Here the road and the air move, and the car stands still. Smoke makes the wind visible.', mark: [0.2, 0.62, 0.75], whole: true, hold: 9,
    way: [{ p: [2.2, 1.55, 7.2], t: [0, 0.72, 0], fov: 40 }, { wait: 0, move: 12, p: [0.4, 1.35, 6.5], t: [0, 0.68, 0], fov: 40 }], sh: 0.05 },
  { name: 'Nose and front wing', text: 'The air meets the nose and slows down, then races through the gap under the front wing. The yellow and red lines there are what pulls the nose down.', mark: [2.78, 0.07, 0.42], hold: 5, move: 3.6,
    way: [{ p: [5.7, 0.62, 2.35], t: [1.9, 0.42, 0.05], fov: 35 }, { wait: 0, move: 6.5, p: [4.45, 0.24, 1.85], t: [2.3, 0.3, 0.1], fov: 35 }] },
  { name: 'Air for cooling', text: 'Some of the air goes into the car: through the sidepods to the radiators, and through the airbox above the helmet to the engine.', mark: [0.44, 0.62, 0.6], hold: 6.4,
    inlets: true,
    way: [{ p: [3.5, 1.45, 2.5], t: [0.4, 0.68, 0.1], fov: 36 }, { wait: 0.2, move: 5.5, p: [2.35, 1.25, 1.7], t: [0.2, 0.74, 0.2], fov: 38 }] },
  { name: 'Over the car', text: 'Over the cover to the rear wing, around the sidepods to the diffuser: the whole body guides the air to the rear.', mark: [-0.9, 0.85, 0.1], hold: 5,
    way: [{ p: [3.0, 3.3, 3.5], t: [-0.7, 0.5, 0], fov: 42 }, { wait: 0, move: 7, p: [1.2, 3.7, 3.4], t: [-0.9, 0.5, 0], fov: 42 }] },
  { name: 'The wake', text: 'Wing and diffuser throw the air upwards, and that presses the car down. The slow blue air behind it is the drag.', mark: [-2.5, 0.85, 0.3], hold: 5, move: 4.8,
    way: [{ p: [-7.2, 1.45, 3.4], t: [-1.2, 0.8, 0], fov: 40 }, { wait: 0, move: 7, p: [-6.7, 1.7, 2.6], t: [-1.1, 0.8, 0], fov: 40 }] },
  { name: 'On the ceiling', text: 'The air presses harder than the car weighs. At this speed it could drive upside down on the ceiling.', mark: [0, 0.5, 0.6], ceiling: true, hold: 8, move: 5.6,
    way: [{ p: [5.4, 1.35, 4.9], t: [0, 1.5, 0], fov: 48 }, { wait: 0.2, move: 4.2, p: [4.7, 1.75, 4.1], t: [0.1, 4.55, 0], fov: 50 }], sh: 0.05, act: s => ({ up: sstep(0.3, 4.3, s) }) }
];

/* on: which room; time: seconds; move: how many of them the camera needs to come from the view before (none: a cut); light(t, k): of lamp k, from the tail of
   the car (garage) or from the nozzle (tunnel); speed(t): share of 300 km/h; colours(t): 0 white smoke, 1 coloured by speed */
const on = (t, k, first, step) => { const a = t - first - k * step; return a < 0 ? 0 : a < 0.05 ? 0.7 : a < 0.12 ? 0.15 : sstep(0.1, 0.5, a); };   /* a lamp that flashes once before it burns */
const off = (t, k, first, step) => 1 - sstep(first + k * step, first + 0.22 + k * step, t);
const opening = { name: '', way: [{ p: [1.75, 1.12, 1.35], t: [0.1, 1.05, 0], fov: 30 }, { wait: 1.1, move: 8.6, ...HOME.garage }], mark: [0.3, 0.7, 0], sharp: 2.6, sh: -0.12 };
export const MOVE = 3.1;   /* seconds from one view to the next in the tour */
const stop = (on, view) => ({ on, view, move: view.move || MOVE, time: (view.move || MOVE) + view.hold });
export const FILM = [
  { on: 'garage', time: 12.4, view: opening, light: (t, k) => on(t, k, 1.1, 0.95), title: (t, tour) => sstep(6.2, 7.6, t) * (tour ? 1 - sstep(11.3, 12.2, t) : 1) },
  ...PLACES.map(view => stop('garage', view)),
  { on: 'garage', time: 1.7, view: { name: '', stay: true }, light: (t, k) => off(t, 3 - k, 0.1, 0.28) },
  { on: 'tunnel', time: 12, view: TUNNEL_VIEWS[0], light: (t, k) => on(t, k, 0.5, 0.45), speed: t => sstep(2.2, 9, t), colours: t => sstep(7.6, 9.6, t) },
  ...TUNNEL_VIEWS.slice(1).map(view => ({ ...stop('tunnel', view), speed: () => 1, colours: () => 1 })),
  { on: 'tunnel', time: 1.9, view: { name: '', stay: true }, light: (t, k) => off(t, k, 0.1, 0.3), speed: () => 1, colours: () => 1 },
  { on: null, time: 1e9 }
];
export const startOf = room => { let t = 0; for (const s of FILM) { if (s.on === room) return t; t += s.time; } return 0; };
