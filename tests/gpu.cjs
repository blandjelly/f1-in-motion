// Every chapter on the real graphics card: a screenshot into tests/out/ and the frame rate without vsync.
// Usage: node tests/gpu.cjs [WxH] [src] [ultra] [name=label] [only=2,5]
//   src      test src/ instead of dist/ (no build needed)
//   ultra    the ultra graphics mode instead of the classic one
//   name     prefix of the pictures, to keep a "before" next to an "after"
//   only     chapter numbers, from 0
const path = require('path');
const { launchGpu, open, sizes, OUT } = require('./_page.cjs');
const ultra = process.argv.includes('ultra');
const arg = k => (process.argv.find(a => a.startsWith(k + '=')) || '').slice(k.length + 1);
(async () => {
  const [[W, H]] = sizes([[1920, 1080]]);
  const b = await launchGpu();
  const { page: p, errors } = await open(b, { width: W, height: H, folder: process.argv.includes('src') ? 'src' : 'dist', query: ultra ? '?gfx=ultra' : '' });
  console.log(await p.evaluate(() => { const c = document.createElement('canvas').getContext('webgl2'), e = c.getExtension('WEBGL_debug_renderer_info'); return c.getParameter(e.UNMASKED_RENDERER_WEBGL); }));
  const mode = await p.evaluate(() => F1.gfx.mode);
  console.log('mode:', mode);
  if (ultra && mode !== 'ultra') errors.push('ultra did not start');
  await p.addStyleTag({ content: 'html{scroll-behavior:auto!important}' });
  const ids = await p.evaluate(() => [...document.querySelectorAll('main .ch')].map(s => s.id));
  const only = arg('only') ? arg('only').split(',').map(Number) : ids.map((_, i) => i);
  for (const i of only) {
    await p.evaluate(i => { const s = document.querySelectorAll('main .ch'); s[i].scrollIntoView({ block: i === s.length - 1 ? 'start' : 'center' }); F1.view.ps = i; }, i);
    if (i) await p.evaluate(() => { F1.car.mode = 'race'; });   // do not wait for the start lights
    await p.waitForTimeout(1500);
    const fps = await p.evaluate(() => new Promise(r => { let c = 0; const t = performance.now(), f = () => { c++; const d = performance.now() - t; if (d > 700) r(c * 1000 / d); else requestAnimationFrame(f); }; requestAnimationFrame(f); }));
    const file = path.join(OUT, `${arg('name') || (ultra ? 'ultra' : 'gpu')}-${i}-${ids[i]}.jpg`);
    await p.screenshot({ path: file, type: 'jpeg', quality: 88 });
    console.log(`${i} ${ids[i].padEnd(9)} ${fps.toFixed(0).padStart(5)} fps  ${path.relative(process.cwd(), file)}`);
  }
  console.log('errors:', errors.join(' | ') || 'none');
  process.exitCode = errors.length ? 1 : 0;
  await b.close();
})();
