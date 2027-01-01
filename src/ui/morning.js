// Morning: the first screen. What you have, what there is to beat, and go.
import { CARDS } from '../data/cards.js';
import { clock } from './hud.js';
import { count, recordLines } from './night.js';

const $ = id => document.getElementById(id);
const GOLD = CARDS.filter(c => c.type === 'gold');
const NOTES = { blocked: "Saving isn't working on this phone, so gold cards won't be kept.", recovered: 'Your last save was damaged, so the copy before it was used.' };

/** carryOn: { t, score } of a day still in progress, or null. */
export function drawMorning({ data, status }, carryOn) {
  const city = data.city.downtown, found = GOLD.filter(c => data.gold[c.id]), lines = recordLines(city);
  $('menuDay').textContent = `Day ${data.dayNo}`;
  $('menuText').textContent = carryOn ? `${clock(carryOn.t)} so far, ${count(carryOn.score)} points` : data.dayNo === 1 ? 'Find 4 lift parts, reach the tower and hold the roof. Left thumb moves, right thumb fires.' : 'Find 4 lift parts, reach the tower and hold the roof.';
  $('collectionBtn').classList.toggle('gold', found.length > 0);
  $('goldFound').textContent = found.length ? `${found.length} of ${GOLD.length} found` : 'Level up to find your first';
  $('menuRecords').innerHTML = `<h2>Records</h2>${lines ? `<ul>${lines}</ul>` : '<p>Finish a day to set them.</p>'}`;
  $('play').textContent = `${carryOn ? 'Carry on' : 'Start'} day ${data.dayNo}`;
  $('saveNote').textContent = NOTES[status] ?? '';
}
