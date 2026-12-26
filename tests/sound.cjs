// The car sound: the button, the level in every chapter, revs equal to the dashboard, cuts without a false Doppler effect.
// Usage: node tests/sound.cjs [src] [3d] [ultra] [file]     default: dist/ without 3D
//   3d, ultra   with the scene on the real graphics card (its camera is the listener)
//   file        dist/index.html opened from disk, as with a double click
const path = require('path');
const { pathToFileURL } = require('url');
const { launch2d, launchGpu, open } = require('./_page.cjs');
const has = k => process.argv.includes(k), three = has('3d') || has('ultra');
if (has('file')) process.env.F1_PAGE = pathToFileURL(path.resolve(__dirname, '../dist/index.html')).href;
let failed = 0;
const check = (name, ok, info = '') => { if (!ok) failed++; console.log(ok ? 'ok    ' : 'FAILED', name, info); };
(async () => {
  const b = await (three ? launchGpu() : launch2d());
  const { page: p, errors } = await open(b, { three, folder: has('src') ? 'src' : 'dist', query: three ? '?gfx=' + (has('ultra') ? 'ultra' : 'classic') : '' });
  const state = () => p.evaluate(() => [document.querySelector('#snd').textContent, document.querySelector('#snd').getAttribute('aria-pressed'), F1.sound.ctx ? F1.sound.ctx.state : 'none'].join(', '));
  check('off by default', await state() === 'Sound off, false, none');
  await p.click('#snd');
  await p.waitForFunction(() => F1.sound.on, null, { timeout: 5000 }).catch(() => {});
  check('the button turns it on', await state() === 'Sound on, true, running', await state());
  if (!await p.evaluate(() => F1.sound.on)) { console.log('errors:', errors.join(' | ')); await b.close(); process.exit(1); }

  // loudness (RMS, dBFS) and peak over a time, measured before the limiter
  await p.evaluate(() => {
    const { ctx, master } = F1.sound, an = window.__an = ctx.createAnalyser(); an.fftSize = 8192; master.connect(an);
    window.__level = async ms => { const d = new Float32Array(8192); let e = 0, n = 0, peak = 0, bad = false; const end = performance.now() + ms;
      while (performance.now() < end) { await new Promise(r => setTimeout(r, 100)); an.getFloatTimeDomainData(d); for (const v of d) { if (!Number.isFinite(v)) bad = true; e += v * v; n++; peak = Math.max(peak, Math.abs(v)); } }
      return { db: +(10 * Math.log10(e / n + 1e-12)).toFixed(1), peak: +peak.toFixed(2), bad }; };
    document.documentElement.style.scrollBehavior = 'auto';
  });
  await p.evaluate(() => scrollTo(0, 20));   // the lights, and with them the revs, start with the first scroll
  await p.waitForFunction(() => F1.car.revs, null, { timeout: 20000 });
  await p.waitForTimeout(600);
  const grid = await p.evaluate(async () => ({ ...await __level(500), rpm: Math.round(F1.sound.drive.rpm) }));
  check('revs on the grid are heard', grid.db > -50 && grid.rpm > 9000, JSON.stringify(grid));
  await p.waitForFunction(() => F1.car.mode === 'race', null, { timeout: 20000 });

  const ids = await p.evaluate(() => [...document.querySelectorAll('main .ch')].map(s => s.id));
  for (let i = 1; i < ids.length; i++) {
    await p.evaluate(i => { document.querySelectorAll('main .ch')[i].scrollIntoView({ block: 'center' }); F1.view.ps = i; }, i);
    await p.waitForTimeout(500);
    const r = await p.evaluate(async () => ({ ...await __level(900), m: Math.round(F1.sound.info.distance), pitch: +F1.sound.info.pitch.toFixed(2) }));
    check(ids[i].padEnd(9), !r.bad && r.db > (['pit', 'eras'].includes(ids[i]) ? -80 : -50) && r.peak < 4 && (r.pitch === 1 || (three && ids[i] === 'pit')), JSON.stringify(r));
  }

  await p.evaluate(() => F1.warp('straight'));   // out of the pit lane, or it would stay in first gear
  // revs and gears against the dashboard, for 5 s of driving; gear changes take a moment, so not every frame can match
  const drive = await p.evaluate(() => new Promise(done => { let n = 0, same = 0, gears = new Set(); const end = performance.now() + 5000;
    const f = () => { const d = F1.sound.drive, c = F1.car; n++; gears.add(d.gear); if (d.gear === c.gear && Math.abs(d.rpm - c.rpm) < 400) same++; if (performance.now() < end) requestAnimationFrame(f); else done({ same: +(same / n).toFixed(2), gears: [...gears].join(' ') }); }; f(); }));
  check('revs and gear follow the dashboard', drive.same > 0.8, JSON.stringify(drive));
  const cut = await p.evaluate(async () => { let resets = 0; const o = F1.sound.reset; F1.sound.reset = function (c) { resets++; return o.call(this, c); };
    await new Promise(r => setTimeout(r, 1000)); const before = resets; F1.warp('brake'); await new Promise(r => setTimeout(r, 300)); F1.sound.reset = o; return { before, after: resets }; });
  check('only a cut resets the sound', cut.before === 0 && cut.after === 1, JSON.stringify(cut));

  await p.click('#snd'); await p.waitForTimeout(500);
  check('the button turns it off', await state() === 'Sound off, false, suspended', await state());
  await p.click('#snd'); await p.waitForTimeout(500);
  check('and on again', await state() === 'Sound on, true, running', await state());
  check('no console errors', !errors.filter(e => !has('file') || !/CORS|ERR_FAILED/.test(e)).length, errors.join(' | '));
  await b.close();
  process.exitCode = failed ? 1 : 0;
})();
