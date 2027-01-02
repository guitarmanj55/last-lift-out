import test from 'node:test';
import assert from 'node:assert/strict';
import { CARDS, cardById, FIRST_DECK } from '../src/data/cards.js';
import { gunChance, makeOffer, nextChoice, pickCard, redraw, redrawsLeft, skipCard, statsFor, xpNeeded } from '../src/rules/cards.js';
import { createDay, stepDay, takeEvents, STEP } from '../src/rules/day.js';
import { putZombie } from '../src/rules/horde.js';
import { hurtHero, hurtZombie } from '../src/rules/combat.js';
import { GUNS } from '../src/data/guns.js';
import { STREET } from './fixtures/street.js';

const open = { ...STREET, circles: [], barrels: [] };
const newDay = (over = {}) => { const d = createDay({ seed: 5, dayNo: 2, city: open, ...over }); d.target = 0; return d; };
const still = { mx: 0, mz: 0, aim: Math.PI / 2, fire: false, sprint: false };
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

test('55 cards: 12 gold, 18 normal, 4 guns, 15 gun upgrades, 3 burst, 3 cursed', () => {
  const n = t => CARDS.filter(c => c.type === t).length;
  assert.deepEqual([CARDS.length, n('gold'), n('normal'), n('burst'), n('cursed'), n('gun'), n('weapon')], [55, 12, 18, 3, 3, 15, 4]);
  assert.equal(new Set(CARDS.map(c => c.id)).size, 55);
  for (const c of CARDS) for (const l of [1, 2]) assert.ok(c.text(l).split(' ').length <= 9, c.text(l));
});

test('gold levels total 45', () => assert.equal(Object.values(allGold).reduce((a, b) => a + b), 45));

test('the third choice of a day always has one gold card, and others seldom do', () => {
  let other = 0;
  for (let seed = 0; seed < 300; seed++) {
    const d = newDay({ seed, dayNo: 1 + seed % 9 });
    for (let i = 1; i <= 8; i++) { const gold = makeOffer(d).filter(isGold).length; assert.ok(gold <= 1); if (i === 3) assert.equal(gold, 1, `seed ${seed}`); else other += gold; }
  }
  assert.ok(other / 2100 < 0.1, `${other / 2100}`);
});

test('once you take a gold card there are no more that day, redrawn or not, until you escape', () => {
  for (let seed = 0; seed < 100; seed++) {
    const d = newDay({ seed, dayNo: 9, deck: FIRST_DECK }); grant(d, 'goodBoots');
    for (let i = 0; i < 12; i++) for (const again of [false, true]) assert.equal(makeOffer(d, again).filter(isGold).length, 0);
    d.choices = ['escape']; nextChoice(d); assert.ok(d.offer.length === 3 && d.offer.every(isGold));
  }
});

test('cards open up day by day, strong ones last, and every one can be found in the end', () => {
  const seen = new Set();
  for (let dayNo = 1; dayNo <= 9; dayNo++) for (let seed = 0; seed < 150; seed++) {
    const d = newDay({ seed, dayNo, deck: [...FIRST_DECK, ...(dayNo > 1 ? ['smg', 'shotgun', 'revolver', 'rifle'].filter((_, i) => i < dayNo - 1) : [])], gun: ['pistol', 'smg', 'shotgun', 'revolver', 'rifle'][seed % 5] });
    for (let i = 0; i < 6; i++) for (const id of makeOffer(d)) { if (d.deck.includes(id)) continue; assert.ok(cardById(id).opens <= dayNo, `${id} on day ${dayNo}`); seen.add(id); }
  }
  for (const c of CARDS) { assert.ok(c.opens >= 1 && c.opens <= 8 && c.kind, c.id); if (c.step > 1) assert.ok(c.opens >= CARDS.find(o => o.gun === c.gun && o.step === c.step - 1).opens, `${c.id} opens before the one it follows`); }
  for (const id of ['hollowPoint', 'glassCannon', 'chainReaction', 'heavyGun']) assert.ok(cardById(id).opens >= 5, id);
  for (const t of ['normal', 'burst', 'cursed', 'gold']) for (const c of CARDS.filter(o => o.type === t && !o.needs)) assert.ok(seen.has(c.id) || FIRST_DECK.includes(c.id), c.id);
});

