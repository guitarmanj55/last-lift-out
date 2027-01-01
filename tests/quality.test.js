// Lowering the picture when the phone can't keep up, but not when it is only saving power.
import test from 'node:test';
import assert from 'node:assert/strict';
import { chooseQuality, QUALITY, SlowWatch, START } from '../src/render/quality.js';
import { roleAt } from '../src/ui/input.js';

const frames = (...pattern) => { const out = []; while (out.reduce((a, b) => a + b, 0) < 3000) out.push(...pattern); return out; };
const LAST = QUALITY.length - 1;

test('slow and uneven for 3 seconds lowers the picture one step', () => assert.equal(chooseQuality(frames(17, 33, 50, 17, 33), START), START + 1));
test('a steady 30 fps is Low Power Mode, not a slow phone', () => assert.equal(chooseQuality(frames(33, 34, 33, 32), START), START));
test('a steady 60 fps with an odd hiccup changes nothing', () => assert.equal(chooseQuality([...frames(17, 16, 17), 50, 60], START), START));
test('a smooth picture never goes back up mid-day', () => assert.equal(chooseQuality(frames(16), LAST), LAST));
test('the lowest picture has nowhere further to go', () => assert.equal(chooseQuality(frames(20, 60, 40), LAST), LAST));

test('it decides after 3 seconds of play, and a long stop does not count', () => {
  const w = new SlowWatch();
  let level = START;
  for (let t = 0; t < 2900; t += 50) level = w.frame(t % 100 ? 17 : 33, level);
  assert.equal(level, START, 'too early');
  for (let n = 0; n < 100; n++) level = w.frame(n % 2 ? 17 : 33, level);
  assert.equal(level, START + 1);
  const calm = new SlowWatch(); level = START;
  for (let n = 0; n < 400; n++) level = calm.frame(n % 50 ? 17 : 900, level);
  assert.equal(level, START);
});

test('swapped thumbs: the right side moves and the left side fires', () => {
  assert.deepEqual([roleAt(100, 874, false), roleAt(800, 874, false)], [0, 1]);
  assert.deepEqual([roleAt(100, 874, true), roleAt(800, 874, true)], [1, 0]);
});
