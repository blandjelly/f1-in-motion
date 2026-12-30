// The ending in Finish, without 3D and on a clock of its own: it begins once per visit, the car crosses the line and parks (or rolls out), a lap after the flag does
// not count, and leaving the chapter lets the car race again. Exits with 1 if a check fails.
// Usage: node tests/ending.cjs [src]
const { launch2d, open } = require('./_page.cjs');
let bad = 0;
const check = (what, ok, got) => { if (!ok) bad++; console.log(ok ? 'ok    ' : 'FAILED', what, got === undefined ? '' : JSON.stringify(got)); };
(async () => {
  const b = await launch2d(), folder = process.argv.includes('src') ? 'src' : 'dist';
  const one = async (query, f) => {
    const { page: p, errors } = await open(b, { three: false, folder, query, before: p => p.clock.install() });
    await p.waitForFunction(() => window.F1 && F1.view); await p.clock.runFor(25000); await p.evaluate(() => { document.documentElement.style.scrollBehavior = 'auto'; });
    const go = async (id, ms) => { await p.evaluate(id => document.querySelector(`#rail [data-ch=${id}]`).click(), id); await p.clock.runFor(ms); };
    const state = () => p.evaluate(() => ({ on: F1.ending.on, run: F1.ending.run, line: +F1.ending.line.toFixed(1), s: Math.round(F1.car.s), v: +F1.car.v.toFixed(1), laps: F1.car.laps.length, mode: F1.car.mode, ps: +F1.view.ps.toFixed(2) }));
    await f(p, go, state); check(`${query || 'default'}: no console errors`, !errors.length, errors); await p.close();
  };
  await Promise.all([
    one('', async (p, go, state) => {
      await go('finish', 4500); let s = await state(); check('from the grid straight to Finish: the ending runs, before the line', s.on && s.run === 1 && s.line < 0 && s.s > 3130, s);
      await p.clock.runFor(20000); s = await state(); const laps = s.laps; check('the car has crossed the line and stands', s.line > 5 && s.v === 0 && Math.abs(s.s - 335) < 2, s);
      await p.clock.runFor(20000); s = await state(); check('it stays there, and the ending does not begin again', s.v === 0 && s.run === 1, s);
      await go('eras', 9000); s = await state(); check('back in Eras the car races again', !s.on && s.v > 15, s);
      await go('finish', 26000); s = await state(); check('the next visit shows it again', s.on && s.run === 2 && s.line > 0 && s.laps === laps + 1, s);
      await p.evaluate(() => document.querySelector('#regrid').click()); await p.clock.runFor(6000); s = await state(); check('Back to the grid', !s.on && s.mode === 'grid' && s.ps < 0.1, s);
    }),
    one('?end=chase,orbit,fast', async (p, go, state) => {
      await go('finish', 14000); let s = await state(); const laps = s.laps; check('without the stop the car rolls out', s.line > 1 && s.v > 20, s);
      await p.clock.runFor(120000); s = await state(); check('and a lap after the flag does not count', s.laps === laps && s.v > 5, s);
    })
  ]);
  await b.close(); process.exitCode = bad ? 1 : 0;
})();
