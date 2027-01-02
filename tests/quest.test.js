import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cardById } from '../src/data/cards.js';
import { ROOF } from '../src/data/roof.js';
import { DOWNTOWN } from '../src/data/downtown.js';
import { pickCard, skipCard } from '../src/rules/cards.js';
import { hurtHero, hurtZombie } from '../src/rules/combat.js';
import { makeGrid, pathField, walkable } from '../src/rules/city.js';
import { createDay, stepDay, STEP, takeEvents } from '../src/rules/day.js';
import { ALIVE, putZombie } from '../src/rules/horde.js';
import { goUp, makeNoise, marker, useMedkit } from '../src/rules/quest.js';
import { restoreDay, snapshotDay } from '../src/rules/resume.js';
import { dayResult, scoreOf } from '../src/rules/score.js';

const still = { mx: 0, mz: 0, aim: null, fire: false, sprint: false };
const newDay = (over = {}) => { const d = createDay({ seed: 5, dayNo: 2, city: DOWNTOWN, ...over }); d.target = 0; return d; };
const run = (d, s) => { for (let i = 0; i < Math.round(s / STEP); i++) stepDay(d, still, STEP); return d; };
const moveTo = (d, { x, z }) => Object.assign(d.hero, { x, z, vx: 0, vz: 0 });
const beside = h => ({ x: h.x - 1.3, z: h.z });
const partHide = d => d.quest.hides.findIndex(h => h.part), emptyHide = d => d.quest.hides.findIndex(h => !h.part);
const types = d => takeEvents(d).map(e => e.type);
const slay = { dmg: 1e9, dx: 1, dz: 0 };

test('4 of 10 hiding places hold a part, and they move from day to day', () => {
  const sets = new Set();
  for (let seed = 1; seed <= 50; seed++) { const { hides } = newDay({ seed }).quest; assert.equal(hides.length, 10); assert.equal(hides.filter(h => h.part).length, 4); sets.add(hides.map(h => +h.part).join('')); }
  assert.ok(sets.size > 30, `${sets.size}`);
});

test('searching takes 2 s standing close; walking away resets it', () => {
  const d = newDay(), i = partHide(d), h = d.quest.hides[i];
  moveTo(d, beside(h)); run(d, 1.9);
  assert.equal(d.parts, 0);
  moveTo(d, { x: h.x - 6, z: h.z }); run(d, 0.2); moveTo(d, beside(h)); run(d, 1.9);
  assert.equal(d.parts, 0, 'starts again');
  run(d, 0.2);
  assert.equal(d.parts, 1); assert.ok(types(d).includes('part'));
  run(d, 5); assert.equal(d.parts, 1, 'only once');
});

test('an empty hiding place still gives something to heal with', () => {
  const d = newDay(), h = d.quest.hides[emptyHide(d)];
  moveTo(d, beside(h)); d.hero.hp = 10; run(d, 2.2);
  assert.equal(d.parts, 0); assert.ok(d.hero.hp > 10 || d.quest.medkits === 1);
});

const beVan = d => { const v = d.quest.van, w = d.city.wrecks.find(c => c.van), side = [1, -1].map(k => ({ x: v.x + Math.sin(w.turn) * 1.7 * k, z: v.z + Math.cos(w.turn) * 1.7 * k })); return side.find(p => walkable(d.city, p.x, p.z, 0.4)) ?? side[0]; };

