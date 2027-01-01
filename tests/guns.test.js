import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ALL_GUNS, FOUND, GUNS, UNLOCK_KILLS } from '../src/data/guns.js';
import { DOWNTOWN } from '../src/data/downtown.js';
import { refreshStats } from '../src/rules/cards.js';
import { createDay, stepDay, STEP, takeEvents } from '../src/rules/day.js';
import { giveGun, inHand } from '../src/rules/guns.js';
import { putZombie } from '../src/rules/horde.js';
import { restoreDay, snapshotDay } from '../src/rules/resume.js';
import { openSave } from '../src/save.js';
import { STREET } from './fixtures/street.js';

const open = { ...STREET, circles: [], barrels: [], rects: [] }, EAST = Math.PI / 2;
const still = { mx: 0, mz: 0, aim: null, fire: false, sprint: false, swap: false }, fire = { ...still, aim: EAST, fire: true };
const newDay = (over = {}) => { const d = createDay({ seed: 5, dayNo: 2, city: open, ...over }); d.target = 0; d.xp = -1e9; return d; };
const run = (d, s, inp = still) => { for (let i = 0; i < Math.round(s / STEP); i++) stepDay(d, { ...inp }, STEP); return d; };
const until = (d, inp, stop, limit = 60) => { let n = 0; while (!stop() && n++ < limit / STEP) stepDay(d, { ...inp }, STEP); assert.ok(stop(), 'never happened'); };
const memory = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) }; };

test('you start with one gun, and swapping does nothing until you find another', () => {
  const d = newDay();
  run(d, STEP, { ...still, swap: true });
  assert.deepEqual([d.guns.length, d.gunIx, inHand(d).id], [1, 0, 'pistol']);
  assert.equal(inHand(newDay({ gun: 'revolver' })).id, 'revolver');
});

test('a day has 6 crates, never holding the gun you started with', () => {
  const seen = new Set();
  for (let seed = 1; seed <= 20; seed++) {
    const d = newDay({ seed, city: DOWNTOWN, gun: 'shotgun' });
    assert.equal(d.crates.length, 6);
    for (const c of d.crates) { assert.ok(FOUND.includes(c.gun) && c.gun !== 'shotgun', c.gun); seen.add(c.gun); }
    assert.equal(new Set(d.crates.map(c => c.gun)).size, 3, 'every other gun is out there');
  }
  assert.deepEqual([...seen].sort(), ['revolver', 'rifle', 'smg']);
});

test('walking up to a crate takes its gun; a second crate adds bullets to the gun you hold', () => {
  const d = newDay({ city: DOWNTOWN }), [a, b] = d.crates, total = () => d.guns[1].ammo + d.guns[1].spare;
  Object.assign(d.hero, { x: a.x, z: a.z }); run(d, 0.1);
  assert.deepEqual([d.gunIx, d.guns[1].id, total(), a.open], [1, a.gun, GUNS[a.gun].found, true]);
  assert.ok(takeEvents(d).some(e => e.type === 'crate' && e.gun === a.gun && !e.more));
  run(d, 1); assert.equal(total(), GUNS[a.gun].found, 'a crate opens once');
  Object.assign(d.hero, { x: b.x, z: b.z }); run(d, 0.1);
  assert.deepEqual([d.guns.length, d.guns[1].id, total()], [2, a.gun, GUNS[a.gun].found * 2]);
  assert.ok(takeEvents(d).some(e => e.type === 'crate' && e.more));
});

test('a found gun reloads from its own bullets, drops when empty, and the starting gun comes back', () => {
  for (const id of FOUND) {
    const d = newDay(); giveGun(d, id); takeEvents(d);
    let shots = 0;
    until(d, fire, () => { shots += takeEvents(d).filter(e => e.type === 'shot').length; return d.guns.length === 1; });
    assert.equal(shots, GUNS[id].found, id);
    assert.deepEqual([d.gunIx, inHand(d).id], [0, 'pistol']);
  }
});

