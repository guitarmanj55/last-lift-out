import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

test('every file the game needs is kept for offline play', () => {
  const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  const files = ['src', 'vendor'].flatMap(d => readdirSync(new URL(`../${d}`, import.meta.url), { recursive: true }).map(f => `${d}/${f.replace(/\\/g, '/')}`)).filter(f => f.endsWith('.js')).concat(readdirSync(new URL('../art', import.meta.url)).map(f => `art/${f}`), readdirSync(new URL('../fonts', import.meta.url)).filter(f => f.endsWith('.woff2')).map(f => `fonts/${f}`));
  assert.ok(files.length > 15);
  for (const f of files) assert.ok(sw.includes(`"${f}"`), `${f} is missing from SHELL in sw.js`);
});
