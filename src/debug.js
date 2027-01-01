// Only loaded with ?debug=1: speed test, long-play graph and test hooks. Never touches a normal game.
import { giveGun } from './rules/guns.js';
import { ALIVE } from './rules/horde.js';
import { QUALITY } from './render/quality.js';

const SIZES = [150, 200, 300], SECONDS = 12, WARM_UP = 2;
const summary = a => { const s = [...a].sort((x, y) => x - y); return { fps: 1000 * a.length / a.reduce((x, y) => x + y, 0), low: 1000 / s[Math.min(s.length - 1, Math.floor(s.length * 0.99))] }; };

export class Debug {
  constructor(game) {
    this.game = game; this.results = []; this.test = null; this.long = []; this.bucket = [];
    this.box = document.getElementById('debug');
    this.box.innerHTML = '<div id="dbgNow"></div><table></table><canvas width="600" height="50" style="width:300px;height:25px"></canvas><div class="row"><button type="button" id="dbgTest">Speed test (36 seconds)</button><button type="button" id="dbgQuality"></button></div>';
    this.box.querySelector('#dbgTest').onclick = () => this.start();
    this.box.querySelector('#dbgQuality').onclick = () => { game.view.setQuality((game.view.level + 1) % QUALITY.length); this.draw(); };
    this.draw();
  }
  get day() { return this.game.day; }

  start() { this.game.startSound(); this.results = []; this.game.keepDay(); this.game.newDay(); giveGun(this.day, 'shotgun'); this.day.guns[1].spare = 1e6; this.test = { i: 0, t: 0, frames: [] }; this.game.setMode('play'); }

  /** Walks a loop and shoots the nearest zombie, so every test is comparable. */
  autoplay() {
    const { hero, horde: h, t } = this.day;
    let best = 1e9, aim = hero.aim;
    for (let i = 0; i < h.cap; i++) if (h.state[i] === ALIVE) { const d = Math.hypot(h.x[i] - hero.x, h.z[i] - hero.z); if (d < best) { best = d; aim = Math.atan2(h.x[i] - hero.x, h.z[i] - hero.z); } }
    const { start } = this.day.city, tx = start.x + 8 + Math.sin(t * 0.5) * 12 - hero.x, tz = start.z + Math.cos(t * 0.8) * 1.6 - hero.z, l = Math.max(1, Math.hypot(tx, tz));
    return { mx: tx / l, mz: tz / l, aim, fire: best < 14, sprint: false, swap: Math.floor(t / 3) !== Math.floor((t - 1 / 60) / 3) };
  }

  frame(ms) {
    this.bucket.push(ms);
    if (this.bucket.reduce((a, b) => a + b, 0) > 10000) { this.long.push(summary(this.bucket)); this.bucket = []; }
    const T = this.test;
    if (!T) return;
    this.day.target = SIZES[T.i]; this.day.hero.hp = 100; T.t += ms / 1000;
    if (T.t > WARM_UP) T.frames.push(ms);
    if (T.t < SECONDS) return;
    this.results.push({ size: SIZES[T.i], ...summary(T.frames) });
    Object.assign(T, { i: T.i + 1, t: 0, frames: [] });
    if (T.i === SIZES.length) { this.test = null; this.game.home(); }
  }

  show(on) { this.box.hidden = !on; if (on) this.draw(); }

  draw() {
    const q = QUALITY[this.game.view.level], n = this.long.length;
    this.box.querySelector('#dbgQuality').textContent = `Sharpness ${q.sharp}x, shadows ${q.shadow || 'off'}`;
    this.box.querySelector('#dbgNow').textContent = n ? `Played ${(n / 6).toFixed(1)} minutes. First ${this.long[0].fps.toFixed(0)} fps, latest ${this.long[n - 1].fps.toFixed(0)}, lowest ${Math.min(...this.long.map(l => l.fps)).toFixed(0)}` : 'Play for a while to see the speed over time';
    this.box.querySelector('table').innerHTML = this.results.length ? `<tr><th>Zombies</th><th>Average fps</th><th>Worst 1%</th></tr>${this.results.map(r => `<tr><td>${r.size}</td><td>${r.fps.toFixed(0)}</td><td>${r.low.toFixed(0)}</td></tr>`).join('')}` : '';
    const g = this.box.querySelector('canvas').getContext('2d');
    g.clearRect(0, 0, 600, 50); g.fillStyle = '#6db3e8';
    const show = this.long.slice(-100);
    show.forEach((l, i) => g.fillRect(i * 6, 50 - l.fps / 60 * 50, 5, l.fps / 60 * 50));
  }
}
