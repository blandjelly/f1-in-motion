import * as THREE from 'three';
import { clamp, lerp, makeRnd, sstep } from './util.js';
import { GRID } from './env-layout.js';
import { spanShade } from './shade.js';

/* ---------- what the cars leave on the asphalt ----------
   One picture of the whole lap, straightened out: across it WIDE metres around the racing line, along it the lap. It follows the racing
   line and not the middle of the road, because one point of it is half a metre long but only a few centimetres wide: a mark that crosses
   it at an angle falls apart into beads, which flicker at speed. Along the line the marks run almost straight through the picture. Tyre marks are drawn
   into it instead of lying on the road as bands of their own, so they cost no draw call, blend with each other and blur with distance
   without a flicker. They follow the line the car really drives and the speeds the tyres allow there.
     red    rubber: the dark, smooth line, braking marks, bundles through the corners, wheelspin on the grid
     green  dust: the lighter asphalt beside the line
     blue   how light this stretch was laid, 0.5 is average; patches and seams. Below SHADED: a shadow (shade.js), over the marks and the
            paint too; it lies across the road, so a fast camera sees little of it
     alpha  the white line at the edge, 1 where it is painted
   Everything on the ground carries the attribute `wear` = wearAt(): its place in this picture, then metres to the left of the centre line.
   The kits' surfaces() read it. */
export const WIDE = 30.72;
const W = 512, H = 8192, PX = WIDE / W;

/* the racing line in metres to the left of the centre line, for every point of it */
let line = null;
export const SHADED = 0.37;
export const racingLine = ({ C, R, nrm }) => (line ||= C.map((p, i) => (R[i][0] - p[0]) * nrm[i][0] + (R[i][1] - p[1]) * nrm[i][1]));
/* `wear` for the place u (in points of the centre line, with fractions) and o, metres to the left */
export function wearAt(TR, u, o) {
  const l = racingLine(TR), n = l.length, i = Math.floor(u), f = u - i, a = l[((i % n) + n) % n], b = l[(((i + 1) % n) + n) % n];
  return [(o - a * (1 - f) - b * f) / WIDE + 0.5, u / n, o];
}

/* the two pictures of the ground that repeat. Without the file (file://, a failed download) a flat colour takes the place of either.
     grain   a photographed asphalt (CC0, ambientCG "Asphalt032"): red and green the slope, blue how light
     grime   stains, cracks and where paint chips off, made by tools/ground-maps.mjs, described there */
export const loadGround = async ({ grain, grime }) => ({ grain: await picture(grain) || flat(128, 128, 128), grime: await picture(grime) || flat(128, 0, 128) });
async function picture(file) {
  try { const t = await new THREE.TextureLoader().loadAsync(file); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; } catch (e) { console.warn(`Picture of the ground not loaded: ${file}`); return null; }
}
/* linear although it is one pixel: WebGPU gives a picture without a filter no sampler, and the shader of the ground needs one */
function flat(r, g, b) { const t = new THREE.DataTexture(new Uint8Array([r, g, b, 255]), 1, 1, THREE.RGBAFormat); t.magFilter = t.minFilter = THREE.LinearFilter; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.needsUpdate = true; return t; }

