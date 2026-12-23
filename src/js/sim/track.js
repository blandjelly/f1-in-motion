import { F1, clamp, lerp } from '../core.js';

/* ---------- circuit: turtle path closed by solving the last two straights ---------- */
const SEGS = [['S', 560], ['A', 20, -90], ['S', 140], ['A', 70, 35], ['S', 70], ['A', 200, -45], ['A', 170, 40], ['A', 220, -60], ['S', 120],
  ['A', 30, -60], ['S', 780], ['A', 22, 60], ['S', 20], ['A', 22, -60], ['S', 180], ['A', 85, -60], ['S', 120], ['A', 45, -60],
  ['S', 140], ['A', 60, 55], ['S', 90], ['A', 55, -55]];
function turtle() {
  const D = Math.PI / 180, pts = [[0, 0]];
  let x = 0, y = 0, h = 0;
  const S = len => { const n = Math.max(1, Math.round(len / 2)); for (let i = 1; i <= n; i++) pts.push([x + Math.cos(h) * len * i / n, y + Math.sin(h) * len * i / n]); x += Math.cos(h) * len; y += Math.sin(h) * len; };
  const A = (R, deg) => {
    const th = deg * D, sg = Math.sign(th), n = Math.max(2, Math.round(Math.abs(th) * R / 2));
    const cx = x - Math.sin(h) * R * sg, cy = y + Math.cos(h) * R * sg;
    for (let i = 1; i <= n; i++) { const hh = h + th * i / n; pts.push([cx + Math.sin(hh) * R * sg, cy - Math.cos(hh) * R * sg]); }
    h += th; x = pts[pts.length - 1][0]; y = pts[pts.length - 1][1];
  };
  let sum = 0;
  for (const s of SEGS) if (s[0] === 'A') sum += s[2];
  for (const s of SEGS) { if (s[0] === 'S') S(s[1]); else A(s[1], s[2]); }
  const Rf = 150, thf = (-360 - sum) * D, sg = Math.sign(thf), h1 = h;
  const ax = -Math.sin(h1) * Rf * sg + Math.sin(h1 + thf) * Rf * sg, ay = Math.cos(h1) * Rf * sg - Math.cos(h1 + thf) * Rf * sg;
  const L1 = -(y + ay) / Math.sin(h1), L2 = -(x + L1 * Math.cos(h1) + ax);
  S(L1); A(Rf, thf / D); S(L2);
  pts.pop();
  return pts;
}
function resample(P, step) {
  const n = P.length, cum = [0];
  for (let i = 1; i <= n; i++) { const a = P[i - 1], b = P[i % n]; cum.push(cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
  const Lt = cum[n], M = Math.round(Lt / step), out = [];
  let j = 0;
  for (let k = 0; k < M; k++) {
    const s = k * Lt / M;
    while (cum[j + 1] < s) j++;
    const t = (s - cum[j]) / ((cum[j + 1] - cum[j]) || 1), a = P[j], b = P[(j + 1) % n];
    out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
  }
  return out;
}
function smooth(P, it) {
  let Q = P;
  for (let r = 0; r < it; r++) { const n = Q.length; Q = Q.map((p, i) => { const a = Q[(i - 1 + n) % n], b = Q[(i + 1) % n]; return [(a[0] + 2 * p[0] + b[0]) / 4, (a[1] + 2 * p[1] + b[1]) / 4]; }); }
  return Q;
}
function curv(P) {
  const n = P.length;
  return P.map((p, i) => {
    const a = P[(i - 3 + n) % n], b = P[(i + 3) % n];
    let d = Math.atan2(b[1] - p[1], b[0] - p[0]) - Math.atan2(p[1] - a[1], p[0] - a[0]);
    while (d > Math.PI) d -= 2 * Math.PI;
    while (d < -Math.PI) d += 2 * Math.PI;
    return 2 * d / (Math.hypot(p[0] - a[0], p[1] - a[1]) + Math.hypot(b[0] - p[0], b[1] - p[1]));
  });
}
function movAvg(a, w) { const n = a.length, o = new Float64Array(n); for (let i = 0; i < n; i++) { let s = 0; for (let k = -w; k <= w; k++) s += a[(i + k + n) % n]; o[i] = s / (2 * w + 1); } return o; }

const C = resample(smooth(resample(turtle(), 2), 14), 2);
const N = C.length;
let Lc = 0;
for (let i = 0; i < N; i++) { const b = C[(i + 1) % N]; Lc += Math.hypot(b[0] - C[i][0], b[1] - C[i][1]); }
const tanOf = P => P.map((p, i) => { const a = P[(i - 1 + N) % N], b = P[(i + 1) % N], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; return [dx / l, dy / l]; });
const tan = tanOf(C), nrm = tan.map(t => [-t[1], t[0]]);
const kapC = movAvg(curv(C), 3);

/* racing line: an elastic band pulled tight inside the track limits, coarse to fine */
const off = new Float64Array(N), WMAX = 5.2;
for (const [k, it] of [[32, 40], [16, 60], [8, 80], [4, 60]]) {
  for (let r = 0; r < it; r++) for (let i = 0; i < N; i++) {
    const a = (i - k + N) % N, b = (i + k) % N;
    const mx = (C[a][0] + nrm[a][0] * off[a] + C[b][0] + nrm[b][0] * off[b]) / 2 - C[i][0];
    const my = (C[a][1] + nrm[a][1] * off[a] + C[b][1] + nrm[b][1] * off[b]) / 2 - C[i][1];
    off[i] += (clamp(mx * nrm[i][0] + my * nrm[i][1], -WMAX, WMAX) - off[i]) * 0.7;
  }
}
const offS = movAvg(off, 3);
const R = C.map((p, i) => [p[0] + nrm[i][0] * offS[i], p[1] + nrm[i][1] * offS[i]]);
const rtan = tanOf(R);
const ds = new Float64Array(N), cum = new Float64Array(N + 1);
for (let i = 0; i < N; i++) { const b = R[(i + 1) % N]; ds[i] = Math.hypot(b[0] - R[i][0], b[1] - R[i][1]); cum[i + 1] = cum[i] + ds[i]; }
const L = cum[N];
const kap = movAvg(curv(R), 2);
function idxAt(s) {
  s = ((s % L) + L) % L;
  let lo = 0, hi = N;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (cum[m] <= s) lo = m; else hi = m; }
  return [lo, (s - cum[lo]) / ds[lo]];
}
function at(s) {
  const [i, f] = idxAt(s), j = (i + 1) % N;
  let tx = lerp(rtan[i][0], rtan[j][0], f), ty = lerp(rtan[i][1], rtan[j][1], f);
  const l = Math.hypot(tx, ty) || 1;
  return { x: lerp(R[i][0], R[j][0], f), y: lerp(R[i][1], R[j][1], f), tx: tx / l, ty: ty / l, k: lerp(kap[i], kap[j], f), i };
}
F1.track = { C, N, nrm, tan, kapC, R, rtan, kap, cum, ds, L, Lc, stepC: Lc / N, at, idxAt };

export { C, N, nrm, tan, kapC, R, rtan, kap, cum, ds, L, Lc, at, idxAt, offS as off };
