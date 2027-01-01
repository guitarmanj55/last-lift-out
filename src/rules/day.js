// One day in the city. Pure: no screen, clock or Math.random, so tests and the bot can play it.
import { GUNS } from '../data/guns.js';
import { nextChoice, refreshStats, stepBursts } from './cards.js';
import { layOut, makeGrid, pathField, pushOut } from './city.js';
import { assistAim, hurtHero, stepBarrels, stepGuns, swapGun } from './combat.js';
import { stepEffects } from './effects.js';
import { makeCrates, stepCrates } from './guns.js';
import { ALIVE, HERO_R, makeHorde, placeOldBody, spawnZombie, stepHorde } from './horde.js';
import { makeQuest, stepQuest, useMedkit } from './quest.js';
import { makeRng } from './rng.js';

export const STEP = 1 / 60;
const turnBy = (from, to) => Math.atan2(Math.sin(to - from), Math.cos(to - from));
const MAX_STEPS = 4, WALK = 5, SPRINT = 7.5, DRAIN = 25, RECOVER = 15, WINDED = 25, SPAWN_RATE = 14, BODY_AWAY = 25, FIELD_EVERY = 15;

export function createDay({ seed, dayNo = 1, city: streets, gold = {}, gun = 'pistol', yesterday = null, body = yesterday?.fellAt }) {
  // The day's wrecks and crates have their own dice, so they can be laid out again from the seed alone
  const city = layOut(streets, makeRng(seed ^ 0x2c1b3c6d));
  const day = {
    seed, dayNo, city, rng: makeRng(seed), t: 0, spare: 0, phase: 'play', kills: 0, alive: 0,
    target: null, // a number here overrides the city's own horde size
    points: 0, parts: 0, roof: false, escaped: false, gained: [],
    yesterday, oldBody: -1, // only to bring back the body, and one of its cards
    spawnBank: 0, events: [], tick: 0, grid: makeGrid(city), field: null,
    gold: { ...gold }, today: {}, bursts: {}, startGun: gun,
    stood: false, level: 1, xp: 0, choices: [], offer: null, offers: 0, goldDry: 0, redrawsUsed: 0,
    hero: { x: city.start.x, z: city.start.z, px: city.start.x, pz: city.start.z, pAim: Math.PI / 2, vx: 0, vz: 0, hp: 100, maxHp: 100, stamina: 100, maxStamina: 100, winded: false, sprinting: false, aim: Math.PI / 2, cool: 0, quiet: 0 },
    // Yours, and perhaps a found one. Only a found gun has `spare` bullets; yours never runs out
    guns: [{ id: gun, ammo: GUNS[gun].mag, reloading: 0 }], gunIx: 0, shots: 0, crates: makeCrates(city, seed, gun),
    gunKills: {}, credit: null, // kills with each found gun; credit: the found gun firing right now
    oil: [], blasts: [],
    horde: makeHorde(city),
    barrels: city.barrels.map(b => ({ x: b.x, z: b.z, gone: false, fuse: 0, back: 0 })),
  };
  refreshStats(day);
  day.findWays = () => findWays(day);
  day.quest = makeQuest(city, seed, day.stats.medkits);
  // Head Start's free cards wait for you at the start
  if (day.quest) for (let n = 0; n < day.stats.freeCards; n++) day.choices.push('free');
  day.hero.hp = day.hero.maxHp; day.hero.stamina = day.hero.maxStamina;
  findWays(day);
  if (body) placeOldBody(day, body, BODY_AWAY);
  return day;
}

/** Works out the way to the hero from everywhere. */
export const findWays = day => { day.field = pathField(day.grid, day.hero.x, day.hero.z, day.field); };

/** Runs whole steps for `seconds` of real time. One-tap inputs are used by the first step that runs. */
export function advance(day, input, seconds) {
  day.spare = Math.min(day.spare + seconds, MAX_STEPS * STEP);
  while (day.spare >= STEP - 1e-9) {
    day.spare = Math.max(0, day.spare - STEP);
    stepDay(day, input, STEP);
    input.swap = input.heal = false;
  }
}

/** Where to draw things: carried on past the last whole step by the time left over, so uneven frames still glide. */
export function seenHero(day) {
  const { hero } = day, k = day.spare / STEP;
  return { x: hero.x + (hero.x - hero.px) * k, z: hero.z + (hero.z - hero.pz) * k, aim: hero.aim + turnBy(hero.pAim, hero.aim) * k * 0.6 };
}
export function seenZombie(day, i, out = {}) {
  const h = day.horde, k = day.spare / STEP;
  out.x = h.x[i] + (h.x[i] - h.px[i]) * k; out.z = h.z[i] + (h.z[i] - h.pz[i]) * k;
  return out;
}

export const takeEvents = day => day.events.splice(0);

export function stepDay(day, input, dt) {
  if (day.phase !== 'play') return;
  const { hero, horde } = day;
  day.t += dt; day.tick++;
  if (day.tick % FIELD_EVERY === 0) findWays(day);
  hero.px = hero.x; hero.pz = hero.z; hero.pAim = hero.aim; horde.px.set(horde.x); horde.pz.set(horde.z);
  stepBursts(day, dt);
  if (day.stats.heal) hero.hp = Math.min(hero.maxHp, hero.hp + day.stats.heal * dt);
  moveHero(day, input, dt);
  if (input.swap) swapGun(day);
  if (input.heal) useMedkit(day);
  stepGuns(day, input.fire, dt);
  stepBarrels(day, dt); stepEffects(day, dt); stepCrates(day);
  const target = day.target ?? day.city.horde(day.t, day);
  day.spawnBank = Math.min(8, day.spawnBank + dt * SPAWN_RATE);
  while (day.spawnBank >= 1 && day.alive < target) { day.spawnBank--; if (spawnZombie(day) < 0) break; }
  stepHorde(day, dt, dmg => hurtHero(day, dmg));
  stepQuest(day, dt);
  if (day.phase === 'play' && day.choices.length) { nextChoice(day); if (day.offer) day.events.push({ type: 'level', level: day.level }); }
}

function moveHero(day, input, dt) {
  const { hero, horde: h } = day, moving = Math.hypot(input.mx, input.mz) > 0.1;
  hero.sprinting = Boolean(input.sprint && !input.fire && moving && !hero.winded && hero.stamina > 0);
  hero.stamina = Math.min(hero.maxStamina, Math.max(0, hero.stamina + (hero.sprinting ? -DRAIN : RECOVER) * dt));
  if (hero.stamina === 0) hero.winded = true; else if (hero.stamina >= WINDED) hero.winded = false;

  let crowd = 0;
  for (let i = 0; i < h.cap; i++) if (h.state[i] === ALIVE && Math.abs(h.x[i] - hero.x) < 1.1 && Math.abs(h.z[i] - hero.z) < 1.1) crowd++;
  const top = (hero.sprinting ? SPRINT : WALK) * day.stats.speed / (1 + Math.min(crowd, 6) * 0.13), k = Math.min(1, dt * 14);
  hero.vx += (input.mx * top - hero.vx) * k; hero.vz += (input.mz * top - hero.vz) * k;
  hero.x += hero.vx * dt; hero.z += hero.vz * dt;
  pushOut(day.city, day.barrels, hero, HERO_R);

  const aim = hero.sprinting ? Math.atan2(hero.vx, hero.vz) : input.aim === null ? null : input.assist === false ? input.aim : assistAim(day, input.aim);
  if (aim !== null) hero.aim += turnBy(hero.aim, aim) * Math.min(1, dt * 24);
}
