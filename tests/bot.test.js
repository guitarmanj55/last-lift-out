// The computer player used for balancing. If it can't finish a day, neither the numbers nor the game can be trusted.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cardById } from '../src/data/cards.js';
import { chooseCard, playDay, playLife } from '../scripts/bot.mjs';

const offer = ['hotLoads', 'thickSkin', 'glassCannon'], first = { int: () => 0, pick: a => a[0] };

test('each habit picks its own kind of card', () => {
  const day = (gained = [], passed = 0) => ({ offer, gained, passedGold: passed });
  assert.equal(chooseCard(day(), 'gold', first), 'thickSkin');
  assert.notEqual(cardById(chooseCard(day(), 'today', first)).type, 'gold');
  assert.equal(chooseCard(day(), 'mixed', first), 'thickSkin');
  assert.notEqual(cardById(chooseCard(day(['thickSkin']), 'mixed', first)).type, 'gold', 'every other gold card');
  assert.equal(chooseCard({ offer: ['thickSkin', 'goodBoots', 'ironLungs'], gained: [] }, 'today', first), 'thickSkin', 'takes gold when there is nothing else');
});

test('whole days end by themselves, with no stuck player or broken number', () => {
  for (let seed = 1; seed <= 4; seed++) {
    const r = playDay({ seed, dayNo: 5, gold: { thickSkin: 3, goodBoots: 2 }, habit: 'mixed' });
    assert.ok(r.ended, `seed ${seed} never ended`);
    assert.ok(r.still < 20, `seed ${seed} stood still for ${r.still} seconds`);
    assert.deepEqual(r.broken, [], `seed ${seed}`);
    assert.ok(r.t > 20 && r.level >= 1);
  }
});

test('a life carries gold, the day number and the old body on to the next day', () => {
  const { days } = playLife({ seed: 3, habit: 'gold', most: 3 });
  assert.deepEqual(days.map(d => d.dayNo), [1, 2, 3].slice(0, days.length));
  for (let i = 1; i < days.length; i++) assert.equal(days[i].goldBefore, days[i - 1].goldBefore + days[i - 1].gained);
});

test('the same seed plays the same day', () => {
  const a = playDay({ seed: 9, habit: 'today' }), b = playDay({ seed: 9, habit: 'today' });
  assert.deepEqual([a.t, a.kills, a.score], [b.t, b.kills, b.score]);
});
