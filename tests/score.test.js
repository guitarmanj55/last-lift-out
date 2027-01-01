import test from 'node:test';
import assert from 'node:assert/strict';
import { cardById } from '../src/data/cards.js';
import { DOWNTOWN } from '../src/data/downtown.js';
import { goUp } from '../src/rules/quest.js';
import { STREET } from './fixtures/street.js';
import { pickCard, redraw, refreshStats } from '../src/rules/cards.js';
import { hurtHero, hurtZombie } from '../src/rules/combat.js';
import { createDay, stepDay, takeEvents, STEP } from '../src/rules/day.js';
import { takeGun } from '../src/rules/guns.js';
import { ALIVE, putZombie } from '../src/rules/horde.js';
import { restoreDay, snapshotDay } from '../src/rules/resume.js';
import { dayResult, newRecords, scoreOf } from '../src/rules/score.js';
import { KINDS } from '../src/data/zombies.js';

const open = { ...STREET, circles: [], barrels: [] };
const still = { mx: 0, mz: 0, aim: Math.PI / 2, fire: false, sprint: false };
const YESTERDAY = { score: 1000, t: 12, kills: 30, cards: { hotLoads: 2 }, fellAt: { x: 30, z: 2 }, escaped: false };
const newDay = (over = {}) => { const d = createDay({ seed: 5, dayNo: 2, city: open, ...over }); d.target = 0; return d; };
const run = (d, seconds) => { for (let i = 0; i < Math.round(seconds / STEP); i++) stepDay(d, still, STEP); return d; };
const slay = { dmg: 1e6, dx: 1, dz: 0 };
const kill = (d, kind) => hurtZombie(d, putZombie(d, kind, d.hero.x + 9, d.hero.z), slay);
const bodies = d => [...d.horde.state.keys()].filter(i => d.horde.state[i] === ALIVE && KINDS[d.horde.kind[i]] === 'old');

test('score matches the spec for a known day', () => {
  const d = newDay();
  d.xp = -1e9;
  run(d, 10.5);
  for (const k of ['walker', 'walker', 'runner', 'giant']) kill(d, k);
  assert.equal(scoreOf(d), 10 + 2 + 2 + 25);
  d.parts = 3; d.roof = true; d.escaped = true;
  assert.equal(scoreOf(d), 39 + 450 + 500 + 1000);
});

test('the old body starts 25 m or more from the hero, inside the city', () => {
  for (const fellAt of [{ x: 0, z: 1 }, { x: 3, z: -4 }, { x: -56, z: 8 }, { x: 40, z: 0 }, { x: -10, z: 5 }]) {
    const d = newDay({ city: STREET, yesterday: { ...YESTERDAY, fellAt } }), [i] = bodies(d), { x, z } = d.horde, b = STREET.bounds;
    assert.ok(Math.hypot(x[i] - d.hero.x, z[i] - d.hero.z) >= 25, `${x[i]}, ${z[i]}`);
    assert.ok(x[i] > b.x0 && x[i] < b.x1 && z[i] > -9 && z[i] < b.z1, `${x[i]}, ${z[i]}`);
    if (Math.abs(fellAt.x) > 26) assert.ok(Math.hypot(x[i] - fellAt.x, z[i] - fellAt.z) < 3, 'stays near where you fell');
    if (fellAt.x) assert.equal(Math.sign(x[i]), Math.sign(fellAt.x));
  }
});

test('the old body gives back 1 normal card held yesterday, never gold or cursed', () => {
  const d = newDay({ yesterday: { ...YESTERDAY, cards: { glassCannon: 1, hotLoads: 3 } } });
  hurtZombie(d, bodies(d)[0], slay);
  assert.deepEqual([d.today, d.stats.dmg], [{ hotLoads: 1 }, 1.16]);
  assert.deepEqual(takeEvents(d).filter(e => e.type === 'oldBody').map(e => e.id), ['hotLoads']);
  assert.equal(d.phase, 'play', 'no choice to make');
});

