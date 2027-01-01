// Night: how the day went, what you keep, and straight on to the next one.
import { cardById } from '../data/cards.js';
import { FOUND, GUNS, UNLOCK_KILLS } from '../data/guns.js';
import { clock } from './hud.js';

const $ = id => document.getElementById(id);
export const count = n => n.toLocaleString('en-GB');
const SHOW = { best: ['Best score', c => count(c.best)], longest: ['Longest day', c => clock(c.longest)], kills: ['Most kills', c => count(c.kills)], fastest: ['Fastest escape', c => clock(c.fastest)] };
/** Lines such as "Longest day: 6:42". */
export const recordLines = (city, keys = Object.keys(SHOW)) => keys.filter(k => city[k] > 0).map(k => `<li>${SHOW[k][0]}: <b>${SHOW[k][1](city)}</b></li>`).join('');

/** The found gun this day brought furthest: unlocked, or how far it has to go. */
function gunLine(today, total) {
  const used = FOUND.filter(id => today[id]), fresh = used.find(id => total[id] >= UNLOCK_KILLS && total[id] - today[id] < UNLOCK_KILLS);
  if (fresh) return `<p class="foot">You can now start with the ${GUNS[fresh].name}.</p>`;
  const next = used.filter(id => total[id] < UNLOCK_KILLS).sort((a, b) => total[b] - total[a])[0];
  return next ? `<p class="foot">${GUNS[next].name}: ${total[next]} of ${UNLOCK_KILLS} kills to start with it</p>` : '';
}

/** gunKills: with each found gun, all days together. city: the records after this day. beaten: which of them it set. */
export function drawNight({ dayNo, result, gained, gold, city, beaten, gunKills = {}, bombed = false }) {
  $('deadTitle').textContent = result.escaped ? `Escaped on day ${dayNo}` : bombed ? 'The city was bombed' : `Day ${dayNo} is over`;
  $('nightScore').textContent = count(result.score);
  $('deadText').textContent = `${clock(result.t)} survived, ${result.escaped ? '' : `${Math.min(4, result.parts)} of 4 parts, `}${count(result.kills)} ${result.kills === 1 ? 'kill' : 'kills'}`;
  const ids = [...new Set(gained)];
  $('nightGold').classList.toggle('gold', ids.length > 0);
  $('nightGold').innerHTML = ids.length ? `<h2>Yours forever</h2><ul>${ids.map(id => `<li>${cardById(id).name}, <b>level ${gold[id]}</b></li>`).join('')}</ul>` : `<h2>No gold cards today</h2><p>${Object.keys(gold).length ? 'The ones you have are safe.' : 'Pick one when you level up to keep it forever.'}</p>`;
  $('nightGold').innerHTML += gunLine(result.gunKills ?? {}, gunKills);
  $('nightRecords').innerHTML = beaten.length ? `<h2>New ${beaten.length === 1 ? 'record' : 'records'}</h2><ul>${recordLines(city, beaten)}</ul>` : `<h2>Records to beat</h2><ul>${recordLines(city)}</ul>`;
  if (result.escaped) $('nightRecords').innerHTML += '<p class="foot">The Docks open in a later update. Until then, beat your records.</p>';
  $('again').textContent = `Start day ${dayNo + 1}`;
}
