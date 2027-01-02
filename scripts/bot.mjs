// A computer player for balancing. It plays whole lives through the real save file, day after day, until it escapes.
//   node scripts/bot.mjs --days 300 --habit mixed     gold (always), today (never), mixed (every other one)
//   --wait 240   stays on the streets this many seconds before taking the lift
//   --jobs 3     how many to run side by side
//   --seed 1     first life; each life uses its own
//   --level 2    single days at this level in every gold card, instead of lives
//   --give id    starts each of those days holding this card
//   --gun id     gun in hand at the start of those days
import { fork } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { CARDS, cardById } from '../src/data/cards.js';
import { DOWNTOWN } from '../src/data/downtown.js';
import { isNew, pickCard, refreshStats } from '../src/rules/cards.js';
import { clearWay, nextStep, pathField } from '../src/rules/city.js';
import { createDay, STEP, stepDay } from '../src/rules/day.js';
import { ALIVE } from '../src/rules/horde.js';
import { working } from '../src/rules/quest.js';
import { makeRng } from '../src/rules/rng.js';
import { dayResult } from '../src/rules/score.js';
import { openSave } from '../src/save.js';

const WAIT = 240, SIGHT = 13, CLOSE = 3.2, LONGEST = 900, THINK = 3;
const GOLD = CARDS.filter(c => c.type === 'gold');
const PATROL = [[-52, 28], [-52, -9], [0, -9], [0, 28]].map(([x, z]) => ({ x, z }));
const total = gold => Object.values(gold).reduce((a, b) => a + b, 0);

/** Which of the offered cards this habit takes. Anyone swaps the pistol for a real gun, and takes a new card when they see one. Other cards for today are drawn at random, so no favourite skews the results. */
export function chooseCard(day, habit, rng) {
  const gold = day.offer.filter(id => cardById(id).type === 'gold'), rest = day.offer.filter(id => cardById(id).type !== 'gold');
  const wants = habit === 'gold' || (habit === 'mixed' && day.gained.length <= (day.passedGold ?? 0));
  if (gold.length && (wants || !rest.length)) return rng.pick(gold);
  if (gold.length) day.passedGold = (day.passedGold ?? 0) + 1;
  const gun = day.gun?.id === 'pistol' && rest.find(id => cardById(id).type === 'weapon'), fresh = day.deck && rest.find(id => isNew(day, id));
  return gun || fresh || rng.pick(rest);
}

function nearest(hero, list) {
  let best = null, least = Infinity;
  for (const o of list) { const d = Math.hypot(o.x - hero.x, o.z - hero.z); if (d < least) { least = d; best = o; } }
  return best;
}

/** Where to go next: parts, then around the block until it's time for the lift. */
function findGoal(day, wait) {
  const { hero, quest: q } = day;
  if (day.parts >= 4) return day.t < wait ? PATROL[Math.floor(day.t / 12) % 4] : day.city.tower;
  return nearest(hero, [...q.drops.filter(o => o.kind === 'part'), ...q.hides.filter(o => !o.done), ...(q.van?.open && !q.van.done ? [q.van] : [])]) ?? day.city.tower;
}

/** Looks around and sets the sticks: shoot the nearest zombie in sight, and back off when they get close. */
function think(day, mind, input, wait) {
  const { hero, horde: h } = day;
  if (!day.roof && mind.looks++ % 10 === 0) {
    const goal = findGoal(day, wait);
    if (goal !== mind.goal) { mind.goal = goal; mind.way = pathField(day.grid, goal.x, goal.z, mind.way); }
  }
  let best = SIGHT, aim = null, mx = 0, mz = 0, close = 0;
  for (let i = 0; i < h.cap; i++) {
    if (h.state[i] !== ALIVE) continue;
    const dx = h.x[i] - hero.x, dz = h.z[i] - hero.z, away = Math.hypot(dx, dz);
    if (away < CLOSE) { mx -= dx / away; mz -= dz / away; close++; }
    if (away < best && clearWay(day.grid, hero.x, hero.z, h.x[i], h.z[i])) { best = away; aim = Math.atan2(dx, dz); }
  }
  if (!close && day.roof) { mx = day.city.start.x + Math.sin(day.t / 2) * 6 - hero.x; mz = Math.cos(day.t / 2) * 5 - hero.z; }
  else if (!close && !working(day)) {
    const { goal, next } = mind;
    if (Math.hypot(goal.x - hero.x, goal.z - hero.z) < 3) { mx = goal.x - hero.x; mz = goal.z - hero.z; }
    else if (nextStep(mind.way, hero.x, hero.z, next)) { mx = next.x - hero.x; mz = next.z - hero.z; }
  }
  const l = Math.hypot(mx, mz) || 1;
  Object.assign(input, { mx: mx / l, mz: mz / l, aim, fire: aim !== null, sprint: aim === null, heal: hero.hp < 35 });
}

