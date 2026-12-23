// The Pit stop chapter: the page's one car drives through the pit lane once per visit, and the dashboard shows it.
// Real time without 3D, about 25 s; the cases run at the same time. Exits with 1 if a check fails.
// Usage: node tests/pit.cjs [src]
const { launch2d, open } = require('./_page.cjs');
let bad = 0;
const check = (what, ok, got) => { if (!ok) bad++; console.log(ok ? 'ok    ' : 'FAILED', what, JSON.stringify(got)); };
const PIT = 7;   // the chapter's place in the top bar, from 1
const go = (p, n) => p.click(`#rail button:nth-child(${n})`);
const race = p => p.evaluate(() => { document.documentElement.style.scrollBehavior = 'auto'; F1.car.mode = 'race'; });
// every frame: does the car stand, how far did it jump, how often was it sent into the pit lane
const watch = p => p.evaluate(() => {
  const w = window.__w = { stops: 0, entries: 0, still: 0, jump: 0, wrong: 0, seen: 0, maxLane: 0 }; let on = false, stood = false, last = null, t = performance.now();
  const f = now => {
    const s = F1.pit, c = F1.car, at = F1.where(), dt = (now - t) / 1000; t = now;
    if (s.on && !on) { w.entries++; stood = false; last = null; }
    if (last && (s.on || on)) w.jump = Math.max(w.jump, Math.hypot(at.x - last.x, at.y - last.y) - c.v * Math.max(dt, 0.02) * 1.5);
    if (s.on && c.v === 0) { w.still += dt; if (!stood) { stood = true; w.stops++; } }
    if (s.on && s.d < 120) w.maxLane = Math.max(w.maxLane, c.v * 3.6);
    if (s.on) { w.seen++; if (!(Math.abs(+document.querySelector('#hSpd').textContent - c.v * 3.6) < 12)) w.wrong++; }
    on = s.on; last = at; requestAnimationFrame(f);
  };
  requestAnimationFrame(f);
});
const cases = {
  async stay(p) {
    await race(p); await watch(p); await go(p, PIT); await p.waitForTimeout(24000);
    const w = await p.evaluate(() => ({ ...__w, on: F1.pit.on, kmh: Math.round(F1.car.v * 3.6), shown: document.querySelector('#lvPitT').textContent }));
    check('one stop, not repeated while the chapter stays open', w.entries === 1 && w.stops === 1 && !w.on, w);
    check('it stands for 2.1 s and keeps to 80 km/h in the lane', Math.abs(w.still - 2.1) < 0.15 && w.maxLane < 80.5 && w.shown === '2.10 s', w);
    check('the dashboard shows the car in the pit lane', w.seen > 100 && w.wrong / w.seen < 0.03, { wrong: w.wrong, seen: w.seen });
    check('the car goes back to the track without a jump', w.jump < 1, w.jump);
    await go(p, PIT + 1); await p.waitForTimeout(3500); await go(p, PIT); await p.waitForTimeout(3500);
    check('coming back from Eras starts a new one', await p.evaluate(() => __w.entries === 2 && F1.pit.on), await p.evaluate(() => __w.entries));
  },
  async back(p) {
    await race(p); await watch(p); await go(p, PIT); await p.waitForTimeout(5000);
    const on = await p.evaluate(() => F1.pit.on);
    await go(p, PIT - 1); await p.waitForTimeout(3500);
    check('going back to Power ends it', on && await p.evaluate(() => !F1.pit.on && F1.car.v > 10), on);
    await go(p, PIT); await p.waitForTimeout(4000); await go(p, 4); await p.waitForTimeout(6000);
    const c = await p.evaluate(() => ({ on: F1.pit.on, entries: __w.entries }));
    check('Braking after it is on the track', !c.on && c.entries === 2, c);
  },
  async passing(p) {
    await race(p); await watch(p); await go(p, 10); await p.waitForTimeout(4500); await go(p, 2); await p.waitForTimeout(4500);
    check('gliding past the chapter starts nothing', await p.evaluate(() => __w.entries === 0), await p.evaluate(() => __w));
  },
  async grid(p) {
    await watch(p); await go(p, PIT); await p.waitForTimeout(4500);
    const s = await p.evaluate(() => ({ mode: F1.car.mode, on: F1.pit.on, lights: F1.lights, status: document.querySelector('#status').textContent }));
    check('from the grid it does not wait for the start lights', s.mode === 'race' && s.on && s.lights === 0, s);
    await p.evaluate(() => F1.restart()); await p.waitForTimeout(500);
    check('a restart puts the car on the grid', await p.evaluate(() => !F1.pit.on && F1.car.mode === 'grid'), 0);
  }
};
(async () => {
  const b = await launch2d();
  await Promise.all(Object.entries(cases).map(async ([name, run]) => {
    const { page, errors } = await open(b, { three: false, folder: process.argv.includes('src') ? 'src' : 'dist' });
    await run(page); check(`${name}: no console errors`, !errors.length, errors);
  }));
  await b.close(); process.exitCode = bad ? 1 : 0;
})();
