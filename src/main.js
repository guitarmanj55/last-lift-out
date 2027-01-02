// Wiring: the loop, screens and pausing.
import { Sound } from './audio.js';
import { DOWNTOWN } from './data/downtown.js';
import { View } from './render/view.js';
import { skipCard } from './rules/cards.js';
import { advance, createDay, takeEvents } from './rules/day.js';
import { restoreDay, snapshotDay } from './rules/resume.js';
import { dayResult, newRecords, scoreOf } from './rules/score.js';
import { openSave } from './save.js';
import { frameSeconds } from './timing.js';
import { Choice } from './ui/choice.js';
import { drawCollection, readTile, turnShelf } from './ui/collection.js';
import { cardById } from './data/cards.js';
import { Doors } from './ui/doors.js';
import { drawMorning, drawRecords } from './ui/morning.js';
import { drawNight } from './ui/night.js';
import { drawHud, showNote } from './ui/hud.js';
import { Controls } from './ui/input.js';
import { Settings } from './ui/settings.js';
import { SlowWatch } from './render/quality.js';

const $ = id => document.getElementById(id);
const portrait = matchMedia('(orientation: portrait)');
const sound = new Sound();
let storage = null;
try { storage = localStorage; } catch { /* blocked: the game still plays, and says so */ }
const save = openSave(storage);

/** What a day needs from the save. */
const given = () => { const { yesterday } = save.data.city.downtown; return { city: DOWNTOWN, gold: save.data.gold, deck: save.deck, yesterday }; };

const doors = new Doors($('menu'), () => sound.doors());

const game = {
  view: new View($('view')), controls: new Controls($('pad'), $('stickL'), $('stickR')),
  save, sound, day: null, mode: 'menu', slow: 0, debug: null,
  live: false, // a real day is under way: worth keeping, and it counts when it ends

  setDay(day, live) {
    game.day = day; game.live = live;
    game.view.setDay(day);
    game.slow = 0; game.controls.release();
  },
  newDay() { game.setDay(createDay({ ...given(), seed: Date.now() >>> 0, dayNo: save.data.dayNo }), false); },
  /** Carries on, or starts the next day; enter shows it, straight away or as the lift doors open. */
  begin(enter = go => go()) {
    const fresh = !game.live;
    if (fresh) { game.newDay(); game.live = true; game.keepDay(); }
    enter(() => { game.setMode('play'); if (fresh && !game.day.choices.length) showNote('Find 4 lift parts'); });
  },
  /** Keeps the day so far, in case the phone closes the game. */
  keepDay() { if (game.live && game.day.phase !== 'dead') save.saveDay(snapshotDay(game.day)); },
  /** The first screen, with any day still in progress ready to carry on. */
  home() {
    const kept = save.loadDay(), day = kept?.dayNo === save.data.dayNo ? restoreDay(kept, given()) : null;
    if (day) game.setDay(day, true); else { save.clearDay(); game.newDay(); }
    // Closed while the escape card was celebrated: finish that day now
    if (day?.phase === 'escaped') { endDay(); return; }
    game.setMode('menu');
  },
  /** menu, records, collection, settings, play, choice, paused or dead */
  setMode(mode) {
    game.mode = mode;
    for (const id of ['menu', 'records', 'collection', 'settings', 'choice', 'paused', 'dead']) $(id).hidden = id !== mode;
    $('hud').hidden = mode !== 'play';
    if (mode !== 'play') game.controls.release();
    game.controls.active = mode === 'play';
    if (mode === 'menu') doors.ajar(); else doors.stop();
    if (mode === 'menu') drawMorning(save, game.live ? { t: game.day.t, score: scoreOf(game.day) } : null);
    // Settings opened from Pause stays as quiet as Pause
    if (mode !== 'settings') sound.pause(mode === 'paused');
    if (mode !== 'play') sound.tension(0);
    game.debug?.show(mode === 'paused' || mode === 'menu');
  },
  startSound() { sound.start(); },
  pause() { game.keepDay(); if (doors.moving || game.mode === 'play') game.setMode('paused'); },
};

