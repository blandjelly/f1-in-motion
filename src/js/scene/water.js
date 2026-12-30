import * as THREE from 'three';
import { clamp, lerp, makeRnd } from './util.js';

/* ---------- where the water lies ----------
   A picture that repeats: 0 is the highest place of the road, 1 the lowest, and every value covers the same area. So a threshold t puts a share of 1 - t of the
   road under water. Rounded shores of all sizes: a few octaves of smooth noise whose places are shifted by another noise. */
const SIZE = 512;
export function waterPicture(aniso) {
  const rnd = makeRnd(411), TAU = Math.PI * 2;
  const layer = m => {   /* smooth noise that repeats after m cells: at each corner a slope of its own */
    const g = Float32Array.from({ length: m * m }, () => rnd() * TAU), X = g.map(Math.cos), Y = g.map(Math.sin), soft = t => t * t * t * (t * (t * 6 - 15) + 10), wrap = i => ((i % m) + m) % m;
    return (u, v) => {
      const x = u * m, y = v * m, i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, at = (p, q) => { const k = wrap(j + q) * m + wrap(i + p); return X[k] * (a - p) + Y[k] * (b - q); }, s = soft(a);
      return lerp(lerp(at(0, 0), at(1, 0), s), lerp(at(0, 1), at(1, 1), s), soft(b));
    };
  };
  const warpX = layer(4), warpY = layer(4), octaves = [[3, 1], [6, 0.55], [12, 0.26], [25, 0.1], [51, 0.035]].map(([m, much]) => [layer(m), much]);
  const deep = new Float32Array(SIZE * SIZE);
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
    const u = x / SIZE, v = y / SIZE, p = u + warpX(u, v) * 0.11, q = v + warpY(u, v) * 0.11; let sum = 0;
    for (const [f, much] of octaves) sum += f(p, q) * much;
    deep[y * SIZE + x] = sum;
  }
  /* from heights to shares of the area */
  const BINS = 4096, low = deep.reduce((a, b) => Math.min(a, b)), high = deep.reduce((a, b) => Math.max(a, b)), bin = d => clamp(Math.floor((d - low) / (high - low) * BINS), 0, BINS - 1), below = new Float32Array(BINS);
  for (const d of deep) below[bin(d)]++;
  for (let k = 1; k < BINS; k++) below[k] += below[k - 1];
  const t = new THREE.DataTexture(Uint8Array.from(deep, d => below[bin(d)] / deep.length * 255), SIZE, SIZE, THREE.RedFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = aniso; t.needsUpdate = true;
  return t;
}
