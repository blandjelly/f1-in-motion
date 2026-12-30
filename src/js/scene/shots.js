/* ---------- the cameras that travel with the car ----------
   p: position, t: target, in metres from the car (forwards, to its left, up); fov: vertical, in degrees. Plain data without
   imports: the Blender tools render every model of the surroundings from these cameras (specs/README.md there).
   at: a typical place on the lap, metres along the centre line; the renders use it. side: which way the picture is shifted to make
   room for the panel, as in F1.view.sides */
export const SHIFT = 0.17;   /* share of the width */
export const SHOTS = {
  start: { p: [5.9, -3.7, 1.1], t: [0.2, 0.25, 0.42], fov: 40, at: -8, side: -1 },
  launch: { p: [0.2, -8.8, 1.1], t: [0.05, 0, 0.45], fov: 40, at: 110, side: -1 },
  straight: { p: [-5.6, 0, 1.18], t: [8, 0, 0.8], fov: 62, at: 1700, side: 1 },
  braking: { p: [6.4, 2.6, 0.55], t: [-0.2, 0, 0.35], fov: 38, at: 2200, side: -1 },
  corners: { p: [-8.2, 0, 5.4], t: [5, 0, 0.2], fov: 50, at: 1060, side: 1 },
  power: { p: [0.4, -6.4, 2.7], t: [-0.5, 0, 0.4], fov: 38, at: 1370, side: -1 },
  rain: { p: [8.2, 2.5, 0.55], t: [-1.6, -0.2, 1], fov: 34, at: 1750, side: -1 },   /* close to the car: from far away the wet road flickers */
  reflex: { p: [-0.36, 0, 1.27], t: [14, 0, 0.62], fov: 72, at: -8, side: -1, grid: 1.9 },   /* about where the driver's eyes are; the page takes them from the car model. grid: height of the target on the grid, where the start lights have to be in the picture */
  finish: { p: [-10, -6, 4.2], t: [0, 0, 0.5], fov: 38, at: 360, side: -1 }      /* one moment of the turn around the car */
};