export function makeWear(TR, { PH, kL, kD }, aniso) {
  const { N, kap, stepC, pit } = TR, line = racingLine(TR), rnd = makeRnd(97), rubber = new Float32Array(W * H), dust = new Float32Array(W * H), tint = new Float32Array(W * H).fill(0.5);
  const wrap = i => ((i % N) + N) % N, between = (a, s) => { const u = s / stepC, i = Math.floor(u), f = u - i; return lerp(a[wrap(i)], a[wrap(i + 1)], f); };

  /* the speed on a flying lap: what the corner allows, then no more than the brakes and the engine can do */
  const v = kap.map(k => { const a = Math.abs(k) - PH.mu * kL; return a > 0 ? Math.min(95, Math.sqrt(PH.mu * PH.g / a)) : 95; }), acc = new Float64Array(N);
  for (let k = 2 * N; k > 0; k--) { const i = k % N, n = wrap(i + 1); v[i] = Math.min(v[i], Math.sqrt(v[n] ** 2 + 2 * stepC * (PH.mu * (PH.g + kL * v[n] ** 2) * 0.9 + kD * v[n] ** 2))); }
  for (let k = 0; k < 2 * N; k++) { const i = k % N, n = wrap(i + 1); v[n] = Math.min(v[n], Math.sqrt(v[i] ** 2 + 2 * stepC * Math.max(0, Math.min(PH.trac * PH.g + PH.mu * kL * v[i] ** 2 * 0.45, PH.P / (PH.m * v[i])) - kD * v[i] ** 2))); }
  for (let i = 0; i < N; i++) acc[i] = (v[wrap(i + 1)] ** 2 - v[i] ** 2) / (2 * stepC);
  const soft = (a, w) => a.map((_, i) => { let s = 0; for (let k = -w; k <= w; k++) s += a[wrap(i + k)]; return s / (2 * w + 1); });
  const turn = soft(Array.from(kap, k => sstep(1 / 700, 1 / 90, Math.abs(k))), 8), brake = soft(Array.from(acc, a => sstep(8, 35, -a)), 6), push = soft(Array.from(acc, (a, i) => sstep(5, 13, a) * sstep(70, 35, v[i])), 6);

  /* a mark from s0 to s1 metres along the lap: at(s) its middle in metres left of the centre line, dark(t) how dark, 0..1, with t running
     from 0 to 1 along it. Marks add up like coats of paint, never over 1 */
  function mark(s0, s1, at, half, dark, into = rubber) {
    const y0 = Math.ceil(s0 / stepC / N * H), y1 = Math.min(y0 + H - 1, Math.floor(s1 / stepC / N * H));
    for (let y = y0; y <= y1; y++) {
      const s = y / H * N * stepC, a = dark((s - s0) / (s1 - s0), s); if (a < 0.004) continue;
      const x = (at(s) - on(s) + WIDE / 2) / PX - 0.5, h = half / PX, row = (((y % H) + H) % H) * W;
      for (let i = Math.max(0, Math.floor(x - h - 1)); i <= Math.min(W - 1, Math.ceil(x + h + 1)); i++) { const e = a * (1 - sstep(h * 0.55, h + 0.8, Math.abs(i - x))); if (e > 0) into[row + i] += (1 - into[row + i]) * e; }
    }
  }
  const lap = N * stepC, wave = (len, seed) => { const n = Math.max(3, Math.round(lap / len)), a = Array.from({ length: n }, () => rnd() * 2 - 1); return s => { const u = ((s / lap + seed) % 1 + 1) % 1 * n, i = Math.floor(u), f = u - i; return lerp(a[i], a[(i + 1) % n], f * f * (3 - 2 * f)); }; };
  const on = s => between(line, s), WHEEL = 0.8;   /* metres from the middle of the car to its wheels */

  /* the racing line: a wide, soft band and the two tracks of the wheels in it, then a few drivers with habits of their own */
  const strength = s => 0.3 + 0.36 * between(turn, s) + 0.28 * between(brake, s) + 0.16 * between(push, s), calm = wave(60, 0);
  mark(0, lap, on, 2.7, (_, s) => strength(s) * 0.42); mark(0, lap, on, 1.7, (_, s) => strength(s) * 0.5);
  for (const w of [-WHEEL, WHEEL]) mark(0, lap, s => on(s) + w, 0.34, (_, s) => strength(s) * (0.55 + 0.15 * calm(s)));
  for (let k = 0; k < 7; k++) { const drift = wave(110, 0.1 * k), press = wave(80, 0.3); for (const w of [-WHEEL, WHEEL]) mark(0, lap, s => on(s) + w + drift(s) * 0.75, 0.2, (_, s) => strength(s) * Math.max(0, press(s)) * 0.5); }

  /* stretches of the lap where `f` is over `least`, as [from, to] in metres */
  const stretches = (f, least) => { const out = []; for (let i = 0; i < N; i++) if (f[i] > least && f[wrap(i - 1)] <= least) { let e = i; while (f[wrap(e + 1)] > least && e < i + N) e++; out.push([i * stepC, e * stepC]); } return out; };
  /* braking: straight pairs that begin suddenly and fade as the wheels turn in; now and then one wheel locks */
  for (const [a, b] of stretches(brake, 0.3)) {
    const long = b - a, hard = clamp(long / 80, 0.35, 1);
    for (let k = 0; k < 6 + 16 * hard; k++) {
      const s0 = a - 8 + rnd() * long * 0.55, s1 = Math.min(b + 8, s0 + 14 + rnd() * long * 0.7), side = (rnd() + rnd() - 1) * 1.5, dark = 0.22 + rnd() ** 2 * 0.5, lock = rnd() < 0.22;
      for (const w of lock ? [rnd() < 0.5 ? -WHEEL : WHEEL] : [-WHEEL, WHEEL]) mark(s0, s1, s => on(s) + side * (1 - 0.5 * (s - s0) / (s1 - s0)) + w, lock ? 0.17 : 0.2, t => (lock ? 0.8 : dark) * sstep(0, 0.03, t) * (1 - t) ** 0.7);
    }
  }
  /* corners: bundles that come in on lines of their own, close in on the kerb at the apex and spread again on the way out */
  for (const [a, b] of stretches(turn, 0.25)) {
    let apex = a; for (let s = a; s < b; s += stepC) if (Math.abs(between(kap, s)) > Math.abs(between(kap, apex))) apex = s;
    const inside = Math.sign(between(kap, apex)), tight = clamp(Math.abs(between(kap, apex)) * 45, 0.25, 1), before = clamp((apex - a) * 1.2, 18, 90), after = clamp((b - apex) * 1.3, 22, 110);
    for (let k = 0; k < 15; k++) {
      const wide = 0.15 + rnd() * 1.9, out = rnd() * 2.1, miss = rnd() ** 2 * 0.7, dark = (0.34 + rnd() * 0.46) * (0.7 + 0.3 * tight), s0 = apex - before * (0.35 + rnd() * 0.65), s1 = apex + after * (0.3 + rnd() * 0.7);
      const at = s => on(s) - inside * (miss + (s < apex ? wide * ((apex - s) / before) ** 1.4 : out * ((s - apex) / after) ** 1.3));
      for (const w of [-inside * WHEEL, inside * WHEEL]) mark(s0, s1, s => at(s) + w, 0.19, t => dark * (w * inside < 0 ? 1 : 0.55) * sstep(0, 0.18, t) * (1 - sstep(0.6, 1, t)));
    }
    /* some use all of the road on the way out, over the kerb and onto the paint behind it */
    for (let k = 0; k < 4; k++) { const s0 = apex + after * (0.15 + rnd() * 0.2), far = 7.4 + rnd() * 1.9, from = on(s0), s1 = s0 + 45 + rnd() * 30; for (const w of [-WHEEL, WHEEL]) mark(s0, s1, s => { const t = (s - s0) / (s1 - s0); return lerp(from, -inside * far, Math.sin(Math.PI * Math.min(1, t * 1.15)) ** 1.5 * 0.5 + 0.5 * sstep(0, 0.7, t)) + w; }, 0.2, t => (0.3 + 0.3 * tight) * sstep(0, 0.1, t) * (1 - sstep(0.55, 1, t))); }
  }
  /* the grid: two short black streaks where the rear wheels spin at the start, most of them slightly out of line */
  for (let k = 0; k < GRID.count; k++) for (let turnNo = 0; turnNo < 3; turnNo++) {
    const { s, o } = GRID.slot(k), s0 = s - GRID.rear + rnd() * 1.2, s1 = s0 + 7 + rnd() * 13, slip = (rnd() - 0.5) * 0.9, x = o + (rnd() - 0.5) * 0.3;
    for (const w of [-0.76, 0.76]) mark(s0 + lap, s1 + lap, q => x + w + slip * ((q - s0 - lap) / (s1 - s0)) ** 2, 0.23, t => (turnNo ? 0.35 : 0.72) * sstep(0, 0.04, t) * (1 - t) ** 0.8);
  }

  /* dust gathers where nobody drives; the asphalt was laid in stretches; the seams between its lanes are in the shader */
  const grey = wave(150, 0.2), cloudy = wave(26, 0.7);
  for (let y = 0; y < H; y++) {
    const s = y / H * lap, o = on(s), g = 0.5 + 0.1 * Math.round(grey(s) * 2.4) / 2.4, c = cloudy(s);
    for (let i = 0; i < W; i++) { const d = Math.abs((i + 0.5) * PX - WIDE / 2), x = (i + 0.5) * PX - WIDE / 2 + o; dust[y * W + i] = sstep(2.4, 6.4, d + c * 0.7) * (Math.abs(x) < 7.2 ? 1 : 0.6); tint[y * W + i] = g; }
  }
  for (let k = 0; k < 26; k++) { const s0 = rnd() * lap, long = 3 + rnd() * 22, o = (rnd() - 0.5) * 10, half = 0.6 + rnd() * 1.3, by = rnd() < 0.5 ? 0.38 : 0.6; for (let y = Math.round(s0 / lap * H); y < (s0 + long) / lap * H; y++) { const x = o - on(y / H * lap) + WIDE / 2; for (let i = Math.round((x - half) / PX); i < (x + half) / PX; i++) tint[(y % H) * W + i] = by; } }

  /* the shadows of the gantry and the bridges. The shaders make the road 0.72 + 0.56 blue as light, and below SHADED it falls to 0 in a straight line */
  const least = 0.72 + 0.56 * SHADED;
  for (const { from, to, at } of spanShade(TR)) for (let y = Math.ceil(from / lap * H); y < to / lap * H; y++) {
    const s = y / H * lap, o = on(s) - WIDE / 2, row = (((y % H) + H) % H) * W;
    for (let i = 0; i < W; i++) { const light = (0.72 + 0.56 * tint[row + i]) * at(s, o + (i + 0.5) * PX); tint[row + i] = light > least ? (light - 0.72) / 0.56 : light / least * SHADED; }
  }

  /* one more softening along the lap, for the marks that leave the line at an angle */
  const before = rubber.slice((H - 1) * W), first = rubber.slice(0, W);
  for (let y = 0; y < H; y++) for (let x = 0, k = y * W; x < W; x++, k++) { const own = rubber[k], next = y < H - 1 ? rubber[k + W] : first[x]; rubber[k] = (before[x] + 2 * own + next) / 4; before[x] = own; }

  const data = new Uint8Array(W * H * 4);
  for (let y = 0; y < H; y++) {
    const i = Math.floor(y / H * N), open = i >= pit.from - 6 && i <= pit.to + 4, middle = (WIDE / 2 - on(y / H * lap)) / PX;   /* no edge line where the pit lane joins the track */
    for (let x = 0; x < W; x++) { const k = y * W + x, edge = Math.min(1, x / 6, (W - 1 - x) / 6); data[k * 4] = rubber[k] * edge * 255; data[k * 4 + 1] = dust[k] * 255; data[k * 4 + 2] = tint[k] * 255; data[k * 4 + 3] = open && x < middle ? 0 : 255; }
  }
  const picture = (px, h, format) => { const t = new THREE.DataTexture(px, W, h, format); t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = aniso; t.needsUpdate = true; return t; };

  /* the rubber once more, smeared about 4 m along the lap: what a camera at speed sees. Marks that cross the road at an angle move sideways
     by their own width in every frame there, and flicker unless they melt together. The marks along the line stay as they are */
  const REACH = 3, column = new Float32Array(H), smeared = new Uint8Array(W * H / 2);
  for (let x = 0; x < W; x++) {
    const edge = Math.min(1, x / 6, (W - 1 - x) / 6); let from = column.map((_, y) => rubber[y * W + x] * edge), to = new Float32Array(H);
    for (let pass = 0; pass < 3; pass++) {
      let sum = 0; for (let j = -REACH; j <= REACH; j++) sum += from[(j + H) % H];
      for (let y = 0; y < H; y++) { to[y] = sum / (2 * REACH + 1); sum += from[(y + REACH + 1) % H] - from[(y - REACH + H) % H]; }
      [from, to] = [to, from];
    }
    for (let y = 0; y < H / 2; y++) smeared[y * W + x] = Math.max(0, from[y * 2] + from[y * 2 + 1]) / 2 * 255;
  }
  return { wear: picture(data, H, THREE.RGBAFormat), smear: picture(smeared, H / 2, THREE.RedFormat) };
}
