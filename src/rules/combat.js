// Shots, damage and explosions.
import { KINDS, ZOMBIES } from '../data/zombies.js';
import { gainXp, returnCard } from './cards.js';
import { clearWay, rayStop } from './city.js';
import { blastSoon, CHAIN, FINISH, fullHp, ignite, lightOil, shockFrom } from './effects.js';
import { burstGun, dropGun, gunStats, inHand } from './guns.js';
import { dropFrom, hitCar, makeNoise } from './quest.js';
import { ALIVE, DEAD } from './horde.js';

const ASSIST_ANGLE = 0.19, ASSIST_RANGE = 15, ASSIST_PULL = 0.65;
const BOOM_RANGE = 5.4, BARREL_BACK = 14, TOP_UP_AFTER = 1.5, CRIT = 2.5, HOP = 8, SIDE = 0.18;

/** Nudges the aim towards the best near miss. Never takes over. */
export function assistAim(day, aim) {
  const h = day.horde, { hero } = day;
  let best = ASSIST_ANGLE, pull = 0;
  for (let i = 0; i < h.cap; i++) {
    if (h.state[i] !== ALIVE) continue;
    const dx = h.x[i] - hero.x, dz = h.z[i] - hero.z, d = Math.hypot(dx, dz);
    if (d > ASSIST_RANGE) continue;
    const a = Math.atan2(dx, dz) - aim, off = Math.atan2(Math.sin(a), Math.cos(a)), cost = Math.abs(off) + d * 0.006;
    if (cost < best) { best = cost; pull = off; }
  }
  return aim + pull * ASSIST_PULL;
}

/** Returns true if this hit killed it. */
export function hurtZombie(day, i, { dmg, dx, dz, knock = 0, lift = 0, stun = 0.16 }) {
  const h = day.horde;
  if (h.state[i] !== ALIVE) return false;
  const kind = KINDS[h.kind[i]], { steady } = ZOMBIES[kind];
  if (day.stats.leech) day.hero.hp = Math.min(day.hero.maxHp, day.hero.hp + Math.min(dmg, h.hp[i]) * day.stats.leech);
  if (day.oil.length) lightOil(day, h.x[i], h.z[i], 1);
  h.hp[i] -= dmg; h.flash[i] = 1; h.hunt[i] = 1e9; h.stun[i] = Math.max(h.stun[i], stun * steady);
  h.kx[i] += dx * knock * steady; h.kz[i] += dz * knock * steady;
  if (h.hp[i] > 0) { day.events.push({ type: 'hit', x: h.x[i], z: h.z[i], dx, dz }); return false; }
  const up = lift * steady;
  h.state[i] = DEAD; h.t[i] = 0; h.fall[i] = 0.01; h.fallX[i] = dz; h.fallZ[i] = -dx; h.vy[i] = up;
  h.fallTo[i] = Math.PI / 2 + (up > 5 ? Math.PI * 2 : 0);
  day.alive--; day.kills++;
  if (day.credit) day.gunKills[day.credit] = (day.gunKills[day.credit] ?? 0) + 1;
  if (h.burn[i] > 0 && day.stats.chain) blastSoon(day, h.x[i], h.z[i], CHAIN);
  h.burn[i] = 0;
  day.hero.stamina = Math.min(day.hero.maxStamina, day.hero.stamina + day.stats.breath);
  day.points += ZOMBIES[kind].points;
  gainXp(day, ZOMBIES[kind].xp);
  day.events.push({ type: 'kill', kind, x: h.x[i], z: h.z[i], dx, dz, hard: lift > 0, gun: day.credit, count: day.gunKills[day.credit] });
  dropFrom(day, i);
  if (kind === 'old') returnCard(day);
  return true;
}

export function hurtHero(day, dmg) {
  const { hero } = day;
  if (day.phase === 'dead') return;
  hero.hp = Math.max(0, hero.hp - dmg * day.stats.hurt);
  day.events.push({ type: 'bite', dmg });
  if (hero.hp <= 0 && day.stats.lastStand && !day.stood) { day.stood = true; hero.hp = day.stats.lastStand; day.events.push({ type: 'stand' }); }
  if (hero.hp <= 0) { day.phase = 'dead'; day.choices = []; day.offer = null; day.events.push({ type: 'dead' }); }
}

