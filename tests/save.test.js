import test from 'node:test';
import assert from 'node:assert/strict';
import { FIRST_DECK } from '../src/data/cards.js';
import { openSave } from '../src/save.js';

const MAIN = 'last-lift-out:save', OLD = 'last-lift-out:save-old';
function store(start = {}) {
  const m = new Map(Object.entries(start));
  return { m, full: false, getItem: k => m.get(k) ?? null, removeItem: k => m.delete(k), setItem(k, v) { if (this.full) throw new Error('QuotaExceededError'); m.set(k, String(v)); } };
}
const filled = () => { const s = store(), save = openSave(s); save.addGold('thickSkin'); save.addGold('thickSkin'); save.addGold('goodBoots'); return s; };

test('a new player starts on day 1 with nothing', () => {
  const s = openSave(store());
  assert.deepEqual([s.status, s.data.dayNo, s.data.gold, s.data.unlocked], ['fresh', 1, {}, ['downtown']]);
});

test('a gold card is in storage as soon as addGold returns', () => {
  const s = store();
  openSave(s).addGold('thickSkin');
  assert.equal(openSave(s).data.gold.thickSkin, 1);
  assert.equal(openSave(s).status, 'ok');
});

test('gold never passes its maximum level, and only gold cards are kept', () => {
  const s = store(), save = openSave(s);
  for (let i = 0; i < 9; i++) save.addGold('thickSkin');
  save.addGold('hotLoads'); save.addGold('nonsense');
  assert.deepEqual(openSave(s).data.gold, { thickSkin: 5 });
});

test('damaged save: uses the previous copy, status recovered', () => {
  for (const bad of ['{"version":1,"go', 'null', '[]', '{"version":1}']) {
    const s = filled(); s.m.set(MAIN, bad);
    const save = openSave(s);
    assert.equal(save.status, 'recovered');
    assert.deepEqual(save.data.gold, { thickSkin: 2 });
    // The next write must not replace the good copy with the damaged one
    save.addGold('goodBoots');
    assert.deepEqual(JSON.parse(s.m.get(OLD)).gold, { thickSkin: 2 });
  }
});

test('a missing save with a good previous copy is recovered too', () => {
  const s = filled(); s.m.delete(MAIN);
  assert.deepEqual(openSave(s).data.gold, { thickSkin: 2 });
});

test('both copies damaged: starts fresh and keeps the damaged text under a :damaged key', () => {
  const s = store({ [MAIN]: 'broken!', [OLD]: 'also broken' }), save = openSave(s);
  assert.deepEqual([save.status, save.data.gold], ['damaged', {}]);
  assert.equal(s.m.get(`${MAIN}:damaged`), 'broken!');
});

test('a damaged save that cannot be kept safe is never written over', () => {
  const s = store({ [MAIN]: 'broken!' }); s.full = true;
  const save = openSave(s); s.full = false;
  assert.equal(save.status, 'blocked');
  save.addGold('thickSkin');
  assert.equal(s.m.get(MAIN), 'broken!');
});

test('storage that throws: play continues, status blocked', () => {
  const no = () => { throw new Error('SecurityError'); };
  const save = openSave({ getItem: no, setItem: no, removeItem: no });
  save.addGold('thickSkin'); save.saveDay({ t: 1 }); save.clearDay();
  assert.deepEqual([save.status, save.data.gold.thickSkin, save.loadDay()], ['blocked', 1, null]);
  assert.equal(openSave(null).status, 'blocked');
});

test('storage that fills up says so, and recovers once there is room', () => {
  const s = filled(), save = openSave(s);
  s.full = true; save.addGold('steadyHands');
  assert.equal(save.status, 'blocked');
  s.full = false; save.addGold('steadyHands');
  assert.equal(save.status, 'ok');
  assert.equal(openSave(s).data.gold.steadyHands, 2);
});

test('a save from a newer version is left untouched, status blocked', () => {
  const text = JSON.stringify({ version: 99, dayNo: 4, gold: { thickSkin: 3 } });
  for (const key of [MAIN, OLD]) {
    const s = store({ [key]: text }), save = openSave(s);
    save.addGold('goodBoots'); save.endDay({ city: 'downtown', t: 5, kills: 1 });
    assert.equal(save.status, 'blocked');
    assert.equal(s.m.get(key), text);
    assert.equal(s.m.size, 1);
  }
});

test('odd values in a readable save are repaired, not trusted', () => {
  const s = store({ [MAIN]: JSON.stringify({ version: 1, dayNo: 3, gold: { thickSkin: 999, goodBoots: -1, hotLoads: 2, quickStudy: 'x', __proto__x: 1 }, cards: ['ricochet', 'cannon', 'thickSkin', 'hotLoads', 'ricochet', 7], startGun: 'rifle', gunKills: { shotgun: 149, rifle: 150 }, settings: { sound: false, shake: 'yes' }, city: 7, unlocked: 'all' }) });
  const { data, status } = openSave(s);
  assert.equal(status, 'ok');
  assert.deepEqual([data.gold, data.cards, data.settings.sound, data.settings.shake, data.unlocked], [{ thickSkin: 5 }, ['ricochet', 'rifle'], false, true, ['downtown']]);
});

