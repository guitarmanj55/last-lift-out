// A day in progress as plain data, so it can be carried on after the phone closes the game.
import { cardById } from '../data/cards.js';
import { ALL_GUNS } from '../data/guns.js';
import { refreshStats } from './cards.js';
import { createDay, findWays } from './day.js';
import { ALIVE, placeOldBody, spawnZombie } from './horde.js';
import { toRoof } from './quest.js';
import { makeRng } from './rng.js';

const COPY = ['seed', 'dayNo', 't', 'phase', 'kills', 'points', 'parts', 'roof', 'escaped', 'stood', 'quest', 'gained', 'today', 'bursts', 'level', 'xp', 'choices', 'offer', 'offers', 'redrawsUsed', 'gun', 'fresh'];
const HERO = ['x', 'z', 'aim', 'hp', 'stamina', 'winded'];
const NUMBERS = ['seed', 'dayNo', 't', 'kills', 'points', 'parts', 'level', 'xp', 'offers', 'redrawsUsed', 'rng'];
const AWAY = 14;
const copyOf = (from, keys) => Object.fromEntries(keys.map(k => [k, structuredClone(from[k])]));

export function snapshotDay(day) {
  const { horde: h, oldBody: i } = day;
  return {
    ...copyOf(day, COPY), rng: day.rng.state, hero: copyOf(day.hero, HERO), barrels: day.barrels.map(b => ({ gone: b.gone, back: b.back })),
    oldBody: i >= 0 && h.state[i] === ALIVE ? { x: h.x[i], z: h.z[i] } : null,
  };
}

const sound = s => Boolean(s && s.hero && NUMBERS.every(k => Number.isFinite(s[k])) && ['x', 'z', 'aim', 'hp', 'stamina'].every(k => Number.isFinite(s.hero[k])) && s.hero.hp > 0
  && ['gained', 'fresh', 'choices', 'barrels'].every(k => Array.isArray(s[k])) && s.today && s.bursts && ALL_GUNS.includes(s.gun?.id) && Number.isFinite(s.gun.ammo) && Number.isFinite(s.gun.reloading)
  && (s.phase === 'play' || (s.phase === 'escaped' && s.escaped === true) || (s.phase === 'choice' && Array.isArray(s.offer) && s.offer.length && s.offer.every(cardById))));

const searchable = (q, city) => Boolean(q) && ['clock', 'roofClock', 'search', 'searching', 'medkits'].every(k => Number.isFinite(q[k])) && ['hides', 'drops', 'alarms'].every(k => Array.isArray(q[k])) && q.hides.length === city.hides.length && (!q.van || ['x', 'z', 'work', 'next'].every(k => Number.isFinite(q.van[k])));

/** `given` is what createDay needs besides the snapshot: city, gold, deck, yesterday. Returns null if the snapshot can't be used. */
export function restoreDay(snap, given) {
  try { return rebuild(snap, given); } catch { return null; }
}

function rebuild(snap, given) {
  const s = structuredClone({ gained: [], fresh: [], roof: false, escaped: false, stood: false, ...snap });
  // From when guns came from crates: keep the one in your hands
  if (!s.gun && Array.isArray(s.guns)) { const { id, ammo, reloading } = s.guns[s.gunIx] ?? {}; s.gun = { id, ammo, reloading }; }
  // A day from before there was anything to search can't be finished
  if (!sound(s) || (given.city.hides && !searchable(s.quest, given.city))) return null;
  const day = createDay({ ...given, seed: s.seed, dayNo: s.dayNo, body: null }), { hero } = day;
  // From when a giant carried the spare part: the van takes its place, unless that part is already won
  if (s.quest && s.quest.van === undefined) { const { giant, giantCame, ...rest } = s.quest, { van } = day.quest; s.quest = { ...rest, van: van && { ...van, open: Boolean(giantCame), done: Boolean(giantCame) && !(giant >= 0) } }; }
  Object.assign(day, copyOf(s, COPY)); Object.assign(hero, s.hero, { px: s.hero.x, pz: s.hero.z, pAim: s.hero.aim });
  s.barrels.forEach((b, i) => { if (day.barrels[i]) Object.assign(day.barrels[i], b); });
  const { drops, alarms } = day.quest ?? {};
  if (s.roof) { toRoof(day); Object.assign(day.quest, { drops, alarms }); }
  refreshStats(day); findWays(day);
  // The new horde has its own dice, so the cards still to come are the same as before
  day.rng = makeRng(s.rng ^ 0x5bd1e995);
  if (s.oldBody) placeOldBody(day, s.oldBody, AWAY);
  const size = day.city.horde(day.t, day);
  for (let n = 0; n < size * 3 && day.alive < size; n++) spawnZombie(day, false);
  day.rng = makeRng(0); day.rng.state = s.rng >>> 0;
  return day;
}
