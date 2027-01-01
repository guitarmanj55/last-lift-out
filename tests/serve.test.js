import test from 'node:test';
import assert from 'node:assert/strict';
import { request } from 'node:http';
import { serve, hostFor } from '../scripts/serve.mjs';

const PORT = 9159;
const status = path => new Promise((ok, bad) => request({ port: PORT, host: '127.0.0.1', path }, r => { r.resume(); ok(r.statusCode); }).on('error', bad).end());

test('serves the app but never hidden folders, packages or anything outside it', async t => {
  const server = await serve(PORT);
  t.after(() => server.close());
  assert.equal(await status('/'), 200);
  for (const p of ['/.git/config', '/.superpowers/sdd/x', '/node_modules/playwright-core/package.json', '/%2e%2e/STANDARDS.md', '/..%5cSTANDARDS.md']) assert.equal(await status(p), 404, p);
});

test('only --lan opens it to the home network', () => {
  assert.equal(hostFor(['8150']), '127.0.0.1');
  assert.equal(hostFor(['8150', '--lan']), '0.0.0.0');
});
