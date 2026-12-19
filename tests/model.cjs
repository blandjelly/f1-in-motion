// The lap model: lap times, top speed, peak g, braking zones, and where each chapter's cut lands
// (Straight: full throttle about 1.5 s after the cut; Braking: about 2.2 s; Corners: above 4 g about 2 s).
const { launch2d, open } = require('./_page.cjs');
(async () => {
  const b = await launch2d();
  const { page: p, errors } = await open(b, { three: false });
  const r = await p.evaluate(() => {
    const c = F1.car; c.mode = 'race'; c.t = 0; c.lapT = 0;
    const laps = [], brakes = []; let lb = null, ll = null;
    for (let k = 0; k < 60 * 100 * 3.2; k++) {
      F1.simStep(0.01);
      if (c.lastBrake && c.lastBrake !== lb) { lb = c.lastBrake; if (lb.v0 - lb.v1 > 150) brakes.push(`${Math.round(lb.v0)}→${Math.round(lb.v1)} km/h in ${lb.dt.toFixed(2)} s, ${lb.peak.toFixed(1)} g`); }
      if (c.lastLap && c.lastLap !== ll) { ll = c.lastLap; laps.push(ll.time.toFixed(3) + ' s'); }
    }
    const out = { laps, top: Math.round(c.top) + ' km/h', peakLateral: c.peakLat.toFixed(2) + ' g', peakBraking: c.peakBrk.toFixed(2) + ' g', bigStops: brakes.slice(0, 3),
      longStraight: Math.round(F1.longStraight.s0) + ' m', bigStopsAt: F1.bigStops.map(Math.round), hardCorner: Math.round(F1.hardCorner.s0) + ' m, ' + F1.hardCorner.pk.toFixed(2) + ' g', cuts: {} };
    for (const kind of ['straight', 'brake', 'corner']) {
      const hits = [];
      for (let n = 0; n < 8; n++) {
        for (let k = 0; k < 250 + n * 613; k++) F1.simStep(0.01);
        F1.warp(kind);
        let t = 0, ev = null;
        while (t < 6 && ev === null) {
          F1.simStep(0.01); t += 0.01;
          if (kind === 'brake' && c.brk > 0.3) ev = t;
          if (kind === 'corner' && Math.abs(c.aT) / 9.81 > 4) ev = t;
          if (kind === 'straight' && t > 0.3 && c.thr > 0.95 && c.brk < 0.01) ev = t;
        }
        hits.push(ev === null ? 'miss' : ev.toFixed(1) + ' s');
      }
      out.cuts[kind] = hits.join(', ');
    }
    return out;
  });
  console.log(JSON.stringify(r, null, 2));
  console.log('errors:', errors.join(' | ') || 'none');
  await b.close();
})();
