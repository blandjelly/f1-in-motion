// The graphics mode switch on the real graphics card: classic by default, the button and the stored choice, and the way
// back to classic when WebGPU, the graphics card or the car model is missing. Exits with 1 if any check fails.
// Usage: node tests/graphics.cjs [src] [only=surroundings,ground]      (all of it takes about 2 minutes)
const { launchGpu, open } = require('./_page.cjs');
const folder = process.argv.includes('src') ? 'src' : 'dist';
let bad = 0;
const check = (what, ok, got) => { if (!ok) bad++; console.log(ok ? 'ok    ' : 'FAILED', what, ok ? '' : '| got ' + JSON.stringify(got)); };
const state = p => p.evaluate(() => ({ mode: F1.gfx.mode, webgpu: !!(F1.stage && F1.stage.renderer.isWebGPURenderer), button: document.querySelector('#gfx').textContent, disabled: document.querySelector('#gfx').disabled, y: Math.round(scrollY), toast: document.querySelector('#toast').textContent, stored: localStorage.getItem('f1m-gfx'), search: location.search }));
const ready = (p, mode) => p.waitForFunction(m => window.F1 && F1.ready3d && F1.gfx.mode === m, mode, { timeout: 40000 }).catch(async e => {
  throw new Error(`no ${mode} scene: ${e.message.split('\n')[0]} ` + JSON.stringify(await p.evaluate(() => ({ mode: F1.gfx.mode, ready: !!F1.ready3d, stored: localStorage.getItem('f1m-gfx'), message: document.querySelector('#load').textContent }))));
});

