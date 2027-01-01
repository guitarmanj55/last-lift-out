// Which gun is in your hands, and what its cards do to it. Every gun has endless ammo, but reloads.
import { CARDS } from '../data/cards.js';
import { BURST_GUNS, GUNS } from '../data/guns.js';

const SWAP_TIME = 0.2, CARDS_FOR = Object.groupBy(CARDS.filter(c => c.gun), c => c.gun);
const BURST_HELD = Object.fromEntries(BURST_GUNS.map(id => [id, { id, ammo: Infinity, reloading: 0 }]));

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
export const inHand = day => BURST_HELD[burstGun(day)] ?? day.gun;

export const loaded = id => ({ id, ammo: GUNS[id].mag, reloading: 0 });

/** Yours for the rest of the day, in place of the gun you had. */
export function takeGun(day, id) {
  day.gun = { ...loaded(id), ammo: gunStats(day, id).mag };
  day.hero.cool = Math.max(day.hero.cool, SWAP_TIME);
}
