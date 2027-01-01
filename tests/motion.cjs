// Consecutive frames of a chapter at 60 fps, whatever the computer can do: finds what flickers or smears in motion.
// The page's clock stands still between the pictures. Prints, for parts of the picture, how restless they are: the mean change of the
// change from frame to frame (0..255), which steady motion keeps low and flicker raises.
// Usage: node tests/motion.cjs <chapter id> [ultra] [env=mockup] [rain=1] [name=label] [n=24] [s=1700] [v=85] [do=code] [crop=x,y,w,h] [WxH]
//   s, v     put the car at this place of the lap (metres) with this speed (m/s) first
//   do       JavaScript run before the pictures, e.g. "F1.stage.env.parts.fence.forEach(o => o.visible = false)"
//   crop     what to keep of every picture; the frames go side by side into tests/out/<name>-<chapter>.png
const fs = require('fs'), path = require('path'), sharp = require('sharp');
const { launchGpu, open, sizes, OUT } = require('./_page.cjs');
const arg = (k, d) => (process.argv.find(a => a.startsWith(k + '=')) || `${k}=${d ?? ''}`).slice(k.length + 1), ultra = process.argv.includes('ultra');
/* runs before the page's scripts: requestAnimationFrame that can be stopped and stepped */
function clock() {
  const real = window.requestAnimationFrame.bind(window), q = []; let held = false, now = 0;
  window.requestAnimationFrame = f => (held ? q.push(f) : real(t => (held ? q.push(f) : f(t))));
  window.__hold = () => { held = true; now = performance.now(); };
  window.__step = ms => { now += ms; for (const f of q.splice(0)) f(now); };
}
(async () => {
  const [[width, height]] = sizes([[1920, 1080]]), chapter = process.argv[2], n = +arg('n', 24), query = new URLSearchParams({ ...(ultra && { gfx: 'ultra' }), ...(arg('env') && { env: arg('env') }), ...(arg('rain') && { rain: arg('rain') }) });
  const b = await launchGpu(), { page: p, errors } = await open(b, { width, height, folder: 'src', query: '?garage=off&' + query, init: clock });
  await p.addStyleTag({ content: 'html{scroll-behavior:auto!important} body>*:not(#stage){visibility:hidden!important} #stage{visibility:visible!important}' });
  await p.evaluate(id => { document.getElementById(id).scrollIntoView({ block: 'center' }); F1.view.ps = F1.view.ids.indexOf(id); F1.car.mode = 'race'; F1.stage.perf.min = 0; }, chapter);
  await p.waitForTimeout(1200);
  await p.evaluate(([s, v]) => { __hold(); if (s) F1.car.s = +s; if (v) F1.car.v = +v; }, [arg('s'), arg('v')]);
  if (arg('do')) await p.evaluate(arg('do'));
  await p.waitForTimeout(100);
  const step = () => p.evaluate(async () => { __step(1000 / 60); await F1.stage.output.finished(); });
  for (let i = 0; i < 40; i++) await step();   /* the temporal effects settle */
  const crop = arg('crop') ? arg('crop').split(',').map(Number) : [0, 0, width, height], [x, y, w, h] = crop, shots = [];
  for (let i = 0; i < n; i++) { await step(); shots.push(await p.screenshot({ clip: { x, y, width: w, height: h }, type: 'png' })); }
  await b.close();
  const raw = await Promise.all(shots.map(s => sharp(s).removeAlpha().raw().toBuffer())), G = 6, sum = Array.from({ length: G }, () => new Float64Array(G)), many = Array.from({ length: G }, () => new Float64Array(G));
  for (let k = 1; k < n - 1; k++) for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const a = (j * w + i) * 3, d = Math.abs(raw[k - 1][a + 1] - 2 * raw[k][a + 1] + raw[k + 1][a + 1]), r = Math.floor(j * G / h), c = Math.floor(i * G / w); sum[r][c] += d; many[r][c]++;
  }
  const label = `${arg('name', ultra ? 'motion-ultra' : 'motion')}-${chapter}`;
  console.log(label); for (let r = 0; r < G; r++) console.log('  ' + [...sum[r]].map((v, c) => (v / many[r][c]).toFixed(2).padStart(6)).join(' '));
  const cols = Math.max(1, Math.floor(1900 / w)), rows = Math.ceil(n / cols);
  await sharp({ create: { width: cols * w, height: rows * h, channels: 3, background: '#000' } }).composite(shots.map((s, k) => ({ input: s, left: k % cols * w, top: Math.floor(k / cols) * h }))).png().toFile(path.join(OUT, label + '.png'));
  console.log('errors:', errors.join(' | ') || 'none'); process.exitCode = errors.length ? 1 : 0;
})();
