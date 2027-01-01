import assert from 'node:assert/strict';
import { nearby } from '../src/rules/city.js';
import { test } from 'node:test';
import { DOWNTOWN } from '../src/data/downtown.js';
import { inView, layOut, makeGrid, pathField, walkable } from '../src/rules/city.js';
import { createDay, stepDay, STEP } from '../src/rules/day.js';
import { ALIVE, putZombie } from '../src/rules/horde.js';
import { makeRng } from '../src/rules/rng.js';

const idle = { mx: 0, mz: 0, aim: null, fire: false, sprint: false };
const laid = seed => layOut(DOWNTOWN, makeRng(seed));
/** Steps from the nearest cell a person can stand in, within `reach` metres of a spot. */
function reach(city, field, at, near = 1.6) {
  let best = Infinity;
  for (let x = -near; x <= near; x += 0.4) for (let z = -near; z <= near; z += 0.4) if (Math.hypot(x, z) <= near && walkable(city, at.x + x, at.z + z, 0.4)) best = Math.min(best, field.at(at.x + x, at.z + z));
  return best;
}

test('every hiding place and the tower can be reached from the start, for 200 seeds', () => {
  for (let seed = 1; seed <= 200; seed++) {
    const city = laid(seed), field = pathField(makeGrid(city), city.start.x, city.start.z);
    for (const [name, at] of [...city.hides.map((h, i) => [`hide ${i}`, h]), ['tower', city.tower]]) assert.ok(reach(city, field, at) < 1000, `seed ${seed}: ${name}`);
  }
});

test('the streets never need the clear fallback', () => { for (let seed = 1; seed <= 200; seed++) assert.ok(laid(seed).wrecks.length >= 15, `seed ${seed}`); });

test('the start is clear and the tower is on the far side', () => {
  for (let seed = 1; seed <= 200; seed++) { const c = laid(seed); assert.ok(walkable(c, c.start.x, c.start.z, 1.5), `seed ${seed}`); }
  assert.ok(Math.hypot(DOWNTOWN.tower.x - DOWNTOWN.start.x, DOWNTOWN.tower.z - DOWNTOWN.start.z) > 120);
  assert.equal(DOWNTOWN.hides.length, 10);
});

test('streets are the same for every seed; wrecks and barrels differ', () => {
  const a = laid(1), b = laid(2);
  assert.deepEqual([a.start, a.tower, a.hides, a.buildings], [b.start, b.tower, b.hides, b.buildings]);
  for (const k of ['wrecks', 'barrels']) { assert.notDeepEqual(a[k], b[k], k); assert.deepEqual(a[k], laid(1)[k], `${k}: same seed, same place`); }
});

test('a person can walk every street and alley', () => {
  const g = makeGrid(DOWNTOWN), f = pathField(g, DOWNTOWN.start.x, DOWNTOWN.start.z);
  let open = 0, cut = 0;
  for (let i = 0; i < g.open.length; i++) if (g.open[i]) { open++; if (f.dist[i] >= 65535) cut++; }
  assert.ok(open > 8000, `${open} open`); assert.equal(cut, 0, `${cut} cells cut off`);
});

// Further off than this they are out of sight, and replaced by nearer ones
test('hunting zombies find their way round buildings to a still hero', () => {
  const rng = makeRng(5);
  let late = 0;
  for (let n = 0; n < 100; n++) {
    const day = createDay({ seed: n + 1, city: DOWNTOWN }), { hero } = day;
    day.target = 0;
    let x, z, d;
    do { x = rng.range(-79, 79); z = rng.range(-59, 59); d = day.field.at(x, z); } while (!walkable(day.city, x, z, 0.5) || d < 8 || d > 60);
    const i = putZombie(day, 'walker', x, z); day.horde.speed[i] = 1.9; day.horde.hunt[i] = 1e9;
    let t = 0;
    while (t < 90 && Math.hypot(day.horde.x[i] - hero.x, day.horde.z[i] - hero.z) > 1.6) { stepDay(day, idle, STEP); t += STEP; }
    if (t >= 90) { late++; console.log(`seed ${n + 1} from ${x.toFixed(1)}, ${z.toFixed(1)} stuck at ${day.horde.x[i].toFixed(1)}, ${day.horde.z[i].toFixed(1)}`); }
  }
  assert.equal(late, 0);
});

