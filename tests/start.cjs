// The start: the car stays on the grid until the visitor scrolls or starts the autopilot, and the lights wait for the 3D view.
// About 25 s, on the graphics card; two cases at a time. Exits with 1 if a check fails.
// Usage: node tests/start.cjs [src]
const { launchGpu, open } = require('./_page.cjs');
let bad = 0;
const check = (what, ok, got) => { if (!ok) bad++; console.log(ok ? 'ok    ' : 'FAILED', what, JSON.stringify(got)); };
const state = p => p.evaluate(() => ({ mode: F1.car.mode, lights: F1.lights, ready: !!F1.ready3d, status: document.querySelector('#status').textContent }));
const cases = {
  async reading(p) {
    await p.waitForTimeout(9000); const s = await state(p);
    check('without scrolling nothing starts', s.ready && s.mode === 'grid' && s.lights === 0, s);
    await p.mouse.wheel(0, 300); await p.waitForTimeout(2000); const t = await state(p);
    check('scrolling starts the lights', t.mode === 'grid' && t.lights > 0, t);
    await p.waitForFunction(() => F1.car.mode === 'race', null, { timeout: 12000 }); check('and then the car', true, 0);
  },
  async autopilot(p) {
    await p.click('#auto'); await p.waitForTimeout(2000); const s = await state(p);
    check('the autopilot starts the lights', s.mode === 'grid' && s.lights > 0, s);
  },
  async early(p, release) {
    await p.mouse.wheel(0, 300); await p.waitForTimeout(8000); const s = await state(p);
    check('scrolling while the models load starts nothing yet', !s.ready && s.mode === 'grid' && s.lights === 0, s);
    release(); await p.waitForFunction(() => F1.ready3d, null, { timeout: 60000 }); await p.waitForTimeout(2200); const t = await state(p);
    check('the lights start once the view is there', t.mode === 'grid' && t.lights > 0, t);
  },
  async no3d(p) {
    await p.waitForFunction(() => document.body.classList.contains('no3d'), null, { timeout: 5000 });
    await p.evaluate(() => scrollTo(0, 300));   /* the simulated wheel gets no answer from this page */ await p.waitForTimeout(2000); const s = await state(p);
    check('without Three.js the lights work too, with no long wait', s.lights > 0, s);
  }
};
(async () => {
  const b = await launchGpu(), folder = process.argv.includes('src') ? 'src' : 'dist';
  const one = async name => {
    let release = null; const held = new Promise(r => { release = r; });
    const { page, errors } = await open(b, { folder, three: name !== 'no3d', ready: !['no3d', 'early'].includes(name), before: name === 'early' && (p => p.route(/f1_car_lite\.glb/, async r => { await held; await r.continue(); })) });
    await cases[name](page, release); check(`${name}: no console errors`, !errors.length, errors); page.close().catch(() => {});   /* it may wait for the file that was held back */
  };
  /* two pages at a time: four at once were too much for the graphics card */
  await Promise.all([['reading', 'no3d'], ['early', 'autopilot']].map(async list => { for (const name of list) await one(name); }));
  await b.close(); process.exitCode = bad ? 1 : 0;
})();
