// Which gun is in your hands, what its cards do to it, and the crates that hold the others.
import { CARDS } from '../data/cards.js';
import { BURST_GUNS, FOUND, GUNS } from '../data/guns.js';
import { makeRng } from './rng.js';

const CRATE_NEAR = 1.5, CARDS_FOR = Object.groupBy(CARDS.filter(c => c.gun), c => c.gun);
const ENDLESS = Object.fromEntries(BURST_GUNS.map(id => [id, { id, ammo: Infinity, reloading: 0 }]));

/** Works out every gun with the cards held for it. Names ending in X multiply, others add. */
export function tuneGuns(day) {
  day.tuned = Object.fromEntries(Object.entries(GUNS).map(([id, g]) => {
    const t = { ...g };
    for (const c of CARDS_FOR[id] ?? []) if (day.today[c.id]) for (const [k, v] of Object.entries(c.with)) if (k.endsWith('X')) t[k.slice(0, -1)] *= v; else t[k] = (t[k] ?? 0) + v;
    t.mag = Math.round(t.mag);
    return [id, t];
  }));
}
export const gunStats = (day, id) => day.tuned[id];

export const burstGun = day => BURST_GUNS.find(id => day.bursts[id]);
/** The gun being held: a burst gun comes before your own. */
export const inHand = day => ENDLESS[burstGun(day)] ?? day.guns[day.gunIx];

export function makeCrates(city, seed, startGun) {
  const rng = makeRng(seed ^ 0x3c6ef372), kinds = FOUND.filter(id => id !== startGun);
  for (let i = kinds.length - 1; i > 0; i--) { const j = rng.int(i + 1); [kinds[i], kinds[j]] = [kinds[j], kinds[i]]; }
  return (city.crates ?? []).map(({ x, z }, i) => ({ x, z, gun: kinds[i % kinds.length], open: false }));
}

/** Puts a found gun in your hands, with what came in its crate. */
export function giveGun(day, id) {
  const { mag, found } = GUNS[id];
  day.guns[1] = { id, ammo: mag, spare: found - mag, reloading: 0 }; day.gunIx = 1;
}

/** An empty found gun is thrown away. */
export function dropGun(day) {
  const { id } = day.guns[1];
  day.guns.length = 1; day.gunIx = 0; day.hero.cool = Math.max(day.hero.cool, 0.2);
  day.events.push({ type: 'dropped', gun: id });
}

export function stepCrates(day) {
  for (const c of day.crates) {
    if (c.open || Math.hypot(c.x - day.hero.x, c.z - day.hero.z) > CRATE_NEAR) continue;
    const mine = day.guns[1];
    c.open = true;
    // Never swaps away a gun you still have bullets for
    if (mine) mine.spare += GUNS[mine.id].found; else giveGun(day, c.gun);
    day.events.push({ type: 'crate', gun: day.guns[1].id, more: Boolean(mine) });
  }
}