/** Plays one day to its end. `still`: the longest it stood in one place with nothing to do. */
export function playDay({ seed, dayNo = 5, gold = {}, deck, gun = 'pistol', yesterday = null, habit = 'mixed', wait = WAIT, give = null }) {
  const day = createDay({ seed, dayNo, city: DOWNTOWN, gold, deck, gun, yesterday }), rng = makeRng(seed ^ 0x51ed270b), { hero } = day;
  if (give) { day.today[give] = 1; refreshStats(day); }
  const input = { mx: 0, mz: 0, aim: null, fire: false, sprint: false, heal: false, assist: true }, mind = { looks: 0, goal: null, way: null, next: {} };
  const at = { x: hero.x, z: hero.z, t: 0 }, broken = new Set();
  let still = 0, roofAt = null, onRoof = null, steps = 0;
  while (day.phase !== 'dead' && day.phase !== 'escaped' && day.t < LONGEST) {
    if (day.phase === 'choice') { pickCard(day, chooseCard(day, habit, rng)); continue; }
    if (steps++ % THINK === 0) think(day, mind, input, wait);
    stepDay(day, input, STEP); day.events.length = 0;
    for (const k of ['x', 'z', 'hp', 'stamina']) if (!Number.isFinite(hero[k])) broken.add(k);
    if (broken.size) break;
    if (day.roof && roofAt === null) { roofAt = day.t; onRoof = { ...day.today }; }
    if (Math.hypot(hero.x - at.x, hero.z - at.z) > 1.5 || working(day) || input.fire) Object.assign(at, { x: hero.x, z: hero.z, t: day.t });
    still = Math.max(still, day.t - at.t);
  }
  const result = dayResult(day);
  return { seed, dayNo, ended: day.phase === 'dead' || day.phase === 'escaped', broken: [...broken], still, roofAt, onRoof, level: day.level, t: day.t, kills: day.kills, score: result.score, escaped: day.escaped, gained: day.gained.length, cards: { ...day.today }, goldBefore: total(gold), gainedIds: day.gained, fresh: day.fresh, deckSize: day.deck.length, gun: day.gun.id, result };
}

/** Plays day after day, keeping gold, found cards and the old body, until the first escape or `most` days. */
export function playLife({ seed, habit, wait, most = 30 }) {
  const kept = new Map(), save = openSave({ getItem: k => kept.get(k) ?? null, setItem: (k, v) => { kept.set(k, v); }, removeItem: k => { kept.delete(k); } }), days = [];
  while (days.length < most) {
    const { dayNo, gold, city } = save.data;
    const day = playDay({ seed: seed * 1000 + dayNo, dayNo, gold, deck: save.deck, yesterday: city.downtown.yesterday, habit, wait });
    for (const id of day.gainedIds) save.addGold(id);
    for (const id of day.fresh) save.addCard(id);
    save.endDay(day.result); days.push(day);
    if (day.escaped) break;
  }
  return { days, escapedOn: days.at(-1).escaped ? days.length : null };
}

const upward = (a, b) => (a === b ? 0 : a < b ? -1 : 1); // a - b breaks on two lives that never escaped
const middle = list => { const s = [...list].sort(upward); return s.length ? s[Math.floor(s.length / 2)] : NaN; };
const mean = list => list.reduce((a, b) => a + b, 0) / (list.length || 1);
const clock = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
const share = list => (list.length ? `${Math.round(100 * mean(list.map(d => d.escaped ? 1 : 0)))}%` : '-');

