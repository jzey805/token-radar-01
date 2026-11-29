// Tiny static file server for local testing (Node 22, standard library only).
// Serves the built /output directory so the dashboard can be opened in a browser.
// Usage: node main.ts first (to build out/), then: node serve.ts [port] [dir]
import { createServer } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join, normalize, resolve } from 'node:path';

const port = Number(process.argv[2] ?? '8080');
const root = resolve(process.argv[3] ?? 'out');
const types: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
};

createServer((req, res) => {
  const url = decodeURIComponent((req.url ?? '/').split('?')[0]!.split('#')[0]!);
  let path = normalize(join(root, url === '/' ? 'dashboard/index.html' : url));
  if (!path.startsWith(root)) { res.writeHead(403); res.end(); return; }
  if (statSync(path, { throwIfNoEntry: false })?.isDirectory()) path = join(path, 'index.html');
  if (!existsSync(path)) { res.writeHead(404); res.end('not found'); return; }
  res.writeHead(200, { 'content-type': types[extname(path)] ?? 'application/octet-stream' });
  res.end(readFileSync(path));
}).listen(port, '127.0.0.1', () => {
  console.log(`token radar: serving ${root} at http://127.0.0.1:${port}/`);
});