test('the engineer’s van opens at 5:00 left and gives a part for 10 s beside it, with its alarm going', () => {
  const d = newDay(), v = d.quest.van; d.xp = -1e9;
  moveTo(d, beVan(d)); run(d, 11); assert.deepEqual([d.parts, v.open], [0, false], 'nothing before then');
  d.quest.clock = 300.01; takeEvents(d); run(d, 0.1);
  assert.ok(v.open && types(d).includes('van'));
  const z = putZombie(d, 'walker', v.x + 25, v.z); d.horde.speed[z] = 0; d.horde.hunt[z] = 0;
  run(d, 6); assert.equal(d.parts, 0); assert.ok(types(d).includes('alarm')); assert.ok(d.horde.hunt[z] > 0, 'they hear it');
  // Driven off: the work done so far is kept, and the alarm stops
  moveTo(d, { x: v.x, z: v.z + 12 }); run(d, 1); takeEvents(d); run(d, 2); assert.ok(!types(d).includes('alarm'));
  moveTo(d, beVan(d)); run(d, 3.7); assert.equal(d.parts, 0); run(d, 0.6);
  assert.deepEqual([d.parts, v.done], [1, true]); takeEvents(d);
  run(d, 12); assert.equal(d.parts, 1, 'only once'); assert.ok(!types(d).includes('alarm'));
});

test('no zombie carries a part', () => {
  const d = newDay(); d.xp = -1e9; d.quest.clock = 299; run(d, 0.1);
  for (let i = 0; i < d.horde.cap; i++) if (d.horde.state[i] === ALIVE) hurtZombie(d, i, slay);
  for (let n = 0; n < 200; n++) hurtZombie(d, putZombie(d, 'giant', d.hero.x + 9, d.hero.z), slay);
  assert.ok(d.quest.drops.every(o => o.kind === 'heart'));
});

test('every day has one van, away from the start, that you can stand beside', () => {
  for (let seed = 1; seed <= 200; seed++) {
    const { city } = createDay({ seed, city: DOWNTOWN }), vans = city.wrecks.filter(c => c.van), field = pathField(makeGrid(city), city.start.x, city.start.z);
    assert.equal(vans.length, 1, `seed ${seed}`); const [v] = vans;
    assert.ok(Math.hypot(v.x - city.start.x, v.z - city.start.z) > 40 && !v.alarm && !v.police);
    assert.ok([1, -1].some(k => { const x = v.x + Math.sin(v.turn) * 1.7 * k, z = v.z + Math.cos(v.turn) * 1.7 * k; return walkable(city, x, z, 0.4) && field.at(x, z) < 1000; }), `seed ${seed}`);
  }
});

test('the marker points at the open van when it is nearer than anything unsearched', () => {
  const d = newDay(), v = d.quest.van; moveTo(d, { x: v.x, z: v.z + 4 }); run(d, STEP); assert.equal(marker(d).kind, 'search');
  v.open = true; run(d, STEP); assert.deepEqual(marker(d), { kind: 'van', x: v.x, z: v.z });
  v.done = true; run(d, STEP); assert.equal(marker(d).kind, 'search');
});

test('the roof is a last stand: less XP and more runners', () => {
  const d = newDay(), xp = () => { const was = d.xp; hurtZombie(d, putZombie(d, 'walker', d.hero.x + 9, d.hero.z), slay); return d.xp - was; }, street = xp();
  goUp(d); assert.ok(Math.abs(xp() - street * ROOF.xp) < 1e-9);
  d.target = 120; d.hero.hp = 1e9; run(d, 20);
  let runners = 0, all = 0; for (let i = 0; i < d.horde.cap; i++) if (d.horde.state[i] === ALIVE) { all++; if (d.horde.kind[i] === 1) runners++; }
  assert.ok(runners / all > 0.2 && runners / all < 0.55, `${runners} of ${all}`);
});

test('the lift opens only with 4 parts', () => {
  const d = newDay(); moveTo(d, d.city.tower);
  d.parts = 3; run(d, 0.5); assert.equal(d.roof, false);
  d.parts = 4; run(d, 0.05); assert.equal(d.roof, true);
  assert.ok(types(d).includes('roof')); assert.equal(scoreOf(d), Math.floor(d.t) + 600 + 500);
});

test('at 10:00 before the roof the day ends in death', () => {
  const d = newDay(); d.quest.clock = 0.05; run(d, 0.2);
  assert.equal(d.phase, 'dead'); assert.ok(types(d).includes('bombed'));
});