function report(days, lives, { habit, secs, cards }) {
  const roof = days.filter(d => d.roofAt !== null), long = days.filter(d => d.t >= 420);
  console.log(`${habit}: ${days.length} days in ${Math.round(secs)}s, level ${mean(days.map(d => d.level)).toFixed(1)}, lasted ${clock(mean(days.map(d => d.t)))}, reached the roof ${Math.round(100 * roof.length / days.length)}%, escaped ${share(days)} (${share(roof)} of roofs)`);
  if (long.length) console.log(`  days of 7 minutes or more: ${long.length}, level ${mean(long.map(d => d.level)).toFixed(1)}`);
  if (lives.length) {
    const on = lives.map(l => l.escapedOn ?? Infinity), last = lives.map(l => l.days.at(-1));
    console.log(`  first escape: day ${middle(on)} in the middle of ${lives.length} lives (${[...on].sort(upward).map(d => d === Infinity ? 'never' : d).join(' ')}), with ${mean(last.map(d => d.goldBefore)).toFixed(0)} of ${GOLD.reduce((a, c) => a + c.max, 0)} gold levels`);
  }
  // How a life unfolds: a deck that grows, and days that last longer
  if (lives.length) for (const n of [1, 2, 3, 5, 8, 12, 16, 20]) {
    const on = days.filter(d => d.dayNo === n);
    if (on.length) console.log(`  day ${n}: ${on.length} played, lasted ${clock(mean(on.map(d => d.t)))}, level ${mean(on.map(d => d.level)).toFixed(1)}, ${mean(on.map(d => d.fresh.length)).toFixed(1)} new, ${mean(on.map(d => d.deckSize)).toFixed(0)} of ${CARDS.length} cards, ended with another gun ${Math.round(100 * mean(on.map(d => Number(d.gun !== 'pistol'))))}%`);
  }
  if (!cards) return;
  // Only days that reached the roof, by the cards held on arrival: otherwise long days look good because they collect more cards
  const rows = CARDS.filter(c => c.type !== 'gold').map(c => { const held = roof.filter(d => d.onRoof[c.id]), not = roof.filter(d => !d.onRoof[c.id]); return { id: c.id, n: held.length, gap: mean(held.map(d => d.escaped ? 1 : 0)) - mean(not.map(d => d.escaped ? 1 : 0)) }; }).filter(r => r.n >= 8).sort((a, b) => b.gap - a.gap);
  console.log(`  escapes from the roof with a card against without: ${rows.map(r => `${r.id} ${r.gap > 0 ? '+' : ''}${Math.round(100 * r.gap)} (${r.n})`).join(', ')}`);
}

const me = fileURLToPath(import.meta.url);
if (process.argv[1] === me) {
  const args = { days: 60, habit: 'mixed', wait: WAIT, jobs: 3, seed: 1, most: 30 };
  for (let i = 2; i < process.argv.length; i += 2) { const v = process.argv[i + 1]; args[process.argv[i].replace(/^--/, '')] = Number.isNaN(Number(v)) ? v : Number(v); }
  if (process.send) {
    process.on('message', n => {
      const gold = Object.fromEntries(GOLD.map(c => [c.id, Math.min(c.max, args.level ?? 0)]));
      process.send(args.level === undefined ? { life: playLife({ seed: n, habit: args.habit, wait: args.wait, most: args.most }) } : { day: playDay({ seed: n, gold, habit: args.habit, wait: args.wait, give: args.give, gun: args.gun }) });
    });
  } else {
    const days = [], lives = [], start = performance.now(); let next = args.seed;
    const secs = () => (performance.now() - start) / 1000, more = () => days.length < args.days && (!args.secs || secs() < args.secs);
    await Promise.all(Array.from({ length: args.jobs }, () => new Promise(done => {
      const w = fork(me, process.argv.slice(2));
      w.on('message', m => {
        if (m.life) { lives.push(m.life); days.push(...m.life.days); } else days.push(m.day);
        if (more()) w.send(next++); else { w.kill(); done(); }
      });
      w.send(next++);
    })));
    report(days, lives, { habit: args.give ? `${args.habit} with ${args.give}` : args.habit, secs: secs(), cards: days.length >= 40 });
  }
}
