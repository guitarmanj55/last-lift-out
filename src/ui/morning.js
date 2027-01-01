// Morning: the first screen. What you have, what there is to beat, and go.
import { CARDS } from '../data/cards.js';
import { ALL_GUNS, GUNS, shortName, UNLOCK_KILLS } from '../data/guns.js';
import { clock } from './hud.js';
import { count, recordLines } from './night.js';

const $ = id => document.getElementById(id);
const GOLD = CARDS.filter(c => c.type === 'gold');
const NOTES = { blocked: "Saving isn't working on this phone, so gold cards won't be kept.", recovered: 'Your last save was damaged, so the copy before it was used.' };

/** What to do to start with a gun that is still locked. */
export const lockedNote = id => `Get ${UNLOCK_KILLS} kills with a ${GUNS[id].name} from a crate, over as many days as you like, to start with it.`;

/** carryOn: { t, score } of a day still in progress, or null. */
export function drawMorning({ data, status, canStart }, carryOn) {
  const city = data.city.downtown, found = GOLD.filter(c => data.gold[c.id]), lines = recordLines(city);
  $('menuDay').textContent = `Day ${data.dayNo}`;
  $('menuText').textContent = carryOn ? `${clock(carryOn.t)} so far, ${count(carryOn.score)} points` : data.dayNo === 1 ? 'Find 4 lift parts, reach the tower and hold the roof. Left thumb moves, right thumb fires.' : 'Find 4 lift parts, reach the tower and hold the roof.';
  $('collectionBtn').classList.toggle('gold', found.length > 0);
  $('goldFound').textContent = found.length ? `${found.length} of ${GOLD.length} found` : 'Level up to find your first';
  $('menuRecords').innerHTML = `<h2>Records</h2>${lines ? `<ul>${lines}</ul>` : '<p>Finish a day to set them.</p>'}`;
  $('play').textContent = `${carryOn ? 'Carry on' : 'Start'} day ${data.dayNo}`;
  // A day in progress already has its gun
  $('guns').innerHTML = carryOn ? '' : ALL_GUNS.map(id => { const mine = id === data.startGun, open = canStart(id); return `<button type="button" data-gun="${id}" class="${open ? '' : 'locked'}" aria-pressed="${mine}">${shortName(id)}<small>${mine ? 'In hand' : open ? 'Ready' : `${data.gunKills[id] ?? 0} of ${UNLOCK_KILLS}`}</small></button>`; }).join('');
  $('saveNote').textContent = NOTES[status] ?? '';
}
