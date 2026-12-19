// Shared helpers for the test scripts. Paths are relative to this folder, so the
// scripts work wherever the project folder sits (Linux, macOS or Windows).
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');
const { chromium } = require('playwright');

const PAGE = pathToFileURL(path.resolve(__dirname, '..', 'index.html')).href;
const OUT = path.join(__dirname, 'out');
fs.mkdirSync(OUT, { recursive: true });

// 3D: headless Chromium draws WebGL with the SwiftShader software renderer (slow, but works everywhere).
const launch3d = () => chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const launch2d = () => chromium.launch();

// Open the page. With three:false the Three.js download is blocked, so the page runs its
// 2D fallback at full speed (useful for real-time tests of the autopilot and the HUD).
async function open(browser, { width = 1440, height = 900, dpr = 1, three = true } = {}) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: dpr });
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => {
    if (m.type() !== 'error') return;
    if (!three && m.text().includes('net::ERR_FAILED')) return;   // the Three.js download this test blocked on purpose
    errors.push('console: ' + m.text().slice(0, 200));
  });
  if (!three) await page.route(/three@/, r => r.abort());
  await page.goto(PAGE);
  await page.evaluate(() => document.fonts.ready);
  if (three) await page.waitForFunction(() => window.F1 && F1.ready3d, null, { timeout: 180000 });
  else await page.waitForTimeout(400);
  return { page, errors };
}

// Size arguments such as 1366x768 from the command line.
const sizes = (fallback) => {
  const a = process.argv.slice(2).filter(s => /^\d+x\d+$/.test(s)).map(s => s.split('x').map(Number));
  return a.length ? a : fallback;
};

module.exports = { PAGE, OUT, launch3d, launch2d, open, sizes };
