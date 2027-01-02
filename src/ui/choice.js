// The card choice: three lift plates. Lit buttons show the levels you already hold.
import { cardById } from '../data/cards.js';
import { shortName } from '../data/guns.js';
import { held, isNew, pickCard, redraw, redrawsLeft, skipCard } from '../rules/cards.js';
import { iconFor } from './icons.js';

const $ = id => document.getElementById(id);
const KIND_NAMES = { health: 'Health', weapons: 'Weapon', move: 'Movement', skill: 'Skill', cursed: 'Cursed' };
const GUARD_MS = 350, GOLD_HOLD_MS = 700;

/** One lift button per level: lit if held, a dot on the one you would gain. */
export function pips(level, max, next = false) {
  if (!Number.isFinite(max) || max < 2) return '';
  return `<span class="pips" aria-hidden="true">${Array.from({ length: max }, (_, i) => `<b class="${i < level ? 'on' : next && i === level ? 'next' : ''}"></b>`).join('')}</span>`;
}

export function lasts(card, level) {
  const of = Number.isFinite(card.max) && card.max > 1 ? `, level ${level} of ${card.max}` : '';
  return { gold: `Forever${of}`, normal: `Today${of}`, gun: `Today, ${card.gun && shortName(card.gun)} card`, burst: '30 seconds', cursed: 'Today', weapon: 'Your gun for today' }[card.type];
}

const plate = (day, id) => {
  const c = cardById(id), have = held(day, c);
  return `<button type="button" class="plate ${c.type} ${c.kind}" data-card="${id}">${isNew(day, id) ? '<span class="tag">New</span>' : ''}<span class="top">${iconFor(c)}${KIND_NAMES[c.kind]}</span><span class="name">${c.name}</span><span class="what">${c.text(have + 1)}</span><span class="foot">${pips(have, c.max, true)}${lasts(c, have + 1)}</span></button>`;
};

export class Choice {
  /** keepGold(id) and keepCard(id) must save a gold or a new card, changed() the day so far; done() runs when no choice is left. */
  constructor({ keepGold, keepCard, changed, done, firstGold }) {
    Object.assign(this, { keepGold, keepCard, changed, done, firstGold, day: null, openedAt: 0, tooSoon: false, busy: false });
    // A thumb that was firing when the cards came up must not choose one
    $('choice').addEventListener('pointerdown', () => { this.tooSoon = performance.now() - this.openedAt < GUARD_MS; }, true);
    $('plates').addEventListener('click', e => { const b = e.target.closest('[data-card]'); if (b) this.pick(b); });
    $('redraw').onclick = () => { if (this.ready() && redraw(this.day)) this.draw(); };
    $('skip').onclick = () => { if (this.ready()) { skipCard(this.day); this.next(); } };
  }

  ready() { return !this.busy && !this.tooSoon && performance.now() - this.openedAt >= GUARD_MS; }

  open(day) { this.day = day; this.busy = false; this.draw(); }

  draw() {
    const { day } = this, left = redrawsLeft(day), gold = day.offer.some(id => cardById(id).type === 'gold');
    this.openedAt = performance.now(); this.tooSoon = false;
    const why = day.choices[0], levels = day.choices.filter(c => c === 'level').length;
    $('levelNo').textContent = why === 'escape' ? 'You escaped' : why === 'free' ? 'Head Start' : `Level ${day.level - levels + 1}`;
    $('choiceHint').textContent = why === 'escape' ? 'Keep one of these forever' : why === 'free' ? 'A free card to begin with' : gold && this.firstGold() ? 'Gold cards are yours forever' : day.offer.some(id => isNew(day, id)) ? 'Take a new card and it can turn up every day' : '';
    $('redraw').hidden = why !== 'level';
    $('redraw').textContent = `Redraw (${left})`; $('redraw').disabled = left <= 0;
    $('plates').innerHTML = day.offer.map(id => plate(day, id)).join('');
    this.changed();
  }

  pick(button) {
    const id = button.dataset.card, c = cardById(id), fresh = isNew(this.day, id);
    if (!this.ready() || !pickCard(this.day, id)) return;
    if (fresh && c.type !== 'gold') this.keepCard(id);
    if (c.type !== 'gold') { this.next(); return; }
    // Saved before anything is celebrated
    this.keepGold(id); this.changed();
    this.busy = true;
    button.classList.add('won'); button.querySelector('.next')?.classList.replace('next', 'on');
    setTimeout(() => { this.busy = false; this.next(true); }, GOLD_HOLD_MS);
  }

  next(wasGold = false) { if (this.day.phase === 'choice') this.draw(); else this.done(wasGold); }
}
