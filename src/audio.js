// Sound, made in the app (see synth.js). Starts from a tap, as iOS requires. Reads the day and its events; never changes them.
import { ALIVE } from './rules/horde.js';
import { makeRng } from './rules/rng.js';
import { MUSIC_RATE } from './music.js';
import { rain, SOUNDS } from './synth.js';

const rand = (a, b) => a + Math.random() * (b - a);
const RAIN = 0.055, CALM = 0.2, TENSE = 0.24;
const FADE = 0.04; // seconds; silent after about six of these
const VOICES = 16, HEARD = 24, STRIDE = 2.1;
// How many versions of each to make, so repeats don't sound like repeats
// Each gun's shot: lowest and highest pitch, length, loudness, thump
const SHOTS = {
  pistol: [4200, 5200, 0.14, 0.32, 170], smg: [4800, 5800, 0.09, 0.24, 200], shotgun: [2600, 3200, 0.42, 0.7, 120], revolver: [3000, 3600, 0.3, 0.6, 130], rifle: [3800, 4600, 0.5, 0.75, 100],
  autoShotgun: [2600, 3200, 0.3, 0.5, 120], heavyGun: [3200, 3800, 0.12, 0.42, 140],
};
const TAKES = { groan: 7, step: 4, splat: 3, thump: 2, casing: 2 };

export class Sound {
  constructor() { this.on = true; this.musicOn = true; this.made = {}; this.voices = 0; this.wait = { groan: 1, thunder: 12, heart: 0, blade: 0, pulse: 0 }; this.walked = 0; this.ear = { x: 0, z: 0 }; }

  /** The Sound setting. Off means silent, and nothing is worked out for it. */
  setOn(on) { this.on = on; if (on) this.wake(); else this.sleep(); }

  // Stopping or starting sound mid-wave clicks, so it always fades out before it stops and in after it starts
  fade(to) { const { gain } = this.master; gain.cancelScheduledValues(0); gain.setTargetAtTime(to, this.ac.currentTime, FADE); }
  sleep() {
    if (!this.ac || this.stopping) return;
    this.fade(0);
    this.stopping = setTimeout(() => this.ac.suspend(), FADE * 7000);
  }
  wake() {
    if (!this.ac) return;
    this.ac.resume();
    if (!this.stopping) return;
    clearTimeout(this.stopping); this.stopping = 0; this.fade(1);
  }

  /** The Music setting. It is only made once it is wanted. */
  setMusic(on) { this.musicOn = on; if (this.score) { const { gain } = this.score.out; gain.cancelScheduledValues(0); gain.setTargetAtTime(on ? 1 : 0, this.ac.currentTime, 0.2); } else if (on && this.ready) this.startMusic(); }

  startMusic() {
    if (this.score || this.writing) return;
    const { ac } = this, writer = this.writing = new Worker(new URL('./music-worker.js', import.meta.url), { type: 'module' });
    writer.onmessage = ({ data: { calm, tense } }) => {
      writer.terminate();
      const out = ac.createGain(), at = ac.currentTime + 0.1, layer = (sides, vol) => { const s = ac.createBufferSource(), g = ac.createGain(); s.buffer = this.buffer(sides, MUSIC_RATE); s.loop = true; g.gain.value = vol; s.connect(g).connect(out); s.start(at); return g; };
      out.gain.value = 0; out.gain.setTargetAtTime(this.musicOn ? 1 : 0, at, 1.2); out.connect(this.out);
      layer(calm, CALM); this.score = { out, tense: layer(tense, 0) }; this.writing = null;
    };
  }

  /** How near they are, 0 to 1: brings in the heavy half of the music, slowly. */
  tension(k) { if (this.score) this.score.tense.gain.setTargetAtTime(TENSE * k, this.ac.currentTime, 1.5); }

