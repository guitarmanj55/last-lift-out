// Guns as cards, endless ammo, and a deck that grows with what you find.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CARDS, cardById, FIRST_DECK } from '../src/data/cards.js';
import { DOWNTOWN } from '../src/data/downtown.js';
import { ALL_GUNS, BURST_GUNS, GUNS } from '../src/data/guns.js';
import { isNew, makeOffer, pickCard, redraw, refreshStats } from '../src/rules/cards.js';
import { createDay, stepDay, STEP, takeEvents } from '../src/rules/day.js';
import { inHand, takeGun } from '../src/rules/guns.js';
import { restoreDay, snapshotDay } from '../src/rules/resume.js';
import { STREET } from './fixtures/street.js';

const open = { ...STREET, circles: [], barrels: [], rects: [] };
const still = { mx: 0, mz: 0, aim: null, fire: false, sprint: false }, fire = { ...still, aim: Math.PI / 2, fire: true };
const newDay = (over = {}) => { const d = createDay({ seed: 5, dayNo: 2, city: open, ...over }); d.target = 0; d.xp = -1e9; return d; };
const run = (d, s, inp = still) => { for (let i = 0; i < Math.round(s / STEP); i++) stepDay(d, { ...inp }, STEP); return d; };
const take = (d, id) => { d.phase = 'choice'; d.offer = [id]; d.choices = ['level']; assert.equal(pickCard(d, id), true); return d; };
const type = id => cardById(id).type, isGun = id => type(id) === 'weapon' || BURST_GUNS.includes(id);
const seeds = (n, fn) => { for (let seed = 1; seed <= n; seed++) fn(seed); };

test('the first deck is 10 basic cards, and no guns', () => {
  assert.equal(FIRST_DECK.length, 10);
  for (const id of FIRST_DECK) assert.ok(['gold', 'normal'].includes(type(id)) && !cardById(id).rare && !cardById(id).needs, id);
});

test('a new card comes in the 2nd choice of a day and every 3rd after; the rest is cards you have', () => {
  seeds(200, seed => {
    const d = newDay({ seed, deck: FIRST_DECK }), fresh = Array.from({ length: 9 }, () => makeOffer(d).filter(id => isNew(d, id)).length);
    assert.deepEqual(fresh, [0, 1, 0, 0, 1, 0, 0, 1, 0]);
  });
});

test('day 1 never offers a gun, not even for 30 seconds', () => {
  seeds(300, seed => { const d = newDay({ seed, dayNo: 1, deck: FIRST_DECK }); for (let i = 0; i < 9; i++) assert.ok(!makeOffer(d).some(isGun)); });
});

test('from day 2 the new card is a gun, until you know one', () => {
  const later = new Set();
  seeds(200, seed => {
    const d = newDay({ seed, deck: FIRST_DECK }); makeOffer(d);
    assert.ok(makeOffer(d).some(id => type(id) === 'weapon'));
    const e = newDay({ seed, deck: [...FIRST_DECK, 'smg'] }); makeOffer(e); later.add(type(makeOffer(e).find(id => isNew(e, id))));
  });
  assert.ok(later.size > 3, 'then anything');
});

test('a choice never has two gold cards, new ones included, and keeps the gold it promised', () => {
  seeds(300, seed => {
    const d = newDay({ seed, deck: FIRST_DECK });
    for (let i = 0; i < 20; i++) {
      const due = d.goldDry >= 3, gold = makeOffer(d).filter(id => type(id) === 'gold').length;
      assert.ok(gold <= 1 && (!due || gold === 1), `seed ${seed}`);
    }
  });
});

test('a redraw in a new-card choice still has a new card', () => {
  seeds(100, seed => {
    const d = newDay({ seed, deck: FIRST_DECK }); makeOffer(d); d.offer = makeOffer(d); d.phase = 'choice'; d.choices = ['level'];
    assert.equal(redraw(d), true); assert.equal(d.offer.filter(id => isNew(d, id)).length, 1);
  });
});

test('taking a new card puts it in the deck once, and it works at once', () => {
  const d = take(newDay({ deck: FIRST_DECK }), 'ricochet'); take(d, 'ricochet');
  assert.deepEqual([d.fresh, d.deck.filter(id => id === 'ricochet').length, d.stats.bounce, isNew(d, 'ricochet')], [['ricochet'], 1, 2, false]);
  let seen = 0; for (let i = 0; i < 400; i++) { d.today = {}; if (makeOffer(d).includes('ricochet')) seen++; }
  assert.ok(seen > 20, `${seen}`);
});

test('new upgrades are only for the gun in your hands, in order', () => {
  seeds(400, seed => {
    const d = newDay({ seed, deck: [...FIRST_DECK, 'smg'] }); makeOffer(d);
    for (const id of makeOffer(d)) if (type(id) === 'gun') assert.equal(id, 'doubleTap');
  });
});

test('with every card found, choices carry on without a new one', () => {
  const d = newDay(); for (let i = 0; i < 200; i++) { const o = makeOffer(d); assert.equal(o.length, 3); assert.ok(!o.some(id => isNew(d, id))); }
});

