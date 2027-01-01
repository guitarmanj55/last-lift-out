// Levelling up, what is offered, and what cards add up to.
import { CARDS, cardById } from '../data/cards.js';
import { BURST_GUNS } from '../data/guns.js';
import { tuneGuns } from './guns.js';

const GOLD = 0.12, CURSED = 0.05, BURST = 0.1, RARE = 0.06, DRY_LIMIT = 3, REDRAWS = 3, BURST_SECONDS = 30;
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

export const xpNeeded = level => 12 * level;

export function gainXp(day, xp) {
  day.xp += xp * day.stats.xp * (day.city.xp ?? 1);
  while (day.xp >= xpNeeded(day.level)) { day.xp -= xpNeeded(day.level); day.level++; day.choices.push('level'); }
}

export const held = (day, c) => (c.type === 'gold' ? day.gold : day.today)[c.id] ?? 0;

function pools(day, taken) {
  const p = { gold: [], normal: [], rare: [], burst: [], cursed: [] };
  for (const c of CARDS) {
    if (taken.includes(c.id) || held(day, c) >= c.max || (c.needs && !c.needs.some(id => day.today[id]))) continue;
    // A part is no use once you are on the roof
    if (c.id === 'sparePart' && day.roof) continue;
    if (c.type === 'gun') { if (c.gun === day.startGun && c.step === 1 + CARDS.filter(o => o.gun === c.gun && held(day, o)).length) p.normal.push(c); }
    else p[c.rare ? 'rare' : c.type].push(c);
  }
  return p;
}

function rollType(day, goldAllowed) {
  let r = day.rng.next();
  for (const [type, chance] of [['gold', GOLD], ['cursed', CURSED], ['burst', BURST], ['rare', RARE + day.stats.rare]]) {
    if (r < chance) return type === 'gold' && !goldAllowed ? 'normal' : type;
    r -= chance;
  }
  return 'normal';
}

/** One kind of card only: gold for escaping, normal for Head Start. */
function plainOffer(day, type) {
  const offer = [];
  for (let n = 0; n < 3; n++) { const from = pools(day, offer)[type].filter(c => c.type === type); if (from.length) offer.push(day.rng.pick(from).id); }
  return offer;
}
const offerFor = day => (day.choices[0] === 'escape' ? plainOffer(day, 'gold') : day.choices[0] === 'free' ? plainOffer(day, 'normal') : makeOffer(day));

/** Draws 3 different cards. Only a first draw can be guaranteed gold, so redrawing can lose it. */
export function makeOffer(day, isRedraw = false) {
  const { rng } = day, offer = [], sure = !isRedraw && (day.goldDry >= DRY_LIMIT || (day.dayNo === 1 && day.offers === 0)) ? rng.int(3) : -1;
  let gold = sure >= 0 && pools(day, []).gold.length > 0;
  for (let slot = 0; slot < 3; slot++) {
    const p = pools(day, offer), want = slot === sure ? 'gold' : rollType(day, !gold);
    const from = [want, 'normal', 'burst', 'rare', 'cursed'].find(t => p[t].length);
    if (!from) break;
    if (from === 'gold') gold = true;
    offer.push(rng.pick(p[from]).id);
  }
  if (!isRedraw) { day.offers++; day.goldDry++; }
  if (gold) day.goldDry = 0;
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
  if (c.type === 'burst') day.bursts[id] = BURST_SECONDS;
  else { const own = c.type === 'gold' ? day.gold : day.today; own[id] = (own[id] ?? 0) + 1; }
  if (c.type === 'gold') day.gained.push(id);
  if (id === 'sparePart') day.parts++;
  refreshStats(day);
  // More maximum health or stamina arrives filled
  hero.hp += Math.max(0, hero.maxHp - before.hp); hero.stamina += Math.max(0, hero.maxStamina - before.stamina);
}

/** The old body's gift: a normal card you held yesterday, or full health if there is none. */
export function returnCard(day) {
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
  else day.events.push({ type: 'card', id });
  day.choices.shift(); nextChoice(day);
  return true;
}

export function stepBursts(day, dt) {
  for (const id of Object.keys(day.bursts)) if ((day.bursts[id] -= dt) <= 0) { delete day.bursts[id]; refreshStats(day); }
}
