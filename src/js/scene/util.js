/* Small helpers shared by the 3D modules. */
import * as THREE from 'three';

export const V3 = THREE.Vector3;
export const clamp = (x, a, b) => (x < a ? a : x > b ? b : x), lerp = (a, b, t) => a + (b - a) * t;
export const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
/* track coordinates (x, y in metres, h height) to Three.js world space: y up, track y becomes -z */
export const W3 = (x, y, h = 0) => new V3(x, h, -y);
/* for signs and screens that lie just in front of a board: from far away the depth buffer cannot tell the two apart and they flicker, so
   the material is drawn a few of its steps closer to the camera */
export const onTop = m => { m.polygonOffset = true; m.polygonOffsetFactor = -1; m.polygonOffsetUnits = -4; return m; };
/* seeded random numbers, so textures, crowd, city and streaks look the same on every load.
   The scene modules share one sequence: building them in a different order changes the look. */
export function makeRnd(seed) {
  return () => (seed = seed * 16807 % 2147483647) / 2147483647;
}
/* bounding box [minX, minY, maxX, maxY] of a list of [x, y] points */
export const bbox = P => P.reduce((b, p) => [Math.min(b[0], p[0]), Math.min(b[1], p[1]), Math.max(b[2], p[0]), Math.max(b[3], p[1])], [1e9, 1e9, -1e9, -1e9]);
/* progress of all files together for the landing page: they are the first FILES of its way, building the scene is the rest (world.js). bytes: about how much there is in all,
   because a file is only known once it has begun, and some servers do not send the sizes */
export const FILES = 0.4;
export function filesProgress(bytes) {
  const files = new Map();
  return e => {
    if (e && e.target) files.set(e.target, e);
    const sum = k => [...files.values()].reduce((s, f) => s + (f[k] || 0), 0);
    window.F1.loading('Loading the car and the circuit', FILES * Math.min(1, sum('loaded') / Math.max(bytes, sum('total'))));
  };
}
/* a download that may be slow but not stuck: load(progress) starts it and returns its promise, which fails after `stall`
   milliseconds without new data, or after `most` in all */
export const download = (load, { progress = () => {}, stall = 10000, most = 45000 } = {}) => new Promise((ok, no) => {
  const fail = () => no(new Error('no answer in time')), all = setTimeout(fail, most); let wait = setTimeout(fail, stall);
  const end = f => v => { clearTimeout(all); clearTimeout(wait); f(v); };
  load(e => { clearTimeout(wait); wait = setTimeout(fail, stall); progress(e); }).then(end(ok), end(no));
});
