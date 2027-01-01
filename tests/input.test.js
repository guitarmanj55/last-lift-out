import test from 'node:test';
import assert from 'node:assert/strict';
import { follow, stickToInput } from '../src/ui/input.js';
import { frameSeconds } from '../src/timing.js';

const none = { x: 0, y: 0 };

test('a resting thumb does nothing', () => {
  assert.deepEqual(stickToInput({ x: 0.1, y: 0.1 }, { x: 0.1, y: 0 }), { mx: 0, mz: 0, aim: null, fire: false, sprint: false, swap: false });
});

test('pushing the left stick past its ring sprints', () => {
  assert.equal(stickToInput({ x: 1.1, y: 0 }, none).sprint, false);
  assert.equal(stickToInput({ x: 1.2, y: 0 }, none).sprint, true);
});

test('a thumb that strays past the ring while the other aims keeps walking', () => {
  assert.equal(stickToInput({ x: 1.4, y: 0 }, { x: 0.3, y: 0 }).sprint, false);
  assert.equal(stickToInput({ x: 1.4, y: 0 }, { x: 0.9, y: 0 }).sprint, false);
});

test('the aiming stick trails no further than its ring, so reversing is quick', () => {
  assert.equal(follow(150, 1).push, 1);
  assert.equal(follow(20, 1).shift, 0);
  const { shift } = follow(100, 1);
  assert.ok(Math.abs((100 - shift) - 52) < 1e-9);
});

test('movement never exceeds full speed, on diagonals or past the ring', () => {
  for (const l of [{ x: 1, y: 1 }, { x: 1.5, y: 0 }]) { const i = stickToInput(l, none); assert.ok(Math.abs(Math.hypot(i.mx, i.mz) - 1) < 1e-9); }
});

test('the right stick aims first and fires when pushed further', () => {
  const aim = stickToInput(none, { x: 0.3, y: 0 }), fire = stickToInput(none, { x: 0.4, y: 0 });
  assert.deepEqual([aim.aim, aim.fire], [Math.PI / 2, false]);
  assert.equal(fire.fire, true);
});

test('with only the left stick, you face the way you walk', () => {
  assert.equal(stickToInput({ x: 0, y: 1 }, none).aim, 0);
});

test('frame times near 60 and 30 a second are evened out; others are left alone', () => {
  assert.equal(frameSeconds(17.4), 1 / 60);
  assert.equal(frameSeconds(15.8), 1 / 60);
  assert.equal(frameSeconds(34), 2 / 60);
  assert.equal(frameSeconds(8.3), 0.0083);
  assert.equal(frameSeconds(25), 0.025);
});
