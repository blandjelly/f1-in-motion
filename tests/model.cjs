// The lap model: lap times, top speed, peak g, braking zones, and how long a visitor who scrolls to a chapter at any time of the lap waits for its
// moment (Straight Mode, a big stop, more than 3.6 g), and how often the lap has to be fast-forwarded for that. Exits with 1 if somebody waits over 16 s.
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
      longStraight: Math.round(F1.longStraight.s0) + ' m', bigStopsAt: F1.bigStops.map(Math.round), arrivals: {} };
    const MOMENT = { corners: () => Math.abs(c.aT) > 3.6 * 9.81, straight: () => c.aeroOpen, braking: () => c.brk > 0.3 && c.v > 75, rain: () => c.v > 61 };
    for (const [id, now] of Object.entries(MOMENT)) {
      if (id === 'rain') { F1.weather.wet = 1; for (let k = 0; k < 9000 && c.laps.filter(x => x.wet).length < 2; k++) F1.simStep(0.02); out.wetLap = c.laps[0].time.toFixed(3) + ' s'; }   /* last: the road stays wet */
      const d = document.getElementById(id).dataset, waits = []; let jumps = 0;
      for (let n = 0; n < 40; n++) {
        for (let k = 0; k < 250 + n * 163; k++) F1.simStep(0.01);
        if (F1.arrive(id, +(d.hand || d.from))) jumps++;
        let t = 0; do { F1.simStep(0.02); t += 0.02; } while (t < 60 && (t < 2.5 || !now()));
        waits.push(t);
      }
      waits.sort((x, y) => x - y); out.worst = Math.max(out.worst || 0, waits[39]);
      out.arrivals[id] = `half wait under ${waits[20].toFixed(1)} s, all under ${waits[39].toFixed(1)} s, ${jumps} of 40 fast-forwarded`;
    }
    return out;
  });
  console.log(JSON.stringify(r, null, 2));
  console.log('errors:', errors.join(' | ') || 'none');
  if (r.worst > 16) { console.log('FAILED: too long a wait'); process.exitCode = 1; }
  await b.close();
})();
