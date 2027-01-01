// The service worker, run with a pretend network and cache: the game opens from the phone, whole, whatever the signal does.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';

const CODE = readFileSync(new URL('../sw.js', import.meta.url), 'utf8'), BASE = 'https://x.test/last-lift-out/';

/** net(url) answers the network; boxes holds every cache by name. */
function worker(net, boxes = new Map()) {
  const on = {}, said = [];
  const key = r => new URL(typeof r === 'string' ? r : r.url, BASE).href, bare = u => u.split('?')[0];
  const box = m => ({
    match: async (r, o) => { const u = key(r); return o?.ignoreSearch ? [...m].find(([k]) => bare(k) === bare(u))?.[1] : m.get(u); },
    put: async (r, res) => { m.set(key(r), res); },
    addAll: async list => { const got = await Promise.all(list.map(async r => [key(r), await net(key(r))])); for (const [k, v] of got) m.set(k, v); },
  });
  const caches = {
    open: async n => { if (!boxes.has(n)) boxes.set(n, new Map()); return box(boxes.get(n)); },
    keys: async () => [...boxes.keys()], delete: async n => boxes.delete(n),
    match: async (r, o) => { for (const m of boxes.values()) { const hit = await box(m).match(r, o); if (hit) return hit; } },
  };
  class Req { constructor(u) { this.url = key(u); this.method = 'GET'; this.mode = 'cors'; } }
  const self = { addEventListener: (n, f) => { on[n] = f; }, skipWaiting: async () => { said.push('skip'); }, clients: { claim: async () => {} } };
  vm.runInNewContext(CODE, { self, caches, location: new URL(BASE), fetch: r => net(key(r)), Request: Req, Response: { error: () => 'error' }, URL, Promise, setTimeout });
  const send = async (name, e = {}) => { let p; on[name]?.({ waitUntil: x => { p = x; }, ...e }); await p; };
  const get = (path, mode = 'cors') => new Promise(ok => { let took = false; on.fetch({ request: { url: BASE + path, method: 'GET', mode }, respondWith: p => { took = true; ok(p); } }); if (!took) ok('not handled'); });
  return { boxes, said, send, get };
}
const reply = v => ({ ok: true, v, clone() { return this; } }), soon = p => Promise.race([p, new Promise(ok => setTimeout(ok, 200, 'too slow'))]);

test('on a signal that hangs, the game opens from the phone at once', async () => {
  let up = true;
  const w = worker(async () => (up ? reply(1) : new Promise(() => {})));
  await w.send('install'); up = false;
  for (const [p, mode] of [['', 'navigate'], ['?debug=1', 'navigate'], ['index.html', 'navigate'], ['src/main.js'], ['style.css'], ['manifest.webmanifest']]) assert.equal((await soon(w.get(p, mode)))?.v, 1, p);
});

test('a newer version never mixes its files into the one being played', async () => {
  let version = 1;
  const w = worker(async () => reply(version));
  await w.send('install'); version = 2;
  assert.equal((await w.get('src/main.js')).v, 1);
  assert.deepEqual([...new Set([...w.boxes.values()].flatMap(m => [...m.values()].map(r => r.v)))], [1]);
});

test('a new version waits until the page says it has loaded', async () => {
  const w = worker(async () => reply(1));
  await w.send('install');
  assert.deepEqual(w.said, []);
  await w.send('message', { data: 'use-new-version' });
  assert.deepEqual(w.said, ['skip']);
});

test('only this game\'s old caches are cleared, and an unknown address offline still opens the game', async () => {
  const w = worker(async () => reply(1), new Map([['last-lift-out-v1', new Map()], ['gym-log-v3', new Map()]]));
  await w.send('install'); await w.send('activate');
  assert.ok(w.boxes.has('gym-log-v3') && !w.boxes.has('last-lift-out-v1') && w.boxes.size === 2);
  const off = worker(async () => { throw new Error('offline'); }, w.boxes);
  assert.equal((await off.get('somewhere', 'navigate')).v, 1);
});
