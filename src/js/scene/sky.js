import * as THREE from 'three';
import { makeRnd } from './util.js';

/* ---------- night sky, haze and the ground plane, in both graphics modes ----------
   The sky glows over the city, most in the west where the towers are. The haze has the colour of the sky behind it, so what is far away
   sinks into the sky instead of standing in front of it cut out in black. It lies on the ground: `layer` metres up it is a third as thick,
   and the tops of the towers stay clearer than their feet. The shaders are in the two kits. */
export const SKY = { low: [0.21, 0.13, 0.105], mid: [0.035, 0.05, 0.11], top: [0.006, 0.01, 0.028], west: 0.3, cloud: [0.105, 0.078, 0.07] };
export const AIR = { density: 0.00095, layer: 130, from: 160 };      /* from: metres without haze, so that the track stays clear */

/* clouds as a grey picture that repeats without a seam */
export function cloudPicture(aniso) {
  const S = 512, rnd = makeRnd(91), c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d'), d = g.createImageData(S, S), sum = new Float32Array(S * S);
  for (let n = 4, share = 1; n <= 128; n *= 2, share *= 0.55) {
    const grid = Float32Array.from({ length: n * n }, rnd), step = S / n, ease = t => t * t * (3 - 2 * t);
    for (let y = 0; y < S; y++) { const v = y / step, j = Math.floor(v), b = ease(v - j), r0 = j * n, r1 = (j + 1) % n * n; for (let x = 0; x < S; x++) { const u = x / step, i = Math.floor(u), a = ease(u - i), k = (i + 1) % n; sum[y * S + x] += share * ((grid[r0 + i] * (1 - a) + grid[r0 + k] * a) * (1 - b) + (grid[r1 + i] * (1 - a) + grid[r1 + k] * a) * b); } }
  }
  for (let i = 0; i < S * S; i++) { const v = Math.min(1, Math.max(0, (sum[i] / 2.2 - 0.42) * 3)); d.data.set([v * 255, v * 255, v * 255, 255], i * 4); }
  g.putImageData(d, 0, 0);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso; return t;
}

/* a soft cloud as a grey picture that repeats, for puffs of smoke and water in the two kits; they share one */
let puff = null;
export function puffPicture() {
  if (puff) return puff;
  const size = 128, c = document.createElement('canvas'), g = c.getContext('2d'), img = g.createImageData(size, size), rnd = makeRnd(77); c.width = c.height = size;
  const grid = [4, 8, 16, 32].map(m => ({ m, v: Float32Array.from({ length: m * m }, rnd) })), smooth = t => t * t * (3 - 2 * t);
  const noise = (x, y) => grid.reduce((sum, { m, v }, k) => { const u = x * m, w = y * m, i = Math.floor(u), j = Math.floor(w), f = smooth(u - i), h = smooth(w - j), at = (a, b) => v[(b % m) * m + a % m]; return sum + 0.5 ** (k + 1) * ((at(i, j) * (1 - f) + at(i + 1, j) * f) * (1 - h) + (at(i, j + 1) * (1 - f) + at(i + 1, j + 1) * f) * h); }, 0);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) img.data.set([255 * noise(x / size, y / size), 0, 0, 255], (y * size + x) * 4);
  g.putImageData(img, 0, 0);
  puff = new THREE.CanvasTexture(c); puff.wrapS = puff.wrapT = THREE.RepeatWrapping;
  return puff;
}

export function addSky(scene, M, kit, T) {
  const sky = new THREE.Mesh(new THREE.SphereGeometry(6000, 32, 16), kit.sky(T.clouds));
  sky.renderOrder = -1;
  scene.add(sky);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(16000, 16000), M.grass);
  ground.rotation.x = -Math.PI / 2; ground.position.y = -0.06; ground.receiveShadow = true;
  scene.add(ground);
  return { sky, ground };
}
