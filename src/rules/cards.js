// Levelling up, what is offered, and what cards add up to.
import { CARDS, cardById } from '../data/cards.js';
import { BURST_GUNS } from '../data/guns.js';
import { takeGun, tuneGuns } from './guns.js';

// Gold is rare: sure to be in the 3rd choice of a day, seldom in any other, and gone once you take one
const GOLD = 0.02, GOLD_TURN = 3, CURSED = 0.05, BURST = 0.1, RARE = 0.06, REDRAWS = 3, BURST_SECONDS = 30;
// Guns open on day 5 (OPENS in data/cards.js). The chance that a choice has one grows by GUN_STEP a day up to GUN_MOST, and is never a promise
const GUN_DAY = 5, GUN_STEP = 0.02, GUN_MOST = 0.3, SWAP = 1 / 3;
// A new card comes in the 2nd choice of a day and every 3rd after
const NEW_FIRST = 2, NEW_EVERY = 3;
const SHARES = ['stamina', 'speed', 'dmg', 'reload', 'xp', 'search', 'rate', 'knock', 'pickups']; // percentages on top of 1
const AMOUNTS = ['maxHp', 'redraws', 'rare', 'medkits', 'freeCards', 'lastStand', 'crit', 'pierce', 'heal', 'breath', 'fire', 'shock', 'bounce', 'oil', 'chain', 'conduct', 'leech', 'noHearts'];

/** Adds up every card held. gold and today: { cardId: level }. */
export function statsFor(gold, today) {
  const s = { hurt: 1, noise: 1 }, times = [];
  for (const k of SHARES) s[k] = 1;
  for (const k of AMOUNTS) s[k] = 0;
  for (const [id, level] of [...Object.entries(gold), ...Object.entries(today)]) {
    const add = level > 0 && cardById(id)?.stats?.(level);
    if (add) for (const [k, v] of Object.entries(add)) if (k.endsWith('X')) times.push([k.slice(0, -1), v]); else s[k] += v;
  }
  for (const [k, v] of times) s[k] *= v;
  return s;
}

export function refreshStats(day) {
  const { hero } = day;
  day.stats = statsFor(day.gold, { ...day.today, ...Object.fromEntries(Object.keys(day.bursts).map(id => [id, 1])) });
  tuneGuns(day);
  hero.maxHp = 100 + day.stats.maxHp; hero.maxStamina = 100 * day.stats.stamina;
  hero.hp = Math.min(hero.hp, hero.maxHp); hero.stamina = Math.min(hero.stamina, hero.maxStamina);
}

/** The first card comes quickly, then about 18 in a full day. */
export const xpNeeded = level => 14 * level - 2;

export function gainXp(day, xp) {
  day.xp += xp * day.stats.xp * (day.city.xp ?? 1);
  while (day.xp >= xpNeeded(day.level)) { day.xp -= xpNeeded(day.level); day.level++; day.choices.push('level'); }
}

export const held = (day, c) => (c.type === 'weapon' ? Number(day.gun.id === c.id) : (c.type === 'gold' ? day.gold : day.today)[c.id] ?? 0);
/** A card you have never taken, on this day or any before it. */
export const isNew = (day, id) => !day.deck.includes(id);

/** Whether a card would be any use right now, found or not. */
function fits(day, c, taken) {
  if (taken.includes(c.id) || held(day, c) >= c.max || (c.needs && !c.needs.some(id => day.today[id]))) return false;
  // A part is no use once you are on the roof
  if (c.id === 'sparePart' && day.roof) return false;
  return c.type !== 'gun' || (c.gun === day.gun.id && c.step === 1 + CARDS.filter(o => o.gun === c.gun && held(day, o)).length);
}

/** The chance that one choice has a gun in it. Much less once you hold one, so swaps stay rare. */
export const gunChance = (dayNo, armed) => Math.min(GUN_MOST, GUN_STEP * Math.max(0, dayNo - GUN_DAY + 1)) * (armed ? SWAP : 1);

/** The gun in this choice, found before or not, or null. This is the only way a gun is ever offered. */
function luckyGun(day) {
  if (day.rng.next() >= gunChance(day.dayNo, day.gun.id !== 'pistol')) return null;
  const from = CARDS.filter(c => c.type === 'weapon' && c.opens <= day.dayNo && fits(day, c, []));
  return from.length ? day.rng.pick(from) : null;
}

/** The cards you have found, by kind. Guns are left to luckyGun. */
function pools(day, taken) {
  const p = { gold: [], normal: [], rare: [], burst: [], cursed: [] };
  for (const c of CARDS) if (c.type !== 'weapon' && !isNew(day, c.id) && fits(day, c, taken)) p[c.type === 'gun' ? 'normal' : c.rare ? 'rare' : c.type].push(c);
  return p;
}

/** One you have not found yet and that has opened by today, or null. Never a gun. */
function newCard(day, goldAllowed) {
  const from = CARDS.filter(c => c.type !== 'weapon' && isNew(day, c.id) && c.opens <= day.dayNo && fits(day, c, []) && (goldAllowed || c.type !== 'gold'));
  return from.length ? day.rng.pick(from) : null;
}

function rollType(day, goldAllowed) {
  let r = day.rng.next();
  for (const [type, chance] of [['gold', GOLD], ['cursed', CURSED], ['burst', BURST], ['rare', RARE + day.stats.rare]]) {
    if (r < chance) return type === 'gold' && !goldAllowed ? 'normal' : type;
    r -= chance;
  }
  return 'normal';
}

