// The autopilot from the grid to the end, without 3D and on a clock of its own: about 7 minutes of film in well under one. Prints when each chapter begins and
// where the car is, and checks the order, that every text can be read, that each chapter begins at its place (data-from) and that the car never jumps, except into Pit stop and into the ending in Finish.
// Exits with 1 if a check fails.
// Usage: node tests/autopilot.cjs [src]
const { launch2d, open } = require('./_page.cjs');
let bad = 0;
const check = (what, ok, got) => { if (!ok) bad++; console.log(ok ? 'ok    ' : 'FAILED', what, got === undefined ? '' : JSON.stringify(got)); };
(async () => {
  const b = await launch2d();
  const { page: p, errors } = await open(b, { three: false, folder: process.argv.includes('src') ? 'src' : 'dist', before: p => p.clock.install() });
  await p.waitForFunction(() => window.F1 && F1.view); await p.clock.runFor(25000);   // the page gives up waiting for the 3D view
  await p.evaluate(() => {
    document.documentElement.style.scrollBehavior = 'auto';
    const w = window.__w = { stays: [], jumps: [], t0: performance.now(), end: 0 }; let s = null, near = -1, t = performance.now();
    const f = now => {
      const c = F1.car, v = F1.view, k = Math.round(v.p), dt = (now - t) / 1000, L = F1.track.L; t = now;
      if (s !== null && c.mode === 'race') { const d = ((c.s - s) % L + L * 1.5) % L - L / 2; if (Math.abs(d) > c.v * dt * 1.5 + 15) w.jumps.push({ in: v.ids[k], from: Math.round(s), to: Math.round(c.s) }); }
      s = c.mode === 'race' ? c.s : null;
      if (Math.abs(v.p - k) < 0.002 && near !== k) { near = k; w.stays.push({ id: v.ids[k], t: (now - w.t0) / 1000, T: c.t, s: Math.round(c.s) }); }
      if (Math.abs(v.p - k) >= 0.002 && near >= 0) { w.stays.at(-1).end = (now - w.t0) / 1000; near = -1; }
      if (!w.end && document.querySelector('#auto').getAttribute('aria-pressed') === 'false') w.end = (now - w.t0) / 1000;
      requestAnimationFrame(f);
    };
    document.querySelector('.go.big').click(); requestAnimationFrame(f);
  });
  for (let k = 0; k < 60 && !await p.evaluate(() => __w.end); k++) await p.clock.runFor(10000);
  const { stays, jumps, end } = await p.evaluate(() => __w), secs = await p.evaluate(() => [...document.querySelectorAll('main .ch')].map(e => ({ id: e.id, from: +e.dataset.from, dwell: +e.dataset.dwell })));
  for (const x of stays) { x.end ??= end; console.log(`${x.t.toFixed(1).padStart(6)} s  ${x.id.padEnd(9)} ${(x.end - x.t).toFixed(1).padStart(5)} s   T ${x.T.toFixed(1).padStart(5)}  ${String(x.s).padStart(5)} m`); }
  check('it ends by itself', end > 0, `${Math.floor(end / 60)} min ${Math.round(end % 60)} s`);
  check('all chapters in their order', stays.filter(x => x.id !== 'start').map(x => x.id).join() === secs.slice(1).map(x => x.id).join());
  for (const { id, from, dwell } of secs.slice(1)) {
    const x = stays.find(y => y.id === id); if (!x) continue;
    if (x.end - x.t < dwell - 0.5 || x.end - x.t > dwell + 25) check(`${id} stays long enough and not a lap too long`, false, x);
    if (from && id !== 'pit' && Math.abs(x.s - from) > 90) check(`${id} begins at its place`, false, x);
  }
  check('the car jumps only into Pit stop, there only a little, and once into Finish', jumps.every(j => (j.in === 'pit' && Math.abs(j.to - j.from) < 60) || (j.in === 'finish' && Math.abs(j.to - 3130) < 60)) && jumps.filter(j => j.in === 'finish').length <= 1, jumps);
  check('no console errors', !errors.length, errors);
  await b.close(); process.exitCode = bad ? 1 : 0;
})();