test('a starting gun never runs out', () => {
  for (const id of ALL_GUNS) { const d = newDay({ gun: id }); run(d, 40, fire); assert.ok(d.guns.length === 1 && takeEvents(d).filter(e => e.type === 'shot').length > GUNS[id].mag * 2, id); }
});

test('150 kills with a found gun, over several days, unlocks it as a starting gun', () => {
  const storage = memory(), save = openSave(storage);
  assert.equal(save.canStart('revolver'), false); assert.equal(save.canStart('pistol'), true);
  const d = newDay(); giveGun(d, 'revolver');
  putZombie(d, 'walker', d.hero.x + 4, d.hero.z); until(d, fire, () => d.kills === 1);
  assert.deepEqual(d.gunKills, { revolver: 1 });
  d.gunIx = 0; putZombie(d, 'walker', d.hero.x + 4, d.hero.z); until(d, fire, () => d.kills === 2);
  assert.deepEqual(d.gunKills, { revolver: 1 }, 'the pistol\'s kills are not counted');
  save.setStartGun('revolver'); assert.equal(save.data.startGun, 'pistol', 'still locked');
  save.endDay({ t: 1, kills: 90, score: 1, gunKills: { revolver: 90 } });
  assert.equal(save.canStart('revolver'), false);
  save.endDay({ t: 1, kills: 60, score: 1, gunKills: { revolver: UNLOCK_KILLS - 90 } });
  assert.equal(save.canStart('revolver'), true);
  save.setStartGun('revolver');
  assert.deepEqual([openSave(storage).data.startGun, openSave(storage).data.gunKills.revolver], ['revolver', 150]);
});

test('a save that names a locked or made-up starting gun goes back to the pistol', () => {
  for (const startGun of ['rifle', 'cannon', 7, undefined]) {
    const s = memory(); s.setItem('last-lift-out:save', JSON.stringify({ version: 1, dayNo: 3, gold: {}, gunKills: { rifle: 149 }, startGun }));
    assert.equal(openSave(s).data.startGun, 'pistol');
  }
});

test('burst guns last 30 s, need no ammo, then give the old gun back', () => {
  for (const id of ['autoShotgun', 'heavyGun']) {
    const d = newDay(); giveGun(d, 'rifle'); d.guns[1].ammo = 2; d.bursts = { [id]: 30 }; refreshStats(d); takeEvents(d);
    assert.equal(inHand(d).id, id);
    run(d, 29.9, fire);
    const shots = takeEvents(d).filter(e => e.type === 'shot');
    assert.ok(shots.length > 29 / GUNS[id].every && shots.every(s => s.gun === id), `${id} ${shots.length}`);
    run(d, 0.3);
    assert.deepEqual([inHand(d).id, d.guns[1].ammo], ['rifle', 2]);
  }
});

test('closing the app keeps found guns, opened crates and gun kills', () => {
  const given = { city: DOWNTOWN, gold: {}, yesterday: null }, d = newDay({ city: DOWNTOWN }), c = d.crates[2];
  Object.assign(d.hero, { x: c.x, z: c.z }); run(d, 0.1); d.gunKills = { smg: 4 };
  const back = restoreDay(JSON.parse(JSON.stringify(snapshotDay(d))), given);
  assert.deepEqual([back.guns, back.gunIx, back.crates, back.gunKills], [d.guns, 1, d.crates, d.gunKills]);
  // A day kept from before there were crates
  const { crates, gunKills, ...old } = snapshotDay(newDay({ city: DOWNTOWN }));
  const older = restoreDay({ ...old, guns: [{ id: 'pistol', ammo: 9, reloading: 0 }, { id: 'shotgun', ammo: 6, reloading: 0 }], gunIx: 1 }, given);
  assert.deepEqual([older.guns.map(g => g.id), older.gunIx, older.crates.length, older.gunKills], [['pistol'], 0, 6, {}]);
  assert.equal(restoreDay({ ...old, crates, guns: [{ id: 'cannon', ammo: 1, reloading: 0 }] }, given), null);
});
