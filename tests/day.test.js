import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createDay, stepDay, advance, takeEvents, seenHero, seenZombie, STEP } from '../src/rules/day.js';
import { giveGun } from '../src/rules/guns.js';
import { pickCard } from '../src/rules/cards.js';
import { putZombie, spawnZombie, ALIVE } from '../src/rules/horde.js';
import { STREET } from './fixtures/street.js';

const still = { mx: 0, mz: 0, aim: null, fire: false, sprint: false, swap: false };
const input = over => ({ ...still, ...over });
const newDay = (seed = 7, over = {}) => createDay({ seed, city: STREET, ...over });
const quiet = d => { d.target = 0; return d; };
const run = (d, inp, seconds) => { for (let i = 0; i < Math.round(seconds / STEP); i++) stepDay(d, inp, STEP); return d; };
function hash(d) {
  const h = createHash('sha1').update(JSON.stringify([d.t, d.kills, d.hero, d.guns, d.rng.state]));
  for (const k of ['x', 'z', 'hp', 'state']) h.update(Buffer.from(d.horde[k].buffer));
  return h.digest('hex');
}
const busy = t => input({ mx: Math.sin(t), mz: Math.cos(t * 1.3) * 0.5, aim: t, fire: true });

test('the same seed and controls give the same day, another seed a different one', () => {
  const play = seed => { const d = newDay(seed); for (let i = 0; i < 1800; i++) { stepDay(d, busy(i / 60), STEP); while (d.phase === 'choice') pickCard(d, d.offer[0]); } return hash(d); };
  assert.equal(play(7), play(7));
  assert.notEqual(play(7), play(8));
});

test('30, 60 and 120 frames a second give the same day', () => {
  const play = fps => { const d = newDay(); for (let i = 0; i < 10 * fps; i++) advance(d, input({ mx: 1, aim: 0.4, fire: true }), 1 / fps); return hash(d); };
  assert.equal(play(30), play(60));
  assert.equal(play(120), play(60));
});

test('a long freeze adds at most 4 steps', () => {
  const d = newDay();
  advance(d, still, 5);
  assert.ok(d.t <= 4 * STEP + 1e-9, `${d.t}`);
});

test('a tap on swap counts once, even on a frame with no step', () => {
  const d = quiet(newDay()), inp = input({ swap: true });
  giveGun(d, 'shotgun'); d.gunIx = 0;
  advance(d, inp, STEP / 4);
  assert.equal(d.gunIx, 0);
  for (let i = 0; i < 12; i++) advance(d, inp, STEP / 2);
  assert.equal(d.gunIx, 1);
});

test('sprinting is faster and drains stamina', () => {
  const walk = quiet(newDay()), sprint = quiet(newDay()), x0 = walk.hero.x;
  run(walk, input({ mx: 1 }), 1);
  run(sprint, input({ mx: 1, sprint: true }), 1);
  assert.ok(sprint.hero.x - x0 > (walk.hero.x - x0) * 1.35);
  assert.ok(Math.abs(sprint.hero.stamina - 75) < 1, `${sprint.hero.stamina}`);
});

test('firing always wins over sprinting: the gun fires, the aim holds and no stamina goes', () => {
  const d = quiet(newDay());
  run(d, input({ mx: 1, sprint: true, fire: true, aim: 0 }), 1);
  assert.ok(takeEvents(d).filter(e => e.type === 'shot').length >= 5);
  assert.ok(Math.abs(d.hero.aim) < 0.05);
  assert.equal(d.hero.stamina, 100);
});

test('the hero and the horde glide evenly on screen even when frames are uneven', () => {
  const d = quiet(createDay({ seed: 1, city: { ...STREET, circles: [], barrels: [] } }));
  d.hero.x = -40;
  const z = putZombie(d, 'walker', 14, d.hero.z), times = [17, 17, 22, 17, 25, 20, 8.33, 8.33], seen = [[], []];
  let last = null;
  for (let i = 0; i < 200; i++) {
    const ms = times[i % times.length];
    advance(d, input({ mx: 1, aim: 1 }), ms / 1000);
    const now = [seenHero(d).x, seenZombie(d, z).x];
    if (i > 60) now.forEach((x, k) => seen[k].push(Math.abs(x - last[k]) / ms * 1000));
    last = now;
  }
  for (const v of seen) { const mean = v.reduce((a, b) => a + b) / v.length; assert.ok(Math.min(...v) > mean * 0.85 && Math.max(...v) < mean * 1.15, `${Math.min(...v)} to ${Math.max(...v)}`); }
});