test('with no normal card to give back, the old body heals you fully', () => {
  for (const cards of [{}, { glassCannon: 1 }, { doorKicker: 1 }, { madeUp: 1 }]) {
    const d = newDay({ yesterday: { ...YESTERDAY, cards } });
    d.hero.hp = 12;
    hurtZombie(d, bodies(d)[0], slay);
    assert.deepEqual([d.hero.hp, d.today], [d.hero.maxHp, {}]);
    assert.equal(takeEvents(d).find(e => e.type === 'oldBody').id, null);
  }
});

test('a first day has no old body, and nothing is measured against yesterday', () => {
  assert.equal(bodies(newDay({ dayNo: 1 })).length, 0);
  const d = newDay({ yesterday: { ...YESTERDAY, score: 5 } });
  d.xp = -1e9; d.points = 900; run(d, 1);
  assert.deepEqual([d.phase, d.choices], ['play', []]);
});

test('gold cards gained today are listed in order, and only those', () => {
  const d = newDay({ gold: { goodBoots: 2 } });
  for (const id of ['thickSkin', 'hotLoads', 'goodBoots']) { d.phase = 'choice'; d.offer = [id]; d.choices = ['level']; pickCard(d, id); }
  assert.deepEqual(d.gained, ['thickSkin', 'goodBoots']);
});

test('only records that were beaten count as new', () => {
  const city = { best: 200, longest: 100, kills: 50 };
  assert.deepEqual(newRecords(city, { score: 201, t: 100, kills: 12 }), ['best']);
  assert.deepEqual(newRecords(city, { score: 200, t: 100.5, kills: 51 }), ['longest', 'kills']);
  assert.deepEqual(newRecords({ best: 0, longest: 0, kills: 0 }, { score: 4, t: 4, kills: 0 }), ['best', 'longest']);
});

test('an escaped yesterday leaves no body', () => {
  assert.equal(bodies(newDay({ yesterday: { ...YESTERDAY, escaped: true, fellAt: null } })).length, 0);
});

test('dying in the same step as a level-up ends the day with no choice', () => {
  const d = newDay();
  kill(d, 'giant'); hurtHero(d, 1e6); run(d, 1);
  assert.deepEqual([d.phase, d.choices.length, d.offer], ['dead', 0, null]);
});

test('the result carries everything tomorrow needs, and survives being saved as text', () => {
  const d = newDay();
  d.xp = -1e9; d.today = { hotLoads: 2 }; kill(d, 'runner'); run(d, 6.2);
  d.hero.x = 20; hurtHero(d, 1e6);
  const r = JSON.parse(JSON.stringify(dayResult(d)));
  assert.ok(Math.abs(r.t - 6.2) < 0.05);
  assert.deepEqual([r.score, r.kills, r.parts, r.cards, r.escaped, r.fellAt.x], [d.points + Math.floor(d.t), 1, 0, { hotLoads: 2 }, false, 20]);
  d.escaped = true;
  assert.equal(dayResult(d).fellAt, null);
});

const given = d => ({ city: open, gold: d.gold, yesterday: YESTERDAY });
const viaText = d => restoreDay(JSON.parse(JSON.stringify(snapshotDay(d))), given(d));

test('a restored choice shows the same 3 cards and the same redraws', () => {
  const d = newDay({ yesterday: YESTERDAY, gold: { secondLook: 1 } });
  kill(d, 'giant'); run(d, STEP); redraw(d);
  const back = viaText(d);
  assert.deepEqual([back.phase, back.offer, back.choices, back.redrawsUsed, back.goldDry], ['choice', d.offer, d.choices, 1, d.goldDry]);
  redraw(d); redraw(back);
  assert.deepEqual(back.offer, d.offer, 'closing the app is not a free redraw');
});

