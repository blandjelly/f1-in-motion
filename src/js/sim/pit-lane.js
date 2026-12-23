import { F1, clamp, lerp } from '../core.js';
import { C, N, nrm, off, cum, Lc } from './track.js';

/* ---------- the way through the pit lane: past the garages, into our box, out onto the track before the first corner ----------
   The main straight is flat and straight, so the lane is described like the scene does it: metres from the middle of the
   box, x along the track, z to the right of the box (negative: towards the track). `d` is the distance driven, 0 in the box. */
const step = Lc / N, BOX = Math.round(300 / step), SIDE = -28.5;   /* our box: centre-line point, metres left of the centre line */
const FAST = -3;                                                   /* z of the fast lane */
const EXIT = [126, 236];                                           /* x where the lane leaves the garages, and where it meets the racing line */
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const xOf = j => (j - BOX) * step, exit = j => smooth(EXIT[0], EXIT[1], xOf(j));
const zOf = x => FAST * (x < 0 ? 1 - smooth(-46, -9, x) : smooth(8, 44, x));
const sideOf = j => lerp(SIDE - zOf(xOf(j)), off[j], exit(j));

const J0 = BOX - 50, J1 = Math.ceil(BOX + EXIT[1] / step), P = [];
for (let j = J0; j <= J1; j++) { const o = sideOf(j); P.push([C[j][0] + nrm[j][0] * o, C[j][1] + nrm[j][1] * o]); }
const dist = [0];
for (let k = 1; k < P.length; k++) dist.push(dist[k - 1] + Math.hypot(P[k][0] - P[k - 1][0], P[k][1] - P[k - 1][1]));
const zero = dist[BOX - J0];
const head = P.map((p, k) => { const a = P[Math.max(0, k - 1)], b = P[Math.min(P.length - 1, k + 1)]; return Math.atan2(b[1] - a[1], b[0] - a[0]); });

const lane = {
  end: dist[dist.length - 1] - zero, line: EXIT[0],   /* where the lane ends and where its speed limit ends */
  outS: cum[J1],
  /* like at() of track.js; s is the lap distance next to the car */
  at(d) {
    const e = clamp(d + zero, 0, dist[dist.length - 1] - 1e-6); let k = 0;
    while (dist[k + 1] <= e) k++;
    const f = (e - dist[k]) / (dist[k + 1] - dist[k]), h = lerp(head[k], head[k + 1], f), i = J0 + k;
    return { x: lerp(P[k][0], P[k + 1][0], f), y: lerp(P[k][1], P[k + 1][1], f), tx: Math.cos(h), ty: Math.sin(h), k: (head[k + 1] - head[k]) / (dist[k + 1] - dist[k]), i, s: lerp(cum[i], cum[i + 1], f) };
  }
};
/* for the scene: where the box is, and the edges of the road out of the pit lane at a centre-line point (metres left of the centre line) */
F1.track.pit = { box: BOX, side: SIDE, from: Math.floor(BOX + EXIT[0] / step), to: J1, left: j => Math.min(-6.9, lerp(-24, -1, exit(j))), right: j => lerp(-33, -7, exit(j)) };

export { lane };
