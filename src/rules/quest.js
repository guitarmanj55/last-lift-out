// Getting out: lift parts, the clock, the tower, the roof and the chopper.
import { ROOF } from '../data/roof.js';
import { nextChoice } from './cards.js';
import { makeGrid } from './city.js';
import { ALIVE, makeHorde, placeCarrier } from './horde.js';
import { makeRng } from './rng.js';

export const PARTS = 4, SEARCH_TIME = 2, CLOCK = 600, ROOF_TIME = 120, MAX_MEDKITS = 3;
const PLACES = 4, NEAR = 2.1, GIANT_AT = 300, HEART = 25, HEART_CHANCE = 0.04, HEART_LASTS = 30, PICK_UP = 1.3, LIFT_NEAR = 2.2, STICK = 10;
const ALARM_TIME = 8, ALARM_REACH = 40, SEARCH_REACH = 10, REMEMBER = 12;

/** The day's search. Null in a city with nowhere to search. */
export function makeQuest(city, seed, medkits) {
  if (!city.hides) return null;
  const rng = makeRng(seed ^ 0x51ed270b), order = city.hides.map((_, i) => i);
  for (let i = order.length - 1; i > 0; i--) { const j = rng.int(i + 1); [order[i], order[j]] = [order[j], order[i]]; }
  // Every other place still has something: half hearts, half medkits
  const hides = city.hides.map(({ x, z }, i) => { const n = order.indexOf(i); return { x, z, part: n < PLACES, gift: n < PLACES ? null : n % 2 ? 'heart' : 'medkit', done: false }; });
  return { clock: CLOCK, roofClock: ROOF_TIME, hides, searching: -1, search: 0, giant: -1, giantCame: false, medkits: Math.min(MAX_MEDKITS, medkits), drops: [], alarms: [] };
}

/** Everything alive within the radius comes looking. */
export function makeNoise(day, x, z, radius) {
  const h = day.horde, r = radius * day.stats.noise;
  for (let i = 0; i < h.cap; i++) if (h.state[i] === ALIVE && Math.hypot(h.x[i] - x, h.z[i] - z) < r) h.hunt[i] = Math.max(h.hunt[i], REMEMBER);
}

/** A bullet stopped here: if that was an alarmed car, everyone hears it. */
export function hitCar(day, x, z) {
  const car = day.quest && day.city.wrecks?.find(c => c.alarm && Math.hypot(c.x - x, c.z - z) < 2.7);
  if (!car) return;
  car.alarm = false; day.quest.alarms.push({ x: car.x, z: car.z, t: ALARM_TIME, next: 0 });
}

function takePart(day) { day.parts++; day.events.push({ type: 'part', parts: day.parts }); }

/** Takes something from the ground. False leaves it there. */
function gain(day, kind) {
  const { hero, quest: q } = day;
  if (kind === 'part') { takePart(day); return true; }
  if (kind === 'medkit') {
    if (q.medkits < MAX_MEDKITS) { q.medkits++; day.events.push({ type: 'medkit' }); return true; }
    // No room: use it now if you are hurt
    if (hero.hp >= hero.maxHp) return false;
    hero.hp = hero.maxHp; day.events.push({ type: 'heal' });
    return true;
  }
  // A heart is always taken: one left lying there looks broken
  if (hero.hp >= hero.maxHp) hero.stamina = hero.maxStamina; else hero.hp = Math.min(hero.maxHp, hero.hp + HEART);
  day.events.push({ type: 'heal' });
  return true;
}

export function useMedkit(day) {
  const { hero, quest: q } = day;
  if (!q?.medkits || day.phase !== 'play') return false;
  if (hero.hp >= hero.maxHp) { day.events.push({ type: 'refused', why: 'health' }); return false; }
  q.medkits--; hero.hp = hero.maxHp; day.events.push({ type: 'heal' });
  return true;
}

/** Called for each kill: hearts, and the giant's part. */
export function dropFrom(day, i) {
  const { quest: q, horde: h, stats } = day;
  if (!q) return;
  const at = { x: h.x[i], z: h.z[i], t: 0 };
  if (i === q.giant) { q.giant = -1; q.drops.push({ kind: 'part', ...at }); }
  else if (!stats.noHearts && day.rng.next() < HEART_CHANCE * stats.pickups) q.drops.push({ kind: 'heart', ...at });
}

/** The place to search next. Sticks to one until another is clearly nearer, so the pointer never flits between two. */
function pickGoal({ quest: q, hero }) {
  const away = h => Math.hypot(h.x - hero.x, h.z - hero.z);
  let best = -1;
  q.hides.forEach((h, i) => { if (!h.done && (best < 0 || away(h) < away(q.hides[best]))) best = i; });
  const now = q.hides[q.goal];
  return now && !now.done && away(now) < away(q.hides[best]) + STICK ? q.goal : best;
}

