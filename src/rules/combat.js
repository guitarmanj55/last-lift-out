// Shots, damage and explosions.
import { GUNS } from '../data/guns.js';
import { KINDS, ZOMBIES } from '../data/zombies.js';
import { gainXp, returnCard } from './cards.js';
import { rayStop } from './city.js';
import { dropFrom, hitCar, makeNoise } from './quest.js';
import { ALIVE, DEAD } from './horde.js';

const ASSIST_ANGLE = 0.19, ASSIST_RANGE = 15, ASSIST_PULL = 0.65;
const BOOM_RANGE = 5.4, BARREL_BACK = 14, TOP_UP_AFTER = 1.5, CRIT = 2.5;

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
export function hurtZombie(day, i, { dmg, dx, dz, knock = 0, lift = 0 }) {
  const h = day.horde;
  if (h.state[i] !== ALIVE) return false;
  const kind = KINDS[h.kind[i]], { steady } = ZOMBIES[kind];
  h.hp[i] -= dmg; h.flash[i] = 1; h.hunt[i] = 1e9; h.stun[i] = Math.max(h.stun[i], 0.16 * steady);
  h.kx[i] += dx * knock * steady; h.kz[i] += dz * knock * steady;
  if (h.hp[i] > 0) { day.events.push({ type: 'hit', x: h.x[i], z: h.z[i], dx, dz }); return false; }
  const up = lift * steady;
  h.state[i] = DEAD; h.t[i] = 0; h.fall[i] = 0.01; h.fallX[i] = dz; h.fallZ[i] = -dx; h.vy[i] = up;
  h.fallTo[i] = Math.PI / 2 + (up > 5 ? Math.PI * 2 : 0);
  day.alive--; day.kills++;
  day.hero.stamina = Math.min(day.hero.maxStamina, day.hero.stamina + day.stats.breath);
  day.points += ZOMBIES[kind].points;
  gainXp(day, ZOMBIES[kind].xp);
  day.events.push({ type: 'kill', kind, x: h.x[i], z: h.z[i], dx, dz, hard: lift > 0 });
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
  day.guns[day.gunIx].reloading = 0;
  day.gunIx = (day.gunIx + 1) % day.guns.length;
  day.hero.cool = Math.max(day.hero.cool, 0.2);
  day.events.push({ type: 'swap', gun: day.guns[day.gunIx].id });
}

export function stepGuns(day, firing, dt) {
  const gun = day.guns[day.gunIx], g = GUNS[gun.id], { hero } = day;
  hero.cool -= dt; hero.quiet = firing ? 0 : hero.quiet + dt;
  // Topping up gives way to firing; an empty gun has to finish
  if (firing && gun.ammo > 0) gun.reloading = 0;
  if (gun.reloading > 0) {
    gun.reloading -= dt;
    if (gun.reloading <= 0) { gun.reloading = 0; gun.ammo = g.mag; }
    return;
  }
  if (firing && hero.cool <= 0 && gun.ammo > 0) shoot(day, gun, g);
  if (gun.ammo === 0 || (gun.ammo < g.mag && hero.quiet > TOP_UP_AFTER)) { gun.reloading = g.reload / day.stats.reload; day.events.push({ type: 'reload', gun: gun.id }); }
}

function shoot(day, gun, g) {
  const { hero, rng, stats } = day, h = day.horde, sx = Math.sin(hero.aim), sz = Math.cos(hero.aim);
  const ox = hero.x + sx * 0.3 + sz * 0.1, oz = hero.z + sz * 0.3 - sx * 0.1, rays = [];
  gun.ammo--; hero.cool = g.every / stats.rate;
  const pierce = g.pierce + stats.pierce;
  for (let n = 0; n < g.pellets; n++) {
    const a = hero.aim + (g.pellets > 1 ? (n / (g.pellets - 1) - 0.5) * 2 * g.spread + rng.range(-0.03, 0.03) : rng.range(-g.spread, g.spread));
    const dx = Math.sin(a), dz = Math.cos(a), stop = rayStop(day.city, day.barrels, ox, oz, dx, dz, g.range), done = [];
    let len = stop.t, blocked = false;
    for (let k = 0; k < pierce; k++) {
      const hit = firstHit(h, ox, oz, dx, dz, len, done);
      if (hit.i < 0) break;
      done.push(hit.i);
      const near = g.pellets > 1 ? Math.min(1, Math.max(0.3, 1.25 - hit.t / g.range)) : 1;
      hurtZombie(day, hit.i, { dmg: g.dmg * near * stats.dmg * (stats.crit && rng.next() < stats.crit ? CRIT : 1), dx, dz, knock: g.knock * stats.knock, lift: g.lift * near });
      if (k === pierce - 1) { len = hit.t; blocked = true; }
    }
    if (stop.barrel && !blocked && !stop.barrel.fuse) stop.barrel.fuse = 0.05;
    if (!blocked && !stop.barrel && len < g.range) hitCar(day, ox + dx * len, oz + dz * len);
    rays.push({ dx, dz, len });
  }
  if (g.pellets > 1) { hero.vx -= sx * 2.2; hero.vz -= sz * 2.2; }
  makeNoise(day, ox, oz, g.noise);
  day.events.push({ type: 'shot', gun: gun.id, x: ox, z: oz, aim: hero.aim, rays });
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
  for (const o of day.barrels) if (!o.gone && !o.fuse && Math.hypot(o.x - b.x, o.z - b.z) < 5) o.fuse = 0.16;
  const d = Math.hypot(day.hero.x - b.x, day.hero.z - b.z);
  if (d < 4.2) hurtHero(day, 40 * (1 - d / 5));
}
