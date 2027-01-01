// The horde as flat arrays: spawning, steering, crowding, bites and falling bodies.
import { KINDS, ZOMBIES } from '../data/zombies.js';
import { BARREL_R, clearWay, inView, keepInside, nearby, nextStep, outOfCircle, walkable } from './city.js';

export const FREE = 0, ALIVE = 1, DEAD = 2;
export const CAP = 460, HERO_R = 0.38;
const CELL = 1.2, CORPSES = 140, SIGHT = 15, LOST = 62, ALWAYS = 1e9;
// px, pz: where it stood one step ago. burn: seconds left alight. hunt: seconds it keeps coming for you. see: nothing stands between you
const FIELDS = ['px', 'pz', 'x', 'y', 'z', 'vy', 'kx', 'kz', 'yaw', 'hp', 'speed', 'size', 'phase', 'gait', 'lean', 'stun', 'atk', 't', 'flash', 'fall', 'fallTo', 'fallX', 'fallZ', 'seed', 'hunt', 'see', 'burn'];

export function makeHorde(city) {
  const { x0, x1, z0, z1 } = city.bounds, h = { cap: CAP, state: new Uint8Array(CAP), kind: new Uint8Array(CAP), corpses: 0 };
  for (const f of FIELDS) h[f] = new Float32Array(CAP);
  h.gw = Math.ceil((x1 - x0) / CELL) + 3; h.gd = Math.ceil((z1 - z0) / CELL) + 3;
  h.ox = x0 - CELL; h.oz = z0 - CELL;
  h.head = new Int32Array(h.gw * h.gd); h.next = new Int32Array(CAP);
  return h;
}

function freeSlot(h) {
  let oldest = -1;
  for (let i = 0; i < CAP; i++) {
    if (h.state[i] === FREE) return i;
    if (h.state[i] === DEAD && (oldest < 0 || h.t[i] > h.t[oldest])) oldest = i;
  }
  return oldest;
}

/** Places one zombie. Returns its slot, or -1 if every slot is alive. */
export function putZombie(day, kindName, x, z) {
  const h = day.horde, i = freeSlot(h), k = ZOMBIES[kindName], { rng } = day;
  if (i < 0) return -1;
  for (const f of FIELDS) h[f][i] = 0;
  h.state[i] = ALIVE; h.kind[i] = KINDS.indexOf(kindName); h.hunt[i] = ALWAYS;
  h.x[i] = h.px[i] = x; h.z[i] = h.pz[i] = z; h.hp[i] = k.hp; h.speed[i] = rng.range(...k.speed); h.size[i] = rng.range(...k.size);
  h.phase[i] = rng.range(0, 60); h.seed[i] = rng.range(0, 60); h.yaw[i] = rng.range(-3, 3);
  day.alive++;
  return i;
}

/** Stands yesterday's you near where you fell, but never closer than `least` metres to the hero. */
export function placeOldBody(day, near, least) {
  const { hero, city } = day, dx = near.x - hero.x, dz = near.z - hero.z, away = Math.hypot(dx, dz), toward = away > 0.1 ? Math.atan2(dx, dz) : Math.PI / 2;
  for (let n = 0; n < 48; n++) {
    // Straight on past where you fell first, then further and further round
    const a = toward + Math.ceil(n / 2) * (n % 2 ? 1 : -1) * 0.13, r = Math.max(away, least + 0.5), at = { x: hero.x + Math.sin(a) * r, z: hero.z + Math.cos(a) * r };
    for (const c of city.circles) outOfCircle(at, c, c.r + 0.4);
    keepInside(city, at, 0.4);
    if (Math.hypot(at.x - hero.x, at.z - hero.z) < least || !walkable(city, at.x, at.z, 0.3) || day.field.at(at.x, at.z) === 65535) continue;
    day.oldBody = putZombie(day, 'old', at.x, at.z);
    return;
  }
}

/** The giant that carries a part: out of view, but close enough to find you. Returns its slot, or -1. */
export function placeCarrier(day) {
  const { rng, hero, city, field } = day;
  for (let n = 0; n < 60; n++) {
    const x = hero.x + rng.range(-40, 40), z = hero.z + rng.range(-40, 34);
    if (!inView(hero, x, z) && walkable(city, x, z, 0.6) && field.at(x, z) < LOST) return putZombie(day, 'giant', x, z);
  }
  return -1;
}

