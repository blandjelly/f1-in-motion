// Builds dist/: index.html with all the CSS and JavaScript inside, and the car model in assets/.
// index.html also opens with a double click (file://): a browser does not load the model from there,
// so the page shows the simpler car built in code.
//   - every local <link rel="stylesheet" href="css/..."> becomes one inline <style>, in the same order;
//   - js/main.js (page logic) is bundled into one inline classic <script>;
//   - js/scene/index.js (3D) is bundled into one inline <script type="module">, with Three.js left
//     external: it still loads from the CDN through the importmap in <head>.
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
    external: ['three', 'three/addons/*'],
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

const scripts = {
  '<script type="module" src="js/main.js"></script>': async () => `<script>\n${safe(await bundle('js/main.js', 'iife'), 'script')}\n</script>`,
  '<script type="module" src="js/scene/index.js"></script>': async () => `<script type="module">\n${safe(await bundle('js/scene/index.js', 'esm'), 'script')}\n</script>`
};
for (const [tag, make] of Object.entries(scripts)) {
  if (!html.includes(tag)) throw new Error('missing in src/index.html: ' + tag);
  const code = await make();
  html = html.replace(tag, () => code);
}

fs.mkdirSync(path.dirname(outFile), { recursive: true });
fs.writeFileSync(outFile, html);
/* the files the page loads by address; f1_car.glb is only the source of the light model for now */
const ASSETS = ['f1_car_lite.glb'];
fs.mkdirSync(path.join(root, 'dist', 'assets'), { recursive: true });
for (const f of ASSETS) fs.copyFileSync(path.join(src, 'assets', f), path.join(root, 'dist', 'assets', f));
console.log(`dist/index.html  ${(Buffer.byteLength(html) / 1024).toFixed(0)} KB, assets: ${ASSETS.join(', ')}`);
