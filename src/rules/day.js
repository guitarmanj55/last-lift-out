// One day in the city. Pure: no screen, clock or Math.random, so tests and the bot can play it.
import { GUNS } from '../data/guns.js';
import { pushOut } from './city.js';
import { assistAim, hurtHero, stepBarrels, stepGuns, swapGun } from './combat.js';
import { ALIVE, HERO_R, makeHorde, spawnZombie, stepHorde } from './horde.js';
import { makeRng } from './rng.js';

export const STEP = 1 / 60;
const MAX_STEPS = 4, WALK = 5, SPRINT = 7.5, DRAIN = 25, RECOVER = 15, WINDED = 25, SPAWN_RATE = 14;

export function createDay({ seed, dayNo = 1, city }) {
  return {
    seed, dayNo, city, rng: makeRng(seed), t: 0, spare: 0, phase: 'play', kills: 0, alive: 0,
    target: null, // a number here overrides the city's own horde size
    spawnBank: 0, events: [],
    hero: { x: city.start.x, z: city.start.z, vx: 0, vz: 0, hp: 100, maxHp: 100, stamina: 100, winded: false, sprinting: false, aim: Math.PI / 2, cool: 0, quiet: 0 },
    guns: ['pistol', 'shotgun'].map(id => ({ id, ammo: GUNS[id].mag, reloading: 0 })), gunIx: 0,
    horde: makeHorde(city),
    barrels: city.barrels.map(b => ({ x: b.x, z: b.z, gone: false, fuse: 0, back: 0 })),
  };
}

/** Runs whole steps for `seconds` of real time. One-tap inputs are used by the first step that runs. */
export function advance(day, input, seconds) {
  day.spare = Math.min(day.spare + seconds, MAX_STEPS * STEP);
  while (day.spare >= STEP - 1e-9) {
    day.spare = Math.max(0, day.spare - STEP);
    stepDay(day, input, STEP);
    input.swap = false;
  }
}

export const takeEvents = day => day.events.splice(0);

export function stepDay(day, input, dt) {
  if (day.phase === 'dead') return;
  day.t += dt;
  moveHero(day, input, dt);
  if (input.swap) swapGun(day);
  stepGuns(day, input.fire && !day.hero.sprinting, dt);
  stepBarrels(day, dt);
  const target = day.target ?? day.city.horde(day.t);
  day.spawnBank = Math.min(8, day.spawnBank + dt * SPAWN_RATE);
  while (day.spawnBank >= 1 && day.alive < target) { day.spawnBank--; if (spawnZombie(day) < 0) break; }
  stepHorde(day, dt, dmg => hurtHero(day, dmg));
}

function moveHero(day, input, dt) {
  const { hero, horde: h } = day, moving = Math.hypot(input.mx, input.mz) > 0.1;
  hero.sprinting = Boolean(input.sprint && moving && !hero.winded && hero.stamina > 0);
  hero.stamina = Math.min(100, Math.max(0, hero.stamina + (hero.sprinting ? -DRAIN : RECOVER) * dt));
  if (hero.stamina === 0) hero.winded = true; else if (hero.stamina >= WINDED) hero.winded = false;

  let crowd = 0;
  for (let i = 0; i < h.cap; i++) if (h.state[i] === ALIVE && Math.abs(h.x[i] - hero.x) < 1.1 && Math.abs(h.z[i] - hero.z) < 1.1) crowd++;
  const top = (hero.sprinting ? SPRINT : WALK) / (1 + Math.min(crowd, 6) * 0.13), k = Math.min(1, dt * 14);
  hero.vx += (input.mx * top - hero.vx) * k; hero.vz += (input.mz * top - hero.vz) * k;
  hero.x += hero.vx * dt; hero.z += hero.vz * dt;
  pushOut(day.city, day.barrels, hero, HERO_R);

  const aim = hero.sprinting ? Math.atan2(hero.vx, hero.vz) : input.aim === null ? null : input.assist === false ? input.aim : assistAim(day, input.aim);
  if (aim !== null) hero.aim += Math.atan2(Math.sin(aim - hero.aim), Math.cos(aim - hero.aim)) * Math.min(1, dt * 24);
}
