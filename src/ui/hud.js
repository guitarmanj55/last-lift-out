import { GUNS } from '../data/guns.js';

const $ = id => document.getElementById(id);
export const clock = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const put = (el, text) => { if (el.textContent !== text) el.textContent = text; };

export function drawHud(day) {
  const { hero } = day, gun = day.guns[day.gunIx];
  $('hpBar').firstElementChild.style.transform = `scaleX(${hero.hp / hero.maxHp})`;
  $('staminaBar').firstElementChild.style.transform = `scaleX(${hero.stamina / hero.maxStamina})`;
  put($('dayNo'), `Day ${day.dayNo}`);
  put($('score'), `${clock(day.t)}, ${day.kills} ${day.kills === 1 ? 'kill' : 'kills'}`);
  put($('gunName'), GUNS[gun.id].name);
  put($('gunAmmo'), gun.reloading ? 'Reloading' : `${gun.ammo}`);
}
