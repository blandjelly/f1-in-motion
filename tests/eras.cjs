// The ghosts in Eras, without 3D and on a clock of its own: the lap of each car, the first one starts by itself beside the page's car, the visitor picks another,
// autopilot shows them one after another, the page's car keeps its own laps, and leaving ends it. Exits with 1 if a check fails.
// Usage: node tests/eras.cjs [src]
const { launch2d, open } = require('./_page.cjs');
let bad = 0;
const check = (what, ok, got) => { if (!ok) bad++; console.log(ok ? 'ok    ' : 'FAILED', what, got === undefined ? '' : JSON.stringify(got)); };
(async () => {
  const b = await launch2d();
  const { page: p, errors } = await open(b, { three: false, folder: process.argv.includes('src') ? 'src' : 'dist', before: p => p.clock.install() });
  await p.waitForFunction(() => window.F1 && F1.view); await p.clock.runFor(25000);
  await p.evaluate(() => { document.documentElement.style.scrollBehavior = 'auto'; });
  const go = async id => { await p.evaluate(id => { const s = document.getElementById(id); scrollTo(0, s.offsetTop + s.offsetHeight / 2 - innerHeight / 2); }, id); await p.clock.runFor(2500); };
  const now = () => p.evaluate(() => ({ ...F1.ghost, car: Math.round(F1.car.s), v: Math.round(F1.ghost.v * 3.6), text: ['Late', 'Gap', 'Side'].map(k => document.getElementById('du' + k).textContent).join(' | '), marked: [...document.querySelectorAll('.runs[aria-pressed=true]')].map(b => b.dataset.year).join() }));

  await go('corners'); await p.clock.runFor(15000); check('no ghost in other chapters', !(await now()).on);
  await go('eras'); const first = await now();
  check('1950 starts by itself', first.going && first.year === 1950 && first.marked === '1950', first);
  await p.clock.runFor(15000); const later = await now();
  check('and falls behind', later.gap > 150 && later.gap < 550 && later.late > 3, later);

  /* the lap of each of them, and the gap after one */
  const WANT = { 1950: 102.7, 1986: 71.2, 2004: 65.8 };
  for (const [year, want] of Object.entries(WANT)) {
    await p.click(`.runs[data-year="${year}"]`); await p.clock.runFor(200);
    const a = await now(); await p.clock.runFor(57000);
    const z = await now(), t = await p.evaluate(() => document.getElementById('duLap').textContent), said = t.match(/lap (\d):([\d.]+),/);
    check(`${year}: beside the car after a click`, a.year === +year && a.marked === year && Math.abs(a.gap) < 8 && a.far < 25, a.text);
    check(`${year}: lap as in the plan`, Math.abs(+said[1] * 60 + +said[2] - want) < 0.6, t);
    check(`${year}: gap after 57 s: seconds and metres agree`, z.gap > 0 && z.late > 0.2 && z.text.endsWith('behind your car'), z.text);
  }
  await p.click('.runs[data-year="1950"]'); await p.clock.runFor(200000);
  check('a ghost that has been lapped is still counted right', await p.evaluate(() => F1.ghost.gap > F1.track.L && F1.ghost.s < F1.track.L), await now());

  await p.evaluate(() => F1.restart()); await p.clock.runFor(1000);
  check('it waits while the car stands on the grid', !(await now()).going, (await now()).text);
  await go('launch'); await p.clock.runFor(20000); await go('eras'); await p.clock.runFor(4000);
  check('and drives when the car does', (await now()).going);

  /* standing still after the ending: no ghost at racing speed beside a parked car */
  await go('finish'); check('Finish ends it', !(await now()).on); await p.clock.runFor(50000); await go('eras');
  const parked = await now(); await p.clock.runFor(12000); const off = await now();
  check('after the ending it waits until the car is fast again', off.going && off.gap > -40, { then: parked.text, later: off.text });

  await go('rain'); await p.evaluate(() => document.querySelector('#auto').click());
  const seen = []; for (let k = 0; k < 170 && !(await p.evaluate(() => F1.ending.on)); k++) { await p.clock.runFor(1000); const g = await now(); if (g.on && seen.at(-1)?.year !== g.year) seen.push({ year: g.year, n: 0 }); if (g.on) seen.at(-1).n++; }
  check('autopilot shows all three, about 22 s each', seen.map(x => x.year).join() === '1950,1986,2004' && seen.every(x => x.n >= 20 && x.n <= 27), seen);
  check('no console errors', !errors.length, errors);
  await b.close(); process.exitCode = bad ? 1 : 0;
})();
