import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CARDS } from '../src/data/cards.js';
import { GUNS } from '../src/data/guns.js';
import { DOWNTOWN } from '../src/data/downtown.js';
import { makeOffer, pickCard } from '../src/rules/cards.js';
import { rayStop, walkable } from '../src/rules/city.js';
import { hurtZombie } from '../src/rules/combat.js';
import { createDay, stepDay, STEP, takeEvents } from '../src/rules/day.js';
import { ignite, shockFrom } from '../src/rules/effects.js';
import { giveGun, gunStats } from '../src/rules/guns.js';
import { ALIVE, putZombie } from '../src/rules/horde.js';
import { STREET } from './fixtures/street.js';

const open = { ...STREET, circles: [], barrels: [], rects: [] }, EAST = Math.PI / 2;
const still = { mx: 0, mz: 0, aim: null, fire: false, sprint: false, swap: false }, fire = { ...still, aim: EAST, fire: true, assist: false };
const grant = (d, ids) => { for (const id of ids) { d.choices = ['level']; d.phase = 'choice'; d.offer = [id]; assert.equal(pickCard(d, id), true); } };
const day = (cards = [], over = {}) => { const d = createDay({ seed: 5, dayNo: 2, city: open, ...over }); d.target = 0; grant(d, cards); d.xp = -1e9; takeEvents(d); return d; };
const run = (d, s, inp = still) => { for (let i = 0; i < Math.round(s / STEP); i++) stepDay(d, { ...inp }, STEP); return d; };
const put = (d, kind, dx, dz = 0) => { const i = putZombie(d, kind, d.hero.x + dx, d.hero.z + dz); d.horde.speed[i] = 0; return i; };
const shoot = d => { d.hero.cool = 0; for (const g of d.guns) { g.ammo = Math.max(g.ammo, 3); g.reloading = 0; } stepDay(d, { ...fire }, STEP); const e = takeEvents(d); return { e, shot: e.find(x => x.type === 'shot') }; };
const hp = (d, i) => d.horde.hp[i];
const own = (gun, cards) => day(CARDS.filter(c => c.gun === gun).slice(0, cards).map(c => c.id), { gun });

test('every card has an effect, and gun cards come in order', () => {
  for (const c of CARDS) assert.ok(c.stats?.(1) || c.with || ['sparePart', 'autoShotgun', 'heavyGun'].includes(c.id), c.id);
  const d = day([], { gun: 'rifle' }), seen = () => { const s = new Set(); for (let i = 0; i < 1500; i++) for (const id of makeOffer(d)) s.add(id); return CARDS.filter(c => c.type === 'gun' && s.has(c.id)).map(c => c.id); };
  assert.deepEqual(seen(), ['softSteps']);
  d.today.softSteps = 1; assert.deepEqual(seen(), ['firstWord']);
  d.today.firstWord = 1; assert.deepEqual(seen(), ['straightThrough']);
});

test('cards that build on another are offered only once it helps', () => {
  const offered = (cards, id) => { const d = day(cards); for (let i = 0; i < 3000; i++) if (makeOffer(d).includes(id)) return true; return false; };
  assert.equal(offered([], 'conductor'), false); assert.equal(offered(['shockRounds'], 'conductor'), true);
  assert.equal(offered([], 'chainReaction'), false); assert.equal(offered(['fireRounds'], 'chainReaction'), true); assert.equal(offered(['oilTrail'], 'chainReaction'), true);
});

