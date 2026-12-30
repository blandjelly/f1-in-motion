import { clamp, lerp, sstep } from './util.js';
import { trackEdges } from './edges.js';
import { SLOTS } from './env-layout.js';

/* ---------- the shadows of what spans the track ----------
   The gantry over the start line and the two bridges stand still, and so do the floodlights: how much of the lamps' light they keep from the
   road is worked out once and goes into the picture of wear.js, which costs nothing while the page runs. The shadow maps cover only the car.
   Boxes that keep the light off, in metres from the middle of the model: [along, across, up], each from - to. Sizes as in the models */
const GANTRY = [[[-0.75, 0.75], [-14.9, 14.9], [7.4, 9.6]], [[-0.6, 0.6], [-21.3, 21.3], [9.5, 9.7]], [[-0.4, -0.1], [-1.3, 1.3], [5.5, 7.4]]];
const BRIDGE = [[[-1.4, 1.4], [-21, 21], [6.8, 10.6]]];
const LAMP = { every: 28, behind: 2.6, h: 17.6, aim: 0.55, reach: 120, wide: Math.cos(1.25), full: Math.cos(0.625), along: 0.8, across: 0.5 };   /* the masts of circuit.js, their light as in ultra/night.js */
const REST = 0.4;                        /* light from everything else, against that of a mast on the road beside it */
const FAR = 48;                          /* metres before and behind it up to which a shadow can be told from the road */

/* a list of { from, to, at(s, o) }: metres along the lap, and the share of the light, 0..1, that is left o metres to the left of the centre line */
export function spanShade(TR) {
  const { C, N, nrm, tan, stepC } = TR, { wallL, lastR } = trackEdges(TR), W = 20;
  const lamps = []; for (let i = 0, k = 0; i < N; i += LAMP.every, k++) { const o = k % 2 ? wallL(i) + LAMP.behind : lastR(i) - LAMP.behind, on = f => [C[i][0] + nrm[i][0] * o * f, C[i][1] + nrm[i][1] * o * f]; lamps.push({ p: on(1), aim: on(LAMP.aim), o: Math.abs(o) }); }
  return [...SLOTS.start_gantry.map(p => [p.s, GANTRY]), ...SLOTS.bridge.map(p => [p.s, BRIDGE])].map(([s0, boxes]) => {
    const i0 = ((Math.round(s0 / stepC) % N) + N) % N, [tx, ty] = tan[i0], shift = s0 - i0 * stepC, X = C[i0][0] + tx * shift, Y = C[i0][1] + ty * shift;
    const own = ([x, y]) => [(x - X) * tx + (y - Y) * ty, (y - Y) * tx - (x - X) * ty];   /* on the map → along and across the thing itself */
    const near = lamps.map(l => ({ p: own(l.p), aim: own(l.aim), o: l.o })).filter(l => Math.abs(l.p[0]) < LAMP.reach + FAR && Math.abs(l.p[1]) < 60);
    const cols = 2 * W + 1, rows = 2 * FAR + 1, left = new Float32Array(cols * rows);
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const s = s0 + r - FAR, u = s / stepC, i = ((Math.floor(u) % N) + N) % N, f = u - Math.floor(u), j = (i + 1) % N, o = c - W;
      const [x, y] = own([0, 1].map(k => lerp(C[i][k], C[j][k], f) + lerp(nrm[i][k], nrm[j][k], f) * o));
      let all = REST, lost = 0;
      for (const { p, aim, o: far } of near) {
        const dx = p[0] - x, dy = p[1] - y, d = Math.hypot(dx, dy, LAMP.h); if (d > LAMP.reach) continue;
        const ax = aim[0] - p[0], ay = aim[1] - p[1], cone = sstep(LAMP.wide, LAMP.full, (-dx * ax - dy * ay + LAMP.h ** 2) / d / Math.hypot(ax, ay, LAMP.h));
        const light = Math.hypot(far, LAMP.h) ** 3 / d ** 3 * (1 - (d / LAMP.reach) ** 4) ** 2 * cone;
        /* nine rays to different parts of the lamp make the edge as soft as it should be */
        let hidden = 0; for (const a of [-1, 0, 1]) for (const b of [-1, 0, 1]) if (boxes.some(box => crosses(box, x, y, dx + a * LAMP.along, dy + b * LAMP.across, LAMP.h))) hidden++;
        all += light; lost += light * hidden / 9;
      }
      left[r * cols + c] = 1 - lost / all * sstep(FAR, FAR - 12, Math.abs(r - FAR));
    }
    const at = (s, o) => { const v = clamp(s - s0 + FAR, 0, rows - 1.001), w = clamp(o + W, 0, cols - 1.001), r = Math.floor(v), c = Math.floor(w), k = r * cols + c; return lerp(lerp(left[k], left[k + 1], w - c), lerp(left[k + cols], left[k + cols + 1], w - c), v - r); };
    return { from: s0 - FAR, to: s0 + FAR, at };
  });
}
/* does the way from (x, y) on the ground towards a lamp at (dx, dy, h) from there go through the box? */
function crosses([X, Y, Z], x, y, dx, dy, h) {
  let a = Z[0] / h, b = Z[1] / h;
  for (const [p, d, [lo, hi]] of [[x, dx, X], [y, dy, Y]]) {
    if (Math.abs(d) < 1e-6) { if (p < lo || p > hi) return false; continue; }
    const t0 = (lo - p) / d, t1 = (hi - p) / d; a = Math.max(a, Math.min(t0, t1)); b = Math.min(b, Math.max(t0, t1));
  }
  return a < b;
}