test('the roof lasts 2:00, then the day is escaped', () => {
  const d = newDay(); d.parts = 4; goUp(d);
  for (let n = 0; n < 119.9 / STEP; n++) stepDay(d, still, STEP);
  assert.equal(d.escaped, false);
  run(d, 0.3);
  assert.equal(d.escaped, true);
  assert.deepEqual([d.phase, d.offer.length, d.offer.every(id => cardById(id).type === 'gold')], ['choice', 3, true]);
  assert.ok(pickCard(d, d.offer[0]));
  assert.equal(d.phase, 'escaped'); assert.equal(dayResult(d).escaped, true); assert.equal(dayResult(d).fellAt, null);
});

test('escaping offers fewer cards if fewer remain, and none at the very end', () => {
  const all = Object.fromEntries(['thickSkin', 'ironLungs', 'goodBoots', 'steadyHands', 'quickFingers', 'quickStudy', 'magnetHands', 'secondLook', 'luckyBreak', 'fieldMedic', 'headStart', 'lastStand'].map(id => [id, cardById(id).max]));
  for (const [gold, n] of [[{ ...all, thickSkin: 4 }, 1], [all, 0]]) {
    const d = newDay({ gold }); while (d.phase === 'choice') skipCard(d); d.choices = [];
    goUp(d); d.quest.roofClock = 0.01; run(d, 0.05);
    assert.equal(d.escaped, true); assert.equal(d.offer?.length ?? 0, n); assert.equal(d.phase, n ? 'choice' : 'escaped');
  }
});

test('dying and escaping in the same step counts as escaped', () => {
  const d = newDay(); goUp(d); run(d, 0.1); takeEvents(d);
  d.quest.roofClock = STEP / 2; d.hero.hp = 1;
  const i = putZombie(d, 'giant', d.hero.x + 1, d.hero.z); d.horde.atk[i] = 0;
  stepDay(d, still, STEP);
  const seen = types(d);
  assert.ok(d.escaped && seen.includes('escaped') && !seen.includes('dead'), seen.join());
});

test('the clock stops during a card choice', () => {
  const d = newDay(); run(d, 1); d.choices.push('level'); run(d, 0.05);
  assert.equal(d.phase, 'choice'); const { clock } = d.quest; run(d, 2); assert.equal(d.quest.clock, clock);
});

test('hearts heal 25, medkits heal fully, at most 3 medkits', () => {
  const d = newDay(), put = kind => { d.quest.drops.push({ kind, x: d.hero.x, z: d.hero.z, t: 0 }); run(d, 0.05); };
  d.hero.hp = 40; put('heart'); assert.equal(Math.round(d.hero.hp), 65);
  for (let n = 0; n < 3; n++) put('medkit');
  assert.equal(d.quest.medkits, 3);
  assert.ok(useMedkit(d)); assert.equal(d.hero.hp, d.hero.maxHp); assert.equal(d.quest.medkits, 2);
  assert.equal(useMedkit(d), false, 'never wasted at full health');
});

test('walking over a heart always picks it up; at full health it fills your stamina', () => {
  const d = newDay(); d.hero.stamina = 20; takeEvents(d);
  d.quest.drops.push({ kind: 'heart', x: d.hero.x, z: d.hero.z, t: 0 }); stepDay(d, still, STEP);
  assert.deepEqual([d.quest.drops.length, d.hero.hp, d.hero.stamina], [0, d.hero.maxHp, d.hero.maxStamina]);
  assert.ok(takeEvents(d).some(e => e.type === 'heal'), 'and you hear it');
});

test('a fourth medkit heals you on the spot, or waits and says why', () => {
  const d = newDay(), says = () => takeEvents(d).filter(e => e.type === 'refused').map(e => e.why); d.quest.medkits = 3; takeEvents(d);
  d.quest.drops.push({ kind: 'medkit', x: d.hero.x, z: d.hero.z, t: 0 }); run(d, 1);
  assert.deepEqual([d.quest.drops.length, says()], [1, ['medkits']], 'said once, not every step');
  d.hero.hp = 30; run(d, 0.05);
  assert.deepEqual([d.quest.drops.length, d.quest.medkits, d.hero.hp], [0, 3, d.hero.maxHp]);
});

