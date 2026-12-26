// Keyboard and mouse: autopilot toggles, reaction test (Space/Enter, jump start, focus elsewhere,
// nobody clicks, leaving for Launch, right click), links, the fallback message, and chapters reached by hand.
const { launch2d, open } = require('./_page.cjs');
(async () => {
  const b = await launch2d();
  const { page: p, errors } = await open(b, { width: 1366, height: 768, three: false });
  const say = (...a) => console.log(...a);
  await p.focus('#auto'); await p.keyboard.press('Space'); await p.waitForTimeout(300);
  const on = await p.getAttribute('#auto', 'aria-pressed');
  await p.keyboard.press('Space'); await p.waitForTimeout(300);
  say('Space on the autopilot button: on =', on, 'then', await p.getAttribute('#auto', 'aria-pressed'));
  await p.keyboard.press('a'); await p.waitForTimeout(200);
  say('A key toggles autopilot:', await p.getAttribute('#auto', 'aria-pressed'));
  await p.mouse.wheel(0, 200); await p.waitForTimeout(300);
  say('Mouse wheel takes control:', await p.getAttribute('#auto', 'aria-pressed'), '|', await p.textContent('#toast'));

  // Whoever goes past the start does not wait for the lights. A chapter reached by hand may fast-forward the lap, but only while the camera is on its way
  await p.waitForFunction(() => document.body.classList.contains('no3d'), null, { timeout: 25000 }).catch(() => {});
  await p.evaluate(() => { window.__cuts = []; new MutationObserver(() => { if (document.getElementById('cut').classList.contains('go')) __cuts.push(+Math.abs(F1.view.ps - Math.round(F1.view.p)).toFixed(2)); }).observe(document.getElementById('cut'), { attributes: true }); });
  await p.evaluate(() => F1.restart()); await p.click('#rail [data-ch=braking]'); await p.waitForTimeout(3500);
  say('Braking chapter before lights out: car', await p.evaluate(() => F1.car.mode), '| cuts', await p.evaluate(() => __cuts.length));
  for (const id of ['corners', 'straight', 'corners', 'braking', 'corners']) { await p.evaluate(() => { F1.car.s = 1500; }); await p.click(`#rail [data-ch=${id}]`); await p.waitForTimeout(3300); }
  const cuts = await p.evaluate(() => __cuts);
  say('Cuts on the way, distance from the chapter (0.2 to 0.55):', cuts.join(', ') || 'none', cuts.length && cuts.every(d => d > 0.19 && d < 0.56) ? 'ok' : 'WRONG');
  const wheel = async n => { for (let k = 0; k < n; k++) { await p.mouse.wheel(0, 100); await p.waitForTimeout(60); } };
  await p.click('#rail [data-ch=launch]'); await p.waitForTimeout(3300); await p.evaluate(() => { __cuts.length = 0; F1.car.s = 1500; });
  await wheel(14); await p.waitForTimeout(1500);
  say('Mouse wheel from Launch to', await p.evaluate(() => F1.view.p.toFixed(2)), '| cuts at', (await p.evaluate(() => __cuts)).join(', ') || 'none');

  // Reaction test: the visitor starts the page's car
  const msg = () => p.textContent('#rxMsg'), mode = () => p.evaluate(() => F1.car.mode), lit = n => p.waitForFunction(n => F1.lights === n, n, { timeout: 12000 });
  await p.click('#rail [data-ch=reflex]'); await p.waitForTimeout(3500);
  await p.click('#rxPad', { button: 'right' }); await p.waitForTimeout(200);
  say('Right click on the lights is ignored:', await msg());
  await p.focus('#rxPad'); await p.keyboard.press('Enter'); await p.waitForTimeout(200);
  say('Enter puts the car on the grid:', await mode(), '|', await msg());
  await lit(1); await p.keyboard.press('Enter'); await p.waitForTimeout(200);
  say('Pressing before lights out:', await msg(), '| car', await mode());
  await lit(5); say('The lights began again; both panels show', await p.evaluate(() => document.querySelectorAll('#rxPad span.on').length + ' and ' + document.querySelectorAll('#lights span.on').length));
  await p.focus('#auto'); await lit(0); const waiting = await mode(); await p.keyboard.press('Space'); await p.waitForTimeout(200);
  say('Space at lights out with another button focused: car', waiting, 'then', await mode(), '|', await msg(), '| autopilot', await p.getAttribute('#auto', 'aria-pressed'));
  await p.waitForTimeout(2800); const at = await p.evaluate(() => F1.view.ids[Math.round(F1.view.p)] + ', T ' + F1.car.t.toFixed(1));
  say('The page went to', at, '|', await p.textContent('#rxLaunch'));
  await p.click('#rail [data-ch=reflex]'); await p.waitForTimeout(3300); await p.click('#rxPad'); await lit(5); await lit(0); await p.waitForTimeout(1200);
  say('Nobody clicks:', await mode(), '|', await msg());
  await p.waitForTimeout(3000); await p.click('#rail [data-ch=reflex]'); await p.waitForTimeout(3300); await p.click('#rxPad'); await lit(2);
  await p.click('#rail [data-ch=launch]'); await lit(5); await lit(0); await p.waitForTimeout(100);
  say('Leaving for Launch while the lights are on: the car goes at once:', await mode());

  say('Links:', await p.evaluate(() => [...document.querySelectorAll('.src a')].map(a => a.target + ' ' + a.rel).join(', ')));
  for (const [id, name] of [['launch', 'Launch'], ['eras', 'Eras'], ['finish', 'Finish']]) {
    await p.click(`#rail [data-ch=${id}]`); await p.waitForTimeout(3200);
    say(`"3D could not start" message on ${name}:`, await p.evaluate(() => +getComputedStyle(document.getElementById('load')).opacity > 0.5 ? 'shown' : 'hidden'));
  }
  say('errors:', errors.join(' | ') || 'none');
  await b.close();
})();
