// The sounds are made from numbers, so the numbers can be checked without ears.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { makeRng } from '../src/rules/rng.js';
import { rain, SOUNDS } from '../src/synth.js';

const SR = 22050;
/** How spiky a sound is. Steady noise is at most 3; separate taps are far higher. */
function spikiness(d) {
  let m2 = 0, m4 = 0;
  for (const v of d) { m2 += v * v; m4 += v ** 4; }
  return m4 / d.length / (m2 / d.length) ** 2;
}
/** Share of the change between neighbours: 2 for white noise, near 0 for a low rumble. */
function hiss(d) {
  let e = 0, j = 0;
  for (let i = 1; i < d.length; i++) { e += d[i] * d[i]; j += (d[i] - d[i - 1]) ** 2; }
  return j / e;
}

test('the rain is separate drops, not a steady hiss', () => {
  const [l, r] = rain(SR, makeRng(1)), white = Float32Array.from({ length: SR }, (_, i) => makeRng(i).next() * 2 - 1);
  assert.ok(spikiness(white) < 3 && hiss(white) > 1.8, 'the yardstick reads noise as noise');
  for (const side of [l, r]) { assert.ok(spikiness(side) > 8, `spikiness ${spikiness(side)}`); assert.ok(hiss(side) < 0.9, `hiss ${hiss(side)}`); }
  assert.ok(l.some((v, i) => Math.abs(v - r[i]) > 0.05), 'left and right differ');
});

test('the rain repeats without a click', () => {
  const [l] = rain(SR, makeRng(1)), n = l.length;
  let most = 0;
  for (let i = 1; i < n; i++) most = Math.max(most, Math.abs(l[i] - l[i - 1]));
  assert.ok(Math.abs(l[0] - l[n - 1]) <= most);
});

for (const [name, make] of Object.entries(SOUNDS)) test(`${name}: audible, never clipped, and ends in silence`, () => {
  for (let seed = 1; seed < 6; seed++) {
    const d = make(SR, makeRng(seed)), peak = d.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
    assert.ok(d.every(Number.isFinite), 'every sample is a number');
    assert.ok(peak > 0.3 && peak <= 1, `peak ${peak}`);
    assert.ok(Math.abs(d[0]) < 0.05 && Math.abs(d[d.length - 1]) < 0.02, `starts ${d[0]}, ends ${d[d.length - 1]}`);
  }
});

test('no two groans are the same', () => assert.notDeepEqual(SOUNDS.groan(SR, makeRng(1)), SOUNDS.groan(SR, makeRng(2))));