/** Brings one zombie in: from a dark gap if `doors`, or from somewhere near that you can't see. Returns -1 if no place was found. */
export function spawnZombie(day, doors = true) {
  const { rng, city, hero, field } = day, roll = rng.next(), kind = roll < 0.03 ? 'giant' : roll < 0.03 + (city.runners ?? 0.21) ? 'runner' : 'walker';
  const unaware = city.wander && rng.next() < city.wander(day.t);
  const put = (x, z) => { const i = putZombie(day, kind, x, z); if (i >= 0 && unaware) day.horde.hunt[i] = 0; return i; };
  if (city.doorsOnly || (doors && rng.next() < 0.3)) {
    const near = city.doors.filter(d => { const away = Math.hypot(d.x - hero.x, d.z - hero.z); return away > 9 && away < 36; });
    if (near.length) { const d = rng.pick(near), x = d.x + rng.range(-1, 1), z = d.z + rng.range(-1.5, 1.5); if (walkable(city, x, z, 0.35)) return put(x, z); }
    if (city.doorsOnly) return -1;
  }
  for (let n = 0; n < 40; n++) {
    const x = hero.x + rng.range(-36, 36), z = hero.z + rng.range(-36, 30);
    if (inView(hero, x, z) || Math.hypot(x - hero.x, z - hero.z) < 11 || !walkable(city, x, z, 0.5) || field.at(x, z) > LOST - 8) continue;
    return put(x, z);
  }
  return -1;
}

const turnTo = (from, to, k) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * k;
const p = { x: 0, z: 0 }, next = { x: 0, z: 0 };

export function stepHorde(day, dt, onBite) {
  const h = day.horde, { x, z, state } = h, { hero, city } = day, drag = Math.exp(-7 * dt);
  h.corpses = 0;
  for (let i = 0; i < CAP; i++) {
    if (state[i] === FREE) continue;
    h.t[i] += dt; h.flash[i] = Math.max(0, h.flash[i] - dt * 9);
    h.kx[i] *= drag; h.kz[i] *= drag;
    if (state[i] === DEAD) { h.corpses++; stepCorpse(day, i, dt); } else walk(day, i, dt, onBite);
  }
  separate(h);
  for (let i = 0; i < CAP; i++) {
    if (state[i] !== ALIVE) continue;
    p.x = x[i]; p.z = z[i];
    const r = 0.3 * h.size[i];
    for (const c of nearby(city, p.x, p.z).circles) slideOff(c, c.r + r, dt);
    for (const b of day.barrels) if (!b.gone) slideOff(b, BARREL_R + r, dt);
    outOfCircle(p, hero, 0.5 + 0.3 * h.size[i]);
    keepInside(city, p, r);
    x[i] = p.x; z[i] = p.z;
  }
}

/** Pushed off a round obstacle, a zombie also slips around it instead of sticking behind. */
function slideOff(c, r, dt) {
  if (!outOfCircle(p, c, r)) return;
  const dx = p.x - c.x, dz = p.z - c.z;
  p.x -= dz / r * dt * 0.6; p.z += dx / r * dt * 0.6;
}

