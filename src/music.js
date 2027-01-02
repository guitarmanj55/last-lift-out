// The music, made from numbers like every other sound. Pure, so tests can measure it.
// Two layers of the same 48 seconds, always in step: `calm` is always there, `tense` fades in as they close in.
const TAU = Math.PI * 2;
export const MUSIC_RATE = 22050, SONG_SECONDS = 48;
const BEAT = 0.75, CHORD = BEAT * 8;
const hz = n => 440 * 2 ** ((n - 69) / 12);
// D minor, two times round: the second time ends on the chord that wants to go home
const CHORDS = [[50, 57, 62, 65], [46, 58, 62, 65], [43, 58, 62, 67], [45, 57, 60, 64], [50, 57, 62, 65], [46, 58, 62, 65], [43, 55, 58, 62], [45, 57, 61, 64]];
// [beat in the song, note]: a few lonely notes, with long gaps
const TUNE = [[2, 74], [5, 77], [6, 76], [10, 74], [18, 70], [21, 74], [26, 72], [29, 69], [34, 74], [37, 77], [38, 81], [42, 77], [50, 79], [53, 77], [58, 76], [61, 73]];

/** Adds one steady tone, looping past the end. shape(k) is its loudness from start (0) to end (1). */
function tone(d, sr, at, freq, seconds, vol, shape) {
  const from = Math.floor(at * sr), n = Math.floor(seconds * sr), turn = 2 * Math.cos(TAU * freq / sr);
  // Each sample follows from the two before, far quicker than asking for a sine every time
  let a = 0, b = -Math.sin(TAU * freq / sr);
  // Loudness is worked out every 64 samples and glides between
  let v = shape(0) * vol, spot = from % d.length;
  for (let i = 0; i < n; i += 64) {
    const end = Math.min(n, i + 64), to = shape(end / n) * vol, step = (to - v) / (end - i);
    for (let k = i; k < end; k++) { d[spot] += a * v; v += step; if (++spot === d.length) spot = 0; const c = turn * a - b; b = a; a = c; }
  }
}
const swell = k => Math.sin(Math.PI * k) ** 1.2;
const struck = k => Math.min(1, k * 120) * Math.exp(-k * 6) * (1 - k);

/** Empty layers, and the jobs that fill them. Run every job, in order. */
export function song(sr = MUSIC_RATE) {
  const n = Math.round(SONG_SECONDS * sr), calm = [new Float32Array(n), new Float32Array(n)], tense = [new Float32Array(n)], jobs = [];
  CHORDS.forEach((notes, c) => {
    const at = c * CHORD;
    notes.forEach((note, i) => jobs.push(() => {
      // Each chord swells in under the last, a little out of tune between the two ears
      for (const [side, off] of [[0, 0.998], [1, 1.002]]) for (const [k, v] of [[1, 1], [2, 0.35], [3, 0.18], [5, 0.05]]) tone(calm[side], sr, at, hz(note) * k * off, CHORD * 1.5, (i ? 0.16 : 0.3) * v, swell);
    }));
    // The pulse: eight low notes and a heavy beat
    jobs.push(() => {
      for (let b = 0; b < 16; b++) for (const [k, v] of [[1, 0.5], [2, 0.5], [3, 0.3], [4, 0.14]]) tone(tense[0], sr, at + b * BEAT / 2, hz(notes[0]) * k, 0.42, v * (b % 4 ? 0.5 : 0.8), struck);
      for (let b = 0; b < 8; b += 2) for (const [f, v] of [[52, 1], [104, 0.5], [156, 0.2]]) tone(tense[0], sr, at + b * BEAT, f, 0.5, v, struck);
    });
  });
  for (const [beat, note] of TUNE) jobs.push(() => {
    for (const side of [0, 1]) for (const [k, v] of [[1, 0.3], [2, 0.1], [3.01, 0.04]]) {
      tone(calm[side], sr, beat * BEAT, hz(note) * k, 3.2, v, struck);
      // Its echo, from the other side of the street
      tone(calm[side], sr, beat * BEAT + 0.56, hz(note) * k, 3.2, v * (side === beat % 2 ? 0.45 : 0.12), struck);
    }
  });
  for (const layer of [calm, tense]) jobs.push(() => {
    let peak = 1e-9;
    for (const d of layer) for (const v of d) peak = Math.max(peak, Math.abs(v));
    for (const d of layer) for (let i = 0; i < n; i++) d[i] *= 0.9 / peak;
  });
  return { calm, tense, jobs };
}
