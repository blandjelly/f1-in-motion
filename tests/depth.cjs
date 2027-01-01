// Finds surfaces that lie too close together for the depth buffer: a sign 1 cm in front of its board flickers from far away.
// Draws every view twice in plain colours, as the page does and with a near plane further out, which makes the depth many times finer, and lists
// the materials that change places. Views: the chapters' cameras all along the lap, and the pit stop. Also checks that the page's own near
// plane cuts nothing off: there, between the chapters, and on a phone. Classic mode; the models' places are the same in ultra.
// Usage: node tests/depth.cjs [src] [env=mockup] [every=60] [min=6]
//   every    metres of the lap between two views
//   min      pixels that have to differ in one view for it to count
const { launchGpu, open } = require('./_page.cjs');
const arg = (k, d) => (process.argv.find(a => a.startsWith(k + '=')) || `${k}=${d}`).slice(k.length + 1);
function clock() {   /* before the page's scripts: requestAnimationFrame that can be stopped and stepped */
  const real = window.requestAnimationFrame.bind(window), q = []; let held = false, now = 0;
  window.requestAnimationFrame = f => (held ? q.push(f) : real(t => (held ? q.push(f) : f(t))));
  window.__hold = () => { held = true; now = performance.now(); }; window.__step = ms => { now += ms; for (const f of q.splice(0)) f(now); };
}
async function setup() {
  const THREE = await import('three'), { renderer, scene, camera } = F1.stage, W = 1920, H = 1080, NEAR = 1.5;
  __hold(); F1.stage.perf.min = 0;
  const target = new THREE.WebGLRenderTarget(W, H), names = [], plain = new Map(), ids = new Map();
  /* an unlit look per material, and one whose colour is its number */
  const pair = m => {
    if (plain.has(m)) return;
    const hide = m.transparent || !(m.isMeshStandardMaterial || m.isMeshBasicMaterial), same = { side: m.side, polygonOffset: m.polygonOffset, polygonOffsetFactor: m.polygonOffsetFactor, polygonOffsetUnits: m.polygonOffsetUnits, visible: !hide && m.visible, fog: false, toneMapped: false };
    names.push(m.name || (m.map && m.map.name) || '#' + m.color?.getHexString()); const n = names.length;
    plain.set(m, new THREE.MeshBasicMaterial({ ...same, map: m.map || null, color: m.isMeshBasicMaterial ? 0xffffff : m.color, vertexColors: m.vertexColors }));
    ids.set(m, new THREE.MeshBasicMaterial({ ...same, color: new THREE.Color().setRGB((n & 15) / 15, (n >> 4 & 15) / 15, (n >> 8) / 15, THREE.LinearSRGBColorSpace) }));
  };
  const draw = (looks, near, car = false) => {
    const kept = [[F1.stage.car.root, null, F1.stage.car.root.visible]]; F1.stage.car.root.visible = car;   /* the car is close to the camera and has its own test: the eye */
    scene.traverse(o => { if (!o.isMesh) { if (o.isPoints || o.isLine || o.isSprite) { kept.push([o, null, o.visible]); o.visible = false; } return; } if (Array.isArray(o.material)) return; pair(o.material); kept.push([o, o.material, o.visible]); if (!plain.get(o.material).visible) o.visible = false; o.material = looks.get(o.material); });
    const was = camera.near; camera.near = near; camera.updateProjectionMatrix();
    const back = scene.background, clear = renderer.getClearColor(new THREE.Color()), alpha = renderer.getClearAlpha();
    if (looks === depths) { scene.background = null; renderer.setClearColor(0xffffff, 1); }   /* where nothing is drawn is the far end */
    renderer.setRenderTarget(target); renderer.clear(); renderer.render(scene, camera);
    const px = new Uint8Array(W * H * 4); renderer.readRenderTargetPixels(target, 0, 0, W, H, px); renderer.setRenderTarget(null); scene.background = back; renderer.setClearColor(clear, alpha);
    camera.near = was; camera.updateProjectionMatrix(); for (const [o, m, v] of kept) { if (m) o.material = m; o.visible = v; }
    return px;
  };
  const auto = renderer.shadowMap.autoUpdate, packed = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), v = new THREE.Vector3();
  /* the place of a pixel in the scene, from the picture of the finer depth, and how far it is */
  const depths = { get: () => packed }, place = (px, i) => {
    const x = (i / 4) % W, y = Math.floor(i / 4 / W), was = camera.near; camera.near = NEAR; camera.updateProjectionMatrix();
    v.set((x + 0.5) / W * 2 - 1, (y + 0.5) / H * 2 - 1, (px[i] + px[i + 1] / 256 + px[i + 2] / 65536 + px[i + 3] / 16777216) / 128 - 1).unproject(camera); camera.near = was; camera.updateProjectionMatrix();
    return [v.distanceTo(camera.position), `x ${v.x.toFixed(0)}, height ${v.y.toFixed(1)}, z ${v.z.toFixed(0)}`];
  };
  /* pixels with something between the camera and the page's near plane, the car included */
  window.__cut = () => {
    renderer.shadowMap.autoUpdate = false; camera.updateMatrixWorld(); const CLOSE = 0.02, px = draw(depths, CLOSE, true), { near, far } = camera; let n = 0;
    for (let i = 0; i < px.length; i += 4) { const d = (px[i] + px[i + 1] / 256 + px[i + 2] / 65536 + px[i + 3] / 16777216) / 256; if (CLOSE * far / (far - d * (far - CLOSE)) < near * 0.99) n++; }
    renderer.shadowMap.autoUpdate = auto; return [n, near, camera.position.toArray().map(x => x.toFixed(1)).join(', ')];
  };
  window.__compare = min => {
    renderer.shadowMap.autoUpdate = false; camera.updateMatrixWorld(); const a = draw(plain, camera.near), b = draw(plain, NEAR); let n = 0; const at = [];
    for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 40) { n++; at.push(i); }
    const found = {};
    if (n >= min) {
      const p = draw(ids, camera.near), q = draw(ids, NEAR), z = draw(depths, NEAR), id = (x, i) => names[Math.round(x[i] / 17) + (Math.round(x[i + 1] / 17) << 4) + (Math.round(x[i + 2] / 17) << 8) - 1] || 'sky';
      const close = draw(depths, camera.near), { near, far } = camera, dist = i => { const d = (close[i] + close[i + 1] / 256 + close[i + 2] / 65536 + close[i + 3] / 16777216) / 256; return near * far / (far - d * (far - near)); };
      /* what the finer depth cuts off in front of the camera does not count */
      for (const i of at) if (dist(i) > NEAR * 2) { const k = `${id(q, i)}  loses to  ${id(p, i)}`; if (!found[k]) { const [m, where] = place(z, i); found[k] = [0, `${where}, ${m.toFixed(0)} m away`]; } found[k][0]++; }
      for (const k in found) if (found[k][0] < min) delete found[k];
    }
    renderer.shadowMap.autoUpdate = auto; return found;
  };
}
(async () => {
  const every = +arg('every', 60), min = +arg('min', 6), b = await launchGpu(), env = arg('env', '');
  /* parts of the lap at the same time, each in its own page */
  const views = ['start', 'launch', 'straight', 'braking', 'rain', 'reflex', 'finish'].flatMap(c => Array.from({ length: Math.ceil(3840 / every) }, (_, k) => [c, k * every])), jobs = [views.filter((_, i) => i % 3 === 0), views.filter((_, i) => i % 3 === 1), views.filter((_, i) => i % 3 === 2), 'pit', 'between', 'phone'], all = new Map(), bad = [], cut = [];
  const note = (where, found) => { for (const [k, [n, at]] of Object.entries(found)) { const o = all.get(k) || { views: 0, most: 0 }; o.views++; if (n > o.most) { o.most = n; o.where = `${where}: ${at}`; } all.set(k, o); } };
  const look = async (p, where) => { const [n, near, at] = await p.evaluate(() => __cut()); if (n) cut.push([n, `${where}, near ${near.toFixed(2)} m, camera ${at}`]); };
  await Promise.all(jobs.map(async job => {
    const { page: p, errors } = await open(b, { ...(job === 'phone' ? { width: 390, height: 844 } : { width: 1920, height: 1080 }), folder: process.argv.includes('src') ? 'src' : 'dist', query: '?garage=off' + (env ? '&env=' + env : ''), init: clock });
    await p.addStyleTag({ content: 'html{scroll-behavior:auto!important}' }); await p.evaluate(setup);
    const go = c => p.evaluate(c => { document.getElementById(c).scrollIntoView({ block: 'center' }); F1.view.ps = F1.view.ids.indexOf(c); F1.car.mode = 'race'; }, c);
    if (job === 'pit') { await go('pit'); await p.waitForTimeout(100); for (let t = 0; t < 14; t += 0.4) { note(`Pit stop, ${t.toFixed(1)} s`, await p.evaluate(min => { for (let i = 0; i < 24; i++) __step(1000 / 60); return __compare(min); }, min)); await look(p, `Pit stop, ${t.toFixed(1)} s`); } } else if (job === 'between' || job === 'phone') {
      for (let ps = 0; ps <= 2; ps += 0.125) { await p.evaluate(ps => { for (let i = 0; i < 3; i++) { F1.car.mode = 'grid'; F1.view.ps = ps; __step(16); } }, ps); await look(p, `${job}: the grid, ${ps}`); }
      const last = await p.evaluate(() => F1.view.n - 1);
      for (let ps = 0; ps <= last; ps += 0.25) for (const s of [300, 1900, 3300]) { await p.evaluate(([ps, s]) => { F1.car.mode = 'race'; F1.car.t = 10; F1.car.s = s; F1.view.ps = ps; for (let i = 0; i < 3; i++) { F1.view.ps = ps; __step(16); } }, [ps, s]); await look(p, `${job}: ${ps}, s ${s}`); }
      if (job === 'phone') { await go('pit'); await p.waitForTimeout(100); for (let t = 0; t < 14; t += 0.8) { await p.evaluate(() => { for (let i = 0; i < 48; i++) __step(1000 / 60); }); await look(p, `phone: Pit stop, ${t.toFixed(1)} s`); } }
    } else {
      let chapter = '';
      for (const [c, s] of job) { if (c !== chapter) { await go(chapter = c); await p.waitForTimeout(60); } note(`${c}, s ${s}`, await p.evaluate(([s, min]) => { F1.car.s = s; F1.car.v = 60; F1.car.t = 10; __step(16); __step(16); return __compare(min); }, [s, min])); await look(p, `${c}, s ${s}`); }
    }
    bad.push(...errors);
  }));
  await b.close();
  for (const [k, o] of [...all].sort((x, y) => y[1].views * y[1].most - x[1].views * x[1].most).slice(0, 40)) console.log(`${String(o.views).padStart(4)} views, most ${String(o.most).padStart(6)} px  ${k}   (${o.where})`);
  cut.sort((x, y) => y[0] - x[0]); console.log(`cut off by the near plane: ${cut.length ? `${cut.length} views\n` + cut.slice(0, 15).map(([n, w]) => `${String(n).padStart(8)} px  ${w}`).join('\n') : 'nothing'}`);
  console.log(`${views.length + 35} views, ${all.size} pairs`); console.log('errors:', bad.join(' | ') || 'none'); process.exitCode = bad.length || cut.length ? 1 : 0;
})();
