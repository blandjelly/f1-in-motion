// A tiny static file server with no dependencies, for working on src/ (ES modules do not load from file://).
// Usage: node tools/serve.mjs [folder=src] [port=8080]   then open http://localhost:8080
// The tests import serve() to open the built page over http.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TEXT = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml' };
const BINARY = { '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.glb': 'model/gltf-binary' };

/* resolves to { url, close } once the server listens; port 0 picks a free one */
export function serve(folder, port = 0) {
  const dir = path.resolve(root, folder);
  const server = http.createServer((req, res) => {
    let rel;
    try { rel = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch (e) { rel = '\0'; }
    if (rel.includes('\0')) { res.writeHead(400).end(); return; }   // a malformed address must not stop the server
    if (rel.endsWith('/')) rel += 'index.html';
    const file = path.join(dir, rel), ext = path.extname(file);
    if (!file.startsWith(dir + path.sep)) { res.writeHead(403).end(); return; }
    if (rel === '/favicon.ico') { res.writeHead(204).end(); return; }
    fs.readFile(file, (err, data) => {
      if (err) { res.writeHead(404, { 'content-type': 'text/plain' }).end('Not found'); return; }
      res.writeHead(200, { 'content-type': TEXT[ext] ? TEXT[ext] + '; charset=utf-8' : BINARY[ext] || 'application/octet-stream', 'content-length': data.length, 'cache-control': 'no-store' });
      res.end(data);
    });
  });
  return new Promise((ok, fail) => {
    server.on('error', fail);
    server.listen(port, '127.0.0.1', () => ok({ url: `http://localhost:${server.address().port}/`, close: () => { server.close(); server.closeAllConnections(); } }));
  });
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const folder = process.argv[2] || 'src';
  const { url } = await serve(folder, +(process.argv[3] || process.env.PORT || 8080));
  console.log(`Serving ${folder}/ at ${url}`);
}