const choice = new Choice({
  firstGold: () => Object.keys(save.data.gold).length === 0,
  keepGold(id) { save.addGold(id); navigator.storage?.persist?.().catch(() => {}); },
  keepCard(id) { save.addCard(id); navigator.storage?.persist?.().catch(() => {}); },
  changed() { game.keepDay(); },
  done(wasGold) { sound.start(); if (game.day.phase === 'escaped') { endDay(); return; } game.keepDay(); game.setMode('play'); if (wasGold) game.slow = 0.6; },
});
game.choice = choice;

const settings = new Settings(save, {
  apply(s) { sound.setOn(s.sound); sound.setMusic(s.music); game.view.applySettings(s); game.controls.swapped = s.swapSticks; },
  // A new save means any day under way belongs to the old one
  replaced() { game.live = false; game.home(); },
  close(from) { game.setMode(from); },
});

const watch = new SlowWatch();
function react(events) {
  let kills = 0;
  for (const e of events) {
    if (e.type === 'bite') $('hurt').style.opacity = 0.9;
    if (e.type === 'kill') kills++;
    if (e.type === 'boom') game.slow = 0.07;
    if (e.type === 'oldBody') showNote(e.id ? `Your old body gave back ${cardById(e.id).name}` : 'Your old body healed you');
    if (e.type === 'part') showNote(e.parts < 4 ? `Lift part ${e.parts} of 4` : e.parts === 4 ? 'All 4 parts. Take the tower lift when you feel strong enough' : 'A spare part');
    if (e.type === 'found') showNote(!e.kind ? 'Nothing here' : e.kind === 'medkit' ? 'No part here, but a medkit' : 'No part here, but something to heal you');
    if (e.type === 'van') showNote('The lift engineer’s van has a spare part, and a loud alarm');
    if (e.type === 'stand') showNote('Last Stand');
    if (e.type === 'refused') showNote(e.why === 'health' ? 'Already at full health' : 'You can only carry 3 medkits');
    if (e.type === 'roof') { $('fade').classList.remove('on'); void $('fade').offsetWidth; $('fade').classList.add('on'); showNote('Hold out until the chopper arrives'); game.keepDay(); }
    if (e.type === 'dead') endDay(events.some(o => o.type === 'bombed'));
  }
  if (kills > 2 && events.some(e => e.type === 'shot')) game.slow = Math.max(game.slow, 0.05);
}

let nightAt = 0;
/** The firing thumb rests where the buttons appear, so early taps don't count. */
const nightReady = () => performance.now() - nightAt > 400;

function endDay(bombed = false) {
  // A speed test never counts
  if (!game.live) { game.home(); return; }
  game.live = false;
  const { dayNo, gained } = game.day, result = dayResult(game.day), beaten = newRecords(save.data.city.downtown, result);
  save.endDay(result);
  drawNight({ bombed, dayNo, result, gained, beaten, gold: save.data.gold, deck: save.deck, city: save.data.city.downtown });
  const show = () => { game.setMode('dead'); nightAt = performance.now(); setTimeout(() => { if (game.mode === 'dead') sound.doors(); }, 180); };
  if (result.escaped) { show(); return; }
  game.mode = 'falling'; game.controls.release();
  setTimeout(() => { if (game.mode === 'falling') show(); }, 900);
}