/** One kind of card only: gold for escaping, found or not; normal for Head Start. */
function plainOffer(day, type) {
  const offer = [];
  for (let n = 0; n < 3; n++) { const from = CARDS.filter(c => c.type === type && !c.rare && (type === 'gold' || !isNew(day, c.id)) && fits(day, c, offer)); if (from.length) offer.push(day.rng.pick(from).id); }
  return offer;
}
const offerFor = day => (day.choices[0] === 'escape' ? plainOffer(day, 'gold') : day.choices[0] === 'free' ? plainOffer(day, 'normal') : makeOffer(day));

/** Draws 3 different cards. Only a first draw can be guaranteed gold, so redrawing can lose it. Once you take a gold card there are no more that day, until you escape. A new card is redrawn as another new one. */
export function makeOffer(day, isRedraw = false) {
  const { rng } = day, offer = [], turn = day.offers + (isRedraw ? 0 : 1), had = day.gained.length > 0;
  const sure = !isRedraw && !had && turn === GOLD_TURN && pools(day, []).gold.length ? rng.int(3) : -1;
  // True once this choice can take no more gold
  let gold = had || sure >= 0;
  const fresh = turn % NEW_EVERY === NEW_FIRST ? newCard(day, !gold) : null;
  // Never in the slot promised to gold
  const freshSlot = !fresh ? -1 : sure >= 0 ? (sure + 1 + rng.int(2)) % 3 : rng.int(3);
  if (fresh?.type === 'gold') gold = true;
  const gun = luckyGun(day), gunSlot = gun ? rng.pick([0, 1, 2].filter(n => n !== sure && n !== freshSlot)) : -1;
  for (let slot = 0; slot < 3; slot++) {
    if (slot === freshSlot) { offer.push(fresh.id); continue; }
    if (slot === gunSlot) { offer.push(gun.id); continue; }
    const p = pools(day, offer), want = slot === sure ? 'gold' : rollType(day, !gold);
    const from = [want, 'normal', 'burst', 'rare', 'cursed'].find(t => p[t].length);
    if (!from) continue;
    if (from === 'gold') gold = true;
    offer.push(rng.pick(p[from]).id);
  }
  if (!isRedraw) day.offers++;
  return offer;
}

export const redrawsLeft = day => REDRAWS + day.stats.redraws - day.redrawsUsed;

export function redraw(day) {
  if (day.phase !== 'choice' || day.choices[0] !== 'level' || redrawsLeft(day) <= 0) return false;
  day.redrawsUsed++; day.offer = makeOffer(day, true);
  return true;
}

/** Opens the next waiting choice, or goes back to playing. */
export function nextChoice(day) {
  day.offer = null;
  while (day.choices.length && !day.offer) {
    const offer = offerFor(day);
    if (offer.length) day.offer = offer; else day.choices.shift();
  }
  day.phase = day.offer ? 'choice' : day.escaped ? 'escaped' : 'play';
}

export function skipCard(day) {
  if (day.phase !== 'choice') return;
  day.choices.shift(); nextChoice(day);
}

/** Puts a card into play and makes it count at once. */
function holdCard(day, id) {
  const c = cardById(id), { hero } = day, before = { hp: hero.maxHp, stamina: hero.maxStamina };
  // Two burst guns won't fit in two hands
  if (BURST_GUNS.includes(id)) for (const other of BURST_GUNS) delete day.bursts[other];
  if (isNew(day, id)) { day.deck.push(id); day.fresh.push(id); }
  if (c.type === 'burst') day.bursts[id] = BURST_SECONDS;
  else if (c.type === 'weapon') takeGun(day, id);
  else { const own = c.type === 'gold' ? day.gold : day.today; own[id] = (own[id] ?? 0) + 1; }
  if (c.type === 'gold') day.gained.push(id);
  if (id === 'sparePart') day.parts++;
  refreshStats(day);
  // More maximum health or stamina arrives filled
  hero.hp += Math.max(0, hero.maxHp - before.hp); hero.stamina += Math.max(0, hero.maxStamina - before.stamina);
}

/** The old body's gift: a normal card you held yesterday, or full health if there is none. */
export function returnCard(day) {
  day.oldBody = -1; // its place in the horde goes to someone else, and it gives only once
  const mine = Object.keys(day.yesterday?.cards ?? {}).filter(id => { const c = cardById(id); return c?.type === 'normal' && held(day, c) < c.max; });
  const id = mine.length ? day.rng.pick(mine) : null;
  if (id) holdCard(day, id); else day.hero.hp = day.hero.maxHp;
  day.events.push({ type: 'oldBody', id });
}

export function pickCard(day, id) {
  if (day.phase !== 'choice' || !day.offer.includes(id)) return false;
  const c = cardById(id);
  holdCard(day, id);
  if (c.type === 'gold') day.events.push({ type: 'gold', id, level: day.gold[id] });
  else day.events.push({ type: 'card', id, gun: c.type === 'weapon' });
  day.choices.shift(); nextChoice(day);
  return true;
}

export function stepBursts(day, dt) {
  for (const id of Object.keys(day.bursts)) if ((day.bursts[id] -= dt) <= 0) { delete day.bursts[id]; refreshStats(day); }
}