const GUN_CARDS = {
  doubleTap: () => { const d = own('pistol', 1), n = Array.from({ length: 8 }, () => shoot(d).shot.rays.length); assert.deepEqual(n, [1, 1, 1, 2, 1, 1, 1, 2]); },
  trickShot: () => {
    const d = own('pistol', 2); d.stats.crit = 1;
    const a = put(d, 'giant', 4), b = put(d, 'giant', 4, 5); shoot(d);
    assert.ok(hp(d, a) < 420 && hp(d, b) < 420, 'the critical hit went on to another zombie');
  },
  twinPistols: () => { const d = own('pistol', 3), { shot } = shoot(d); assert.equal(shot.rays.length, 2); },
  deepPockets: () => assert.equal(gunStats(own('smg', 1), 'smg').mag, 45),
  looseHips: () => {
    const wide = n => { const d = own('smg', n); let most = 0; run(d, 0.5, { ...still, mz: 0.5 }); for (let i = 0; i < 60; i++) { d.hero.cool = 0; d.guns[0].ammo = 9; stepDay(d, { ...fire, mz: i % 2 ? 1 : -1 }, STEP); for (const e of takeEvents(d)) if (e.type === 'shot') most = Math.max(most, Math.abs(Math.atan2(e.rays[0].dx, e.rays[0].dz) - e.aim)); } return most; };
    assert.ok(wide(2) < wide(1) * 0.7);
  },
  liveWire: () => { const d = own('smg', 3); d.horde.hp[put(d, 'giant', 4)] = 1e6; put(d, 'giant', 5, 2); let zaps = 0; for (let i = 0; i < 20; i++) zaps += shoot(d).e.filter(e => e.type === 'shock').length; assert.equal(zaps, 2); },
  doorKicker: () => { const push = n => { const d = own('shotgun', n), i = put(d, 'giant', 4); shoot(d); return d.horde.kx[i]; }; assert.ok(push(1) > push(0) * 1.4); },
  hotShells: () => { const d = own('shotgun', 2), i = put(d, 'giant', 4); shoot(d); assert.ok(d.horde.burn[i] > 0); },
  bothBarrels: () => assert.equal(shoot(own('shotgun', 3)).shot.rays.length, 18),
  speedLoader: () => assert.ok(gunStats(own('revolver', 1), 'revolver').reload < GUNS.revolver.reload * 0.7),
  oneBack: () => { const d = own('revolver', 2); put(d, 'walker', 4); d.guns[0].ammo = 4; stepDay(d, { ...fire }, STEP); assert.deepEqual([d.kills, d.guns[0].ammo], [1, 4]); },
  bigFinish: () => { const d = own('revolver', 3); d.stats.crit = 1; put(d, 'walker', 4); const near = put(d, 'giant', 4, 1.6); shoot(d); run(d, 0.3); assert.ok(hp(d, near) < 420); },
  softSteps: () => assert.ok(gunStats(own('rifle', 1), 'rifle').noise < GUNS.rifle.noise / 2),
  firstWord: () => { const d = own('rifle', 2), i = put(d, 'giant', 6); shoot(d); const first = 420 - hp(d, i); shoot(d); assert.ok(Math.abs(first - 400) < 1e-3 && Math.abs(420 - first - hp(d, i) - 160) < 21, `${first}`); },
  straightThrough: () => { const d = own('rifle', 3), all = Array.from({ length: 12 }, (_, n) => put(d, 'giant', 3 + n * 1.6)); shoot(d); assert.ok(all.every(i => hp(d, i) < 420)); },
};
for (const c of CARDS.filter(x => x.type === 'gun')) test(`gun card ${c.name}: ${c.text(1)}`, GUN_CARDS[c.id]);

test('gun cards change only the gun they belong to', () => {
  const d = own('pistol', 3); giveGun(d, 'revolver');
  assert.deepEqual(gunStats(d, 'revolver'), gunStats(day(), 'revolver'));
  assert.equal(shoot(d).shot.rays.length, 1);
});

test('the rifle passes through 4 zombies and the revolver through 2', () => {
  for (const [gun, hits] of [['rifle', 5], ['revolver', 3], ['pistol', 1]]) { const d = own(gun, 0), all = [3, 5, 7, 9, 11, 13, 15].map(x => put(d, 'giant', x)); shoot(d); assert.equal(all.filter(i => hp(d, i) < 420).length, hits, gun); }
});

