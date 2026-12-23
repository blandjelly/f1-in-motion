/* ---------- where everything in the pit lane stands ----------
   Plain data, also read by the Blender scripts (specs/layout.json is made from it), so it imports nothing.
   Metres from the middle of our pit box: +x the way the car drives, +y up, +z towards the garages. yaw turns around y; a model's
   front faces +z at yaw 0. The pit lane is flat and straight here, so the same axes serve the whole building. */
const PI = Math.PI;

/* the shot of the Pit stop chapter: position, target, vertical field of view, share of the width the picture is shifted by.
   wait: where the camera stands while the car comes down the lane */
export const CAMERA = { wait: [-9.5, 1.9, -5.4], p: [-5.6, 6.4, -7.2], t: [0.5, 0.8, 1.9], fov: 46, shift: 0.17 };

/* zones across the lane (z): track wall, pit wall platform, fast lane, boxes, apron, garage fronts */
export const ZONES = { wall: -8.5, lane: -4.5, box: 4.5, front: 8.5, back: 16.5 };
export const MODULE = 12;                 /* width of one garage module */
export const FIRST = -4;                  /* x of the module at the left edge of our three: they stand at -4, 8 and 20 */
export const BUILDING = [-454, 134];      /* the building's reach along x, 49 modules; about where the old one stood, see trackside.js */

const trolleys = [{ x: 9.2, z: 6.6, yaw: PI * 0.95 }, { x: -7.0, z: 6.8, yaw: PI * 1.06 }];
const garages = [0, 1, 2].map(k => ({ x: FIRST + MODULE * k, z: ZONES.front, yaw: PI }));

/* the first entry of a list is the one the control renders use */
export const SLOTS = {
  garage_near: garages,
  garage_far: [],                         /* every other module of the building, filled in by pit-lane.js */
  garage_kit: garages,
  gantry: [{ x: 0, z: 5.6, yaw: PI }],
  jack_front: [{ x: 2.7, z: 0, yaw: -PI / 2 }],
  jack_rear: [{ x: -2.35, z: 0, yaw: PI / 2 }],
  /* tyres in their blankets lie on their sides: four stacks of four on the ground, two stacks of three on each trolley */
  wheel_blanket: [...[[4.6, 5.5], [5.5, 5.9], [-3.6, 5.4], [-4.5, 5.8]].flatMap(([x, z], k) => [0, 1, 2, 3].map(n => ({ x, y: 0.40 * n, z, yaw: k * 0.7 + n * 0.3 }))),
    ...trolleys.flatMap((t, k) => [-0.41, 0.41].flatMap(d => [0, 1, 2].map(n => ({ x: t.x + Math.sin(t.yaw) * d, y: 0.21 + 0.40 * n, z: t.z + Math.cos(t.yaw) * d, yaw: k + n * 0.4 + d }))))],
  wheel_trolley: trolleys,
  wheel_gun: [],                          /* in the hands of the crew */
  helmet: [],                             /* on the heads of the crew */
  pit_wall_stand: [{ x: 6, z: -7.1, yaw: 0 }],
  pit_wall_rail: []                       /* every 4 m along the platform, filled in by pit-lane.js */
};

/* the crew: where each person stands, what they look at, their role. Wheels are at x 1.7 / -1.7, z 0.8. The clips are made for these
   places (track model/lib/crew.py): the people at the wheels face the car squarely */
const wheels = [[1.7, 1], [1.7, -1], [-1.7, 1], [-1.7, -1]].flatMap(([x, s]) => {
  const out = Math.sign(x);               /* the old wheel leaves towards the end of the car, the new one waits on the inside */
  return [
    { role: 'gun', x, z: s * 2.05, tx: x, tz: 0 },
    { role: 'off', x: x + out * 0.75, z: s * 1.8, tx: x + out * 0.75, tz: 0 },
    { role: 'on', x: x - out * 0.8, z: s * 1.95, tx: x - out * 0.8, tz: 0 }
  ];
});
export const CREW = [
  ...wheels,
  { role: 'jack', x: 4.45, z: 0, tx: 0, tz: 0 }, { role: 'jack', x: -4.1, z: 0, tx: 0, tz: 0 },
  { role: 'hold', x: 0, z: 1.3, tx: 0, tz: 0 }, { role: 'hold', x: 0, z: -1.3, tx: 0, tz: 0 }
];
