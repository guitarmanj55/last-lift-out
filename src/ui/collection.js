// Every card there is, on two shelves: gold, then the rest. Yours are lit; the others are dark plates still to find.
import { CARDS, cardById } from '../data/cards.js';
import { GUNS, shortName } from '../data/guns.js';
import { iconFor } from './icons.js';
import { pips } from './choice.js';

const $ = id => document.getElementById(id);
const GOLD = CARDS.filter(c => c.type === 'gold'), REST = CARDS.filter(c => c.type !== 'gold');
let gold = {}, deck = [], dayNo = 1, rest = false;
/** When a card still to find can first turn up. */
const waits = c => (c.opens > dayNo ? `From day ${c.opens}` : 'Not found yet');

const goldPlate = c => {
  const level = gold[c.id] ?? 0;
  return level
    ? `<li class="plate gold ${c.kind} small" data-gold="${c.id}">${iconFor(c)}<span class="name">${c.name}</span><span class="what">${c.text(level)}${c.text(level).startsWith('+') ? ' a level' : ''}</span><span class="foot" role="img" aria-label="Level ${level} of ${c.max}">${pips(level, c.max)}</span></li>`
    : `<li class="plate missing small">${iconFor(c)}<span class="name">${waits(c)}</span></li>`;
};
const tile = c => (deck.includes(c.id)
  ? `<li><button type="button" class="plate tile ${c.type} ${c.kind}" data-tile="${c.id}" aria-pressed="false">${iconFor(c)}<span>${GUNS[c.id] ? shortName(c.id) : c.name}</span></button></li>`
  : `<li class="plate missing tile" aria-label="${waits(c)}">${iconFor(c)}${c.opens > dayNo ? `<span>Day ${c.opens}</span>` : ''}</li>`);

function draw() {
  const list = rest ? REST : GOLD, have = list.filter(c => (rest ? deck.includes(c.id) : gold[c.id])).length;
  $('shelfTitle').textContent = rest ? 'Other cards' : 'Gold cards';
  $('found').textContent = `${have} of ${list.length} found${rest ? '. Tap one to read it' : ''}`;
  $('shelfTurn').textContent = rest ? 'Gold cards' : 'Other cards';
  $('shelf').classList.toggle('all', rest);
  $('shelf').innerHTML = list.map(rest ? tile : goldPlate).join('');
}

export function drawCollection(myGold, myDeck, today) { gold = myGold; deck = myDeck; dayNo = today; rest = false; draw(); }
export function turnShelf() { rest = !rest; draw(); }
/** Shows what one card does, beside the title. */
export function readTile(id) {
  const c = cardById(id);
  $('found').textContent = `${c.gun ? `${shortName(c.gun)}: ` : ''}${c.text(1)}`;
  for (const b of $('shelf').querySelectorAll('[data-tile]')) b.ariaPressed = String(b.dataset.tile === id);
}
