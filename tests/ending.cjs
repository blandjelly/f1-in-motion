// The ending in Finish, without 3D and on a clock of its own: it begins once per visit, the car crosses the line and parks, the lap with
// the parked car in it does not count, and leaving the chapter lets the car race again. Exits with 1 if a check fails.
// Usage: node tests/ending.cjs [src]
const { launch2d, open } = require('./_page.cjs');
let bad = 0;
const check = (what, ok, got) => { if (!ok) bad++; console.log(ok ? 'ok    ' : 'FAILED', what, got === undefined ? '' : JSON.stringify(got)); };
(async () => {
  const b = await launch2d(), folder = process.argv.includes('src') ? 'src' : 'dist';
  {
    const { page: p, errors } = await open(b, { three: false, folder, before: p => p.clock.install() });
    await p.waitForFunction(() => window.F1 && F1.view); await p.clock.runFor(25000); await p.evaluate(() => { document.documentElement.style.scrollBehavior = 'auto'; });
    const go = async (id, ms) => { await p.evaluate(id => document.querySelector(`#rail [data-ch=${id}]`).click(), id); await p.clock.runFor(ms); };
    const state = () => p.evaluate(() => ({ on: F1.ending.on, run: F1.ending.run, line: +F1.ending.line.toFixed(1), s: Math.round(F1.car.s), v: +F1.car.v.toFixed(1), laps: F1.car.laps.length, mode: F1.car.mode, ps: +F1.view.ps.toFixed(2) }));
    await go('finish', 4500); let s = await state(); check('from the grid straight to Finish: the ending runs, before the line', s.on && s.run === 1 && s.line < 0 && s.s > 3130, s);
    await p.clock.runFor(20000); s = await state(); const laps = s.laps; check('the car has crossed the line and stands', s.line > 5 && s.v === 0 && Math.abs(s.s - 335) < 2, s);
    await p.clock.runFor(20000); s = await state(); check('it stays there, and the ending does not begin again', s.v === 0 && s.run === 1, s);
    await go('eras', 9000); s = await state(); check('back in Eras the car races again', !s.on && s.v > 15, s);
    await go('finish', 26000); s = await state(); check('the next visit shows it again, and the lap with the parked car is not in the table', s.on && s.run === 2 && s.line > 0 && laps === 1 && s.laps === 1, s);
    await p.evaluate(() => document.querySelector('#regrid').click()); await p.clock.runFor(6000); s = await state(); check('Back to the grid', !s.on && s.mode === 'grid' && s.ps === await p.evaluate(() => F1.view.ids.indexOf('reflex')), s);
    check('no console errors', !errors.length, errors);
  }
  await b.close(); process.exitCode = bad ? 1 : 0;
})();
