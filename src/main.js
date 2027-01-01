// Wiring: the loop, screens and pausing.
import { Sound } from './audio.js';
import { STREET } from './data/street.js';
import { View } from './render/view.js';
import { skipCard } from './rules/cards.js';
import { advance, createDay, takeEvents } from './rules/day.js';
import { frameSeconds } from './timing.js';
import { clock, drawHud } from './ui/hud.js';
import { Controls } from './ui/input.js';

const $ = id => document.getElementById(id);
const portrait = matchMedia('(orientation: portrait)');
const sound = new Sound();

const game = {
  view: new View($('view')), controls: new Controls($('pad'), $('stickL'), $('stickR')),
  day: null, dayNo: 1, last: null, mode: 'menu', slow: 0, debug: null,

  newDay() {
    game.day = createDay({ seed: Date.now() >>> 0, dayNo: game.dayNo, city: STREET });
    game.view.setDay(game.day);
    game.slow = 0; game.controls.release();
  },
  /** menu, play, paused or dead */
  setMode(mode) {
    game.mode = mode;
    for (const id of ['menu', 'paused', 'dead']) $(id).hidden = id !== mode;
    $('hud').hidden = mode !== 'play';
    if (mode !== 'play') game.controls.release();
    sound.pause(mode === 'paused');
    game.debug?.show(mode === 'paused' || mode === 'menu');
  },
  startSound() { sound.start(); },
  pause() { if (game.mode === 'play') game.setMode('paused'); },
};

function react(events) {
  let kills = 0;
  for (const e of events) {
    if (e.type === 'bite') $('hurt').style.opacity = 0.9;
    if (e.type === 'kill') kills++;
    if (e.type === 'boom') game.slow = 0.07;
    if (e.type === 'dead') endDay();
  }
  if (kills > 2 && events.some(e => e.type === 'shot')) game.slow = Math.max(game.slow, 0.05);
}

function endDay() {
  const { t, kills, dayNo } = game.day, was = game.last;
  $('deadTitle').textContent = `Day ${dayNo} is over`;
  $('deadText').textContent = `${clock(t)} survived, ${kills} kills.${was ? ` Yesterday: ${clock(was.t)}, ${was.kills} kills.` : ''}`;
  $('again').textContent = `Start day ${dayNo + 1}`;
  game.last = { t, kills }; game.dayNo = dayNo + 1;
  game.mode = 'falling'; game.controls.release();
  setTimeout(() => { if (game.mode === 'falling') game.setMode('dead'); }, 900);
}

let prev = 0;
function loop(now) {
  requestAnimationFrame(loop);
  const ms = now - prev; prev = now;
  // A hidden or paused game stands still; the time away is never played
  if (ms <= 0 || document.hidden || game.mode === 'paused') return;
  const dt = Math.min(frameSeconds(ms), 4 / 60), { day } = game;
  let simDt = dt;
  if (game.slow > 0) { game.slow -= dt; simDt *= 0.12; }
  if (game.mode === 'play') {
    const input = game.debug?.test ? game.debug.autoplay() : game.controls.read((x, y) => game.view.aimAt(day, x, y));
    advance(day, input, simDt);
    while (day.phase === 'choice') skipCard(day); // until the card screen exists
    // Keep the tap if this frame was too short for a step
    game.controls.swap = input.swap;
    drawHud(day);
  }
  const events = takeEvents(day);
  react(events); sound.play(events);
  game.view.draw(day, events, dt, simDt);
  const hurt = $('hurt'), o = Number(hurt.style.opacity);
  if (o > 0) hurt.style.opacity = Math.max(0, o - dt * 3);
  if (game.mode === 'play') game.debug?.frame(ms);
}

const start = () => { sound.start(); game.newDay(); game.setMode('play'); };
$('play').onclick = start;
$('again').onclick = start;
$('carryOn').onclick = () => { sound.start(); game.setMode('play'); };
$('pauseBtn').onclick = () => game.pause();
$('gunBtn').onclick = () => { game.controls.swap = true; };
document.addEventListener('visibilitychange', () => { if (document.hidden) game.pause(); });
window.addEventListener('blur', () => game.pause());
window.addEventListener('pagehide', () => game.pause());
portrait.addEventListener('change', () => { if (portrait.matches) game.pause(); });
for (const n of ['gesturestart', 'contextmenu', 'dblclick']) document.addEventListener(n, e => e.preventDefault());
document.addEventListener('touchmove', e => e.preventDefault(), { passive: false });

async function openSpeed() {
  const { Debug } = await import('./debug.js');
  game.debug ||= new Debug(game); game.debug.show(true);
  for (const b of document.querySelectorAll('.speed')) b.hidden = true;
}
// Test builds only: remove the Speed test buttons before release
for (const b of document.querySelectorAll('.speed')) b.onclick = openSpeed;
if (new URLSearchParams(location.search).has('debug')) { await openSpeed(); window.debug = game; }
game.newDay(); game.setMode('menu');
requestAnimationFrame(loop);

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch(() => {});