(async () => {
  const b = await launchGpu();
  // each case in its own browser context, so the stored choices do not mix
  // prepare(page) runs before the page loads
  const browser = (opened, prepare) => ({ newPage: async o => { const c = await b.newContext(o); opened.push(c); const p = await c.newPage(); if (prepare) await prepare(p); return p; } });
  const cases = {
    async button(opened) {
      const { page: p, errors } = await open(browser(opened), { folder });
      let s = await state(p);
      check('classic by default', s.mode === 'classic' && !s.webgpu && s.button === 'Ultra off' && !s.disabled, s);
      await p.evaluate(() => { document.documentElement.style.scrollBehavior = 'auto'; scrollTo(0, 2000); });
      await p.waitForTimeout(300);
      await p.click('#gfx'); await ready(p, 'ultra'); s = await state(p);
      check('the button starts ultra on WebGPU', s.webgpu && s.button === 'Ultra on' && s.stored === 'ultra', s);
      check('the page stays where it was', Math.abs(s.y - 2000) < 5, s);
      await p.reload(); await ready(p, 'ultra');
      check('the choice survives a reload', true);
      await p.click('#gfx'); await ready(p, 'classic'); s = await state(p);
      check('the button returns to classic', !s.webgpu && s.stored === 'classic', s);
      check('no console errors', !errors.length, errors);
    },
    async noWebGPU(opened) {
      const { page: p } = await open(browser(opened, q => q.addInitScript(() => { delete Navigator.prototype.gpu; })), { folder, query: '?gfx=ultra' });
      const s = await state(p);
      check('without WebGPU: classic, button disabled, message', s.mode === 'classic' && s.disabled && /WebGPU/.test(s.toast), s);
    },
    async noAdapter(opened) {
      const { page: p } = await open(browser(opened, q => q.addInitScript(() => { GPU.prototype.requestAdapter = async () => null; })), { folder, query: '?gfx=ultra' });
      const s = await state(p);
      check('without a graphics card: classic, button disabled, message', s.mode === 'classic' && s.disabled && /WebGPU/.test(s.toast), s);
    },
    async deviceLost(opened) {
      const { page: p } = await open(browser(opened), { folder, query: '?gfx=ultra' });
      await p.evaluate(() => { F1.stage.renderer.onDeviceLost({ message: 'test' }); });
      await ready(p, 'classic'); const s = await state(p);
      check('graphics card lost while running: back to classic with a message', s.stored === 'classic' && /stopped ultra/.test(s.toast), s);
    },
    async slowModel(opened) {   // the model without a known size, arriving in parts over 24 s: the 20 s limit must not stop it
      const { page: p } = await open(browser(opened, q => q.addInitScript(() => {
        const real = window.fetch;
        window.fetch = async (r, i) => {
          const res = await real(r, i);
          if (!String(r.url || r).endsWith('/f1_car.glb')) return res;
          const data = new Uint8Array(await res.arrayBuffer()), n = 8, part = Math.ceil(data.length / n); let k = 0;
          return new Response(new ReadableStream({ async pull(c) { await new Promise(t => setTimeout(t, 3000)); c.enqueue(data.slice(k * part, ++k * part)); if (k === n) c.close(); } }), { status: 200 });
        };
      })), { folder, query: '?gfx=ultra' });
      const s = await state(p);
      check('a slow download without a known size still ends in ultra', s.mode === 'ultra' && s.webgpu, s);
    },
    async pitLane(opened) {   // the pit lane from Blender: light files in classic, full ones in ultra, and never a reason to fail
      const site = p => p.evaluate(() => ({ mode: F1.gfx.mode, site: !!F1.stage.pit.site, crew: F1.stage.pit.team ? F1.stage.pit.team.figures.length : 0, files: performance.getEntriesByType('resource').map(r => r.name.split('/').pop()).filter(n => /^pit_/.test(n)).sort().join() }));
      for (const [mode, files] of [['classic', 'pit_crew_lite.glb,pit_lane_lite.glb'], ['ultra', 'pit_crew.glb,pit_lane.glb']]) {
        const { page: p, errors } = await open(browser(opened), { folder, query: `?gfx=${mode}` }), s = await site(p);
        check(`${mode}: the pit lane from its own files`, s.mode === mode && s.site && s.crew === 16 && s.files === files && !errors.length, { ...s, errors });
        await p.close();
      }
      const { page: p } = await open(browser(opened, q => q.route('**/pit_lane.glb', r => r.abort())), { folder, query: '?gfx=ultra' }), s = await site(p);
      check('without its file: the built-in pit lane, still in ultra', s.mode === 'ultra' && !s.site, s);
    },
    async surroundings(opened) {   // the surroundings from Blender: in both modes, and never a reason to fail
      const env = p => p.evaluate(() => ({ mode: F1.gfx.mode, env: !!F1.stage.env, people: F1.stage.env ? F1.stage.env.people : 0, stand: F1.stage.env ? F1.stage.env.parts.ranges.length : 0, files: performance.getEntriesByType('resource').map(r => r.name.split('/').pop()).filter(n => /^environment/.test(n) && n.endsWith('.glb')).join() }));
      for (const [mode, file] of [['classic', 'environment_lite.glb'], ['ultra', 'environment.glb']]) {
        const { page: p, errors } = await open(browser(opened), { folder, query: `?gfx=${mode}` }), s = await env(p);
        check(`${mode}: the surroundings from their own file`, s.mode === mode && s.env && s.people > 10000 && s.files === file && !errors.length, { ...s, errors });
        await p.close();
      }
      const count = async query => { const { page: p } = await open(browser(opened), { folder, query }), s = await env(p); await p.close(); return s; };
      const plain = await count(''), mockup = await count('?env=mockup');
      check('?env=mockup takes nothing away', mockup.env && mockup.stand >= plain.stand, { plain, mockup });
      const { page: q } = await open(browser(opened, x => x.route('**/environment.glb', r => r.abort())), { folder, query: '?gfx=ultra' }), u = await env(q);
      check('without their file: the built-in ones, still in ultra', u.mode === 'ultra' && !u.env, u);
    },
    async ground(opened) {   // the pictures of the ground: without them it is plain, not gone
      for (const mode of ['classic', 'ultra']) {
        const { page: p, errors } = await open(browser(opened, q => q.route(/(asphalt|grime)\w*\.webp/, r => r.abort())), { folder, query: `?gfx=${mode}` });
        await p.waitForTimeout(800); const own = errors.filter(e => !/Failed to load resource|ERR_FAILED/.test(e)), now = await p.evaluate(() => F1.gfx.mode);
        check(`${mode}: the ground without its pictures`, now === mode && !own.length, { now, own: own.slice(0, 2) });
        await p.close();
      }
    },
    async stuckPitLane(opened) {   // a file that never arrives must not keep the page from starting
      const t = Date.now(), { page: p } = await open(browser(opened, q => q.route('**/pit_lane_lite.glb', () => {})), { folder }), took = (Date.now() - t) / 1000;
      const s = await p.evaluate(() => ({ mode: F1.gfx.mode, site: !!F1.stage.pit.site, car: !!F1.stage.car.setXray }));
      check('a pit lane that never arrives: the built-in one after 10 s', s.mode === 'classic' && !s.site && took > 9 && took < 30, { ...s, took });
    },
    async noModel(opened) {
      const { page: p } = await open(browser(opened, q => q.route('**/f1_car.glb', r => r.abort())), { folder, query: '?gfx=ultra' });
      const s = await state(p);
      check('ultra fails to load: back to classic with a message', s.mode === 'classic' && s.stored === 'classic' && s.search === '' && /could not start/.test(s.toast), s);
    }
  };
  /* two at a time, and closed when done: a page left open keeps drawing without a frame limit and starves the others */
  const only = (process.argv.find(a => a.startsWith('only=')) || '').slice(5).split(',').filter(Boolean), queue = Object.entries(cases).filter(([name]) => !only.length || only.includes(name));
  const worker = async () => {
    for (let c; (c = queue.shift());) {
      const opened = [];
      await c[1](opened).catch(e => check(c[0], false, e.message));
      await Promise.all(opened.map(x => x.close()));
    }
  };
  await Promise.all([worker(), worker()]);
  await b.close();
  process.exitCode = bad ? 1 : 0;
})();