test('zombies never appear in view except from alleys and doors', () => {
  const day = createDay({ seed: 3, city: DOWNTOWN }), { hero, horde: h } = day, spots = [DOWNTOWN.start, { x: 0, z: -9 }, { x: -30, z: 10 }, { x: 43, z: 5 }, { x: 60, z: -12 }, { x: 18, z: 47 }];
  day.target = 120;
  let seen = 0;
  for (let n = 0; n < 60 * 40; n++) {
    if (n % 400 === 0) { Object.assign(hero, spots[n / 400 % spots.length]); h.state.fill(0); day.alive = 0; }
    hero.hp = 1e9;
    const before = Uint8Array.from(h.state);
    stepDay(day, idle, STEP);
    for (let i = 0; i < h.cap; i++) if (h.state[i] === ALIVE && before[i] !== ALIVE) {
      seen++;
      if (inView(hero, h.x[i], h.z[i])) assert.ok(day.city.doors.some(d => Math.hypot(d.x - h.x[i], d.z - h.z[i]) < 2.5), `appeared in view at ${h.x[i]}, ${h.z[i]} with the hero at ${hero.x}, ${hero.z}`);
      assert.ok(Math.hypot(h.x[i] - hero.x, h.z[i] - hero.z) > 7, 'never on top of you');
    }
  }
  assert.ok(seen > 300, `${seen} appeared`);
});

test('the horde follows you across the city', () => {
  const day = createDay({ seed: 4, city: DOWNTOWN }), { hero, horde: h } = day;
  for (let n = 0; n < 600; n++) { hero.hp = 1e9; stepDay(day, idle, STEP); }
  Object.assign(hero, { x: 60, z: -12 });
  for (let n = 0; n < 900; n++) { hero.hp = 1e9; stepDay(day, idle, STEP); }
  let near = 0;
  for (let i = 0; i < h.cap; i++) if (h.state[i] === ALIVE && Math.hypot(h.x[i] - hero.x, h.z[i] - hero.z) < 50) near++;
  assert.ok(near >= day.alive * 0.9 && day.alive >= 30, `${near} of ${day.alive}`);
});

test('bullets pass over low walls and fences, and stop at buildings', async () => {
  const { rayStop } = await import('../src/rules/city.js');
  const city = { circles: [], rects: [{ x0: 2, x1: 3, z0: -1, z1: 1, low: true }, { x0: 6, x1: 9, z0: -1, z1: 1 }] };
  assert.equal(rayStop(city, [], 0, 0, 1, 1e-9, 20).t, 6);
});

test('one path field takes under 4 ms on average', () => {
  const g = makeGrid(laid(1)), rng = makeRng(2), t = performance.now();
  for (let n = 0; n < 100; n++) pathField(g, rng.range(-70, 70), rng.pick([-46, -9, 28]));
  const ms = (performance.now() - t) / 100;
  assert.ok(ms < 4, `${ms.toFixed(2)} ms`);
});

test('the short list of things near a body never misses one it could touch', () => {
  const city = layOut(DOWNTOWN, makeRng(5)), rng = makeRng(6), { x0, x1, z0, z1 } = city.bounds;
  let most = 0;
  for (let n = 0; n < 3000; n++) {
    const x = rng.range(x0, x1), z = rng.range(z0, z1), near = nearby(city, x, z);
    for (const c of city.circles) if (Math.hypot(c.x - x, c.z - z) < c.r + 1) assert.ok(near.circles.includes(c));
    for (const r of city.rects) if (x > r.x0 - 1 && x < r.x1 + 1 && z > r.z0 - 1 && z < r.z1 + 1) assert.ok(near.rects.includes(r));
    most = Math.max(most, near.circles.length + near.rects.length);
  }
  assert.ok(most < (city.circles.length + city.rects.length) / 3, `${most} of ${city.circles.length + city.rects.length}`);
});