test('using a medkit at full health keeps it and says why', () => {
  const d = newDay(); d.quest.medkits = 1; takeEvents(d);
  assert.equal(useMedkit(d), false); assert.deepEqual([d.quest.medkits, takeEvents(d).map(e => e.why)], [1, ['health']]);
});

test('about 4 in 100 kills drop a heart, 25% more with each Scavenger, none with Blood Bank', () => {
  const rate = today => { const d = newDay(); let n = 0; d.xp = -1e9; Object.assign(d.today, today); d.stats.pickups = 1 + 0.25 * (today.scavenger ?? 0); d.stats.noHearts = today.bloodBank ?? 0; for (let k = 0; k < 6000; k++) { hurtZombie(d, putZombie(d, 'walker', 0, -9), slay); n += d.quest.drops.length; d.quest.drops = []; } return n / 60; };
  const plain = rate({}); assert.ok(plain > 3 && plain < 5, `${plain}`);
  assert.ok(rate({ scavenger: 2 }) > plain * 1.2); assert.equal(rate({ bloodBank: 1 }), 0);
});

test('noise draws zombies inside its radius only, twice as far with Loud Mouth', () => {
  const d = newDay(), near = putZombie(d, 'walker', -40, -9), far = putZombie(d, 'walker', -20, -9), heard = () => [near, far].map(i => d.horde.hunt[i] > 0);
  const hush = () => { d.horde.hunt[near] = d.horde.hunt[far] = 0; };
  hush(); makeNoise(d, -45, -9, 14); assert.deepEqual(heard(), [true, false]);
  hush(); d.stats.noise = 2; makeNoise(d, -45, -9, 14); assert.deepEqual(heard(), [true, true]);
});

test('a shot is heard, and hitting an alarmed car calls everyone for 8 s', () => {
  const d = newDay(), i = putZombie(d, 'walker', d.hero.x + 12, d.hero.z + 2); d.horde.hunt[i] = 0; d.horde.speed[i] = 0;
  stepDay(d, { ...still, fire: true, aim: 0 }, STEP); assert.ok(d.horde.hunt[i] > 0);
  const car = { ...d.city.wrecks[0], alarm: true }; d.city.wrecks[0] = car; moveTo(d, { x: car.x + 4, z: car.z }); d.hero.aim = -Math.PI / 2; takeEvents(d);
  for (let n = 0; n < 60; n++) stepDay(d, { ...still, fire: true, aim: -Math.PI / 2 }, STEP);
  assert.ok(types(d).includes('alarm')); assert.ok(d.quest.alarms.length === 1);
  run(d, 9); assert.equal(d.quest.alarms.length, 0);
});

test('the street horde goes from 30 to 150 by 10:00, and to 120 on the roof', () => {
  assert.deepEqual([0, 600, 900].map(t => DOWNTOWN.horde(t)), [30, 150, 150]);
  const d = newDay(); goUp(d); d.target = null; d.hero.hp = 1e9; d.xp = -1e9;
  for (let n = 0; n < 105 / STEP; n++) { d.hero.hp = 1e9; stepDay(d, still, STEP); }
  assert.equal(d.alive, 120);
  const b = d.city.bounds; for (let i = 0; i < d.horde.cap; i++) if (d.horde.state[i] === ALIVE) assert.ok(d.horde.x[i] >= b.x0 && d.horde.x[i] <= b.x1);
});

