// 3D screenshots of every chapter (software WebGL, so it is slow: allow a few minutes,
// longer at 4K). Pictures go to tests/out/.
// Usage: node screenshots.cjs [WxH] [dpr]   e.g. node screenshots.cjs 3840x2160
const path = require('path');
const { launch3d, open, sizes, OUT } = require('./_page.cjs');
(async () => {
  const [[W, H]] = sizes([[1440, 900]]);
  const dpr = +process.argv.find(a => /^\d+(\.\d+)?$/.test(a)) || 1;
  const b = await launch3d();
  const { page: p, errors } = await open(b, { width: W, height: H, dpr });
  await p.waitForTimeout(1500);
  const n = await p.evaluate(() => document.querySelectorAll('main .ch').length);
  for (let i = 0; i < n; i++) {
    if (i) {
      await p.click(`#rail button:nth-child(${i + 1})`);
      await p.waitForFunction(k => Math.abs(F1.view.ps - k) < 0.01, i, { timeout: 240000 });
      await p.waitForTimeout(1500);
    }
    const name = await p.evaluate(i => document.querySelectorAll('main .ch')[i].id, i);
    const file = path.join(OUT, `${W}x${H}@${dpr}-${i}-${name}.png`);
    await p.screenshot({ path: file, scale: 'css' });
    console.log('saved', file);
  }
  console.log('3D buffer:', await p.evaluate(() => { const c = document.getElementById('stage'); return c.width + 'x' + c.height; }), '| UI scale:', await p.evaluate(() => F1.uiS));
  console.log('errors:', errors.join(' | ') || 'none');
  await b.close();
})();
