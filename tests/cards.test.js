import test from 'node:test';
import assert from 'node:assert/strict';
import { ALL_CARDS, CARDS, READY, cardById } from '../src/data/cards.js';
import { makeOffer, pickCard, redraw, redrawsLeft, skipCard, statsFor, xpNeeded } from '../src/rules/cards.js';
import { createDay, stepDay, takeEvents, STEP } from '../src/rules/day.js';
import { putZombie } from '../src/rules/horde.js';
import { hurtHero, hurtZombie } from '../src/rules/combat.js';
import { GUNS } from '../src/data/guns.js';
import { STREET } from '../src/data/street.js';

const open = { ...STREET, circles: [], barrels: [] };
const newDay = (over = {}) => { const d = createDay({ seed: 5, dayNo: 2, city: open, enabled: ALL_CARDS, ...over }); d.target = 0; return d; };
const still = { mx: 0, mz: 0, aim: Math.PI / 2, fire: false, sprint: false, swap: false };
const type = id => cardById(id).type;
const isGold = id => type(id) === 'gold';
const allGold = Object.fromEntries(CARDS.filter(c => c.type === 'gold').map(c => [c.id, c.max]));
const slay = { dmg: 1e6, dx: 1, dz: 0 };
/** Levels up through real kills and returns the offer shown. */
function levelUp(d) {
  while (d.phase === 'play') { hurtZombie(d, putZombie(d, 'giant', d.hero.x + 9, d.hero.z), slay); stepDay(d, still, STEP); }
  return d.offer;
}
const grant = (d, ...ids) => { for (const id of ids) { d.phase = 'choice'; d.offer = [id, id, id]; d.choices = ['level']; pickCard(d, id); } };

test('51 cards: 12 gold, 18 normal, 3 burst, 3 cursed, 15 gun', () => {
  const n = t => CARDS.filter(c => c.type === t).length;
  assert.deepEqual([CARDS.length, n('gold'), n('normal'), n('burst'), n('cursed'), n('gun')], [51, 12, 18, 3, 3, 15]);
  assert.equal(new Set(CARDS.map(c => c.id)).size, 51);
  for (const c of CARDS) for (const l of [1, 2]) assert.ok(c.text(l).split(' ').length <= 9, c.text(l));
});

test('gold levels total 45', () => assert.equal(Object.values(allGold).reduce((a, b) => a + b), 45));

test('the first level-up of day 1 shows a gold card', () => {
  for (let seed = 0; seed < 200; seed++) assert.equal(makeOffer(newDay({ seed, dayNo: 1 })).filter(isGold).length, 1);
});

test('never 4 level-ups in a row without gold, never 2 gold in one offer', () => {
  for (let seed = 0; seed < 200; seed++) {
    const d = newDay({ seed });
    for (let i = 0, dry = 0; i < 30; i++) {
      const gold = makeOffer(d).filter(isGold).length;
      assert.ok(gold <= 1);
      dry = gold ? 0 : dry + 1;
      assert.ok(dry < 4);
    }
  }
});

test('about 12% of free slots are gold', () => {
  const d = newDay();
  let rolls = 0, gold = 0;
  while (rolls < 60000) {
    d.goldDry = 0;
    const at = makeOffer(d).findIndex(isGold);
    rolls += at < 0 ? 3 : at + 1; gold += at < 0 ? 0 : 1;
  }
  assert.ok(gold / rolls > 0.105 && gold / rolls < 0.135, `${gold / rolls}`);
});

test('a redraw that shows gold counts as having seen gold; one that loses it still does too', () => {
  const d = newDay();
  d.goldDry = 3;
  assert.equal(makeOffer(d).filter(isGold).length, 1);
  d.phase = 'choice'; d.offer = ['hotLoads', 'padding', 'slowDrip'];
  redraw(d);
  assert.equal(d.goldDry, 0);
});

test('no repeats in an offer; finished cards never appear', () => {
  const d = newDay({ gold: { thickSkin: 5 } });
  grant(d, 'hotLoads', 'hotLoads', 'hotLoads', 'hotLoads', 'glassCannon');
  for (let i = 0; i < 3000; i++) {
    const o = makeOffer(d);
    assert.equal(new Set(o).size, 3);
    for (const id of ['thickSkin', 'hotLoads', 'glassCannon']) assert.ok(!o.includes(id));
  }
});