test('the marker points at the nearest unsearched place itself, sticks to it, then points to the lift', () => {
  const d = newDay(), m = marker(d), near = d.quest.hides.reduce((a, h) => (Math.hypot(h.x - d.hero.x, h.z - d.hero.z) < Math.hypot(a.x - d.hero.x, a.z - d.hero.z) ? h : a));
  assert.deepEqual(m, { kind: 'search', x: near.x, z: near.z });
  // Halfway between two places, a step either way changes nothing
  const [a, b] = [d.quest.hides[0], d.quest.hides[1]], at = k => moveTo(d, { x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k });
  at(0.3); run(d, STEP); assert.equal(marker(d).x, a.x);
  for (const k of [0.49, 0.53, 0.49, 0.53]) { at(k); d.quest.goal = d.quest.hides.indexOf(a); assert.equal(marker(d).x, a.x, `at ${k}`); }
  a.done = true; assert.notEqual(marker(d).x, a.x, 'a searched place is never pointed at');
  d.parts = 4; assert.deepEqual(marker(d), { kind: 'lift', ...DOWNTOWN.tower });
  goUp(d); assert.equal(marker(d), null);
});

test('the gold and normal cards about searching and surviving do what they say', () => {
  let d = newDay({ gold: { magnetHands: 3 } }); moveTo(d, beside(d.quest.hides[partHide(d)])); run(d, 2 / 1.24 + 0.05); assert.equal(d.parts, 1, 'Magnet Hands');
  assert.equal(newDay({ gold: { fieldMedic: 2 } }).quest.medkits, 2, 'First Aider');
  d = newDay({ gold: { headStart: 2 } }); run(d, 0.05);
  for (let n = 0; n < 2; n++) { assert.equal(d.phase, 'choice', 'Head Start'); assert.ok(d.offer.every(id => cardById(id).type === 'normal')); skipCard(d); }
  assert.equal(d.phase, 'play');
  d = newDay({ gold: { lastStand: 1 } }); hurtHero(d, 999); assert.deepEqual([d.phase, d.hero.hp], ['play', 30], 'Last Stand'); hurtHero(d, 999); assert.equal(d.phase, 'dead', 'once a day');
  d = newDay(); d.phase = 'choice'; d.choices = ['level']; d.offer = ['sparePart', 'hotLoads', 'padding']; pickCard(d, 'sparePart'); assert.equal(d.parts, 1, 'Spare Part');
});

test('a day carries on with its parts, clock and roof', () => {
  const given = { city: DOWNTOWN, gold: {}, yesterday: null }, back = d => restoreDay(JSON.parse(JSON.stringify(snapshotDay(d))), given);
  const d = newDay(); d.quest.clock = 250; run(d, 0.1); moveTo(d, beside(d.quest.hides[partHide(d)])); run(d, 2.2);
  let r = back(d);
  assert.deepEqual([r.parts, r.quest.clock, r.quest.hides, r.city.wrecks], [1, d.quest.clock, d.quest.hides, d.city.wrecks]);
  assert.ok(r.quest.van.open && !r.quest.van.done, 'the van is still open');
  // Saved by the version where a giant carried the part: the van takes its place, unless the part is already won
  const old = (giant, giantCame) => { const snap = JSON.parse(JSON.stringify(snapshotDay(d))); delete snap.quest.van; Object.assign(snap.quest, { giant, giantCame }); return restoreDay(snap, given); };
  assert.deepEqual([old(4, true), old(-1, true)].map(o => [o.quest.van.open, o.quest.van.done]), [[true, false], [true, true]]);
  goUp(d); run(d, 10); r = back(d);
  assert.ok(r.roof && Math.abs(r.quest.roofClock - d.quest.roofClock) < 1e-9 && r.hero.x === d.hero.x);
  d.quest.roofClock = 0.01; run(d, 0.05); r = back(d);
  assert.deepEqual([r.phase, r.escaped, r.offer], ['choice', true, d.offer], 'the escape card still waits');
  assert.deepEqual(dayResult({ ...d, escaped: false }).fellAt, DOWNTOWN.tower, 'dying on the roof leaves your body at the tower');
});