test('a restored day keeps time, score, cards, health, ammo, parts and position', () => {
  const d = newDay({ city: STREET, yesterday: YESTERDAY, gold: { thickSkin: 2 } });
  d.xp = -1e9; kill(d, 'giant'); run(d, 7);
  Object.assign(d, { parts: 2, gained: ['thickSkin'], fresh: ['ricochet'], level: 4, xp: 9, today: { padding: 1 }, bursts: { redMist: 11 } }); refreshStats(d);
  Object.assign(d.hero, { x: 21, z: 2, hp: 37, stamina: 44, aim: 1.2 }); takeGun(d, 'shotgun'); d.gun.ammo = 3;
  d.barrels[2].gone = true; d.barrels[2].back = 6;
  const back = restoreDay(JSON.parse(JSON.stringify(snapshotDay(d))), { ...given(d), city: STREET });
  for (const k of ['t', 'dayNo', 'kills', 'points', 'parts', 'gained', 'fresh', 'level', 'xp', 'today', 'bursts', 'gun', 'stats']) assert.deepEqual(back[k], d[k], k);
  for (const k of ['x', 'z', 'hp', 'stamina', 'aim']) assert.equal(back.hero[k], d.hero[k], k);
  assert.equal(back.hero.maxHp, 132);
  assert.deepEqual([back.barrels[2].gone, back.barrels[2].back], [true, 6]);
  assert.equal(scoreOf(back), scoreOf(d));
});

test('on a restored day the horde is back at full size, at least 14 m away', () => {
  const d = newDay({ city: STREET, yesterday: YESTERDAY });
  d.t = 95; d.hero.x = 25;
  const back = restoreDay(snapshotDay(d), { ...given(d), city: STREET }), h = back.horde;
  assert.ok(back.alive >= STREET.horde(95), `${back.alive}`);
  for (let i = 0; i < h.cap; i++) if (h.state[i] === ALIVE) assert.ok(Math.hypot(h.x[i] - 25, h.z[i] - back.hero.z) >= 14);
});

test('the old body comes back with the day only if it was still up', () => {
  const d = newDay({ yesterday: YESTERDAY });
  assert.equal(bodies(viaText(d)).length, 1);
  hurtZombie(d, bodies(d)[0], slay);
  assert.equal(bodies(viaText(d)).length, 0);
});

test('a day kept by the version before is still carried on', () => {
  const { gained, ...older } = snapshotDay(newDay());
  assert.deepEqual([gained, restoreDay(older, { city: open })?.gained], [[], []]);
});

test('a damaged day in progress is refused instead of crashing', () => {
  const good = snapshotDay(newDay()), extra = { city: open };
  for (const bad of [null, {}, { ...good, hero: null }, { ...good, t: 'x' }, { ...good, gun: { id: 'cannon', ammo: 1, reloading: 0 } }, { ...good, phase: 'choice', offer: ['madeUp'] }, { ...good, hero: { ...good.hero, hp: 0 } }]) assert.equal(restoreDay(bad, extra), null);
  assert.ok(restoreDay(good, extra));
  assert.ok(cardById('hotLoads'));
});

test('closing the game while the escape card is celebrated keeps the escape', () => {
  const d = newDay({ city: DOWNTOWN }); goUp(d); d.quest.roofClock = STEP / 2; stepDay(d, still, STEP);
  assert.equal(d.phase, 'choice');
  pickCard(d, d.offer[0]);
  assert.equal(d.phase, 'escaped');
  const back = restoreDay(JSON.parse(JSON.stringify(snapshotDay(d))), { city: DOWNTOWN, gold: d.gold, yesterday: null });
  assert.equal(back?.phase, 'escaped');
  assert.deepEqual(dayResult(back), dayResult(d));
  assert.deepEqual(back.gained, d.gained);
});

test('your old body gives one gift a day, even after reopening', () => {
  const d = newDay({ yesterday: YESTERDAY }), i = bodies(d)[0] ?? putZombie(d, 'old', d.hero.x + 9, d.hero.z);
  d.oldBody = i; hurtZombie(d, i, slay);
  for (let n = 0; n < 200; n++) putZombie(d, 'walker', d.hero.x + 9, d.hero.z);
  assert.equal(snapshotDay(d).oldBody, null);
});

test('a saved day with a broken part is given up, not a crash', () => {
  const d = newDay({ city: DOWNTOWN });
  const back = quest => restoreDay({ ...snapshotDay(d), quest }, { city: DOWNTOWN, gold: {}, yesterday: null }) !== null;
  for (const quest of [{}, { drops: 3 }, 'x', { ...d.quest, hides: [] }]) assert.equal(back(quest), false);
  assert.equal(back(d.quest), true);
});
