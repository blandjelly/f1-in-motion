import { F1, $, lerp, reduce } from '../core.js';
import { N, kap, L, idxAt } from './track.js';
import { PH, aAcc, aBrk, envAt, car, simStep } from './physics.js';

/* ---------- look-ahead: when is the next straight, braking zone or fast corner? ---------- */
const kAt = s => { const [i, f] = idxAt(s); return lerp(kap[i], kap[(i + 1) % N], f); };
/* time until the test next becomes true (a rising edge), no sooner than minT */
function predict(test, maxT, minT = 0) {
  if (car.mode !== 'race') return Infinity;
  let s = car.s, v = car.v, t = 0, prev = true;
  const h = 0.02;
  while (t < maxT) {
    const v0 = v;
    let nv = v0 + aAcc(v0) * h;
    const lim = envAt(s + v0 * h);
    if (nv > lim) nv = Math.max(lim, v0 - aBrk(v0) * h);
    s += (v0 + nv) / 2 * h; v = nv; t += h;
    const hit = test(s, v, (nv - v0) / h);
    if (hit && !prev && t >= minT) return t;
    prev = hit;
  }
  return Infinity;
}
/* where the longest full-throttle run of a flying lap begins (the exit of the corner before the long straight) */
const STR = (() => {
  const h = 0.02;
  let s = 0, v = envAt(0), run = null, best = { s0: 0, d: 0 };
  while (s < L * 2.2) {
    const v0 = v, lim = envAt(s + v0 * h);
    let nv = v0 + aAcc(v0) * h;
    const full = nv <= lim;
    if (!full) nv = Math.max(lim, v0 - aBrk(v0) * h);
    s += (v0 + nv) / 2 * h; v = nv;
    if (s < L) continue;
    if (full && !run) run = { s0: s % L, d: 0 };
    if (run) { if (full) run.d += h; else { if (run.d > best.d) best = run; run = null; } }
  }
  return best;
})();
F1.longStraight = STR;
/* where each big stop of a flying lap begins (more than 150 km/h shed) */
const BRKZ = (() => {
  const h = 0.02, out = [];
  let s = 0, v = envAt(0), z = null;
  while (s < L * 2.3) {
    const v0 = v, lim = envAt(s + v0 * h);
    let nv = v0 + aAcc(v0) * h;
    if (nv > lim) nv = Math.max(lim, v0 - aBrk(v0) * h);
    const a = (nv - v0) / h;
    s += (v0 + nv) / 2 * h; v = nv;
    if (s < L) continue;
    if (a < -15) { if (!z) z = { s0: s, v0, vmin: nv }; else z.vmin = Math.min(z.vmin, nv); }
    else if (z && a > 0) { if (z.s0 < L * 2 && z.v0 - z.vmin > 150 / 3.6) out.push(z.s0 - L); z = null; }
  }
  return out;
})();
F1.bigStops = BRKZ;
/* where the hardest corner taken without braking begins (falls back to the hardest corner of all) */
const CORZ = (() => {
  const h = 0.02, segs = [];
  let s = 0, v = envAt(0), z = null;
  while (s < L * 2) {
    const v0 = v, lim = envAt(s + v0 * h);
    let nv = v0 + aAcc(v0) * h;
    if (nv > lim) nv = Math.max(lim, v0 - aBrk(v0) * h);
    const a = (nv - v0) / h;
    s += (v0 + nv) / 2 * h; v = nv;
    if (s < L) continue;
    const gl = v * v * Math.abs(kAt(s)) / PH.g;
    if (gl > 3.6) { if (!z) z = { s0: s - L, pk: gl, brk: false }; z.pk = Math.max(z.pk, gl); if (a < -15) z.brk = true; }
    else if (z && gl < 2.5) { segs.push(z); z = null; }
  }
  const flat = segs.filter(x => !x.brk), pick = (flat.length ? flat : segs).sort((x, y) => y.pk - x.pk)[0];
  return pick || { s0: 0, pk: 0 };
})();
F1.hardCorner = CORZ;
const EV = {
  straight: { test: s => ((s - STR.s0) % L + L) % L < 12, lead: 1.1 },
  brake: { test: s => BRKZ.some(b => ((s - b) % L + L) % L < 12), lead: 2.2 },
  corner: { test: s => ((s - CORZ.s0) % L + L) % L < 12, lead: 2.0 }
};
/* a broadcast-style cut: fast-forward the live lap to just before the chapter's moment */
const cutEl = $('#cut');
function warp(kind) {
  const e = EV[kind];
  if (!e) return;
  const tEv = predict(e.test, 140, e.lead + 1.5);
  if (!isFinite(tEv)) return;
  let rem = tEv - e.lead;
  while (rem > 1e-6) { const h = Math.min(0.02, rem); simStep(h); rem -= h; }
  if (!reduce) { cutEl.classList.remove('go'); void cutEl.offsetWidth; cutEl.classList.add('go'); }
}
F1.warp = warp;

export { kAt, predict, STR, BRKZ, CORZ, EV, warp };