test('Ricochet bounces off walls once per copy', () => {
  const s = open.start, city = { ...open, rects: [{ x0: s.x + 6, x1: s.x + 7, z0: -16, z1: 8 }, { x0: s.x - 7, x1: s.x - 6, z0: -16, z1: 8 }] };
  for (const copies of [0, 1, 2]) {
    const d = day(Array(copies).fill('ricochet'), { city }), { shot } = shoot(d);
    assert.equal(shot.rays.length, 1 + copies);
    if (copies) { const r = shot.rays[1]; assert.ok(r.dx < 0 && Math.abs(r.x - (s.x + 6)) < 0.05, JSON.stringify(r)); }
    assert.ok(shot.rays.reduce((a, r) => a + r.len, 0) <= GUNS.pistol.range + 1e-6, 'no further than the gun can shoot');
  }
  const d = day(['ricochet'], { city }), back = put(d, 'giant', -4); shoot(d);
  assert.ok(hp(d, back) < 420, 'a bounced bullet still hits');
  const round = rayStop({ circles: [{ x: 5, z: 1, r: 2 }], rects: [] }, [], 0, 0, 1, 0, 20);
  assert.ok(Math.abs(Math.hypot(round.nx, round.nz) - 1) < 1e-9 && round.nx < 0 && round.nz < 0);
});

test('Fire Rounds light about 20% of hits per copy, and burning kills a walker', () => {
  for (const copies of [1, 3]) {
    const d = day(Array(copies).fill('fireRounds')); let lit = 0;
    for (let n = 0; n < 500; n++) { const i = put(d, 'giant', 4); shoot(d); if (d.horde.burn[i] > 0) lit++; d.horde.state[i] = 0; d.alive = 0; }
    assert.ok(Math.abs(lit / 500 - 0.2 * copies) < 0.06, `${lit}`);
  }
  const d = day(), w = put(d, 'walker', 9); ignite(d, w); run(d, 5);
  assert.deepEqual([d.horde.state[w] === ALIVE, d.kills], [false, 1]);
  assert.ok(Math.hypot(d.horde.fallX[w], d.horde.fallZ[w]) > 0.5, 'it falls over');
});

test('Oil Trail: sprinting leaves oil; a hit zombie standing in it lights it, and it burns whoever is there', () => {
  const d = day(['oilTrail']);
  run(d, 1, { ...still, mx: 1 }); assert.equal(d.oil.length, 0, 'walking leaves none');
  run(d, 1, { ...still, mx: 1, sprint: true }); assert.ok(d.oil.length >= 5, `${d.oil.length}`);
  const [o] = d.oil, at = (x, z) => putZombie(d, 'giant', x, z), a = at(o.x, o.z), b = at(d.oil[3].x, d.oil[3].z + 0.4);
  d.horde.speed[a] = d.horde.speed[b] = 0;
  run(d, 1); assert.equal(hp(d, b), 420, 'unlit oil is harmless');
  const before = d.hero.hp; hurtZombie(d, a, { dmg: 1, dx: 1, dz: 0 }); run(d, 1.5);
  assert.ok(d.horde.burn[a] > 0 && hp(d, b) < 420, 'the fire ran along the trail');
  assert.equal(d.hero.hp, before);
  run(d, 30); assert.equal(d.oil.length, 0, 'and burns out');
});

test('a barrel sets oil and zombies near it alight only with the cards for it', () => {
  const s = open.start, d = day([], { city: { ...open, barrels: [{ x: s.x + 6, z: s.z }] } }), g = put(d, 'giant', 9);
  d.barrels[0].fuse = 0.01; run(d, 0.1); assert.ok(hp(d, g) < 420 && !(d.horde.burn[g] > 0));
  const o = day(['oilTrail'], { city: { ...open, barrels: [{ x: s.x + 6, z: s.z }] } });
  o.oil.push({ x: s.x + 8, z: s.z, t: 9, lit: 0 }); o.barrels[0].fuse = 0.01; run(o, 0.2); assert.ok(o.oil[0].lit > 0);
});

