// Full autopilot run in real time (2D fallback, so the frame rate is not the bottleneck).
// Logs each chapter with the live car state and the broadcast-style cuts. Takes about 2.5 minutes.
// Usage: node autopilot.cjs [WxH]
const { launch2d, open, sizes } = require('./_page.cjs');
(async () => {
  const [[W, H]] = sizes([[1440, 900]]);
  const b = await launch2d();
  const { page: p, errors } = await open(b, { width: W, height: H, three: false });
  await p.evaluate(() => {
    window.__cuts = []; window.__t0 = performance.now();
    new MutationObserver(() => {
      if (document.querySelector('#cut').classList.contains('go'))
        __cuts.push([((performance.now() - __t0) / 1000).toFixed(1) + ' s', document.querySelector('#rail .on')?.textContent, Math.round(F1.car.v * 3.6) + ' km/h']);
    }).observe(document.querySelector('#cut'), { attributes: true });
  });
  await p.click('.go.big');
  const start = Date.now();
  let last = '';
  while (Date.now() - start < 220000) {
    const s = await p.evaluate(() => ({
      t: ((performance.now() - __t0) / 1000).toFixed(1), ch: document.querySelector('#rail .on')?.textContent || '',
      next: document.querySelector('#next').textContent, kmh: Math.round(F1.car.v * 3.6), brk: F1.car.brk.toFixed(2),
      lat: (Math.abs(F1.car.aT) / 9.81).toFixed(1), aero: F1.car.aeroOpen ? 'Straight' : 'Corner', ap: document.querySelector('#auto').getAttribute('aria-pressed')
    }));
    const line = `${s.t.padStart(6)} s  ${s.ch.padEnd(9)} ${s.next.padEnd(28)} ${String(s.kmh).padStart(3)} km/h  brake ${s.brk}  ${s.lat} g  ${s.aero} Mode`;
    if (s.ch + s.next !== last) console.log(line);
    last = s.ch + s.next;
    if (s.ap === 'false' && Date.now() - start > 5000) break;
    await p.waitForTimeout(400);
  }
  console.log('\ncuts:', JSON.stringify(await p.evaluate(() => __cuts)));
  console.log('autopilot button now reads:', await p.textContent('#auto .lbl'), '| toast:', await p.textContent('#toast'));
  console.log('errors:', errors.join(' | ') || 'none');
  await b.close();
})();
