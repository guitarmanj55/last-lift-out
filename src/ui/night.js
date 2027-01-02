// Night: the lift doors have shut. How the day went, what you keep, and straight on to the next one.
import { CARDS, cardById } from '../data/cards.js';
import { clock } from './hud.js';

const $ = id => document.getElementById(id);
export const count = n => n.toLocaleString('en-GB');
export const SHOW = { best: ['Best score', c => count(c.best)], longest: ['Longest day', c => clock(c.longest)], kills: ['Most kills', c => count(c.kills)], fastest: ['Fastest escape', c => clock(c.fastest)] };
/** city: the records after this day. beaten: which of them it set. deck: every card that can turn up now. */
export function drawNight({ dayNo, result, gained, gold, city, beaten, deck, bombed = false }) {
  const { escaped, kills, parts } = result, tag = (...keys) => (keys.some(k => beaten.includes(k)) ? ' <em>New record</em>' : '');
  $('dead').classList.toggle('out', escaped);
  $('deadTitle').innerHTML = escaped ? `Escaped<br>on day ${dayNo}` : bombed ? 'The city<br>was bombed' : `Day ${dayNo}<br>is over`;
  $('deadText').innerHTML = `<li><b>${clock(result.t)}</b> ${escaped ? 'to get out' : 'survived'}${tag('longest', 'fastest')}</li><li><b>${count(kills)}</b> ${kills === 1 ? 'kill' : 'kills'}${tag('kills')}</li>${escaped ? '' : `<li><b>${Math.min(4, parts)} of 4</b> lift parts</li>`}`;
  $('nightScore').textContent = count(result.score);
  $('nightBest').textContent = beaten.includes('best') ? 'New best score' : `Points. Your best is ${count(city.best)}`;
  const ids = [...new Set(gained)];
  $('nightGold').className = ids.length ? 'won' : '';
  $('nightGold').innerHTML = ids.length ? `<b>Yours forever</b><span>${ids.map(id => `${cardById(id).name}, level ${gold[id]}`).join('. ')}</span>` : '<b>No gold card today</b><span>Your third choice of a day always has one</span>';
  const fresh = result.fresh.filter(id => cardById(id).type !== 'gold'), next = CARDS.filter(c => c.opens === dayNo + 1 && !deck.includes(c.id)).length;
  // A long day can find more than the panel has room to name
  const named = fresh.slice(0, fresh.length > 4 ? 3 : 4).map(id => cardById(id).name), more = fresh.length - named.length;
  $('nightNew').textContent = fresh.length ? `New in your deck: ${named.join(', ')}${more ? ` and ${more} more` : ''}` : '';
  $('nightNext').textContent = escaped ? 'The Docks open in a later update' : next ? `Day ${dayNo + 1} opens up ${next} new ${next === 1 ? 'card' : 'cards'} to find` : '';
  $('again').textContent = `Start day ${dayNo + 1}`;
}
