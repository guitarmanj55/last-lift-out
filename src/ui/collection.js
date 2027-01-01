// Every gold card there is: yours lit, the rest as dark plates still to find.
import { CARDS } from '../data/cards.js';
import { iconFor } from './icons.js';
import { pips } from './choice.js';

const GOLD = CARDS.filter(c => c.type === 'gold');

export function drawCollection(gold) {
  document.getElementById('found').textContent = `${GOLD.filter(c => gold[c.id]).length} of ${GOLD.length} found`;
  document.getElementById('shelf').innerHTML = GOLD.map(c => {
    const level = gold[c.id] ?? 0;
    return level
      ? `<li class="plate gold small" data-gold="${c.id}">${iconFor(c)}<span class="name">${c.name}</span><span class="what">${c.text(level)}${c.text(level).startsWith('+') ? ' a level' : ''}</span><span class="foot" role="img" aria-label="Level ${level} of ${c.max}">${pips(level, c.max)}</span></li>`
      : `<li class="plate missing small">${iconFor(c)}<span class="name">Not found yet</span></li>`;
  }).join('');
}
