// The car sound: the button, the level in every chapter, revs equal to the dashboard, cuts without a false Doppler effect, the V10 of the ghost in Eras, rain and spray, the fireworks of the ending.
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
  await p.evaluate(() => F1.restart());   // the lights, and with them the revs
  await p.waitForFunction(() => F1.car.revs, null, { timeout: 20000 });
  await p.waitForTimeout(600);
  const grid = await p.evaluate(async () => ({ ...await __level(500), rpm: Math.round(F1.sound.drive.rpm) }));
  check('revs on the grid are heard', grid.db > -50 && grid.rpm > 9000, JSON.stringify(grid));
  await p.waitForFunction(() => F1.car.mode === 'race', null, { timeout: 20000 });

  const goTo = async id => { await p.evaluate(id => { document.getElementById(id).scrollIntoView({ block: 'center' }); F1.view.ps = F1.view.ids.indexOf(id); }, id); await p.waitForTimeout(500); };
  const ids = await p.evaluate(() => [...document.querySelectorAll('main .ch')].map(s => s.id));
  for (let i = 1; i < ids.length; i++) {
    await p.evaluate(i => { document.querySelectorAll('main .ch')[i].scrollIntoView({ block: 'center' }); F1.view.ps = i; }, i);
    await p.waitForTimeout(500);
    const r = await p.evaluate(async () => ({ ...await __level(900), m: Math.round(F1.sound.info.distance), pitch: +F1.sound.info.pitch.toFixed(2) }));
    check(ids[i].padEnd(9), !r.bad && r.db > (['pit', 'eras'].includes(ids[i]) ? -80 : -50) && r.peak < 4 && (r.pitch === 1 || (three && ids[i] === 'pit')), JSON.stringify(r));
  }

  /* the ghost of 2004 in Eras: its V10 instead of the page's car, also from the button in the panel */
  await goTo('eras');
  const ghost = year => p.evaluate(async year => {
    document.querySelector(`.runs[data-year="${year}"]`).click(); const end = performance.now() + 15000; while (!F1.ghost.going && performance.now() < end) await new Promise(r => setTimeout(r, 50)); await new Promise(r => setTimeout(r, 500));
    const A = F1.sound, an = A.ctx.createAnalyser(), f = new Float32Array(4096), sum = new Float64Array(4096); an.fftSize = 8192; an.smoothingTimeConstant = 0; A.panner.connect(an); let rpm = 0, m = 0;
    const level = __level(3000), stop = performance.now() + 3000; while (performance.now() < stop) { await new Promise(r => setTimeout(r, 90)); an.getFloatFrequencyData(f); f.forEach((x, i) => { sum[i] += 10 ** (x / 10); }); rpm = Math.max(rpm, A.drive.rpm); m = Math.max(m, A.info.distance); }
    let all = 0, low = 0; sum.forEach((x, i) => { all += x; if (i * A.ctx.sampleRate / 8192 < 600) low += x; }); A.panner.disconnect(an);
    return { ...await level, voice: A.opt.voice, rpm: Math.round(rpm), below600: +(low / all).toFixed(2), m: Math.round(m), button: !document.querySelector('#duHear').hidden };
  }, year);
  const v6 = await ghost(1950), v10 = await ghost(2004), back = await ghost(1986);
  check('1950 and 1986 keep the sound of the car', v6.voice === 'raw' && back.voice === 'raw' && v6.rpm < 12400 && back.rpm < 12400, JSON.stringify(v6) + JSON.stringify(back));
  check('2004 is a V10: higher revs, higher notes', v10.voice === 'v10' && v10.rpm > 15000 && v10.rpm < 20000 && v10.below600 < v6.below600 / 2 && !v10.bad && v10.peak < 4 && !v10.button, JSON.stringify(v10));
  await p.evaluate(() => document.querySelector('.runs[data-year="2004"]').click()); await p.click('#snd'); await p.waitForTimeout(500);
  const shy = await p.evaluate(() => !document.querySelector('#duHear').hidden); await p.click('#duHear'); await p.waitForTimeout(600);
  check('"Hear the V10" turns the sound on and goes away', shy && await p.evaluate(() => F1.sound.on && document.querySelector('#duHear').hidden && document.querySelector('#snd').textContent === 'Sound on'));
  await goTo('straight'); check('leaving Eras brings the car back', await p.evaluate(() => F1.sound.opt.voice === 'raw' && F1.sound.drive.box.gears.length === 8));

  await p.evaluate(() => F1.arrive('straight', 1470));   // out of the pit lane, or it would stay in first gear
  // revs and gears against the dashboard, for 5 s of driving; gear changes take a moment, so not every frame can match
  const drive = await p.evaluate(() => new Promise(done => { let n = 0, same = 0, gears = new Set(); const end = performance.now() + 5000;
    const f = () => { const d = F1.sound.drive, c = F1.car; n++; gears.add(d.gear); if (d.gear === c.gear && Math.abs(d.rpm - c.rpm) < 400) same++; if (performance.now() < end) requestAnimationFrame(f); else done({ same: +(same / n).toFixed(2), gears: [...gears].join(' ') }); }; f(); }));
  check('revs and gear follow the dashboard', drive.same > 0.8, JSON.stringify(drive));
  const cut = await p.evaluate(async () => { let resets = 0; const o = F1.sound.reset; F1.sound.reset = function (c) { resets++; return o.call(this, c); };
    await new Promise(r => setTimeout(r, 1000)); const before = resets; F1.pitStop(); await new Promise(r => setTimeout(r, 300)); F1.sound.reset = o; return { before, after: resets }; });
  check('only a cut resets the sound', cut.before === 0 && cut.after === 1, JSON.stringify(cut));
  // the rain is quieter while the car stands in the box than when it has driven off
  const box = await p.evaluate(async () => { const o = F1.sound.update, share = { in: null, out: null }; const i = F1.view.ids.indexOf('pit'); document.querySelectorAll('main .ch')[i].scrollIntoView({ block: 'center' }); F1.view.ps = i; F1.sound.update = function (dt, a) { const k = a.weather.rain / F1.weather.rain; if (F1.weather.rain > 0.5) { if (F1.pit.on && !F1.pit.gone) share.in = k; else if (F1.pit.gone > 9) share.out = k; } return o.call(this, dt, a); };
    const end = performance.now() + 25000; while (share.out === null && performance.now() < end) await new Promise(r => setTimeout(r, 200)); F1.sound.update = o; return share; });
  check('the rain is quieter in the pit box', box.in > 0.3 && box.in < 0.5 && box.out === 1, JSON.stringify(box));

  /* The fireworks of the ending, on their own bus. Their bursts are pushed by hand (without 3D there are no others; with it those of the scene are held back meanwhile). */
  const toChapter = id => p.evaluate(id => { const i = F1.view.ids.indexOf(id); document.querySelectorAll('main .ch')[i].scrollIntoView({ block: 'center' }); F1.view.ps = i; }, id);
  await toChapter('finish');
  await p.waitForFunction(() => F1.ending.on && F1.sound.fireworks.bus, null, { timeout: 10000 });
  await p.evaluate(() => {
    const A = F1.sound, q = F1.ending.bursts, tap = node => { const an = A.ctx.createAnalyser(); an.fftSize = 2048; node.connect(an); return an; };
    const bus = tap(A.fireworks.bus), car = tap(A.panner), all = tap(A.master), d = new Float32Array(2048), vol = 20 * Math.log10(A.opt.volume);
    const power = an => { an.getFloatTimeDomainData(d); let e = 0, peak = 0; for (const v of d) { e += v * v; peak = Math.max(peak, Math.abs(v)); } return [e / d.length, peak]; };
    const db = e => +(10 * Math.log10(e + 1e-12)).toFixed(1), wait = ms => new Promise(r => setTimeout(r, ms));
    q.push = () => 0;
    /* a shell of middle size 650 m to the side of the car */
    window.__burst = (willow = false) => { const t = F1.where(); Array.prototype.push.call(q, { x: t.x, y: 200, z: -t.y + 650, big: 115, willow }); };
    /* a salvo as scene/fireworks.js sends it, heard for ms: the loudest half second of the fireworks against the car at that time */
    window.__salvo = async (ms, shells = 6) => {
      for (let i = 0; i < shells; i++) setTimeout(__burst, 120 * i, i === 3);
      const got = [], end = performance.now() + ms; let peak = 0;
      while (performance.now() < end) { await wait(45); const [b] = power(bus), [c] = power(car); peak = Math.max(peak, power(all)[1]); got.push([b, c]); }
      let best = [0, 0]; for (let i = 0; i + 10 <= got.length; i++) { const m = [0, 1].map(k => got.slice(i, i + 10).reduce((a, g) => a + g[k], 0) / 10); if (m[0] > best[0]) best = m; }
      return { fireworks: +(db(best[0]) + vol).toFixed(1), car: +(db(best[1]) + vol).toFixed(1), peak: +peak.toFixed(2), v: Math.round(F1.car.v) };
    };
    /* seconds from the burst to its sound */
    window.__delay = async () => {
      const t = A.ctx.currentTime; __burst();
      while (A.ctx.currentTime - t < 4) { await wait(5); if (power(bus)[1] > 0.002) return +(A.ctx.currentTime - t).toFixed(2); }
      return -1;
    };
    window.__silence = async ms => { let peak = 0; const end = performance.now() + ms; while (performance.now() < end) { await wait(40); peak = Math.max(peak, power(bus)[1]); } return +peak.toFixed(4); };
  });
  await p.waitForFunction(() => F1.ending.line > 1, null, { timeout: 40000 });
  const moving = await p.evaluate(() => __salvo(3500));
  check('fireworks are heard beside a car that moves, and do not drown it', moving.v > 5 && Math.abs(moving.car - moving.fireworks) <= 5 && moving.peak < 1, JSON.stringify(moving));
  /* pairs of fountains beside the track, one after another as they go off beside a car at 40 m/s */
  const jets = await p.evaluate(async () => {
    const q = F1.ending.bursts, t = F1.where(); F1.sound.fireworks.stop();
    for (let i = 0; i < 12; i++) setTimeout(() => Array.prototype.push.call(q, { x: t.x + 45, y: 1.5, z: -t.y + (i % 2 ? 18.6 : -18.6), jet: true }), 175 * i);
    return __salvo(3000, 0);
  });
  check('the fountains are heard, and do not drown the car', jets.fireworks > jets.car - 14 && jets.fireworks < jets.car + 5 && jets.peak < 1, JSON.stringify(jets));
  await p.waitForFunction(() => F1.car.v === 0, null, { timeout: 30000 });
  await p.waitForTimeout(5000);
  const delay = await p.evaluate(() => __delay());   // 680 m: about 1 s, half as long as in life
  check('a bang is heard later than it is seen', delay > 0.85 && delay < 1.2, delay + ' s');
  await p.waitForTimeout(3500);
  const parked = await p.evaluate(() => __salvo(4500));
  check('and clearly beside one that stands, without clipping', parked.fireworks > parked.car - 9 && parked.fireworks < parked.car + 3 && parked.peak < 1, JSON.stringify(parked));
  const many = await p.evaluate(async () => { F1.sound.fireworks.stop(); for (let i = 0; i < 40; i++) __burst(); await new Promise(r => setTimeout(r, 200)); return F1.sound.fireworks.voices.size; });
  check('at most 16 at a time', many === 16, many);
  /* what is on its way is dropped, and nothing comes afterwards */
  const dropped = async how => {
    await p.evaluate(async () => { F1.sound.fireworks.stop(); __burst(true); await new Promise(r => setTimeout(r, 200)); });
    const had = await p.evaluate(() => F1.sound.fireworks.voices.size);
    await how(); await p.waitForTimeout(200);
    const r = await p.evaluate(async () => ({ left: F1.sound.fireworks.voices.size, waiting: F1.ending.bursts.length, peak: await __silence(2500) }));
    return { had, ...r };
  };
  const gone = r => r.had === 1 && r.left === 0 && r.waiting === 0 && r.peak < 0.001;
  const hide = h => p.evaluate(h => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => h }); document.dispatchEvent(new Event('visibilitychange')); }, h);
  const hidden = await dropped(async () => { await hide(true); await p.waitForTimeout(400); await hide(false); });
  check('a hidden tab drops them', gone(hidden), JSON.stringify(hidden));
  const off = await dropped(async () => { await p.click('#snd'); await p.waitForTimeout(400); await p.evaluate(() => { for (let i = 0; i < 5; i++) __burst(); }); await p.waitForTimeout(400); await p.click('#snd'); });
  check('so does the button, and no backlog when it is on again', gone(off), JSON.stringify(off));
  const left = await dropped(() => toChapter('eras'));
  check('and leaving Finish', gone(left), JSON.stringify(left));
  await p.evaluate(() => delete F1.ending.bursts.push);
  if (three) {
    await toChapter('finish');
    await p.waitForFunction(() => F1.sound.fireworks.voices.size > 0, null, { timeout: 40000 }).catch(() => {});
    check('the bursts of the scene are heard', await p.evaluate(() => F1.sound.fireworks.voices.size > 0));
  }

  /* Rain and spray, rendered offline through the page's own synthesizer and nodes, a few metres behind the car: the levels do not depend on what the page is doing (the noise is random, so they vary by about 1 dB).
     Without the parts of the car that are left out (0) only the one that is measured remains. high: the share above 4 kHz, in dB. */
  const heard = await p.evaluate(async () => {
    const A = F1.sound, fs = 48000, OFF = { exhaust: 0, turbo: 0, mguk: 0, air: 0 };
    const db = e => +(10 * Math.log10(e + 1e-12)).toFixed(1);
    const at = kmh => { const v = kmh / 3.6; return { v, gear: v ? 6 : 1, rpm: v ? 10500 : 4200, thr: v ? 1 : 0, brk: 0, aL: v ? 3 : 0, mode: 'race' }; };
    const cam = { matrixWorld: { elements: [0, 0, 1, 0, 0, 1, 0, 0, -1, 0, 0, 0, -6, 1.2, 0, 1] }, updateMatrixWorld() {} };
    /* weather: from the start, then: what it changes to at once in the middle */
    const render = async (kmh, weather, opt, then) => {
      const s = new A.constructor({ worklet: A.opt.worklet, volume: A.opt.volume, voice: A.opt.voice, ...opt }), car = at(kmh);
      const ctx = s.ctx = new OfflineAudioContext(2, fs * 4, fs); await s._build();
      s.master.disconnect(); s.master.connect(ctx.destination); s.master.gain.value = s.opt.volume;   /* before the limiter, as above */
      const say = w => { for (let i = 0; i < 60; i++) s.update(1 / 60, { position: { x: 0, y: 0.4, z: 0 }, forward: { x: 1, y: 0, z: 0 }, car, camera: cam, ride: 1, weather: w }); };
      /* the messages need a moment to reach the audio thread */
      const stop = (t, w) => ctx.suspend(t).then(async () => { say(w); await new Promise(r => setTimeout(r, 60)); ctx.resume(); });
      s.reset(car); stop(0, weather); if (then) stop(2.5, then);
      const buf = await ctx.startRendering(), hp = [0, 0]; let e = 0, hi = 0, lr = 0, peak = 0, bad = false;
      const [L, R] = [buf.getChannelData(0), buf.getChannelData(1)], a = Math.exp(-2 * Math.PI * 4000 / fs), from = fs * 1.5;
      for (let i = from; i < L.length; i++) {
        [L, R].forEach((d, c) => { const v = d[i]; hp[c] = a * (hp[c] + v - d[i - 1]); e += v * v; hi += hp[c] * hp[c]; peak = Math.max(peak, Math.abs(v)); if (!Number.isFinite(v)) bad = true; });
        lr += L[i] * R[i];
      }
      const power = (a, b) => { let e = 0; for (let i = a * fs; i < b * fs; i++) e += L[i] * L[i]; return e / (b - a) / fs; };
      const n = 2 * (L.length - from);
      return { db: db(e / n), high: db(hi / n), peak: +peak.toFixed(3), onset: db(power(2.5, 2.53) / (power(3, 4) + 1e-12)), alike: +(2 * lr / (e + 1e-12)).toFixed(2), bad };
    };
    const dry = { wet: 0, rain: 0 }, wet = { wet: 1, rain: 1 };
    return {
      none: await render(250, dry, OFF), engine: await render(250, dry, { air: 0 }), air: await render(250, dry, { ...OFF, air: 1 }),
      rain: await render(250, wet, { ...OFF, spray: 0 }), stand: await render(0, wet, OFF), spray: await render(250, wet, { ...OFF, rain: 0 }),
      slow: await render(80, wet, { ...OFF, rain: 0 }), still: await render(0, wet, { ...OFF, rain: 0 }),
      dry: await render(250, dry), wet: await render(250, wet), fast: await render(340, wet), cut: await render(250, dry, OFF, wet),
    };
  });
  const H = heard, under = k => +(H.engine.db - H[k].db).toFixed(1), show = (...k) => k.map(k => k + ' ' + JSON.stringify(H[k])).join('  ');
  check('dry: no rain, no spray', H.none.peak === 0, show('none'));
  check('rain stays under the engine', under('rain') >= 18 && under('rain') <= 26, under('rain') + ' dB  ' + show('engine', 'rain'));
  check('spray stays under the engine', under('spray') >= 10 && under('spray') <= 16, under('spray') + ' dB  ' + show('spray', 'air'));
  check('spray grows with speed', H.still.peak === 0 && H.spray.db - H.slow.db > 12, show('still', 'slow'));
  check('rain is heard at a standstill', H.stand.db > -60 && Math.abs(H.stand.db - H.rain.db) < 1.5, show('stand'));
  check('rain is all around', Math.abs(H.rain.alike) < 0.3, 'left and right alike: ' + H.rain.alike);
  check('wet is brighter than dry', H.wet.high > H.dry.high + 1 && H.wet.db < H.dry.db + 2, show('dry', 'wet'));
  check('a cut into the rain fades in', H.cut.onset < -8 && H.cut.db > -45, 'first 30 ms against the end: ' + H.cut.onset + ' dB');
  check('no clipping, no NaN', Object.values(H).every(r => !r.bad && r.peak < 4), show('fast'));

  await p.click('#snd'); await p.waitForTimeout(500);
  check('the button turns it off', await state() === 'Sound off, false, suspended', await state());
  await p.click('#snd'); await p.waitForTimeout(500);
  check('and on again', await state() === 'Sound on, true, running', await state());
  check('no console errors', !errors.filter(e => !has('file') || !/CORS|ERR_FAILED/.test(e)).length, errors.join(' | '));
  await b.close();
  process.exitCode = failed ? 1 : 0;
})();
