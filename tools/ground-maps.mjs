// Makes the picture of dirt for the ground, src/assets/grime.webp and the smaller grime_lite.webp. It repeats without a seam.
//   red    stains: cloudy, from large to small
//   green  cracks, some of them filled with tar; 0 where there is none
//   blue   where paint chips off first: fine and ragged
// Red and blue are spread evenly from 0 to 1, so "more than 0.9" is always a tenth of the area. The shaders that read it are ground() in
// src/js/scene/kit.js and asphalt() in src/js/ultra/surfaces.js.
// Usage: node tools/ground-maps.mjs
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const out = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src', 'assets'), S = 1024;
let seed = 5; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const mod = (a, n) => ((a % n) + n) % n, lerp = (a, b, t) => a + (b - a) * t, fade = t => t * t * t * (t * (t * 6 - 15) + 10), step = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/* gradient noise with n cells across the picture, as a function of the place, 0..1 on both axes */
function noise(n) {
  const g = Array.from({ length: n * n }, () => { const a = rnd() * Math.PI * 2; return [Math.cos(a), Math.sin(a)]; });
  return (x, y) => {
    x *= n; y *= n; const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, at = (a, b) => { const q = g[mod(j + b, n) * n + mod(i + a, n)]; return q[0] * (u - a) + q[1] * (v - b); };
    return lerp(lerp(at(0, 0), at(1, 0), fade(u)), lerp(at(0, 1), at(1, 1), fade(u)), fade(v));
  };
}
const cloud = (n, octaves, rough) => { const f = Array.from({ length: octaves }, (_, k) => noise(n << k)); return (x, y) => f.reduce((s, q, k) => s + q(x, y) * rough ** k, 0); };
const draw = f => { const a = new Float32Array(S * S); for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) a[y * S + x] = f(x / S, y / S); return a; };
/* the same picture with its values spread evenly */
const even = a => { const o = Uint32Array.from(a, (_, i) => i).sort((i, j) => a[i] - a[j]), b = new Float32Array(a.length); o.forEach((i, k) => { b[i] = k / (a.length - 1); }); return b; };

const warpX = cloud(5, 4, 0.55), warpY = cloud(5, 4, 0.55), body = cloud(3, 7, 0.62);
const stains = even(draw((x, y) => body(x + warpX(x, y) * 0.09, y + warpY(x, y) * 0.09)));
/* paint gives way at small places that lie in groups */
const groups = cloud(9, 3, 0.6), fine = cloud(48, 4, 0.75), chips = even(draw((x, y) => fine(x, y) + groups(x, y) * 0.8));

/* cracks: the borders between cells, bent by noise and only in some places */
const CELLS = 7, seeds = Array.from({ length: CELLS * CELLS }, () => [rnd(), rnd()]), bendX = cloud(10, 5, 0.6), bendY = cloud(10, 5, 0.6), where = cloud(3, 3, 0.5), wide = cloud(12, 2, 0.5);
const cracks = draw((x0, y0) => {
  const x = (x0 + bendX(x0, y0) * 0.045) * CELLS, y = (y0 + bendY(x0, y0) * 0.045) * CELLS, i = Math.floor(x), j = Math.floor(y), near = [];
  for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) { const q = seeds[mod(j + b, CELLS) * CELLS + mod(i + a, CELLS)]; near.push([i + a + q[0] - x, j + b + q[1] - y]); }
  near.sort((p, q) => p[0] ** 2 + p[1] ** 2 - q[0] ** 2 - q[1] ** 2);
  const [p, q] = near, d = ((p[0] + q[0]) / 2 * (q[0] - p[0]) + (p[1] + q[1]) / 2 * (q[1] - p[1])) / Math.hypot(q[0] - p[0], q[1] - p[1]), half = 0.012 + 0.018 * step(0.05, 0.3, wide(x0, y0));
  return (1 - step(half * 0.5, half * 1.6, d)) * step(0.02, 0.2, where(x0, y0));
});

const px = Buffer.alloc(S * S * 3); for (let i = 0; i < S * S; i++) { px[i * 3] = stains[i] * 255; px[i * 3 + 1] = cracks[i] * 255; px[i * 3 + 2] = chips[i] * 255; }
const image = () => sharp(px, { raw: { width: S, height: S, channels: 3 } });
for (const [file, size, quality] of [['grime.webp', 1024, 82], ['grime_lite.webp', 512, 80]]) { const { size: bytes } = await image().resize(size, size).webp({ quality, effort: 6, smartSubsample: true }).toFile(path.join(out, file)); console.log(file, (bytes / 1024).toFixed(0), 'KB'); }