function walk(day, i, dt, onBite) {
  const h = day.horde, { hero } = day, kind = ZOMBIES[KINDS[h.kind[i]]];
  let goalX = hero.x, goalZ = hero.z, pace = 1;
  const away = Math.hypot(hero.x - h.x[i], hero.z - h.z[i]);
  // Looking and losing track are checked a few times a second, not every step
  if ((day.tick + i) % 15 === 0) {
    h.see[i] = away < SIGHT && clearWay(day.grid, h.x[i], h.z[i], hero.x, hero.z) ? 1 : 0;
    if (h.see[i]) h.hunt[i] = Math.max(h.hunt[i], 8);
    if (h.kind[i] !== 3 && day.quest?.giant !== i && !inView(hero, h.x[i], h.z[i]) && day.field.at(h.x[i], h.z[i]) > LOST) { h.state[i] = FREE; day.alive--; return; }
  }
  h.hunt[i] -= dt;
  if (h.hunt[i] <= 0) { const a = h.seed[i] + Math.sin(h.t[i] * 0.13 + h.seed[i]) * 2.5; goalX = h.x[i] + Math.sin(a) * 9; goalZ = h.z[i] + Math.cos(a) * 9; pace = 0.35; }
  else if (!h.see[i] && nextStep(day.field, h.x[i], h.z[i], next)) { goalX = next.x; goalZ = next.z; }
  let dx = goalX - h.x[i], dz = goalZ - h.z[i];
  const d = Math.hypot(dx, dz) || 1, near = away;
  dx /= d; dz /= d;
  // A loose wander far away, a straight line up close
  const w = Math.sin(h.t[i] * 0.9 + h.seed[i]) * Math.min(0.6, Math.max(0, (d - 2) / 8)), c = Math.cos(w), s = Math.sin(w);
  const wx = dx * c - dz * s, wz = dx * s + dz * c, reach = 0.72 + 0.35 * h.size[i];
  h.stun[i] -= dt; h.atk[i] -= dt;
  const go = h.stun[i] > 0 || near < reach - 0.1 ? 0 : h.speed[i] * pace;
  h.x[i] += (wx * go + h.kx[i]) * dt; h.z[i] += (wz * go + h.kz[i]) * dt;
  h.yaw[i] = turnTo(h.yaw[i], Math.atan2(wx, wz), Math.min(1, dt * 6));
  h.phase[i] += go * dt * kind.stride;
  const running = h.kind[i] === 1;
  h.gait[i] = go ? (running ? 0.95 : 0.5) : 0.05;
  h.lean[i] = (running ? 0.5 : 0.2) + Math.max(0, h.atk[i] - 0.65) * 1.6 - Math.max(0, h.stun[i]) * 3;
  if (near < reach && h.atk[i] <= 0 && h.stun[i] <= 0) { h.atk[i] = 0.95; onBite(kind.bite, i); }
}

function separate(h) {
  const { x, z, size, state, head, next, gw, gd, ox, oz } = h;
  const col = i => Math.min(gw - 1, Math.max(0, (x[i] - ox) / CELL | 0)), row = i => Math.min(gd - 1, Math.max(0, (z[i] - oz) / CELL | 0));
  head.fill(-1);
  for (let i = 0; i < CAP; i++) if (state[i] === ALIVE) { const c = col(i) + gw * row(i); next[i] = head[c]; head[c] = i; }
  for (let i = 0; i < CAP; i++) {
    if (state[i] !== ALIVE) continue;
    const cx = col(i), cz = row(i);
    for (let gz = Math.max(0, cz - 1); gz <= Math.min(gd - 1, cz + 1); gz++) for (let gx = Math.max(0, cx - 1); gx <= Math.min(gw - 1, cx + 1); gx++) {
      for (let j = head[gx + gw * gz]; j >= 0; j = next[j]) {
        if (j <= i) continue;
        const dx = x[i] - x[j], dz = z[i] - z[j], r = 0.36 * (size[i] + size[j]), d2 = dx * dx + dz * dz;
        if (d2 >= r * r || d2 < 1e-6) continue;
        const d = Math.sqrt(d2), k = (r - d) / d * 0.5;
        x[i] += dx * k; z[i] += dz * k; x[j] -= dx * k; z[j] -= dz * k;
      }
    }
  }
}

function stepCorpse(day, i, dt) {
  const h = day.horde;
  h.vy[i] -= 22 * dt; h.y[i] += h.vy[i] * dt;
  if (h.y[i] <= 0) { h.y[i] = 0; h.vy[i] = h.vy[i] < -5 ? -h.vy[i] * 0.25 : 0; }
  p.x = h.x[i] + h.kx[i] * dt; p.z = h.z[i] + h.kz[i] * dt;
  keepInside(day.city, p, 0.2);
  h.x[i] = p.x; h.z[i] = p.z;
  h.fall[i] += Math.min(h.fallTo[i] - h.fall[i], (h.fallTo[i] > 3 ? 9 : 2 + h.fall[i] * 6) * dt);
  if (h.t[i] > 17) h.state[i] = FREE;
  // Older bodies sink sooner when the street fills up
  else if (h.corpses > CORPSES && h.t[i] > 2 && h.t[i] < 16) h.t[i] = 16;
}