test('pressing against a wreck does not make the hero shiver', () => {
  const d = quiet(createDay({ seed: 1, city: { ...STREET, barrels: [], circles: [{ x: STREET.start.x + 3, z: STREET.start.z, r: 1 }] } })), xs = [];
  for (let i = 0; i < 200; i++) { advance(d, input({ mx: 1 }), [0.011, 0.02, 0.014][i % 3]); if (i > 100) xs.push(seenHero(d).x); }
  assert.ok(Math.max(...xs) - Math.min(...xs) < 0.005);
});

test('running out of stamina drops you to a walk until some comes back', () => {
  const d = quiet(newDay());
  d.hero.stamina = 1;
  run(d, input({ mx: 1, sprint: true }), 0.5);
  assert.equal(d.hero.sprinting, false);
  assert.ok(d.hero.stamina > 1 && d.hero.stamina < 25);
});

test('health does not come back by itself', () => {
  const d = quiet(newDay());
  d.hero.hp = 50;
  run(d, still, 10);
  assert.equal(d.hero.hp, 50);
});

test('bites kill: the day ends once and then stands still', () => {
  const d = newDay();
  run(d, still, 60);
  assert.equal(d.phase, 'dead');
  assert.equal(takeEvents(d).filter(e => e.type === 'dead').length, 1);
  const t = d.t;
  run(d, still, 1);
  assert.equal(d.t, t);
});

test('200 zombies chasing a still hero never overlap the hero or a wall', () => {
  const d = newDay();
  d.target = 200; d.hero.hp = 1e9;
  let reached = 0;
  for (let i = 0; i < 40 / STEP; i++) {
    stepDay(d, still, STEP);
    if (i % 30) continue;
    const h = d.horde;
    for (let k = 0; k < h.cap; k++) {
      if (h.state[k] !== ALIVE) continue;
      const gap = Math.hypot(h.x[k] - d.hero.x, h.z[k] - d.hero.z);
      assert.ok(gap > 0.6, `zombie ${k} is ${gap} from the hero`);
      if (gap < 1.3) reached++;
      for (const r of STREET.rects) assert.ok(!(h.x[k] > r.x0 + 0.05 && h.x[k] < r.x1 - 0.05 && h.z[k] > r.z0 + 0.05 && h.z[k] < r.z1 - 0.05), `zombie ${k} inside a wall`);
    }
  }
  assert.equal(d.alive, 200);
  assert.ok(reached > 50);
});

test('zombies arrive out of view, or from an alley', () => {
  const d = quiet(newDay()), h = d.horde;
  let missed = 0;
  for (let n = 0; n < 300; n++) {
    const i = spawnZombie(d);
    // No room found this time: the next step tries again
    if (i < 0) { missed++; continue; }
    const alley = STREET.doors.some(o => Math.hypot(o.x - h.x[i], o.z - h.z[i]) < 3);
    assert.ok(alley || Math.abs(h.x[i] - d.hero.x) >= 16.5, `${h.x[i]}`);
  }
  assert.ok(missed < 15, `${missed} missed`);
});

test('the hero cannot leave the street or walk through wrecks', () => {
  for (const [mx, mz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [0.7, 0.7], [-0.7, -0.7]]) {
    const d = quiet(newDay());
    run(d, input({ mx, mz }), 30);
    assert.ok(d.hero.x >= STREET.bounds.x0 && d.hero.x <= STREET.bounds.x1 && d.hero.z >= STREET.bounds.z0 && d.hero.z <= STREET.bounds.z1);
    for (const c of STREET.circles) assert.ok(Math.hypot(c.x - d.hero.x, c.z - d.hero.z) > c.r + 0.3);
  }
});

test('something exactly in line with an obstacle is pushed straight back, not sideways', async () => {
  const { outOfCircle } = await import('../src/rules/city.js');
  const p = { x: 5, z: 1.5 };
  outOfCircle(p, { x: 5, z: 1 }, 1);
  assert.deepEqual(p, { x: 5, z: 2 });
  const same = { x: 5, z: 1 };
  outOfCircle(same, { x: 5, z: 1 }, 1);
  assert.ok(Math.abs(Math.hypot(same.x - 5, same.z - 1) - 1) < 1e-9);
});