const SETTLE = 1.2;
let prev = 0, settle = 0; // seconds left to draw after something happens, so blood lands and gold fades behind the cards
function loop(now) {
  requestAnimationFrame(loop);
  const ms = now - prev; prev = now;
  // A hidden or paused game stands still; the time away is never played
  if (ms <= 0 || document.hidden) return;
  if (game.mode === 'paused') { if (game.view.stale) game.view.draw(game.day, [], 0); return; }
  const dt = Math.min(frameSeconds(ms), 4 / 60), { day } = game;
  let simDt = dt;
  if (game.slow > 0) { game.slow -= dt; simDt *= 0.12; }
  if (game.mode === 'play') {
    const input = game.debug?.test ? game.debug.autoplay() : game.controls.read((x, y) => game.view.aimAt(day, x, y));
    advance(day, input, simDt);
    // The speed test never stops for cards
    while (game.debug?.test && day.phase === 'choice') skipCard(day);
    // Keep the tap if this frame was too short for a step
    game.controls.heal = input.heal;
    drawHud(day, game.view);
  }
  const events = takeEvents(day);
  react(events); sound.play(events);
  if (game.mode === 'play') sound.scene(day, simDt);
  // Menus and cards sit on a still picture: drawing the city behind them only heated the phone
  settle = events.length ? SETTLE : settle - dt;
  if (game.mode === 'play' || game.mode === 'falling' || settle > 0 || game.view.stale) game.view.draw(day, events, dt, simDt);
  const hurt = $('hurt'), o = Number(hurt.style.opacity);
  if (o > 0) hurt.style.opacity = Math.max(0, o - dt * 3);
  if (game.mode === 'play') {
    game.debug?.frame(ms);
    const level = game.debug?.test ? game.view.level : watch.frame(ms, game.view.level);
    if (level !== game.view.level) game.view.setQuality(level);
  }
  if (game.mode === 'play' && day.phase === 'escaped') endDay();
  if (game.mode === 'play' && day.phase === 'choice') { game.setMode('choice'); choice.open(day); }
}

// Any button on the first screen starts the sound, as iOS needs a tap
$('menu').addEventListener('click', () => sound.start());
$('play').onclick = () => { if (doors.moving) return; sound.start(); game.begin(go => doors.leave(go)); };
$('again').onclick = () => { if (nightReady()) { sound.start(); game.begin(); } };
$('homeBtn').onclick = () => { if (nightReady()) game.home(); };
$('carryOn').onclick = () => { sound.start(); game.setMode('play'); };
$('collectionBtn').onclick = () => { drawCollection(save.data.gold, save.deck, save.data.dayNo); game.setMode('collection'); };
$('recordsBtn').onclick = () => { drawRecords(save); game.setMode('records'); };
$('recordsBack').onclick = () => game.setMode('menu');
$('newGameBtn').onclick = () => settings.newGame(game.live);
$('shelfTurn').onclick = turnShelf;
$('shelf').onclick = e => { const id = e.target.closest('[data-tile]')?.dataset.tile; if (id) readTile(id); };
$('collectionBack').onclick = () => game.setMode('menu');
for (const b of document.querySelectorAll('.settingsBtn')) b.onclick = () => { const from = game.mode; game.setMode('settings'); settings.open(from); };
$('switches').addEventListener('click', () => sound.start()); // a tap, as iOS needs
// Not click: a second finger gets none while a thumb holds a stick
$('pauseBtn').addEventListener('pointerdown', () => game.pause());
$('healBtn').addEventListener('pointerdown', () => { game.controls.heal = true; });
// A phone call stops the sound; the next touch brings it back
$('pad').addEventListener('pointerdown', () => sound.start());
document.addEventListener('visibilitychange', () => { if (document.hidden) { game.pause(); sound.pause(true); } else { game.view.stale = true; if (game.mode !== 'paused') sound.pause(false); } });
window.addEventListener('blur', () => game.pause());
window.addEventListener('pagehide', () => game.pause());
portrait.addEventListener('change', () => { if (portrait.matches) game.pause(); });
for (const n of ['gesturestart', 'contextmenu', 'dblclick']) document.addEventListener(n, e => { if (e.target.tagName !== 'TEXTAREA') e.preventDefault(); });
document.addEventListener('touchmove', e => e.preventDefault(), { passive: false });

// Ready before the first card needs them
for (const f of document.fonts) f.load().catch(() => {});

async function openSpeed() {
  const { Debug } = await import('./debug.js');
  game.debug ||= new Debug(game); game.debug.show(true);
}
if (new URLSearchParams(location.search).has('debug')) { await openSpeed(); window.debug = game; }
game.home();
requestAnimationFrame(loop);

if ('serviceWorker' in navigator) {
  // A new version waits until this one has loaded every file, so the two never mix. It shows the next time the game opens
  const use = w => w?.postMessage('use-new-version');
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(reg => {
    use(reg.waiting);
    reg.addEventListener('updatefound', () => { const w = reg.installing; w?.addEventListener('statechange', () => { if (w.state === 'installed') use(w); }); });
  }).catch(() => {});
}
