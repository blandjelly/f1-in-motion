// Layout check: every chapter panel fits on screen without an inner scrollbar and stays clear of
// the HUD; the hero button stays clear of the HUD; the top bar does not overlap itself; the Finish panel is fully visible.
// Usage: node layout.cjs [WxH ...]
const { launch2d, open, sizes } = require('./_page.cjs');
(async () => {
  const b = await launch2d();
  let bad = 0;
  for (const [W, H] of sizes([[1200, 610], [1366, 620], [1280, 720], [1366, 768], [1440, 900], [1920, 1080], [2560, 1440], [3840, 2160]])) {
    const { page: p, errors } = await open(b, { width: W, height: H, three: false });
    const hero = await p.evaluate(() => {
      const g = s => document.querySelector(s).getBoundingClientRect();
      return g('.cta .go').bottom < g('.tele').top - 4 ? 'ok' : 'button under HUD';
    });
    // the top bar, with the longest texts it can show
    const bar = await p.evaluate(() => {
      const g = s => document.querySelector(s).getBoundingClientRect(), next = document.querySelector('#next'), was = next.textContent;
      next.textContent = 'Next: Pit stop in 111 s';
      const over = Math.max(g('.brand').right - g('#rail button').left, g('#rail button:last-child').right - g('.ctl').left, g('#auto').right - innerWidth);
      next.textContent = was;
      return over > 0 ? `top bar overlaps by ${Math.ceil(over)}px` : 'ok';
    });
    const out = [];
    // the lines that only show after the reaction game and while the car drives
    await p.evaluate(() => { const r = document.querySelector('#rxLaunch'); r.hidden = false; r.textContent = 'Your start: 0.105 s. Suspiciously quick. Lucky guess?'; F1.car.mode = 'race'; });
    for (const id of ['tunnel', 'reflex', 'launch', 'corners', 'straight', 'braking', 'power', 'pit', 'rain', 'eras']) {
      await p.evaluate(id => { const s = document.getElementById(id); scrollTo(0, s.offsetTop + s.offsetHeight / 2 - innerHeight / 2); }, id);
      await p.waitForTimeout(250);
      const r = await p.evaluate(id => {
        const x = document.querySelector('#' + id + ' .pan'), r = x.getBoundingClientRect();
        const side = document.getElementById(id).dataset.side;
        const hud = document.querySelector(side === 'r' ? '.timing' : '.tele').getBoundingClientRect();
        const hidden = document.body.classList.contains('cutaway');
        return {
          scroll: x.scrollHeight > x.clientHeight + 1 ? x.scrollHeight + '/' + x.clientHeight : '',
          overlap: (!hidden && r.bottom > hud.top - 4 && r.right > hud.left && r.left < hud.right) ? Math.round(r.bottom - hud.top) : 0
        };
      }, id);
      if (r.scroll || r.overlap) out.push(id + (r.scroll ? ' scrolls ' + r.scroll : '') + (r.overlap ? ' overlaps HUD by ' + r.overlap + 'px' : ''));
    }
    // Finish, reached the way autopilot and the chapter rail reach it
    await p.evaluate(() => { const c = F1.car; c.mode = 'race'; for (let k = 0; k < 420 * 50; k++) F1.simStep(0.02); });
    await p.click('#rail button:last-child'); await p.waitForTimeout(3800);
    const fin = await p.evaluate(() => {
      const g = s => document.querySelector(s).getBoundingClientRect(), pan = g('#finish .pan');
      return pan.top >= g('.top').bottom - 1 && pan.bottom <= innerHeight ? 'ok' : `panel ${Math.round(pan.top)}..${Math.round(pan.bottom)}`;
    });
    if (fin !== 'ok') out.push('finish ' + fin);
    if (bar !== 'ok') out.push(bar);
    if (hero !== 'ok') out.push('hero ' + hero);
    if (out.length || errors.length) bad++;
    console.log(`${W}x${H}`.padEnd(10), out.join(', ') || 'all fit', errors.length ? '| ' + errors.join(' | ') : '');
    await p.close();
  }
  await b.close();
  process.exitCode = bad ? 1 : 0;
})();
