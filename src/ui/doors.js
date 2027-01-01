// The lift doors on the first screen: something outside bangs on them, and Start slams them shut and opens them on the street.
const SHUT = 340, OPEN = 420, STILL = matchMedia('(prefers-reduced-motion: reduce)');

export class Doors {
  /** bang: called as the doors meet, for its sound. */
  constructor(box, bang) { Object.assign(this, { box, bang, timers: [], moving: false }); }

  #after(ms, fn) { this.timers.push(setTimeout(fn, ms)); }

  /** Stops whatever they were doing. Returns whether they were on their way to the street. */
  stop() { const was = this.moving; for (const t of this.timers) clearTimeout(t); this.timers = []; this.moving = false; this.box.classList.remove('hit'); return was; }

  /** Ajar, with the horde at the gap. Between knocks nothing moves, so the phone rests. */
  ajar() {
    this.stop(); this.box.dataset.doors = 'ajar';
    const knock = () => this.#after(3500 + Math.random() * 4500, () => { this.box.classList.add('hit'); this.#after(400, () => { this.box.classList.remove('hit'); this.timers = []; knock(); }); });
    if (!STILL.matches) knock();
  }

  /** Slams, then opens on whatever is drawn behind them, then calls go. */
  leave(go) {
    if (this.moving) return;
    this.stop();
    if (STILL.matches) { go(); return; }
    this.moving = true; this.box.dataset.doors = 'shut';
    this.#after(170, this.bang);
    this.#after(SHUT, () => { this.box.dataset.doors = 'away'; });
    this.#after(SHUT + OPEN, () => { this.stop(); go(); });
  }
}
