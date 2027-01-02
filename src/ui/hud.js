import { cardById } from '../data/cards.js';
import { xpNeeded } from '../rules/cards.js';
import { marker, PARTS, working } from '../rules/quest.js';
import { GUNS } from '../data/guns.js';
import { inHand } from '../rules/guns.js';

const $ = id => document.getElementById(id);
export const clock = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const put = (el, text) => { if (el.textContent !== text) el.textContent = text; };

let noteTimer = 0;
/** A short message under the Pause button, clear of the hero. */
export function showNote(text) {
  $('note').textContent = text; $('note').classList.add('on');
  clearTimeout(noteTimer); noteTimer = setTimeout(() => $('note').classList.remove('on'), 2600);
}

const NAMES = { search: 'Search here', part: 'Lift part', van: 'Engineer’s van', lift: 'Tower lift' };
/** Points to where to go next: at the place if it's on screen, otherwise at the screen's edge. */
function drawMarker(day, view) {
  const m = marker(day), el = $('marker'), dx = m ? m.x - day.hero.x : 0, dz = m ? m.z - day.hero.z : 0;
  // While you search, the bar says so instead
  el.hidden = !m || Boolean(working(day));
  if (el.hidden) return;
  put(el.lastElementChild, NAMES[m.kind]);
  const w = innerWidth, h = innerHeight, L = 90, R = w - 90, T = 120, B = h - 46, at = view.screenOf(m.x, 2.6, m.z);
  // Clear of the bars, Pause and the gun along the top
  const clear = at && (at.y > T || (at.y > 46 && at.x > 250 && at.x < R - 110 && Math.abs(at.x - w / 2) > 110));
  let x, y, a = Math.PI / 2, side = false, top = false;
  if (at && dz < 9 && at.x > L && at.x < R && clear && at.y < B) { ({ x, y } = at); }
  else {
    const sx = dx, sy = dz * 0.8, me = view.screenOf(day.hero.x, 1, day.hero.z), cx = Math.max(L + 1, Math.min(R - 1, me?.x ?? w / 2)), cy = Math.max(T + 1, Math.min(B - 1, me?.y ?? h * 0.55)), k = Math.min(Math.abs(sx) < 0.01 ? 1e9 : ((sx > 0 ? R : L) - cx) / sx, Math.abs(sy) < 0.01 ? 1e9 : ((sy > 0 ? B : T) - cy) / sy);
    x = cx + sx * k; y = cy + sy * k; a = Math.atan2(sy, sx); side = x <= L + 1 || x >= R - 1; top = !side && y <= T + 1;
  }
  el.firstElementChild.style.transform = `rotate(${a}rad)`;
  // At the left and right edges the words sit on the inner side; along the top below the arrow, clear of messages; anywhere else above it, so they never swap sides as you pass
  el.style.flexDirection = top ? 'column' : !side ? 'column-reverse' : x > w / 2 ? 'row-reverse' : 'row';
  el.style.transform = `translate(${x}px, ${y}px) translate(${!side ? '-50%' : x > w / 2 ? '-100%' : '0'}, ${side ? '-50%' : top ? '-8px' : '-100%'})`;
}

function drawQuest(day, view) {
  const { quest: q, hero } = day, n = Math.min(PARTS, day.parts);
  $('parts').hidden = day.roof;
  if ($('parts').dataset.n !== String(n)) { $('parts').dataset.n = n; $('parts').innerHTML = Array.from({ length: PARTS }, (_, i) => `<b class="${i < n ? 'on' : ''}"></b>`).join(''); $('parts').ariaLabel = `${n} of ${PARTS} lift parts`; }
  const left = Math.ceil(day.roof ? q.roofClock : q.clock);
  put($('score'), `${clock(left)} ${day.roof ? 'until the chopper' : 'left'}, ${day.kills} ${day.kills === 1 ? 'kill' : 'kills'}`);
  $('score').classList.toggle('late', left <= 60);
  $('healBtn').hidden = q.medkits === 0;
  put($('healBtn'), `Medkit ${q.medkits}`);
  drawMarker(day, view);
  const job = working(day);
  $('searching').hidden = !job;
  if (job) { put($('searching').firstElementChild, job.kind === 'van' ? 'Breaking in' : 'Searching'); const at = view.screenOf(hero.x, 2.5, hero.z) ?? { x: innerWidth / 2, y: innerHeight / 2 }; $('searching').style.transform = `translate(${at.x}px, ${at.y - 34}px)`; $('searching').querySelector('i').style.transform = `scaleX(${job.share})`; }
}

export function drawHud(day, view) {
  const { hero } = day, gun = inHand(day);
  $('hpBar').firstElementChild.style.transform = `scaleX(${hero.hp / hero.maxHp})`;
  $('staminaBar').firstElementChild.style.transform = `scaleX(${hero.stamina / hero.maxStamina})`;
  $('xpBar').firstElementChild.style.transform = `scaleX(${Math.min(1, Math.max(0, day.xp) / xpNeeded(day.level))})`;
  put($('dayNo'), `Day ${day.dayNo}`);
  put($('bursts'), Object.entries(day.bursts).map(([id, s]) => `${cardById(id).name}, ${Math.ceil(s)} s`).join(' and '));
  drawQuest(day, view);
  put($('gunName'), GUNS[gun.id].name);
  put($('gunAmmo'), gun.ammo === Infinity ? '' : gun.reloading ? 'Reloading' : `${gun.ammo}`);
}
