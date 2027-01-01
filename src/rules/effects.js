// Fire, oil, shocks and small explosions: what cards add to a hit.
import { KINDS, ZOMBIES } from '../data/zombies.js';
import { hurtZombie } from './combat.js';
import { ALIVE } from './horde.js';

const BURN = 20, BURN_TIME = 4, OIL_LIFE = 20, OIL_LIT = 4, OIL_GAP = 1, OIL_MAX = 48, OIL_REACH = 1.1, OIL_JUMP = 1.7;
const SHOCK_REACH = 4, SHOCK_DMG = 30, SHOCK_STUN = 0.7, SHOCK_COUNT = 2, FUSE = 0.12, CATCH = 0.5;

export const ignite = (day, i) => { if (day.horde.state[i] === ALIVE) day.horde.burn[i] = BURN_TIME; };

/** Something bright touched the ground here. */
export function lightOil(day, x, z, reach) { for (const o of day.oil) if (!o.lit && Math.hypot(o.x - x, o.z - z) < reach) o.lit = OIL_LIT; }

/** `lights`: an even chance to set the nearest zombie alight. Any surer and one spark would burn through every crowd without end.
 *  Goes off a moment later, so a chain runs through a crowd instead of all at once. */
export const blastSoon = (day, x, z, { r, dmg, lights = false }) => day.blasts.push({ x, z, r, dmg, lights, fuse: FUSE });
export const CHAIN = { r: 2.4, dmg: 25, lights: true }, FINISH = { r: 3, dmg: 110 };

/** Jumps from one zombie to the nearest others, further if it stands in a puddle. */
export function shockFrom(day, i) {
  const h = day.horde, x = h.x[i], z = h.z[i], wet = day.stats.conduct && day.city.puddles?.some(p => Math.hypot(p.x - x, p.z - z) < p.r), reach = SHOCK_REACH * (wet ? 2 : 1), to = [];
  for (let n = 0; n < SHOCK_COUNT; n++) {
    let best = reach, k = -1;
    for (let j = 0; j < h.cap; j++) { if (j === i || h.state[j] !== ALIVE || to.includes(j)) continue; const d = Math.hypot(h.x[j] - x, h.z[j] - z); if (d < best) { best = d; k = j; } }
    if (k >= 0) to.push(k);
  }
  if (!to.length) return;
  day.events.push({ type: 'shock', x, z, to: to.map(j => ({ x: h.x[j], z: h.z[j] })) });
  for (const j of to) { const d = Math.hypot(h.x[j] - x, h.z[j] - z) || 1; hurtZombie(day, j, { dmg: SHOCK_DMG * day.stats.dmg, dx: (h.x[j] - x) / d, dz: (h.z[j] - z) / d, knock: 1, stun: SHOCK_STUN }); }
}

function goOff(day, b) {
  const h = day.horde;
  day.events.push({ type: 'blast', x: b.x, z: b.z, r: b.r });
  let near = b.r, next = -1;
  for (let i = 0; i < h.cap; i++) {
    if (h.state[i] !== ALIVE) continue;
    const dx = h.x[i] - b.x, dz = h.z[i] - b.z, d = Math.hypot(dx, dz) || 0.1;
    if (d >= b.r) continue;
    if (d < near) { near = d; next = i; }
    const k = 1 - d / b.r * 0.6;
    hurtZombie(day, i, { dmg: b.dmg * day.stats.dmg * k, dx: dx / d, dz: dz / d, knock: 7 * k, lift: 6 * k });
  }
  if (!b.lights) return;
  if (next >= 0 && day.rng.next() < CATCH) ignite(day, next);
  lightOil(day, b.x, b.z, b.r);
}

export function stepEffects(day, dt) {
  const { hero, horde: h, oil, stats } = day;
  // Only what was waiting: anything this sets off waits its own turn
  for (const b of day.blasts.splice(0)) { b.fuse -= dt; if (b.fuse > 0) day.blasts.push(b); else goOff(day, b); }
  for (let i = 0; i < h.cap; i++) {
    if (h.state[i] !== ALIVE || h.burn[i] <= 0) continue;
    const dmg = BURN * stats.dmg * dt;
    if (h.hp[i] <= dmg) { hurtZombie(day, i, { dmg, dx: -Math.sin(h.yaw[i]), dz: -Math.cos(h.yaw[i]) }); continue; }
    h.hp[i] -= dmg; h.burn[i] -= dt;
    if (stats.leech) hero.hp = Math.min(hero.maxHp, hero.hp + dmg * stats.leech);
  }
  if (stats.oil && hero.sprinting) {
    const last = oil.at(-1);
    if (!last || Math.hypot(last.x - hero.x, last.z - hero.z) > OIL_GAP) { oil.push({ x: hero.x, z: hero.z, t: OIL_LIFE, lit: 0 }); if (oil.length > OIL_MAX) oil.shift(); }
  }
  if (!oil.length) return;
  for (const o of oil) { o.t -= dt; if (o.lit) { o.lit -= dt; if (o.lit <= 0) o.t = 0; } }
  day.oil = oil.filter(o => o.t > 0 || o.lit > 0);
  if (day.tick % 6) return;
  for (const o of day.oil.filter(a => a.lit > 0)) {
    if (o.lit < OIL_LIT - 0.1) lightOil(day, o.x, o.z, OIL_JUMP);
    for (let i = 0; i < h.cap; i++) if (h.state[i] === ALIVE && Math.hypot(h.x[i] - o.x, h.z[i] - o.z) < OIL_REACH) ignite(day, i);
  }
  for (let i = 0; i < h.cap; i++) if (h.state[i] === ALIVE && h.burn[i] > 0) lightOil(day, h.x[i], h.z[i], OIL_REACH);
}

/** The most health this zombie started with. */
export const fullHp = (h, i) => ZOMBIES[KINDS[h.kind[i]]].hp;