const WEAPONS = CARDS.filter(c => c.type === 'weapon').map(c => c.id);
/** The share of choices with a gun in them, over many days. Also checks there is never more than one. */
function gunShare(over, { from = 1, again = false } = {}) {
  let guns = 0, all = 0;
  for (let seed = 0; seed < 400; seed++) {
    const d = newDay({ seed, ...over });
    for (let i = 1; i <= 8; i++) {
      const n = makeOffer(d, again).filter(id => WEAPONS.includes(id)).length;
      assert.ok(n <= 1, 'one gun at most'); if (i >= from) { guns += n; all++; }
    }
  }
  return guns / all;
}

test('no gun turns up before day 5, found or not, redrawn or not, even with nothing else left', () => {
  for (const dayNo of [1, 2, 3, 4]) for (const deck of [FIRST_DECK, [...FIRST_DECK, ...WEAPONS]]) for (const again of [false, true]) assert.equal(gunShare({ dayNo, deck }, { again }), 0, `day ${dayNo}`);
  const d = newDay({ dayNo: 4 });
  for (const c of CARDS) if (!['burst', 'weapon'].includes(c.type)) (c.type === 'gold' ? d.gold : d.today)[c.id] = c.max;
  for (let i = 0; i < 100; i++) assert.ok(!makeOffer(d).some(id => WEAPONS.includes(id)));
});

test('from day 5 guns go from very rare to common, and none is ever promised', () => {
  for (const deck of [FIRST_DECK, [...FIRST_DECK, ...WEAPONS]]) {
    const share = [5, 8, 11, 14, 30].map(dayNo => gunShare({ dayNo, deck }));
    share.forEach((s, i) => assert.ok(Math.abs(s - gunChance([5, 8, 11, 14, 30][i], false)) < 0.03, `${share}`));
    assert.ok(share[0] > 0 && share[0] < 0.08 && share[3] < 0.5, `${share}`);
  }
  for (let n = 5; n < 30; n++) assert.ok(gunChance(n + 1, false) >= gunChance(n, false));
  assert.ok(gunChance(14, true) < gunChance(14, false) / 2, 'swaps are rarer than a first gun');
});

test('all four guns open together on day 5, and no card for one opens sooner', () => {
  for (const id of WEAPONS) assert.equal(cardById(id).opens, 5, id);
  for (const c of CARDS) if (c.type === 'gun' && c.gun !== 'pistol') assert.ok(c.opens >= 5, c.id);
  const seen = new Set();
  for (let seed = 0; seed < 2000; seed++) for (const id of makeOffer(newDay({ seed, dayNo: 5, deck: FIRST_DECK }))) if (WEAPONS.includes(id)) seen.add(id);
  assert.equal(seen.size, 4);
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
  for (const c of CARDS) if (!['gold', 'burst', 'weapon'].includes(c.type)) d.today[c.id] = c.max;
  for (let i = 0; i < 100; i++) assert.ok(makeOffer(d).every(id => ['burst', 'weapon'].includes(type(id))));
});

test('gun cards appear in order and only for the gun in your hands', () => {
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

test('18 level-ups take about 2,300 XP, a full day of play', () => {
  let total = 0;
  for (let l = 1; l <= 18; l++) total += xpNeeded(l);
  assert.ok(total > 2000 && total < 2600, `${total}`);
});

test('with no cards left to offer, play carries on instead of showing an empty choice', () => {
  const d = newDay();
  for (const c of CARDS) if (c.type === 'normal') d.today[c.id] = c.max;
  d.choices.push('free', 'free');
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
  const shots = (d, n = 120) => { let s = 0; d.gun.ammo = 1e9; for (let i = 0; i < n; i++) { stepDay(d, { ...still, fire: true }, STEP); s += takeEvents(d).filter(e => e.type === 'shot').length; } return s; };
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

  const quick = at('quickFingers'); quick.gun.ammo = 0; stepDay(quick, still, STEP);
  near(quick.gun.reloading, GUNS.pistol.reload / 1.05);

  const crit = at('softSpot', 'softSpot', 'softSpot', 'softSpot');
  let crits = 0;
  for (let i = 0; i < 400; i++) { const z = putZombie(crit, 'giant', crit.hero.x + 4, crit.hero.z); crit.hero.cool = 0; crit.gun.ammo = 9; stepDay(crit, { ...still, fire: true }, STEP); if (420 - crit.horde.hp[z] > GUNS.pistol.dmg * 2) crits++; crit.horde.state[z] = 0; }
  assert.ok(crits > 90 && crits < 170, `${crits} of 400`);
});

test('Red Mist wears off after 30 seconds of play', () => {
  const d = newDay();
  grant(d, 'redMist');
  assert.equal(d.stats.rate, 2);
  for (let i = 0; i < 30.1 / STEP; i++) stepDay(d, still, STEP);
  assert.equal(d.stats.rate, 1);
});
