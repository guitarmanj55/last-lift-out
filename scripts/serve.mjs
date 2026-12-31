// Tiny static server for local dev and the e2e test (no Python needed).
// Usage: node scripts/serve.mjs [port] [--lan]   --lan also lets phones on the home network in
//    (default 8150, this app's own port: one origin per app)
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json',
  '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.mp3': 'audio/mpeg',
};

export const hostFor = (args) => (args.includes('--lan') ? '0.0.0.0' : '127.0.0.1');

export function serve(port = 8150, host = '127.0.0.1') {
  const server = createServer(async (req, res) => {
    try {
      let path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
      if (path.endsWith('/')) path += 'index.html';
      const file = normalize(join(ROOT, path));
      const parts = relative(ROOT, file).split(/[\\/]/);
      // Nothing outside the app, and no hidden folders or packages
      if (parts.some((p) => p.startsWith('.') || p.includes(':') || p === 'node_modules')) throw new Error('forbidden');
      if (!(await stat(file)).isFile()) throw new Error('not a file');
      res.writeHead(200, { 'Content-Type': TYPES[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
      res.end(await readFile(file));
    } catch {
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      res.end('Not found');
    }
  });
  return new Promise((ok, fail) => {
    server.once('error', fail);
    server.listen(port, host, () => ok(server));
  });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.argv[2]) || 8150;
  const host = hostFor(process.argv);
  serve(port, host).then(() => console.log(`Last Lift Out on http://${host}:${port}/`));
}
