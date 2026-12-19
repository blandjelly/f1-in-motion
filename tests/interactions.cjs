// Keyboard and mouse: autopilot toggles, reaction test (Space/Enter, jump start, focus elsewhere,
// leaving the chapter, right click), links, the fallback message, and the cut that waits for the start.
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

  // A chapter cut waits until the car is racing
  await p.evaluate(() => { window.__cuts = 0; new MutationObserver(() => { if (document.getElementById('cut').classList.contains('go')) __cuts++; }).observe(document.getElementById('cut'), { attributes: true }); });
  await p.click('#rail button:nth-child(4)'); await p.waitForTimeout(3000);
  say('Braking chapter before lights out: car', await p.evaluate(() => F1.car.mode), '| cuts', await p.evaluate(() => __cuts));
  await p.waitForFunction(() => F1.car.mode === 'race', null, { timeout: 20000 }); await p.waitForTimeout(800);
  say('after lights out: cuts', await p.evaluate(() => __cuts));

  // Reaction test
  await p.click('#rail button:nth-child(9)'); await p.waitForTimeout(3500);
  await p.click('#rxPad', { button: 'right' }); await p.waitForTimeout(200);
  say('Right click on the lights is ignored:', await p.textContent('#rxMsg'));
  await p.focus('#rxPad'); await p.keyboard.press('Enter'); await p.waitForTimeout(200);
  say('Enter starts the test:', await p.textContent('#rxMsg'));
  await p.keyboard.press('Enter'); await p.waitForTimeout(200);
  say('Pressing before lights out:', await p.textContent('#rxMsg'));
  await p.click('#rxPad'); await p.focus('#auto');
  await p.waitForFunction(() => document.querySelectorAll('#rxPad span.on').length === 5, null, { timeout: 10000 });
  await p.waitForFunction(() => document.querySelectorAll('#rxPad span.on').length === 0, null, { timeout: 10000 });
  await p.keyboard.press('Space'); await p.waitForTimeout(200);
  say('Space at lights out with another button focused:', await p.textContent('#rxMsg'), '| autopilot', await p.getAttribute('#auto', 'aria-pressed'));
  await p.click('#rxPad'); await p.waitForTimeout(1200);
  await p.click('#rail button:nth-child(2)'); await p.waitForTimeout(3000);
  say('Leaving the chapter mid-test resets it:', await p.textContent('#rxMsg'));

  say('Links:', await p.evaluate(() => [...document.querySelectorAll('.src a')].map(a => a.target + ' ' + a.rel).join(', ')));
  await p.waitForFunction(() => document.body.classList.contains('no3d'), null, { timeout: 25000 }).catch(() => {});
  for (const [n, name] of [[2, 'Launch'], [8, 'Eras'], [10, 'Finish']]) {
    await p.click(`#rail button:nth-child(${n})`); await p.waitForTimeout(3200);
    say(`"3D could not start" message on ${name}:`, await p.evaluate(() => +getComputedStyle(document.getElementById('load')).opacity > 0.5 ? 'shown' : 'hidden'));
  }
  say('errors:', errors.join(' | ') || 'none');
  await b.close();
})();