/** Where to go next: { kind, x, z }, the exact spot. */
export function marker(day) {
  const { quest: q, hero } = day;
  if (!q || day.roof) return null;
  const near = list => list.reduce((a, b) => (!a || Math.hypot(b.x - hero.x, b.z - hero.z) < Math.hypot(a.x - hero.x, a.z - hero.z) ? b : a), null);
  if (day.parts >= PARTS) return { kind: 'lift', ...day.city.tower };
  const part = near(q.drops.filter(d => d.kind === 'part'));
  if (part) return { kind: 'part', x: part.x, z: part.z };
  const h = q.hides[pickGoal(day)];
  return h ? { kind: 'search', x: h.x, z: h.z } : null;
}

/** Swaps the streets for the roof. */
export function toRoof(day) {
  day.city = ROOF; day.grid = makeGrid(ROOF); day.field = null; day.horde = makeHorde(ROOF);
  Object.assign(day, { alive: 0, barrels: [], oil: [], blasts: [], oldBody: -1, roof: true });
  Object.assign(day.quest, { drops: [], alarms: [], giant: -1, searching: -1, search: 0 });
}

export function goUp(day) {
  const { hero } = day, { x, z } = ROOF.start;
  toRoof(day);
  Object.assign(hero, { x, z, px: x, pz: z, vx: 0, vz: 0 });
  day.findWays();
  day.events.push({ type: 'roof' });
}

/** The chopper is here. Beats dying in the same step. */
function rescue(day) {
  day.escaped = true; day.events = day.events.filter(e => e.type !== 'dead'); day.events.push({ type: 'escaped' });
  day.hero.hp = Math.max(1, day.hero.hp);
  day.choices = ['escape']; nextChoice(day);
}

export function stepQuest(day, dt) {
  const { quest: q, hero } = day;
  if (!q || day.escaped) return;
  if (day.roof) { q.roofClock -= dt; if (q.roofClock <= 0) { q.roofClock = 0; rescue(day); return; } }
  if (day.phase !== 'play') return;
  if (!day.roof) {
    q.clock -= dt;
    if (q.clock <= 0) { q.clock = 0; hero.hp = 0; day.phase = 'dead'; day.choices = []; day.offer = null; day.events.push({ type: 'bombed' }, { type: 'dead' }); return; }
    if (!q.giantCame && q.clock <= GIANT_AT) { q.giant = placeCarrier(day); q.giantCame = q.giant >= 0; if (q.giantCame) day.events.push({ type: 'giant' }); }
    stepSearch(day, dt); q.goal = pickGoal(day);
    if (day.parts >= PARTS && Math.hypot(hero.x - day.city.tower.x, hero.z - day.city.tower.z) < LIFT_NEAR) { goUp(day); return; }
  }
  for (const a of q.alarms) { a.t -= dt; a.next -= dt; if (a.next <= 0) { a.next = 0.5; makeNoise(day, a.x, a.z, ALARM_REACH); day.events.push({ type: 'alarm', x: a.x, z: a.z }); } }
  q.alarms = q.alarms.filter(a => a.t > 0);
  q.drops = q.drops.filter(d => {
    d.t += dt;
    const near = Math.hypot(d.x - hero.x, d.z - hero.z) < PICK_UP;
    if (near && gain(day, d.kind)) return false;
    // Says why once each time you step up to it
    if (near && !d.told) day.events.push({ type: 'refused', why: 'medkits' });
    d.told = near;
    return d.kind !== 'heart' || d.t < HEART_LASTS;
  });
}

function stepSearch(day, dt) {
  const { quest: q, hero } = day, i = q.hides.findIndex(h => !h.done && Math.hypot(h.x - hero.x, h.z - hero.z) < NEAR);
  if (i !== q.searching) { q.searching = i; q.search = 0; }
  if (i < 0) return;
  const before = q.search;
  q.search += dt * day.stats.search;
  if (before === 0 || Math.floor(before * 2) !== Math.floor(q.search * 2)) { makeNoise(day, hero.x, hero.z, SEARCH_REACH); day.events.push({ type: 'search' }); }
  if (q.search < SEARCH_TIME) return;
  const h = q.hides[i];
  h.done = true; q.searching = -1; q.search = 0;
  if (h.part) takePart(day);
  else if (day.stats.noHearts) day.events.push({ type: 'found', kind: null });
  // Nothing wasted: what you can't use yet stays on the ground
  else { day.events.push({ type: 'found', kind: h.gift }); if (!gain(day, h.gift)) q.drops.push({ kind: h.gift, x: hero.x, z: hero.z, t: 0 }); }
}
