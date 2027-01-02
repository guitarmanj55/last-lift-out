import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MUSIC_RATE, SONG_SECONDS, song } from '../src/music.js';

const s = song(); for (const job of s.jobs) job();
const loud = (d, from = 0, to = d.length) => { let e = 0; for (let i = from; i < to; i++) e += d[i] * d[i]; return Math.sqrt(e / (to - from)); };

test('both layers are the same length, audible and never clipped', () => {
  for (const d of [...s.calm, ...s.tense]) {
    assert.equal(d.length, MUSIC_RATE * SONG_SECONDS); assert.ok(d.every(Number.isFinite));
    const peak = d.reduce((m, v) => Math.max(m, Math.abs(v)), 0); assert.ok(peak > 0.6 && peak <= 0.9001, `peak ${peak}`);
  }
});

test('the music repeats without a click, and the calm layer never drops out', () => {
  for (const d of [...s.calm, ...s.tense]) {
    let most = 0; for (let i = 1; i < d.length; i++) most = Math.max(most, Math.abs(d[i] - d[i - 1]));
    assert.ok(Math.abs(d[0] - d[d.length - 1]) <= most);
  }
  for (let t = 0; t < SONG_SECONDS; t++) assert.ok(loud(s.calm[0], t * MUSIC_RATE, (t + 1) * MUSIC_RATE) > 0.03, `second ${t}`);
});
