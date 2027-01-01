// Sound, made in the app from noise and tones. Starts from a tap, as iOS requires.
const rand = (a, b) => a + Math.random() * (b - a);

export class Sound {
  start() {
    if (this.ac) { this.ac.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ac = this.ac = new AC();
    this.out = ac.createDynamicsCompressor(); this.out.connect(ac.destination);
    const buf = this.noise = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const rain = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    rain.buffer = buf; rain.loop = true; f.type = 'bandpass'; f.frequency.value = 2400; f.Q.value = 0.4; g.gain.value = 0.035;
    rain.connect(f).connect(g).connect(this.out); rain.start();
    ac.resume();
  }
  burst(freq, len, vol, thump = 0, type = 'lowpass') {
    const ac = this.ac;
    if (!ac) return;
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
    const ac = this.ac;
    if (!ac) return;
    list.forEach((f, i) => {
      const t = ac.currentTime + i * gap;
      for (const [k, v] of [[1, vol], [2.01, vol * 0.35]]) {
        const o = ac.createOscillator(), g = ac.createGain();
        o.frequency.value = f * k; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.1);
        o.connect(g).connect(this.out); o.start(t); o.stop(t + 1.15);
      }
    });
  }
  /** Plays what just happened. */
  play(events) {
    for (const e of events) {
      if (e.type === 'shot') this[e.rays.length > 1 ? 'shotgun' : 'pistol']();
      else if (e.type === 'boom') this.boom();
      else if (e.type === 'kill' || e.type === 'hit') this.hit();
      else if (e.type === 'bite') this.bite();
      else if (e.type === 'level') this.notes([330, 440], 0.07, 0.12);
      else if (e.type === 'past') this.notes([392, 523, 659, 784], 0.08, 0.16);
      else if (e.type === 'oldBody') this.notes([294, 392, 494], 0.1, 0.16);
      else if (e.type === 'card') this.notes([392], 0, 0.12);
      else if (e.type === 'gold') this.notes([392, 494, 587, 784, 988], 0.09, 0.2);
      else if (e.type === 'reload' || e.type === 'swap') this.burst(3000, 0.05, 0.12, 0, 'bandpass');
    }
  }
  pause(on) { if (this.ac) { if (on) this.ac.suspend(); else this.ac.resume(); } }
  pistol() { this.burst(rand(4200, 5200), 0.14, 0.32, 170); }
  shotgun() { this.burst(rand(2600, 3200), 0.42, 0.7, 120); }
  boom() { this.burst(1100, 1.1, 1, 85); }
  hit() { const n = performance.now(); if (n - (this.last || 0) < 45) return; this.last = n; this.burst(700, 0.07, 0.16); }
  bite() { this.burst(420, 0.2, 0.4, 90); }
}
