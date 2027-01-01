import test from 'node:test';
import assert from 'node:assert/strict';
import { createDay, stepDay, takeEvents, STEP } from '../src/rules/day.js';
import { putZombie, ALIVE } from '../src/rules/horde.js';
import { hurtZombie, assistAim } from '../src/rules/combat.js';
import { giveGun } from '../src/rules/guns.js';
import { GUNS } from '../src/data/guns.js';
import { STREET } from './fixtures/street.js';

const EAST = Math.PI / 2;
const open = { ...STREET, circles: [], barrels: [] };
const setup = (zombies = [], city = open) => {
  const d = createDay({ seed: 3, city });
  d.target = 0;
  const ids = zombies.map(([kind, dx, dz = 0]) => putZombie(d, kind, d.hero.x + dx, d.hero.z + dz));
  return { d, ids };
};
const fire = { mx: 0, mz: 0, aim: EAST, fire: true, sprint: false, swap: false };
const until = (d, inp, stop, limit = 10) => { let n = 0; while (!stop() && n++ < limit / STEP) stepDay(d, inp, STEP); return n * STEP; };
const count = (d, type) => takeEvents(d).filter(e => e.type === type).length;

test('a pistol kills a walker in exactly 2 hits', () => {
  const { d, ids: [w] } = setup([['walker', 6]]);
  until(d, fire, () => d.horde.state[w] !== ALIVE);
  assert.equal(count(d, 'shot'), 2);
  assert.equal(d.kills, 1);
  assert.equal(d.alive, 0);
});

test('a pistol empties, reloads by itself and fires again', () => {
  const { d } = setup();
  until(d, fire, () => d.guns[0].ammo === 0);
  assert.equal(count(d, 'shot'), GUNS.pistol.mag);
  const wait = until(d, fire, () => d.guns[0].ammo > 0);
  assert.ok(Math.abs(wait - GUNS.pistol.reload) < 0.1, `${wait}`);
  until(d, fire, () => d.guns[0].ammo < GUNS.pistol.mag);
  assert.equal(d.guns[0].ammo, GUNS.pistol.mag - 1);
});

test('a top-up reload gives way the moment you fire', () => {
  const { d } = setup();
  for (let i = 0; i < 30; i++) stepDay(d, fire, STEP);
  until(d, { ...fire, fire: false }, () => d.guns[0].reloading > 0);
  takeEvents(d);
  for (let i = 0; i < 2; i++) stepDay(d, fire, STEP);
  assert.equal(count(d, 'shot'), 1);
});

test('reloading takes up less than a quarter of steady firing', () => {
  for (const g of Object.values(GUNS)) assert.ok(g.reload / (g.reload + g.mag * g.every) < 0.25, g.name);
});

test('swapping guns stops a reload without filling the gun', () => {
  const { d } = setup();
  giveGun(d, 'shotgun'); d.gunIx = 0;
  until(d, fire, () => d.guns[0].ammo === 0);
  stepDay(d, { ...fire, fire: false, swap: true }, STEP);
  for (let i = 0; i < 180; i++) stepDay(d, { ...fire, fire: false, swap: false }, STEP);
  assert.equal(d.gunIx, 1);
  assert.equal(d.guns[0].ammo, 0);
});

test('one shotgun blast hits several zombies and throws them back', () => {
  const { d, ids } = setup([['walker', 3, -0.5], ['walker', 3, 0.5], ['walker', 3.4, 0]]);
  giveGun(d, 'shotgun');
  stepDay(d, fire, STEP);
  const h = d.horde;
  assert.ok(ids.filter(i => h.hp[i] < 70).length >= 2);
  for (let i = 0; i < 20; i++) stepDay(d, { ...fire, fire: false }, STEP);
  assert.ok(ids.some(i => h.x[i] - d.hero.x > 3.5));
});

test('bullets stop at wrecks', () => {
  const { d, ids: [w] } = setup([['walker', 8]], { ...open, circles: [{ x: open.start.x + 4, z: open.start.z, r: 1 }] });
  for (let i = 0; i < 60; i++) stepDay(d, fire, STEP);
  assert.equal(d.horde.hp[w], 70);
});

test('a barrel explodes, sets off its neighbour once each, and hurts everyone close', () => {
  const s = open.start, city = { ...open, barrels: [{ x: s.x + 6, z: s.z }, { x: s.x + 9, z: s.z }] };
  const { d } = setup([['walker', 7, 1], ['walker', 10, 1], ['walker', 7, -1]], city);
  for (let i = 0; i < 40; i++) stepDay(d, { ...fire, fire: i < 3 }, STEP);
  assert.equal(count(d, 'boom'), 2);
  assert.equal(d.kills, 3);
});

test('a dead zombie cannot be killed twice', () => {
  const { d, ids: [w] } = setup([['walker', 4]]);
  const hit = { dmg: 999, dx: 1, dz: 0, knock: 1, lift: 0 };
  assert.equal(hurtZombie(d, w, hit), true);
  assert.equal(hurtZombie(d, w, hit), false);
  assert.equal(d.kills, 1);
});

test('aim assist nudges towards a near miss and ignores wide ones', () => {
  const near = setup([['walker', 8, 1]]).d, wide = setup([['walker', 5, 5]]).d;
  const nudged = assistAim(near, EAST), target = Math.atan2(8, 1);
  assert.ok(Math.abs(nudged - target) < Math.abs(EAST - target) && nudged !== target);
  assert.equal(assistAim(wide, EAST), EAST);
});
