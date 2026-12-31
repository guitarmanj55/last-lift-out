import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeStore, addItem, PREFIX } from '../src/store.js';

function fakeStorage() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), map: m };
}

test('keys are prefixed with the app name (Pages shares one origin)', () => {
  const s = fakeStorage();
  makeStore(s).set('items', [1]);
  assert.deepEqual([...s.map.keys()], [PREFIX + 'items']);
});

test('get returns the fallback for missing or corrupt values', () => {
  const s = fakeStorage();
  const store = makeStore(s);
  assert.deepEqual(store.get('items', []), []);
  s.setItem(PREFIX + 'items', '{not json');
  assert.deepEqual(store.get('items', []), []);
});

test('addItem trims, ignores blanks and puts the newest first', () => {
  let items = addItem([], '  first ', 1);
  items = addItem(items, '   ', 2);
  items = addItem(items, 'second', 3);
  assert.deepEqual(items.map((i) => i.text), ['second', 'first']);
});
