// The start: the car stays on the grid until the visitor comes to Launch or the autopilot has left time to read Reflexes, and the lights wait for the 3D view.
// About 40 s, on the graphics card; two cases at a time. Exits with 1 if a check fails.
// Usage: node tests/start.cjs [src]
const { launchGpu, open } = require('./_page.cjs');
let bad = 0;
const check = (what, ok, got) => { if (!ok) bad++; console.log(ok ? 'ok    ' : 'FAILED', what, JSON.stringify(got)); };
const state = p => p.evaluate(() => ({ mode: F1.car.mode, lights: F1.lights, ready: !!F1.ready3d, status: document.querySelector('#status').textContent }));
const go = (p, id) => p.click(`#rail [data-ch=${id}]`);
const cases = {
  async reading(p) {
    await go(p, 'reflex'); await p.waitForTimeout(5000); const s = await state(p);
    check('in Start and Reflexes nothing starts by itself', s.ready && s.mode === 'grid' && s.lights === 0, s);
    await go(p, 'launch'); await p.waitForTimeout(5000); const t = await state(p);
    check('coming to Launch starts the lights', t.mode === 'grid' && t.lights > 0, t);
    await p.waitForFunction(() => F1.car.mode === 'race', null, { timeout: 12000 }); check('and then the car', true, 0);
  },
  async autopilot(p) {
    await p.click('#auto'); await p.waitForFunction(() => F1.rooms.film); await p.evaluate(() => { const r = F1.rooms; r.play(100); r.play(r.t + r.left() - 1.5); });   /* the end of the tour of the garage and the tunnel */
    await p.waitForFunction(() => !F1.rooms.on, null, { timeout: 8000 }); await p.waitForTimeout(6000); const s = await state(p);
    check('the autopilot first leaves time to read Reflexes', s.mode === 'grid' && s.lights === 0, s);
    await p.waitForFunction(() => F1.lights > 0, null, { timeout: 40000 }); check('and then starts the lights', true, 0);
  },
  async early(p, release) {
    check('the landing page covers everything while the models load', await p.evaluate(() => !!document.elementFromPoint(innerWidth / 2, 20).closest('#landing') && document.querySelector('main').inert), 0);
    await p.evaluate(() => document.querySelector('#launch').scrollIntoView({ block: 'center', behavior: 'instant' })); await p.waitForTimeout(8000); const s = await state(p);   /* as when a page opened further down is loaded again */
    check('being at Launch while the models load starts nothing yet', !s.ready && s.mode === 'grid' && s.lights === 0, s);
    release(); await p.waitForFunction(() => F1.ready3d, null, { timeout: 60000 }); await p.waitForTimeout(2600); const t = await state(p);
    check('the lights start once the view is there', t.mode === 'grid' && t.lights > 0, t);
  },
  async no3d(p) {
    await p.waitForFunction(() => document.body.classList.contains('no3d'), null, { timeout: 5000 });
    await go(p, 'launch'); await p.waitForTimeout(5000); const s = await state(p);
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