test('with every gold card finished, offers still have 3 cards and no gold', () => {
  const d = newDay({ gold: allGold, dayNo: 1 });
  for (let i = 0; i < 500; i++) { const o = makeOffer(d); assert.equal(o.length, 3); assert.equal(o.filter(isGold).length, 0); }
  // Even with every white and red card used up too
  for (const c of CARDS) if (c.type !== 'gold' && c.type !== 'burst') d.today[c.id] = c.max;
  assert.deepEqual(makeOffer(d).map(type), ['burst', 'burst', 'burst']);
});

test('gun cards appear in order and only for the starting gun', () => {
  const d = newDay({ gun: 'revolver' }), steps = [];
  for (let i = 0; i < 4000; i++) {
    const g = makeOffer(d).find(id => type(id) === 'gun');
    if (!g) continue;
    assert.equal(cardById(g).gun, 'revolver');
    assert.equal(cardById(g).step, steps.length + 1);
    grant(d, g); steps.push(g);
  }
  assert.equal(steps.length, 3);
});

test('Hot Loads x2 plus Steady Hands 3 gives 1.44 damage', () => {
  assert.ok(Math.abs(statsFor({ steadyHands: 3 }, { hotLoads: 2 }).dmg - 1.44) < 1e-9);
  assert.ok(Math.abs(statsFor({ steadyHands: 3 }, { hotLoads: 2, glassCannon: 1 }).dmg - 2.88) < 1e-9);
});

test('at most 3 redraws, plus 1 for each Second Look level', () => {
  for (const level of [0, 2]) {
    const d = newDay({ gold: level ? { secondLook: level } : {} });
    levelUp(d);
    for (let i = 0; i < 3 + level; i++) assert.equal(redraw(d), true);
    assert.equal(redraw(d), false);
    assert.equal(redrawsLeft(d), 0);
  }
});

test('only finished cards reach a player', () => {
  const d = createDay({ seed: 1, dayNo: 2, city: open });
  for (let i = 0; i < 2000; i++) { const o = makeOffer(d); assert.equal(o.length, 3); for (const id of o) assert.ok(READY.includes(id), id); }
});

test('12 walkers make the first level; the clock stops until you choose', () => {
  const d = newDay();
  for (let i = 0; i < 11; i++) hurtZombie(d, putZombie(d, 'walker', 9, 0), slay);
  stepDay(d, still, STEP);
  assert.equal(d.phase, 'play');
  hurtZombie(d, putZombie(d, 'walker', 9, 0), slay);
  stepDay(d, still, STEP);
  assert.deepEqual([d.phase, d.level, d.offer.length], ['choice', 2, 3]);
  const t = d.t;
  stepDay(d, still, STEP);
  assert.equal(d.t, t);
  assert.equal(pickCard(d, 'not on offer'), false);
  skipCard(d);
  assert.equal(d.phase, 'play');
});

test('two levels at once give two choices, one after the other', () => {
  const d = newDay();
  for (let i = 0; i < 2; i++) hurtZombie(d, putZombie(d, 'giant', 9, 0), slay);
  stepDay(d, still, STEP);
  assert.equal(d.level, 3);
  const first = d.offer;
  pickCard(d, first[0]);
  assert.equal(d.phase, 'choice');
  skipCard(d);
  assert.equal(d.phase, 'play');
});

test('18 level-ups take about 2,000 XP, a full day of play', () => {
  let total = 0;
  for (let l = 1; l <= 18; l++) total += xpNeeded(l);
  assert.ok(total > 1800 && total < 2300, `${total}`);
});

test('with no cards left to offer, play carries on instead of showing an empty choice', () => {
  const d = newDay({ enabled: ['glassCannon'] });
  levelUp(d);
  assert.deepEqual(d.offer, ['glassCannon']);
  pickCard(d, 'glassCannon');
  while (d.phase === 'choice') skipCard(d);
  d.choices.push('level', 'level');
  stepDay(d, still, STEP);
  assert.deepEqual([d.phase, d.choices.length, d.offer], ['play', 0, null]);
});

test('dying in the same moment cancels the choice', () => {
  const d = newDay();
  hurtZombie(d, putZombie(d, 'giant', 9, 0), slay);
  hurtHero(d, 999);
  stepDay(d, still, STEP);
  assert.deepEqual([d.phase, d.choices.length, d.offer], ['dead', 0, null]);
});

