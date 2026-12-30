// Every chapter on the real graphics card: a screenshot into tests/out/ and the frame rate without vsync.
// Next to it: draw calls and thousands of triangles per frame, all passes together.
// Usage: node tests/gpu.cjs [WxH] [src] [ultra] [name=label] [only=2,5] [cpu=4] [env=mockup] [at=1700] [rain=1] [do=code]
//   src      test src/ instead of dist/ (no build needed)
//   ultra    the ultra graphics mode instead of the classic one
//   name     prefix of the pictures, to keep a "before" next to an "after"
//   only     chapters by their id, e.g. only=straight,pit
//   env      ?env= in the address: "mockup" for the surroundings under construction
//   at       keep the car at this place of the lap (metres), so that two versions are measured on the same picture; a list like `only`
//   rain     1: rain in every chapter
//   cpu      a processor this many times slower, closer to a laptop's
//   do       JavaScript run before the measurements, to switch something off and see what it costs
const path = require('path');
const { launchGpu, open, sizes, OUT } = require('./_page.cjs');
const ultra = process.argv.includes('ultra');
const arg = k => (process.argv.find(a => a.startsWith(k + '=')) || '').slice(k.length + 1);
/* runs in the page before its scripts: counts what is sent to the graphics card, in WebGL and in WebGPU */
function countDraws() {
  const n = window.__draws = { calls: 0, tris: 0 }, add = (count, times = 1) => { n.calls++; n.tris += count / 3 * times; };
  const wrap = (proto, name, f) => { const own = proto && proto[name]; if (own) proto[name] = function (...a) { f(...a); return own.apply(this, a); }; };
  const gl = window.WebGL2RenderingContext && WebGL2RenderingContext.prototype;
  wrap(gl, 'drawArrays', (mode, first, count) => add(count)); wrap(gl, 'drawElements', (mode, count) => add(count));
  wrap(gl, 'drawArraysInstanced', (mode, first, count, times) => add(count, times)); wrap(gl, 'drawElementsInstanced', (mode, count, type, at, times) => add(count, times));
  const gpu = window.GPURenderPassEncoder && GPURenderPassEncoder.prototype;
  wrap(gpu, 'draw', add); wrap(gpu, 'drawIndexed', add);
}
(async () => {
  const [[W, H]] = sizes([[1920, 1080]]);
  const b = await launchGpu();
  const { page: p, errors } = await open(b, { width: W, height: H, folder: process.argv.includes('src') ? 'src' : 'dist', query: '?' + new URLSearchParams({ ...(ultra && { gfx: 'ultra' }), ...(arg('env') && { env: arg('env') }), ...(arg('rain') && { rain: arg('rain') }) }), init: countDraws });
  console.log(await p.evaluate(() => { const c = document.createElement('canvas').getContext('webgl2'), e = c.getExtension('WEBGL_debug_renderer_info'); return c.getParameter(e.UNMASKED_RENDERER_WEBGL); }));
  const mode = await p.evaluate(() => F1.gfx.mode);
  console.log('mode:', mode);
  if (ultra && mode !== 'ultra') errors.push('ultra did not start');
  await p.addStyleTag({ content: 'html{scroll-behavior:auto!important}' });
  const ids = await p.evaluate(() => [...document.querySelectorAll('main .ch')].map(s => s.id));
  if (arg('cpu')) await (await p.context().newCDPSession(p)).send('Emulation.setCPUThrottlingRate', { rate: +arg('cpu') });
  if (arg('do')) await p.evaluate(arg('do'));
  const only = arg('only') ? arg('only').split(',').map(id => { if (!ids.includes(id)) throw new Error(`no chapter ${id}: ${ids.join(', ')}`); return ids.indexOf(id); }) : ids.map((_, i) => i);
  for (const i of only) {
    await p.evaluate(i => { const s = document.querySelectorAll('main .ch'); s[i].scrollIntoView({ block: i === s.length - 1 ? 'start' : 'center' }); F1.view.ps = i; }, i);
    if (!['start', 'reflex'].includes(ids[i])) await p.evaluate(() => { F1.car.mode = 'race'; });   // do not wait for the start lights
    if (ids[i] === 'pit') {   // the car stays in the box, up on its jacks, so every run measures the same picture
      await p.evaluate(() => { F1.pit.hold = true; });
      await p.waitForFunction(() => F1.pit.on && F1.pit.stat > 1.3, null, { timeout: 30000 });
    }
    const at = arg('at') && arg('at').split(',')[only.indexOf(i)];
    await p.evaluate(at => { clearInterval(window.__at); if (at) window.__at = setInterval(() => { F1.car.mode = 'race'; F1.car.s = +at; }, 2); }, at);
    await p.waitForTimeout(1500);
    const { fps, calls, tris } = await p.evaluate(() => new Promise(r => { const n = __draws; let c = 0; n.calls = n.tris = 0; const t = performance.now(), f = () => { c++; const d = performance.now() - t; if (d > 1000) r({ fps: c * 1000 / d, calls: n.calls / c, tris: n.tris / c }); else requestAnimationFrame(f); }; requestAnimationFrame(f); }));
    const file = path.join(OUT, `${arg('name') || (ultra ? 'ultra' : 'gpu')}-${i}-${ids[i]}.jpg`);
    await p.screenshot({ path: file, type: 'jpeg', quality: 88 });
    await p.evaluate(() => { F1.pit.hold = false; });
    console.log(`${i} ${ids[i].padEnd(9)} ${fps.toFixed(0).padStart(5)} fps ${calls.toFixed(0).padStart(5)} draws ${(tris / 1000).toFixed(0).padStart(5)}k tris  ${path.relative(process.cwd(), file)}`);
  }
  console.log('errors:', errors.join(' | ') || 'none');
  process.exitCode = errors.length ? 1 : 0;
  await b.close();
})();