test('backup code round-trips; a wrong or cut-off code changes nothing', () => {
  const code = openSave(filled()).exportCode(), s = store(), save = openSave(s);
  assert.match(code, /^LLO1\.[A-Za-z0-9_-]+\.[0-9a-f]{8}$/);
  const flip = code.slice(0, 20) + (code[20] === 'A' ? 'B' : 'A') + code.slice(21);
  for (const bad of ['', 'hello', code.slice(0, -1), code.slice(0, 40), flip, null]) assert.equal(save.importCode(bad), false);
  assert.deepEqual([save.data.gold, s.m.size], [{}, 0]);
  save.saveDay({ t: 3 });
  assert.equal(save.importCode(`  ${code}\n`), true);
  assert.deepEqual(openSave(s).data.gold, { thickSkin: 2, goodBoots: 1 });
  assert.equal(save.loadDay(), null);
});

test('endDay raises the day number by exactly 1 and clears the day in progress', () => {
  const s = store(), save = openSave(s);
  save.saveDay({ t: 12 });
  assert.equal(openSave(s).loadDay().t, 12);
  save.endDay({ city: 'downtown', t: 61.5, kills: 30, score: 90 });
  const again = openSave(s);
  assert.deepEqual([again.data.dayNo, again.loadDay()], [2, null]);
});

test('records keep the best of each day, and yesterday is the latest', () => {
  const s = store(), save = openSave(s);
  save.endDay({ city: 'downtown', t: 100, kills: 50, score: 200 });
  save.endDay({ city: 'downtown', t: 400, kills: 20, score: 150, escaped: true });
  save.endDay({ city: 'downtown', t: 300, kills: 10, score: 100, escaped: true });
  const c = openSave(s).data.city.downtown;
  assert.deepEqual([c.best, c.longest, c.kills, c.fastest, c.escapedDay, c.yesterday.t], [200, 400, 50, 300, 2, 300]);
});

test('a found card is kept at once, only once, and joins the deck', () => {
  const s = store(), save = openSave(s);
  assert.deepEqual(save.deck, FIRST_DECK);
  for (const id of ['shotgun', 'shotgun', 'nonsense', 'hotLoads', 'luckyBreak']) save.addCard(id);
  save.addGold('luckyBreak');
  const again = openSave(s);
  assert.deepEqual([again.data.cards, again.deck.slice(FIRST_DECK.length)], [['shotgun'], ['shotgun', 'luckyBreak']]);
});

test('settings are kept', () => {
  const s = store(), save = openSave(s);
  save.setSetting('shake', false); save.setSetting('cheat', true);
  const { data } = openSave(s);
  assert.deepEqual([data.settings.shake, 'cheat' in data.settings], [false, false]);
});

test('erasing everything goes back to day 1 and leaves nothing behind', () => {
  const s = filled(), save = openSave(s);
  save.setSetting('sound', false); save.endDay({ score: 50, t: 90, kills: 3 }); save.saveDay({ dayNo: 2 });
  assert.equal(save.eraseAll(), true);
  assert.deepEqual([save.data.dayNo, save.data.gold, save.data.settings.sound, save.loadDay(), s.m.size], [1, {}, true, null, 0]);
  save.addGold('goodBoots');
  assert.deepEqual(openSave(s).data.gold, { goodBoots: 1 }, 'the erased save must not come back');
  assert.equal(JSON.parse(s.m.get(OLD) ?? '{"gold":{}}').gold.thickSkin, undefined);
});

test('a save from a newer version is never erased', () => {
  const s = store({ [MAIN]: '{"version":99}' });
  assert.equal(openSave(s).eraseAll(), false);
  assert.equal(s.m.get(MAIN), '{"version":99}');
});

test('a new game starts from day 1 and keeps records and settings', () => {
  const s = filled(), save = openSave(s);
  save.addCard('shotgun'); save.setSetting('shake', false); save.endDay({ score: 50, t: 90, kills: 3 }); save.saveDay({ dayNo: 2 });
  assert.equal(save.newGame(), true);
  for (const { data, deck, loadDay } of [save, openSave(s)]) {
    assert.deepEqual([data.dayNo, data.gold, data.cards, deck.length, loadDay()], [1, {}, [], FIRST_DECK.length, null]);
    assert.deepEqual([data.city.downtown.best, data.city.downtown.yesterday, data.settings.shake], [50, null, false]);
  }
});

test('a new game that cannot be saved changes nothing', () => {
  const s = filled(), save = openSave(s); save.saveDay({ t: 3 }); s.full = true;
  assert.equal(save.newGame(), false);
  assert.deepEqual([save.data.gold.thickSkin, save.loadDay()?.t], [2, 3]);
  const newer = store({ [MAIN]: '{"version":99}' });
  assert.equal(openSave(newer).newGame(), false);
  assert.equal(newer.m.get(MAIN), '{"version":99}');
});

test('a backup that will not fit changes nothing and says so', () => {
  const code = openSave(filled()).exportCode(), s = store(), save = openSave(s);
  save.addGold('goodBoots'); save.saveDay({ t: 3 }); s.full = true;
  assert.equal(save.importCode(code), false);
  assert.deepEqual([save.data.gold, save.loadDay()?.t, save.status], [{ goodBoots: 1 }, 3, 'blocked']);
});

test('a save nothing can read says so until the next save', () => {
  const s = store({ [MAIN]: '{"version":1,"go' }), save = openSave(s);
  assert.equal(save.status, 'damaged');
  save.addGold('thickSkin');
  assert.equal(save.status, 'ok');
});