test('a gold card works at once, lasts, and is announced with its new level', () => {
  const gold = { thickSkin: 1 }, d = newDay({ gold });
  assert.equal(d.hero.maxHp, 106);
  takeEvents(d); grant(d, 'thickSkin');
  assert.deepEqual([d.hero.maxHp, d.hero.hp], [112, 112]);
  assert.deepEqual(takeEvents(d).filter(e => e.type === 'gold'), [{ type: 'gold', id: 'thickSkin', level: 2 }]);
  assert.equal(gold.thickSkin, 1, 'the save is not changed behind its back');
});

test('each ready card does what it says', () => {
  const at = (...ids) => { const d = newDay(); grant(d, ...ids); takeEvents(d); return d; };
  const shots = (d, n = 120) => { let s = 0; d.guns[0].ammo = 1e9; for (let i = 0; i < n; i++) { stepDay(d, { ...still, fire: true }, STEP); s += takeEvents(d).filter(e => e.type === 'shot').length; } return s; };
  const near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) < e, `${a} is not ${b}`);
  const hit = d => { const i = putZombie(d, 'giant', d.hero.x + 4, d.hero.z); stepDay(d, { ...still, fire: true }, STEP); return d.horde.hp[i]; };
  const walk = d => { const x = d.hero.x; for (let i = 0; i < 60; i++) stepDay(d, { ...still, mx: 1 }, STEP); return d.hero.x - x; };
  near(420 - hit(at('hotLoads')), GUNS.pistol.dmg * 1.16, 0.01);
  near(420 - hit(at('glassCannon')), GUNS.pistol.dmg * 2, 0.01);
  assert.ok(shots(at('redMist')) > shots(at()) * 1.8);
  assert.ok(shots(at('hairTrigger', 'hairTrigger')) > shots(at()) * 1.15);
  near(walk(at('quickStep')) / walk(at()), 1.08, 1e-3);
  near(walk(at('goodBoots')) / walk(at()), 1.02, 1e-3);
  near(at('ironLungs').hero.stamina, 106);

  const drip = at('slowDrip', 'slowDrip'); drip.hero.hp = 50;
  for (let i = 0; i < 300; i++) stepDay(drip, still, STEP);
  near(drip.hero.hp, 60, 0.01);

  const pad = at(); pad.hero.hp = 30; grant(pad, 'padding');
  assert.deepEqual([pad.hero.maxHp, pad.hero.hp], [120, 50]);

  const wind = at('secondWind'); wind.hero.stamina = 10;
  hurtZombie(wind, putZombie(wind, 'walker', 9, 0), slay);
  near(wind.hero.stamina, 14);

  const school = at('nightSchool', 'quickStudy');
  hurtZombie(school, putZombie(school, 'runner', 9, 0), slay);
  near(school.xp, 2 * 1.2);

  const glass = at('glassCannon'); hurtHero(glass, 10);
  near(glass.hero.hp, 80);

  const line = at('hollowPoint'), ids = [3, 5, 7].map(x => putZombie(line, 'giant', line.hero.x + x, line.hero.z));
  stepDay(line, { ...still, fire: true }, STEP);
  assert.equal(ids.filter(i => line.horde.hp[i] < 420).length, 2);

  const shove = d => { const i = putZombie(d, 'walker', d.hero.x + 4, d.hero.z); stepDay(d, { ...still, fire: true }, STEP); return d.horde.kx[i]; };
  near(shove(at('heavyHitter')) / shove(at()), 1.3, 1e-2);

  const quick = at('quickFingers'); quick.guns[0].ammo = 0; stepDay(quick, still, STEP);
  near(quick.guns[0].reloading, GUNS.pistol.reload / 1.05);

  const crit = at('softSpot', 'softSpot', 'softSpot', 'softSpot');
  let crits = 0;
  for (let i = 0; i < 400; i++) { const z = putZombie(crit, 'giant', crit.hero.x + 4, crit.hero.z); crit.hero.cool = 0; crit.guns[0].ammo = 9; stepDay(crit, { ...still, fire: true }, STEP); if (420 - crit.horde.hp[z] > 90) crits++; crit.horde.state[z] = 0; }
  assert.ok(crits > 90 && crits < 170, `${crits} of 400`);
});

test('Red Mist wears off after 30 seconds of play', () => {
  const d = newDay();
  grant(d, 'redMist');
  assert.equal(d.stats.rate, 2);
  for (let i = 0; i < 30.1 / STEP; i++) stepDay(d, still, STEP);
  assert.equal(d.stats.rate, 1);
});
