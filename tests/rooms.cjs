// The garage and the wind tunnel, the first two chapters, on the real graphics card: the landing page, the opening starts by itself, the buttons on the car, the keys, dragging, the wind and the ceiling, the sound,
// scrolling between the two and the track, the tour that takes the page along, the autopilot, the number of draw calls, and the page without them. Exits with 1 if a check fails.
// Usage: node tests/rooms.cjs [src] [ultra] [1366x768] [rooms] [page] [without]     the last three: only these parts
const { launchGpu, open, sizes } = require('./_page.cjs');
const ultra = process.argv.includes('ultra'), folder = process.argv.includes('src') ? 'src' : 'dist', [[width, height]] = sizes([[1440, 900]]), gfx = '?gfx=' + (ultra ? 'ultra' : 'classic');
let bad = 0;
const check = (what, ok, got) => { if (!ok) bad++; console.log(ok ? 'ok    ' : 'FAILED', what, got === undefined ? '' : JSON.stringify(got)); };
/* what every part asks of its page */
function tools(p) {
  const now = () => p.evaluate(() => { const r = F1.rooms, v = s => getComputedStyle(document.querySelector('#rooms ' + s)); return { on: r.on, at: r.at, film: r.film, tour: r.tour, t: +r.t.toFixed(1), kmh: Math.round(r.speed * 3.6), up: +r.up.toFixed(2), card: document.querySelector('#rooms h2').textContent, told: +(+v('.card').opacity).toFixed(1), wind: +(+v('.wind').opacity).toFixed(1), marks: [...document.querySelectorAll('#rooms .mark')].filter(m => m.style.opacity === '1').map(m => m.textContent) }; });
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
    const start = await now(); check('the opening runs by itself, in the garage', start.film && !start.tour && start.on === 'garage', start);
    check('the landing page is gone, and nothing of the page shows behind it', await until(() => getComputedStyle(document.querySelector('#landing')).visibility === 'hidden' && getComputedStyle(document.querySelector('.hero h1')).visibility === 'hidden' && !document.querySelector('main').inert, 3000));
    await p.evaluate(() => F1.rooms.play(11, false)); const rests = await until(() => !F1.rooms.film && F1.rooms.at === null, 5000); await p.waitForTimeout(900);
    const first = await now(); check('it ends at the whole car, with a button for each of the six parts, those at the back too', rests && first.marks.length === 6, first.marks);
    const over = () => p.evaluate(() => { const b = [...document.querySelectorAll('#rooms :is(.mark span, h1, .title .ask, .cta, .card, .wind, .cue, .race)')].filter(e => e.checkVisibility({ opacityProperty: true, visibilityProperty: true })).map(e => [e.className || e.textContent, e.getBoundingClientRect()]), hit = []; b.forEach(([n, r], i) => b.slice(i + 1).forEach(([m, q]) => { if (r.left < q.right && q.left < r.right && r.top < q.bottom && q.top < r.bottom) hit.push(n + ' / ' + m); })); return hit; });
    const hits = await over(); check('nothing in the garage lies on top of something else', !hits.length, hits);
    check('the title and the button of the autopilot stay', await p.evaluate(() => document.querySelector('#rooms .cta .go').checkVisibility({ opacityProperty: true, visibilityProperty: true })));
    await p.click('#rooms .mark[data-k="5"]'); await until(() => F1.rooms.at === 5 && document.querySelector('#rooms').classList.contains('told'));
    const side = () => p.evaluate(() => { const r = F1.rooms, v = r.anchor([-2.3, 0, 0], r.focus.p.clone()), w = r.anchor([0, 0, 0], v.clone()); return Math.sign(w.sub(v).dot(F1.stage.camera.position.clone().sub(v))); });
    const behind = await until(() => F1.rooms.view.t > F1.rooms.view.move) && await side(); check('the rear wing: from behind, then from the front', behind === -1 && await until(() => F1.rooms.view.t > F1.rooms.view.move + 7, 12000) && await side() === 1, behind);
    await p.click('#rooms .whole'); check('"Whole car" goes back', await until(() => F1.rooms.at === null && F1.rooms.title > 0.9, 8000));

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
    check('the slider sets the wind', await wind(150)); check('the slider has been used: it no longer asks', await p.evaluate(() => !document.querySelector('#rooms .wind').classList.contains('fresh')));
    const kg = () => p.evaluate(() => document.querySelector('#rooms .down b').textContent); const slow = await kg(); check('back to 300', await wind(300)); check('four times the downforce at twice the speed', Math.abs(parseFloat((await kg()).replace(',', '')) / parseFloat(slow) - 4) < 0.15, [slow, await kg()]);
    await p.evaluate(() => F1.rooms.show('tunnel', null)); await p.waitForTimeout(5000); const laid = await over(), four = await now(); check('the whole car in the tunnel: four buttons, nothing on top of something else', four.marks.length === 4 && !laid.length, [four.marks, laid]);
    await wind(150); await p.click('#rooms .up'); check('"Drive on the ceiling" brings the wind it needs', await p.evaluate(() => Math.round(F1.rooms.target * 3.6) === 300)); check('up to the ceiling', await until(() => F1.rooms.up === 1, 14000), await now());
    const m = await calls(); check('draw calls in the tunnel below 400', m > 20 && m < 400, m);
    await wind(120); check('without the wind the car comes down', await until(() => F1.rooms.up === 0, 14000)); await wind(300);
    check('rooms: no console errors', !errors.length, errors); await p.close();
  },
  /* their place in the page */
  async page(b) {
    const { page: p, errors } = await open(b, { folder, width, height, query: gfx }), { now, until, at, roll } = tools(p);
    await roll(10); check('the mouse wheel leads into the tunnel, and its opening begins', await until(() => F1.rooms.on === 'tunnel' && F1.rooms.film && !F1.rooms.tour && F1.view.ids[Math.round(F1.view.p)] === 'tunnel'), await at());
    check('it ends at the whole car, and its card stays', await p.evaluate(async () => { const told = () => document.querySelector('#rooms').classList.contains('told'), next = () => new Promise(r => requestAnimationFrame(r)); while (!told()) await next(); let gone = 0, end = 0; while (!end || performance.now() < end) { if (!told()) gone++; if (!F1.rooms.film && !end) end = performance.now() + 2500; await next(); } return !gone && F1.rooms.at === null; }));
    await p.click('#snd'); await p.waitForTimeout(1800);
    const loud = await p.evaluate(async () => { const s = F1.sound; return { on: s.on, state: s.ctx && s.ctx.state, car: s.master.gain.value }; }); check('the sound goes on, without the car', loud.on && loud.state === 'running' && loud.car < 0.01, loud);
    await p.evaluate(() => F1.rooms.show('tunnel', 2)); await p.waitForTimeout(500);
    await p.click('#auto'); check('the autopilot goes on from the part on show', await until(() => F1.rooms.tour && F1.rooms.film && F1.rooms.at === 3 && F1.rooms.on === 'tunnel', 5000), await now());
    await p.click('#auto'); check('and its button stops the tour there', await until(() => !F1.rooms.film && F1.rooms.at === 3), await now());
    await p.evaluate(() => F1.rooms.show('garage', 5)); await until(() => F1.rooms.on === 'garage' && !F1.rooms.next);
    await p.click('#rail [data-ch=start]'); await until(() => F1.view.ps < 0.05); await p.evaluate(() => F1.rooms.show('garage', 5)); await p.waitForTimeout(3500);
    await p.click('#rooms .after'); check('from the last part the card leads to the next chapter', await until(() => F1.rooms.on === 'tunnel' && F1.view.ids[Math.round(F1.view.ps)] === 'tunnel', 6000), await now());

    /* to the track and back */
    await p.click('#rail [data-ch=braking]'); check('a glide to a later chapter cuts to the track', await until(() => !F1.rooms.on && !document.body.classList.contains('rooms') && F1.view.ids[Math.round(F1.view.ps)] === 'braking', 9000), await at());
    await p.waitForTimeout(1200); check('with the sound of the car', await p.evaluate(() => F1.sound.master.gain.value > 0.3), await p.evaluate(() => +F1.sound.master.gain.value.toFixed(2)));
    await p.click('#rail [data-ch=start]'); check('and back into the garage, the whole car', await until(() => F1.rooms.on === 'garage' && !F1.rooms.film && F1.view.ps < 0.1, 9000), await now());
    await p.click('#rooms .race'); check('Straight to the grid: the car that was driving stands there again', await until(() => !F1.rooms.on && F1.car.mode === 'grid' && F1.view.ids[Math.round(F1.view.p)] === 'reflex', 5000), await at());
    await p.click('#rail [data-ch=start]'); await until(() => F1.rooms.on === 'garage' && F1.view.ps < 0.1, 9000);

    /* the autopilot: the tour takes the page along, to the lights */
    await p.click('#auto'); check('the autopilot goes on with the tour in this room, without the opening', await until(() => F1.rooms.film && F1.rooms.on === 'garage' && F1.rooms.t > 12 && F1.rooms.t < 20, 6000), await now());
    await p.click('#auto'); await p.evaluate(() => { F1.car.mode = 'race'; }); await p.click('#auto'); check('after a drive it starts the tour again, with the car on the grid', await until(() => F1.rooms.film && F1.rooms.t < 6 && F1.car.mode === 'grid', 6000), await now());
    await p.click('#auto'); check('Pause in the opening: no tour after it', await until(() => !F1.rooms.tour && document.querySelector('#auto').getAttribute('aria-pressed') === 'false', 3000)); await p.click('#auto');
    await p.evaluate(() => { const r = F1.rooms; r.play(13); r.play(r.t + r.left() - 1.5); }); check('from the garage into the tunnel by itself, and the page with it', await until(() => F1.rooms.on === 'tunnel' && F1.rooms.film && F1.view.p === 1, 8000), await p.evaluate(() => document.querySelector('#next').textContent));
    await p.evaluate(() => { const r = F1.rooms; r.play(100); r.play(r.t + r.left() - 1.5); }); check('and at the end to the grid', await until(() => !F1.rooms.on && F1.view.ids[F1.view.p] === 'reflex', 8000), await at());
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
