import { cardById } from '../data/cards.js';
import { xpNeeded } from '../rules/cards.js';
import { GUNS } from '../data/guns.js';

const $ = id => document.getElementById(id);
export const clock = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const put = (el, text) => { if (el.textContent !== text) el.textContent = text; };

let noteTimer = 0;
/** A short message under the Pause button, clear of the hero. */
export function showNote(text) {
  $('note').textContent = text; $('note').classList.add('on');
  clearTimeout(noteTimer); noteTimer = setTimeout(() => $('note').classList.remove('on'), 2600);
}

export function drawHud(day) {
  const { hero } = day, gun = day.guns[day.gunIx];
  $('hpBar').firstElementChild.style.transform = `scaleX(${hero.hp / hero.maxHp})`;
  $('staminaBar').firstElementChild.style.transform = `scaleX(${hero.stamina / hero.maxStamina})`;
  $('xpBar').firstElementChild.style.transform = `scaleX(${Math.min(1, Math.max(0, day.xp) / xpNeeded(day.level))})`;
  put($('dayNo'), `Day ${day.dayNo}`);
  put($('bursts'), Object.entries(day.bursts).map(([id, s]) => `${cardById(id).name}, ${Math.ceil(s)} s`).join(' and '));
  put($('score'), `${clock(day.t)}, ${day.kills} ${day.kills === 1 ? 'kill' : 'kills'}`);
  put($('gunName'), GUNS[gun.id].name);
  put($('gunAmmo'), gun.reloading ? 'Reloading' : `${gun.ammo}`);
}