export function swapGun(day) {
  if (day.guns.length < 2 || burstGun(day)) return;
  day.guns[day.gunIx].reloading = 0;
  day.gunIx = (day.gunIx + 1) % day.guns.length;
  day.hero.cool = Math.max(day.hero.cool, 0.2);
  day.events.push({ type: 'swap', gun: day.guns[day.gunIx].id });
}

export function stepGuns(day, firing, dt) {
  const gun = inHand(day), g = gunStats(day, gun.id), { hero } = day, more = gun.spare ?? Infinity;
  hero.cool -= dt; hero.quiet = firing ? 0 : hero.quiet + dt;
  // Topping up gives way to firing; an empty gun has to finish
  if (firing && gun.ammo > 0) gun.reloading = 0;
  if (gun.reloading > 0) {
    gun.reloading -= dt;
    if (gun.reloading <= 0) { const take = Math.min(g.mag - gun.ammo, more); gun.reloading = 0; gun.ammo += take; if (gun.spare !== undefined) gun.spare -= take; }
    return;
  }
  if (firing && hero.cool < 1e-6 && gun.ammo > 0) shoot(day, gun, g);
  if (gun.ammo === 0 && more === 0) dropGun(day);
  else if (more > 0 && (gun.ammo === 0 || (gun.ammo < g.mag && hero.quiet > TOP_UP_AFTER))) { gun.reloading = g.reload / day.stats.reload; day.events.push({ type: 'reload', gun: gun.id }); }
}

function shoot(day, gun, g) {
  const { hero, rng, stats } = day, sx = Math.sin(hero.aim), sz = Math.cos(hero.aim), rays = [];
  const ox = hero.x + sx * 0.3 + sz * 0.1, oz = hero.z + sz * 0.3 - sx * 0.1;
  gun.ammo--; day.shots++; hero.cool = g.every / stats.rate;
  // Only a found gun's own kills count towards starting with it
  day.credit = gun === day.guns[1] ? gun.id : null;
  const spread = g.spread + (g.move && Math.hypot(hero.vx, hero.vz) > 1 ? g.move : 0), volleys = 1 + (g.twin ?? 0) + (g.echo && day.shots % g.echo === 0 ? 1 : 0);
  for (let v = 0; v < volleys; v++) {
    const side = volleys > 1 ? (v - (volleys - 1) / 2) * 2 * SIDE : 0;
    for (let n = 0; n < g.pellets; n++) {
      const a = hero.aim + (g.pellets > 1 ? (n / (g.pellets - 1) - 0.5) * 2 * spread + rng.range(-0.03, 0.03) : rng.range(-spread, spread));
      fly(day, gun, g, { x: ox + sz * side, z: oz - sx * side, dx: Math.sin(a), dz: Math.cos(a) }, rays);
    }
  }
  day.credit = null;
  if (g.pellets > 1) { hero.vx -= sx * 2.2; hero.vz -= sz * 2.2; }
  makeNoise(day, ox, oz, g.noise);
  day.events.push({ type: 'shot', gun: gun.id, wide: g.pellets > 1, x: ox, z: oz, aim: hero.aim, rays });
}

/** One bullet: through zombies, off walls, until something stops it. Adds each straight stretch to `rays`. */
function fly(day, gun, g, { x, z, dx, dz }, rays) {
  const { stats } = day, done = [];
  let left = g.range, gone = 0, passes = g.pierce + stats.pierce, bounces = stats.bounce;
  for (;;) {
    const stop = rayStop(day.city, day.barrels, x, z, dx, dz, left);
    let len = stop.t;
    while (passes > 0) {
      const hit = firstHit(day.horde, x, z, dx, dz, stop.t, done);
      if (hit.i < 0) break;
      done.push(hit.i); passes--;
      const near = g.pellets > 1 ? Math.min(1, Math.max(0.3, 1.25 - (gone + hit.t) / g.range)) : 1;
      const crit = strike(day, hit.i, gun, g, { dx, dz, near });
      if (crit && g.hop) hop(day, hit.i, gun, g, done, rays);
      if (!passes) len = hit.t;
    }
    rays.push({ x, z, dx, dz, len });
    if (!passes || len >= left) return;
    if (stop.barrel) { stop.barrel.fuse ||= 0.05; return; }
    hitCar(day, x + dx * len, z + dz * len);
    if (bounces-- <= 0) return;
    left -= len; gone += len;
    const into = 2 * (dx * stop.nx + dz * stop.nz);
    x += dx * len + stop.nx * 0.02; z += dz * len + stop.nz * 0.02; dx -= into * stop.nx; dz -= into * stop.nz;
  }
}

