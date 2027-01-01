// The garage and the wind tunnel, the first two chapters, on the real graphics card: the tour starts by itself, the buttons on the car, the keys, dragging, the wind and the ceiling, the sound,
// scrolling between the two and the track, the tour that takes the page along, the autopilot, the number of draw calls, and the page without them. Exits with 1 if a check fails.
// Usage: node tests/rooms.cjs [src] [ultra] [1366x768] [rooms] [page] [without]     the last three: only these parts
const { launchGpu, open, sizes } = require('./_page.cjs');
const ultra = process.argv.includes('ultra'), folder = process.argv.includes('src') ? 'src' : 'dist', [[width, height]] = sizes([[1440, 900]]), gfx = '?gfx=' + (ultra ? 'ultra' : 'classic');
let bad = 0;
const check = (what, ok, got) => { if (!ok) bad++; console.log(ok ? 'ok    ' : 'FAILED', what, got === undefined ? '' : JSON.stringify(got)); };
/* what every part asks of its page */
function tools(p) {
  const now = () => p.evaluate(() => { const r = F1.rooms, v = s => getComputedStyle(document.querySelector('#rooms ' + s)); return { on: r.on, at: r.at, film: r.film, t: +r.t.toFixed(1), kmh: Math.round(r.speed * 3.6), up: +r.up.toFixed(2), card: document.querySelector('#rooms h2').textContent, told: +(+v('.card').opacity).toFixed(1), wind: +(+v('.wind').opacity).toFixed(1), marks: [...document.querySelectorAll('#rooms .mark')].filter(m => m.style.opacity === '1').map(m => m.textContent) }; });
  const until = (f, ms = 15000, arg) => p.waitForFunction(f, arg, { timeout: ms, polling: 100 }).then(() => true, () => false);
  /* draw calls of an ordinary frame: now and then ultra also takes the picture for its reflections, which counts twice */
  const calls = () => p.evaluate(async () => { const i = F1.stage.renderer.info, next = () => new Promise(r => requestAnimationFrame(r)), all = []; i.autoReset = false; for (let k = 0; k < 12; k++) { await next(); i.reset(); await next(); all.push(i.render.drawCalls ?? i.render.calls); } i.autoReset = true; return Math.min(...all); });
  const at = () => p.evaluate(() => F1.view.ids[Math.round(F1.view.p)]), roll = async n => { for (let k = 0; k < Math.abs(n); k++) { await p.mouse.wheel(0, 100 * Math.sign(n)); await p.waitForTimeout(40); } };
  return { now, until, calls, at, roll };
}
const parts = {
  /* the garage and the tunnel themselves */
  async rooms(b) {
    const { page: p, errors } = await open(b, { folder, width, height, query: gfx }), { now, until, calls } = tools(p);
    check('the tour runs by itself, in the garage', (await now()).film && (await now()).on === 'garage', await now());
    await p.evaluate(() => F1.rooms.play(10)); await p.waitForTimeout(900);
    const first = await now(); check('buttons on the car', first.marks.length >= 3, first.marks);

    await p.click('#rooms .mark[data-k="1"]'); const went = await until(() => F1.rooms.at === 1 && !F1.rooms.film && document.querySelector('#rooms').classList.contains('told'));
    await p.waitForTimeout(2600); const wheel = await now(); check('a click on the front wheel goes there and stops the tour', went && wheel.card === 'Front wheel and brake' && wheel.told === 1, wheel);
    const far = await p.evaluate(() => F1.rooms.focus.p.distanceTo(F1.rooms.anchor([1.7, 0.36, 0.93], F1.rooms.focus.p.clone()))); check('the lens is on the part', far < 0.05, +far.toFixed(3));
    const dots = await p.evaluate(() => { const c = document.querySelector('#rooms .line circle'); return [+c.getAttribute('cx') / innerWidth, +c.getAttribute('cy') / innerHeight]; }); check('and the line of the card ends in the picture', dots.every(x => x > 0.1 && x < 0.9), dots);
    await p.keyboard.press('ArrowRight'); check('arrow key: the next part', await until(() => F1.rooms.at === 2));
    await p.waitForTimeout(3500); const cam = () => p.evaluate(() => F1.stage.camera.position.toArray());
    const a = await cam(); await p.mouse.move(width * 0.5, height * 0.25); await p.mouse.down(); await p.mouse.move(width * 0.62, height * 0.28, { steps: 6 }); await p.mouse.up(); await p.waitForTimeout(900); const z = await cam();
    check('dragging looks around', Math.hypot(...a.map((x, i) => x - z[i])) > 0.15, +Math.hypot(...a.map((x, i) => x - z[i])).toFixed(2));
    const most = ultra ? 450 : 400, n = await calls(); check(`draw calls in the garage below ${most}`, n > 20 && n < most, n);
    await p.keyboard.press('Escape'); check('Esc: the whole car', await until(() => F1.rooms.at === null));
    const shown = await until(() => [...document.querySelectorAll('#rooms .mark')].filter(m => m.style.opacity === '1').length >= 3, 6000); check('with the buttons again', shown);

    await p.evaluate(() => { scrollTo({ top: innerHeight * 0.01, behavior: 'instant' }); }); await p.click('#rail [data-ch=tunnel]'); check('the chapter Wind tunnel', await until(() => F1.rooms.on === 'tunnel' && F1.rooms.level > 0.9));
    const wind = async v => { await p.evaluate(v => { const i = document.querySelector('#rooms input'); i.value = v; i.dispatchEvent(new Event('input', { bubbles: true })); }, v); return until(v => Math.abs(F1.rooms.speed * 3.6 - v) < 2, 12000, v); };
    check('the panel of the wind is there', await until(() => +getComputedStyle(document.querySelector('#rooms .wind')).opacity > 0.95, 6000));
    check('the slider sets the wind', await wind(150)); check('too slow for the ceiling: the button is off', await p.evaluate(() => document.querySelector('#rooms .up').disabled));
    const kg = () => p.evaluate(() => document.querySelector('#rooms .down b').textContent); const slow = await kg(); check('back to 300', await wind(300)); check('four times the downforce at twice the speed', Math.abs(parseFloat((await kg()).replace(',', '')) / parseFloat(slow) - 4) < 0.15, [slow, await kg()]);
    await p.click('#rooms .up'); check('up to the ceiling', await until(() => F1.rooms.up === 1, 14000), await now());
    const m = await calls(); check('draw calls in the tunnel below 400', m > 20 && m < 400, m);
    await wind(120); check('without the wind the car comes down', await until(() => F1.rooms.up === 0, 14000)); await wind(300);
    check('rooms: no console errors', !errors.length, errors); await p.close();
  },
  /* their place in the page */
  async page(b) {
    const { page: p, errors } = await open(b, { folder, width, height, query: gfx }), { now, until, at, roll } = tools(p);
    await roll(10); check('the mouse wheel leads into the tunnel, and its tour begins', await until(() => F1.rooms.on === 'tunnel' && F1.rooms.film && F1.view.ids[Math.round(F1.view.p)] === 'tunnel'), await at());
    await p.click('#snd'); await p.waitForTimeout(1800);
    const loud = await p.evaluate(async () => { const s = F1.sound; return { on: s.on, state: s.ctx && s.ctx.state, car: s.master.gain.value }; }); check('the sound goes on, without the car', loud.on && loud.state === 'running' && loud.car < 0.01, loud);
    await p.click('#rooms .tour'); check('the tour can be paused', await until(() => !F1.rooms.film)); await p.waitForTimeout(500);
    await p.click('#rooms .tour'); check('the tour goes on, in this room', await until(() => F1.rooms.film && F1.rooms.on === 'tunnel', 5000), await now());

    /* to the track and back */
    await p.click('#rail [data-ch=braking]'); check('a glide to a later chapter cuts to the track', await until(() => !F1.rooms.on && !document.body.classList.contains('rooms') && F1.view.ids[Math.round(F1.view.ps)] === 'braking', 9000), await at());
    await p.waitForTimeout(1200); check('with the sound of the car', await p.evaluate(() => F1.sound.master.gain.value > 0.3), await p.evaluate(() => +F1.sound.master.gain.value.toFixed(2)));
    await p.click('#rail [data-ch=start]'); check('and back into the garage, the whole car', await until(() => F1.rooms.on === 'garage' && !F1.rooms.film && F1.view.ps < 0.1, 9000), await now());
    await p.click('#rooms .race'); check('Straight to the grid: the car that was driving stands there again', await until(() => !F1.rooms.on && F1.car.mode === 'grid' && F1.view.ids[Math.round(F1.view.p)] === 'reflex', 5000), await at());
    await p.click('#rail [data-ch=start]'); await until(() => F1.rooms.on === 'garage' && F1.view.ps < 0.1, 9000);

    /* the autopilot: the tour takes the page along, to the lights */
    await p.click('#auto'); check('the autopilot goes on with the tour in this room, without the opening', await until(() => F1.rooms.film && F1.rooms.on === 'garage' && F1.rooms.t > 12 && F1.rooms.t < 20, 6000), await now());
    await p.click('#auto'); await p.evaluate(() => { F1.car.mode = 'race'; }); await p.click('#auto'); check('after a drive it starts the tour again, with the car on the grid', await until(() => F1.rooms.film && F1.rooms.t < 6 && F1.car.mode === 'grid', 6000), await now());
    await p.click('#auto'); check('Pause stops the tour', await until(() => !F1.rooms.film && document.querySelector('#auto').getAttribute('aria-pressed') === 'false', 3000)); await p.click('#auto');
    await p.evaluate(() => F1.rooms.play(66.6)); check('from the garage into the tunnel by itself, and the page with it', await until(() => F1.rooms.on === 'tunnel' && F1.rooms.film && F1.view.p === 1, 8000), await p.evaluate(() => document.querySelector('#next').textContent));
    await p.evaluate(() => F1.rooms.play(130)); check('and at the end to the grid', await until(() => !F1.rooms.on && F1.view.ids[F1.view.p] === 'reflex', 8000), await at());
    await p.waitForTimeout(600); check('where the autopilot goes on', await p.evaluate(() => /^Lights in/.test(document.querySelector('#next').textContent)), await p.evaluate(() => document.querySelector('#next').textContent));
    check('page: no console errors', !errors.length, errors); await p.close();
  },
  /* and without them */
  async without(b) {
    const plain = await open(b, { folder, width, height, query: gfx + '&garage=off' }), q = plain.page, left = await q.evaluate(() => [F1.rooms && 'F1.rooms', document.body.classList.contains('rooms') && 'body.rooms', ...performance.getEntriesByType('resource').map(r => r.name).filter(n => /airflow\.json|wind_tunnel/.test(n))].filter(Boolean));
    check('?garage=off: the page opens on the grid and loads none of it', !left.length && await q.evaluate(() => getComputedStyle(document.querySelector('.hero h1')).visibility === 'visible' && document.querySelector('#rail button').textContent === 'Start'), left); await q.close();
    const bare = await open(b, { folder, width, height, query: gfx, before: p => p.route(/wind_tunnel\w*\.glb|airflow\.json/, r => r.abort()) }); await bare.page.waitForTimeout(1500);
    check('without its files there is a bare tunnel without air', await bare.page.evaluate(() => F1.rooms.on === 'garage' && !F1.rooms.lines), bare.errors.length + ' messages'); await bare.page.close();
    const deep = await open(b, { folder, width, height, query: gfx, before: p => p.addInitScript(() => addEventListener('load', () => setTimeout(() => { const s = document.getElementById('corners'); s.scrollIntoView({ block: 'center', behavior: 'instant' }); }, 50))) }); await deep.page.waitForTimeout(1200);
    check('opened further down it starts on the track', await deep.page.evaluate(() => !F1.rooms.on && !document.body.classList.contains('rooms')) && !deep.errors.length, deep.errors); await deep.page.close();
  }
};
(async () => {
  const b = await launchGpu(), only = process.argv.slice(2).filter(k => parts[k]);
  /* the first two at the same time: more would be too much for the graphics card */
  const list = only.length ? only : Object.keys(parts); await Promise.all(list.slice(0, 2).map(k => parts[k](b))); for (const k of list.slice(2)) await parts[k](b);
  await b.close(); process.exitCode = bad ? 1 : 0;
})().catch(e => { console.error(e); process.exit(1); });