test('escaping offers 3 gold cards, found or not', () => {
  const seen = new Set();
  seeds(60, seed => { const d = newDay({ seed, deck: FIRST_DECK }); d.choices = ['escape']; stepDay(d, still, STEP); assert.ok(d.offer.length === 3 && d.offer.every(id => type(id) === 'gold')); for (const id of d.offer) seen.add(id); });
  assert.equal(seen.size, CARDS.filter(c => c.type === 'gold').length);
});

test('every day starts with the pistol, and a gun card replaces it, loaded', () => {
  const d = newDay(); assert.equal(inHand(d).id, 'pistol');
  take(d, 'shotgun'); assert.deepEqual(d.gun, { id: 'shotgun', ammo: GUNS.shotgun.mag, reloading: 0 });
  assert.ok(!Object.keys(d.today).length, 'your old body cannot give a gun back');
  for (let i = 0; i < 500; i++) assert.ok(!makeOffer(d).includes('shotgun'), 'not the gun you hold');
  take(d, 'rifle'); assert.equal(inHand(d).id, 'rifle');
});

test('guns you know come up more while you hold the pistol', () => {
  const share = gun => { const d = newDay({ gun }); let n = 0; for (let i = 0; i < 4000; i++) if (makeOffer(d).some(id => type(id) === 'weapon')) n++; return n / 4000; };
  const first = share('pistol'), next = share('smg');
  assert.ok(first > 0.25 && first < 0.4 && next > 0.07 && next < 0.18, `${first} ${next}`);
});

test('no gun ever runs out', () => {
  for (const id of ALL_GUNS) {
    const d = newDay(), g = GUNS[id]; takeGun(d, id); run(d, 90, fire);
    const shots = takeEvents(d).filter(e => e.type === 'shot').length, cycle = g.mag * g.every + g.reload;
    assert.ok(shots > 90 / cycle * g.mag * 0.85, `${id} ${shots}`);
  }
});

test('the pistol is the weakest gun, by half or more', () => {
  const power = ({ dmg, pellets, mag, every, reload }) => dmg * pellets * mag / (mag * every + reload), weak = power(GUNS.pistol);
  for (const id of ALL_GUNS.slice(1)) assert.ok(power(GUNS[id]) * GUNS[id].pierce > weak * 2, id);
});

test('burst guns last 30 s, then give your own gun back with its bullets', () => {
  for (const id of BURST_GUNS) {
    const d = newDay(); takeGun(d, 'rifle'); d.gun.ammo = 2; d.bursts = { [id]: 30 }; refreshStats(d); takeEvents(d);
    assert.equal(inHand(d).id, id);
    run(d, 29.9, fire);
    const shots = takeEvents(d).filter(e => e.type === 'shot');
    assert.ok(shots.length > 29 / GUNS[id].every && shots.every(s => s.gun === id), `${id} ${shots.length}`);
    run(d, 0.3);
    assert.deepEqual([inHand(d).id, d.gun.ammo], ['rifle', 2]);
  }
});

test('closing the app keeps your gun and new cards; a day from the time of crates carries on', () => {
  const given = { city: DOWNTOWN, gold: {}, deck: [...FIRST_DECK, 'revolver'], yesterday: null }, d = take(newDay({ city: DOWNTOWN, deck: FIRST_DECK }), 'revolver'); d.gun.ammo = 2;
  const back = restoreDay(JSON.parse(JSON.stringify(snapshotDay(d))), given);
  assert.deepEqual([back.gun, back.fresh, isNew(back, 'revolver')], [{ id: 'revolver', ammo: 2, reloading: 0 }, ['revolver'], false]);
  const { gun, fresh, ...old } = snapshotDay(newDay({ city: DOWNTOWN })), crates = { ...old, startGun: 'pistol', gunIx: 1, crates: [], gunKills: { smg: 3 }, guns: [{ id: 'pistol', ammo: 9, reloading: 0 }, { id: 'smg', ammo: 30, spare: 12, reloading: 0 }] };
  assert.deepEqual(restoreDay(crates, given).gun, { id: 'smg', ammo: 30, reloading: 0 });
  assert.equal(restoreDay({ ...crates, guns: [] }, given), null);
});

test('once you know a gun, the first choice of a day always has one, redrawn or not', () => {
  for (let seed = 1; seed <= 60; seed++) {
    const day = createDay({ seed, dayNo: 6, city: DOWNTOWN, deck: [...FIRST_DECK, 'shotgun', 'smg'] }), guns = offer => offer.filter(id => cardById(id).type === 'weapon').length;
    day.goldDry = seed % 2 ? 3 : 0;
    const offer = makeOffer(day);
    assert.ok(guns(offer) >= 1, `seed ${seed}: ${offer}`);
    assert.equal(new Set(offer).size, 3);
    if (seed % 2) assert.ok(offer.some(id => cardById(id).type === 'gold'), 'the promised gold is still there');
    assert.ok(guns(makeOffer(day, true)) >= 1, 'redrawing keeps the promise');
  }
});

test('no gun is promised on day 1, or to someone who knows none', () => {
  for (let seed = 1; seed <= 30; seed++) assert.ok(makeOffer(createDay({ seed, dayNo: 1, city: DOWNTOWN, deck: [...FIRST_DECK] })).every(id => cardById(id).type !== 'weapon'));
});