test('Chain Reaction can set off a crowd but always ends', () => {
  const d = day(['fireRounds', 'chainReaction']); d.hero.hp = d.hero.maxHp = 1e9;
  for (let n = 0; n < 200; n++) ignite(d, put(d, 'walker', 8 + (n % 20) * 0.9, -8 + Math.floor(n / 20) * 0.9));
  run(d, 12);
  const booms = takeEvents(d).filter(e => e.type === 'blast').length;
  assert.deepEqual([d.kills, d.alive, d.blasts.length], [200, 0, 0]);
  assert.ok(booms > 0 && booms <= 200, `${booms}`);
  const e = day(['fireRounds', 'chainReaction']), a = put(e, 'walker', 6), b = put(e, 'walker', 7.5); ignite(e, a);
  hurtZombie(e, a, { dmg: 999, dx: 1, dz: 0 }); run(e, 0.4);
  assert.ok(hp(e, b) < 70);
  let caught = 0;
  const f = day(['fireRounds', 'chainReaction']);
  for (let n = 0; n < 200; n++) {
    const mid = put(f, 'walker', 6), all = [1, 1.4, 1.8, 2.2].map(x => put(f, 'giant', 6 + x)); ignite(f, mid); hurtZombie(f, mid, { dmg: 999, dx: 1, dz: 0 }); run(f, 0.2);
    const lit = all.map(i => f.horde.burn[i] > 0); assert.ok(!lit[1] && !lit[2] && !lit[3], 'a blast lights only the nearest'); caught += lit[0]; for (const i of all) f.horde.state[i] = 0; f.alive = 0;
  }
  assert.ok(caught > 70 && caught < 130, `${caught} of 200: each link is a coin toss, so a chain runs out`);
  assert.equal(e.hero.hp, e.hero.maxHp, 'your own chain never hurts you');
});

test('Shock Rounds jump to 2 zombies; Conductor doubles the reach on puddles', () => {
  const field = cards => { const d = day(cards, { city: { ...open, puddles: [{ x: open.start.x + 4, z: open.start.z, r: 2 }] } }); return { d, hit: put(d, 'giant', 4), near: [put(d, 'giant', 6), put(d, 'giant', 4, 2.5), put(d, 'giant', 4, -3)], far: put(d, 'giant', 10.5) }; };
  const a = field(['shockRounds']); shockFrom(a.d, a.hit);
  assert.equal(a.near.filter(i => hp(a.d, i) < 420).length, 2); assert.equal(hp(a.d, a.hit), 420);
  const reach = cards => { const f = field(cards); for (const i of f.near) f.d.horde.state[i] = 0; shockFrom(f.d, f.hit); return hp(f.d, f.far) < 420; };
  assert.deepEqual([reach(['shockRounds']), reach(['shockRounds', 'conductor'])], [false, true]);
  const dry = day(['shockRounds', 'conductor']), h = put(dry, 'giant', 4), f = put(dry, 'giant', 10.5); shockFrom(dry, h);
  assert.equal(hp(dry, f), 420, 'not on dry road');
});

test('Blood Bank heals 3% of damage and stops hearts and medkits appearing', () => {
  const d = day(['bloodBank'], { city: DOWNTOWN }); d.hero.hp = 10;
  const i = put(d, 'giant', 4); hurtZombie(d, i, { dmg: 100, dx: 1, dz: 0 });
  assert.ok(Math.abs(d.hero.hp - 13) < 1e-6);
  hurtZombie(d, i, { dmg: 1e6, dx: 1, dz: 0 }); assert.ok(Math.abs(d.hero.hp - (13 + 320 * 0.03)) < 1e-4, 'only damage it could take counts');
  for (let n = 0; n < 300; n++) hurtZombie(d, putZombie(d, 'walker', d.hero.x + 9, d.hero.z), { dmg: 1e6, dx: 1, dz: 0 });
  assert.equal(d.quest.drops.length, 0);
  const h = d.quest.hides.find(o => o.gift === 'medkit'); d.hero.hp = 20; Object.assign(d.hero, { x: h.x - 1.3, z: h.z, vx: 0, vz: 0 }); run(d, 2.3);
  assert.deepEqual([h.done, d.quest.medkits], [true, 0]);
});

test('puddles lie on open ground in the streets', () => {
  assert.ok(DOWNTOWN.puddles.length >= 20);
  for (const p of DOWNTOWN.puddles) assert.ok(walkable(DOWNTOWN, p.x, p.z, 0.5), JSON.stringify(p));
});
