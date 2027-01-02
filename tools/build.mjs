// Builds dist/: index.html with the CSS and the JavaScript of the classic mode inside, ultra.js with the ultra scene,
// and the car models in assets/. index.html also opens with a double click (file://): a browser does not load the
// models from there, so the page shows the simpler car built in code and has no ultra mode.
//   - every local <link rel="stylesheet" href="css/..."> becomes one inline <style>, in the same order;
//   - js/gfx.js (graphics mode) becomes one inline <script> in <head>;
//   - js/audio/engine.worklet.js (sound synthesis) becomes one inline <script type="audio/worklet">;
//   - js/main.js (page logic) is bundled into one inline classic <script>;
//   - js/scene/index.js (classic 3D scene) is bundled into the inline <script type="gfx/classic">, js/ultra/index.js into
//     ultra.js, both with Three.js left external: it still loads from the CDN through the import map gfx.js inserts.
// Usage: node tools/build.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as esbuild from 'esbuild';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = path.join(root, 'src');
const outFile = path.join(root, 'dist', 'index.html');

async function bundle(entry, format) {
  const r = await esbuild.build({
    entryPoints: [path.join(src, entry)],
    bundle: true,
    format,
    write: false,
    external: ['three', 'three/webgpu', 'three/tsl', 'three/addons/*'],
    target: 'es2022',
    charset: 'utf8',          // keep "–", "…", "°C" readable instead of \u escapes
    legalComments: 'none',
    logLevel: 'warning'
  });
  return r.outputFiles[0].text;
}
// text inside an inline <script>/<style> must not close the tag early
const safe = (s, tag) => s.replace(new RegExp(`</${tag}`, 'gi'), `<\\/${tag}`).trimEnd();

let html = fs.readFileSync(path.join(src, 'index.html'), 'utf8');

const cssLinks = [...html.matchAll(/^[ \t]*<link rel="stylesheet" href="(?!https?:)([^"]+)">\r?\n/gm)];
if (!cssLinks.length) throw new Error('no local stylesheets found in src/index.html');
const css = cssLinks.map(m => fs.readFileSync(path.join(src, m[1]), 'utf8').trimEnd()).join('\n');
html = html.replace(cssLinks[0][0], `<style>\n${safe(css, 'style')}\n</style>\n`);
for (const m of cssLinks.slice(1)) html = html.replace(m[0], '');

const ultra = await bundle('js/ultra/index.js', 'esm');
const scripts = {
  '<script src="js/gfx.js"></script>': async () => `<script>\n${safe(fs.readFileSync(path.join(src, 'js/gfx.js'), 'utf8'), 'script')}\n</script>`,
  '<script type="audio/worklet" src="js/audio/engine.worklet.js"></script>': async () => `<script type="audio/worklet">\n${safe(fs.readFileSync(path.join(src, 'js/audio/engine.worklet.js'), 'utf8'), 'script')}\n</script>`,
  '<script type="module" src="js/main.js"></script>': async () => `<script>\n${safe(await bundle('js/main.js', 'iife'), 'script')}\n</script>`,
  '<script type="gfx/classic" src="js/scene/index.js"></script>': async () => `<script type="gfx/classic">\n${safe(await bundle('js/scene/index.js', 'esm'), 'script')}\n</script>`,
  '<script type="gfx/ultra" src="js/ultra/index.js"></script>': async () => '<script type="gfx/ultra" src="ultra.js"></script>'
};
for (const [tag, make] of Object.entries(scripts)) {
  if (!html.includes(tag)) throw new Error('missing in src/index.html: ' + tag);
  const code = await make();
  html = html.replace(tag, () => code);
}

fs.mkdirSync(path.dirname(outFile), { recursive: true });
fs.writeFileSync(outFile, html);
fs.writeFileSync(path.join(root, 'dist', 'ultra.js'), ultra);
/* the files the page loads by address: ..._lite.glb in classic, the others in ultra */
const ASSETS = ['landing.webp', 'f1_car_lite.glb', 'f1_car.glb', 'pit_lane_lite.glb', 'pit_crew_lite.glb', 'pit_lane.glb', 'pit_crew.glb', 'flag_marshal_lite.glb', 'flag_marshal.glb', 'environment_lite.glb', 'environment.glb', 'asphalt_lite.webp', 'asphalt.webp', 'grime_lite.webp', 'grime.webp', 'airflow.json', 'wind_tunnel_lite.glb', 'wind_tunnel.glb'];
fs.mkdirSync(path.join(root, 'dist', 'assets'), { recursive: true });
for (const f of ASSETS) fs.copyFileSync(path.join(src, 'assets', f), path.join(root, 'dist', 'assets', f));
console.log(`dist/index.html  ${(Buffer.byteLength(html) / 1024).toFixed(0)} KB, ultra.js  ${(Buffer.byteLength(ultra) / 1024).toFixed(0)} KB, assets: ${ASSETS.join(', ')}`);
