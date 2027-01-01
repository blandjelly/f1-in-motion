// Shared helpers for the test scripts. Paths are relative to this folder, so the
// scripts work wherever the project folder sits (Linux, macOS or Windows).
// The tests open the built page from dist/ over a local server (run `npm run build` first; `npm test` does it).
// Set F1_PAGE to test another address instead, e.g. F1_PAGE=http://localhost:8080 while `npm run dev` runs.
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(__dirname, 'out');
fs.mkdirSync(OUT, { recursive: true });

let server = null;   // a promise, so pages opened at the same time share one server
async function pageUrl(folder = 'dist') {
  if (process.env.F1_PAGE) return process.env.F1_PAGE;
  if (!fs.existsSync(path.join(ROOT, folder, 'index.html'))) { console.error(`${folder}/index.html not found: run \`npm run build\` first.`); process.exit(1); }
  if (!server) server = import('../tools/serve.mjs').then(m => m.serve(folder));
  return (await server).url;
}

// 2D: the page without Three.js. 3D without a graphics card: SwiftShader, slow but works everywhere.
// GPU: the real graphics card (WebGL and WebGPU), with no window and no frame-rate cap.
const launch2d = () => chromium.launch().then(closing);
const launch3d = () => chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }).then(closing);
const launchGpu = () => chromium.launch({ channel: 'chromium', args: ['--enable-unsafe-webgpu', '--ignore-gpu-blocklist', '--force_high_performance_gpu', '--disable-frame-rate-limit', '--disable-gpu-vsync', ...(process.platform === 'win32' ? ['--use-angle=d3d11'] : [])] }).then(closing);
// closing the browser also stops the local server, so the script can exit
function closing(b) { b.on('disconnected', () => { if (server) { server.then(s => s.close()); server = null; } }); return b; }

// Open the page. With three:false the Three.js download is blocked, so the page runs its
// 2D fallback at full speed (useful for real-time tests of the autopilot and the HUD).
async function open(browser, { width = 1440, height = 900, dpr = 1, three = true, folder, query = '', init, before, ready = three } = {}) {
  const url = await pageUrl(folder) + query;
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: dpr });
  if (init) await page.addInitScript(init);
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => {
    if (m.type() !== 'error' && !/^(Car model|Pit lane models|Models of the surroundings|Wind tunnel model|Airflow) not loaded|^Garage and wind tunnel not built/.test(m.text())) return;   // the page falls back to the built-in car, but a test must know
    if (!three && m.text().includes('net::ERR_FAILED')) return;   // the Three.js download this test blocked on purpose
    errors.push('console: ' + m.text().slice(0, 200));
  });
  if (!three) await page.route(/three@/, r => r.abort());
  if (before) await before(page);
  await page.goto(url);
  await page.evaluate(() => document.fonts.ready);
  if (ready) await page.waitForFunction(() => window.F1 && F1.ready3d, null, { timeout: 180000 });
  else await page.waitForTimeout(400);
  return { page, errors };
}

// Size arguments such as 1366x768 from the command line.
const sizes = (fallback) => {
  const a = process.argv.slice(2).filter(s => /^\d+x\d+$/.test(s)).map(s => s.split('x').map(Number));
  return a.length ? a : fallback;
};

module.exports = { OUT, launch2d, launch3d, launchGpu, open, sizes };
