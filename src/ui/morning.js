// Morning: the first screen, inside the lift. Its button panel, and the records behind one of the buttons.
import { CARDS } from '../data/cards.js';
import { clock } from './hud.js';
import { count, SHOW } from './night.js';

const $ = id => document.getElementById(id);
const NOTES = { blocked: "Saving isn't working on this phone, so new cards won't be kept.", recovered: 'Your last save was damaged, so the copy before it was used.', damaged: "Your save couldn't be read. If you have a backup code, paste it in Settings." };

/** carryOn: { t, score } of a day still in progress, or null. */
export function drawMorning({ data, status, deck }, carryOn) {
  const { best, longest } = data.city.downtown, note = NOTES[status] ?? '';
  $('menuDay').textContent = `Day ${data.dayNo}`;
  // One thing at a time under the title: a problem with the save comes first
  $('saveNote').textContent = note;
  $('menuText').textContent = note ? '' : carryOn ? `${clock(carryOn.t)} so far, ${count(carryOn.score)} points` : data.dayNo === 1 ? 'Left thumb moves, right thumb fires' : best ? `Best score ${count(best)}\nLongest day ${clock(longest)}` : '';
  $('cardsFound').textContent = `${deck.length} of ${CARDS.length}`;
  // Nothing to start again from on a fresh day 1
  $('newGameBtn').hidden = data.dayNo === 1 && !carryOn && !data.cards.length && !Object.keys(data.gold).length;
  $('play').disabled = false;
  $('play').textContent = `${carryOn ? 'Carry on' : 'Start'} day ${data.dayNo}`;
}

export function drawRecords({ data }) {
  const city = data.city.downtown;
  $('recordList').innerHTML = Object.entries(SHOW).map(([k, [name, text]]) => `<li class="plate dark${city[k] > 0 ? '' : ' missing'}">${name}<b>${city[k] > 0 ? text(city) : 'Not set yet'}</b></li>`).join('');
}