/** What a bullet does to one zombie, cards and all. Returns true if it was critical. */
function strike(day, i, gun, g, { dx, dz, near }) {
  const { rng, stats } = day, h = day.horde, chance = stats.crit + (g.crit ?? 0), fire = stats.fire + (g.fire ?? 0);
  const crit = Boolean((g.opener && h.hp[i] >= fullHp(h, i)) || (chance && rng.next() < chance)), x = h.x[i], z = h.z[i];
  // Lit before the hit lands, so one that dies of it dies burning
  if (fire && rng.next() < fire) ignite(day, i);
  const killed = hurtZombie(day, i, { dmg: g.dmg * near * stats.dmg * (crit ? CRIT : 1), dx, dz, knock: g.knock * stats.knock, lift: g.lift * near, stun: g.stun });
  if ((stats.shock && rng.next() < stats.shock) || (g.live && day.shots % g.live === 0)) shockFrom(day, i);
  if (crit && g.finish) blastSoon(day, x, z, FINISH);
  if (killed && g.refill) gun.ammo = Math.min(g.mag, gun.ammo + 1);
  return crit;
}

/** A critical hit carries on to the nearest zombie it hasn't touched. */
function hop(day, from, gun, g, done, rays) {
  const h = day.horde, x = h.x[from], z = h.z[from];
  let best = HOP, i = -1;
  for (let k = 0; k < h.cap; k++) { if (h.state[k] !== ALIVE || done.includes(k)) continue; const d = Math.hypot(h.x[k] - x, h.z[k] - z); if (d < best) { best = d; i = k; } }
  if (i < 0 || !clearWay(day.grid, x, z, h.x[i], h.z[i])) return;
  const d = best || 1, dx = (h.x[i] - x) / d, dz = (h.z[i] - z) / d;
  done.push(i); rays.push({ x, z, dx, dz, len: best });
  // Just the once, even if it is critical again
  strike(day, i, gun, g, { dx, dz, near: 1 });
}

function firstHit(h, ox, oz, dx, dz, range, done) {
  let i = -1, t = range;
  for (let k = 0; k < h.cap; k++) {
    if (h.state[k] !== ALIVE) continue;
    const rx = h.x[k] - ox, rz = h.z[k] - oz, along = rx * dx + rz * dz;
    if (along < 0 || along > t || Math.abs(rx * dz - rz * dx) > 0.42 * h.size[k] || done.includes(k)) continue;
    i = k; t = along;
  }
  return { i, t };
}

export function stepBarrels(day, dt) {
  for (const b of day.barrels) {
    if (b.fuse > 0) { b.fuse -= dt; if (b.fuse <= 0) explode(day, b); }
    if (b.gone) { b.back -= dt; if (b.back <= 0 && Math.abs(b.x - day.hero.x) > OUT) b.gone = false; }
  }
}
const OUT = 17;

function explode(day, b) {
  const h = day.horde;
  Object.assign(b, { gone: true, fuse: 0, back: BARREL_BACK });
  day.events.push({ type: 'boom', x: b.x, z: b.z });
  for (let i = 0; i < h.cap; i++) {
    if (h.state[i] !== ALIVE) continue;
    const dx = h.x[i] - b.x, dz = h.z[i] - b.z, d = Math.hypot(dx, dz) || 0.1, k = 1 - d / 6;
    if (d < BOOM_RANGE) hurtZombie(day, i, { dmg: 340 * k, dx: dx / d, dz: dz / d, knock: 15 * k, lift: 11 * k });
  }
  lightOil(day, b.x, b.z, BOOM_RANGE);
  for (const o of day.barrels) if (!o.gone && !o.fuse && Math.hypot(o.x - b.x, o.z - b.z) < 5) o.fuse = 0.16;
  const d = Math.hypot(day.hero.x - b.x, day.hero.z - b.z);
  if (d < 4.2) hurtHero(day, 40 * (1 - d / 5));
}