  start() {
    if (!this.on) return;
    if (this.ac) { this.wake(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ac = this.ac = new AC();
    this.master = ac.createGain(); this.master.connect(ac.destination);
    this.out = ac.createDynamicsCompressor(); this.out.connect(this.master);
    const buf = this.noise = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    ac.resume();
    // One sound per pause, so the first tap never stalls the picture
    const jobs = [() => this.startRain(), ...Object.keys(SOUNDS).flatMap(name => Array.from({ length: TAKES[name] ?? 1 }, () => () => this.make(name)))];
    const next = () => { jobs.shift()?.(); if (jobs.length) setTimeout(next, 12); else { this.ready = true; if (this.musicOn) this.startMusic(); } };
    setTimeout(next, 30);
  }

  buffer(sides, rate = this.ac.sampleRate) {
    const b = this.ac.createBuffer(sides.length, sides[0].length, rate);
    sides.forEach((s, i) => { b.getChannelData(i).set(s); });
    return b;
  }
  make(name) { (this.made[name] ||= []).push(this.buffer([SOUNDS[name](this.ac.sampleRate, makeRng(Math.random() * 2 ** 32))])); }
  startRain() {
    const { ac } = this, s = ac.createBufferSource(), g = ac.createGain(), t = ac.currentTime;
    s.buffer = this.buffer(rain(ac.sampleRate, makeRng(Math.random() * 2 ** 32))); s.loop = true;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(RAIN, t + 2);
    s.connect(g).connect(this.out); s.start();
  }

  /** Plays a made sound. `at` places it in the street: further is quieter, and it comes from that side. */
  say(name, vol, { at = null, rate = 1 } = {}) {
    const { ac } = this, takes = this.made[name];
    if (!takes || ac.state !== 'running' || this.voices >= VOICES) return;
    let pan = 0;
    if (at) { const dx = at.x - this.ear.x, d = Math.hypot(dx, at.z - this.ear.z); if (d > HEARD) return; vol *= (1 - d / HEARD) ** 1.5; pan = Math.max(-0.85, Math.min(0.85, dx / 12)); }
    const s = ac.createBufferSource(), g = ac.createGain();
    s.buffer = takes[Math.floor(Math.random() * takes.length)]; s.playbackRate.value = rate; g.gain.value = vol;
    s.connect(g);
    if (pan && ac.createStereoPanner) { const p = ac.createStereoPanner(); p.pan.value = pan; g.connect(p).connect(this.out); } else g.connect(this.out);
    this.voices++; s.onended = () => { this.voices--; };
    s.start();
  }

  /** What the street itself sounds like: groans near you, your steps, your heart, thunder far off. */
  scene(day, dt) {
    if (this.ac?.state !== 'running') return;
    const { hero, horde: h } = day, { wait } = this;
    for (const k of Object.keys(wait)) wait[k] -= dt;
    const moved = Math.hypot(hero.x - this.ear.x, hero.z - this.ear.z);
    this.ear.x = hero.x; this.ear.z = hero.z;
    // A new day starts somewhere else: that isn't a step
    if (moved < 2) this.walked += moved;
    if (this.walked > STRIDE * (hero.sprinting ? 1.2 : 0.8)) { this.walked = 0; this.say('step', hero.sprinting ? 0.3 : 0.17, { rate: rand(0.9, 1.1) }); }
    if (wait.groan <= 0) {
      const near = [];
      for (let i = 0; i < h.cap; i++) if (h.state[i] === ALIVE && Math.hypot(h.x[i] - hero.x, h.z[i] - hero.z) < 17) near.push(i);
      if (near.length) { const i = near[Math.floor(Math.random() * near.length)]; this.say('groan', 0.5, { at: { x: h.x[i], z: h.z[i] }, rate: h.size[i] > 1.3 ? 0.62 : h.kind[i] === 1 ? rand(1.25, 1.5) : rand(0.85, 1.15) }); }
      this.tension(day.roof || (day.quest && day.quest.clock < 60) ? 1 : Math.max(0, Math.min(1, (near.length - 3) / 10)));
      // More zombies groan more often
      wait.groan = rand(0.7, 1.5) / Math.max(0.5, Math.min(3, near.length / 9));
    }
    if (wait.thunder <= 0) { this.say('thunder', rand(0.2, 0.45), { rate: rand(0.75, 1.05) }); wait.thunder = rand(24, 60); }
    if (hero.hp < hero.maxHp * 0.3 && wait.heart <= 0) { this.say('heart', 0.75); wait.heart = 0.62 + hero.hp / hero.maxHp * 1.6; }
    const q = day.quest;
    if (!q) return;
    // The last minute quickens; the chopper is heard before it is seen
    const left = day.roof ? q.roofClock : q.clock;
    if (left < 60 && wait.pulse <= 0) { this.notes([110], 0, 0.1 + 0.12 * (1 - left / 60)); wait.pulse = 0.3 + left / 60 * 0.9; }
    if (day.roof && q.roofClock < 20 && wait.blade <= 0) { this.say('blade', 0.75 * (1 - q.roofClock / 20) ** 1.3 + 0.05); wait.blade = 0.095; }
  }

  burst(freq, len, vol, thump = 0, type = 'lowpass') {
    const { ac } = this;
    if (ac?.state !== 'running') return;
    const t = ac.currentTime, n = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    n.buffer = this.noise; f.type = type; f.frequency.setValueAtTime(freq, t); f.frequency.exponentialRampToValueAtTime(freq * 0.15, t + len);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + len);
    n.connect(f).connect(g).connect(this.out); n.start(t, Math.random()); n.stop(t + len);
    if (thump) {
      const o = ac.createOscillator(), og = ac.createGain();
      o.frequency.setValueAtTime(thump, t); o.frequency.exponentialRampToValueAtTime(32, t + len);
      og.gain.setValueAtTime(vol, t); og.gain.exponentialRampToValueAtTime(0.001, t + len);
      o.connect(og).connect(this.out); o.start(t); o.stop(t + len);
    }
  }
  /** Soft bell notes, one after another. */
  notes(list, gap, vol) {
    const { ac } = this;
    if (ac?.state !== 'running') return;
    list.forEach((f, i) => {
      const t = ac.currentTime + i * gap;
      for (const [k, v] of [[1, vol], [2.01, vol * 0.35]]) {
        const o = ac.createOscillator(), g = ac.createGain();
        o.frequency.value = f * k; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.1);
        o.connect(g).connect(this.out); o.start(t); o.stop(t + 1.15);
      }
    });
  }
  /** Plays what just happened. A crowd hit at once makes a few sounds, not dozens. */
  play(events) {
    if (!this.ac || !this.on) return;
    let kills = 0, hits = 0, blasts = 0, zaps = 0;
    for (const e of events) {
      if (e.type === 'shot') { const { wide } = e, [low, high, len, vol, thump] = SHOTS[e.gun]; this.burst(rand(low, high), len, vol, thump); this.say('casing', wide ? 0.12 : 0.07, { rate: wide ? 0.55 : rand(0.9, 1.1) }); }
      else if (e.type === 'boom') { this.boom(); this.say('debris', 0.5, { at: e }); }
      else if (e.type === 'blast') { if (blasts++ < 2) this.burst(1000, 0.5, 0.5, 90); }
      else if (e.type === 'shock') { if (zaps++ < 2) this.burst(7000, 0.13, 0.22, 0, 'bandpass'); }
      else if (e.type === 'kill') { if (kills++ < 3) this.say('splat', 0.5, { at: e, rate: e.kind === 'giant' ? 0.6 : rand(0.85, 1.2) }); }
      else if (e.type === 'hit') { if (hits++ < 2) this.say('thump', 0.3, { at: e, rate: rand(0.9, 1.2) }); }
      else if (e.type === 'bite') { this.bite(); this.say('groan', 0.4, { rate: rand(1.3, 1.6) }); }
      else if (e.type === 'dead') this.notes([196, 165, 131], 0.28, 0.2);
      else if (e.type === 'level') this.notes([330, 440], 0.07, 0.12);
      else if (e.type === 'oldBody') this.notes([294, 392, 494], 0.1, 0.16);
      else if (e.type === 'card') { this.notes([392], 0, 0.12); if (e.gun) this.say('swap', 0.5, { rate: 0.8 }); }
      else if (e.type === 'gold') this.notes([392, 494, 587, 784, 988], 0.09, 0.2);
      else if (e.type === 'reload') this.say('reload', 0.3);
      else if (e.type === 'search') this.say('rummage', 0.5, { rate: rand(0.85, 1.15) });
      else if (e.type === 'part') { this.say('reload', 0.5, { rate: 0.75 }); this.notes([262, 330, 392], 0.09, 0.16); }
      else if (e.type === 'medkit' || e.type === 'heal') { this.say('swap', 0.3, { rate: 0.8 }); this.notes([440, 554], 0.07, 0.1); }
      else if (e.type === 'stand') this.notes([147, 294, 440], 0.08, 0.2);
      else if (e.type === 'giant') { this.say('groan', 0.9, { rate: 0.45 }); this.say('thunder', 0.4); }
      else if (e.type === 'alarm') this.say('alarm', 0.32, { at: e });
      else if (e.type === 'roof') this.say('lift', 0.6);
      else if (e.type === 'bombed') { this.boom(); this.say('thunder', 1, { rate: 0.6 }); }
      else if (e.type === 'escaped') this.notes([262, 330, 392, 523, 659, 784], 0.12, 0.2);
    }
  }
  pause(on) { if (on || !this.on) this.sleep(); else this.wake(); }
  doors() { this.burst(700, 0.5, 0.8, 75); this.say('thunder', 0.25, { rate: 1.6 }); }
  boom() { this.burst(1100, 1.1, 1, 85); }
  bite() { this.burst(420, 0.2, 0.4, 90); }
}
