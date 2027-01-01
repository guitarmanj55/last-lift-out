// Picture quality steps, best first. sharp: most screen pixels per CSS pixel. shadow: map size, 0 for none.
export const QUALITY = [{ sharp: 2, shadow: 1024 }, { sharp: 1.5, shadow: 1024 }, { sharp: 1.5, shadow: 512 }, { sharp: 1, shadow: 0 }];
/** Where play starts. 2x held 60 fps, but two days in the game made Oli's iPhone very hot. */
export const START = 1;

const WINDOW = 3000, SLOW = 20, STOPPED = 250, UNEVEN = 0.15; // milliseconds, and the share of frames unlike the rest

/** One step lower if these frames were slow and uneven. Slow but steady is the phone saving power, which a plainer picture wouldn't help. Never goes up. */
export function chooseQuality(frames, level) {
  const mean = frames.reduce((a, b) => a + b, 0) / frames.length, usual = [...frames].sort((a, b) => a - b)[frames.length >> 1];
  const odd = frames.filter(ms => Math.abs(ms - usual) > usual * 0.3).length / frames.length;
  return mean > SLOW && odd > UNEVEN ? Math.min(QUALITY.length - 1, level + 1) : level;
}

/** Collects frame times during play and decides every 3 seconds. */
export class SlowWatch {
  constructor() { this.frames = []; this.total = 0; }
  frame(ms, level) {
    if (ms > STOPPED) return level; // a pause, not a slow picture
    this.frames.push(ms); this.total += ms;
    if (this.total < WINDOW) return level;
    const next = chooseQuality(this.frames, level);
    this.frames = []; this.total = 0;
    return next;
  }
}
