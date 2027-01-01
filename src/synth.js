// Makes each sound as plain samples. Pure: dice come in as `rng`, so tests can measure the results.
const TAU = Math.PI * 2;

/** Scales to a peak of `top`, and fades both ends so nothing clicks. */
function finish(d, sr, top = 0.9, fadeIn = 0.002) {
  let peak = 1e-9;
  for (const v of d) peak = Math.max(peak, Math.abs(v));
  const a = Math.ceil(sr * fadeIn), b = Math.ceil(sr * 0.02), n = d.length;
  for (let i = 0; i < n; i++) d[i] *= top / peak * Math.min(1, i / a, (n - 1 - i) / b);
  return d;
}
const blank = (sr, seconds) => new Float32Array(Math.ceil(sr * seconds));
/** Adds a ringing tap. `slide` is how far the note moves by its end. */
function tap(d, sr, at, freq, decay, vol, slide = 1, wrap = false) {
  const s = Math.floor(at * sr), len = Math.floor(sr * decay * 6);
  let ph = 0;
  for (let i = 0; i < len; i++) {
    const k = s + i;
    if (k >= d.length && !wrap) return;
    ph += TAU * freq * (1 + (slide - 1) * i / len) / sr;
    d[k % d.length] += Math.sin(ph) * Math.exp(-i / sr / decay) * vol;
  }
}
/** Adds noise through a simple low-pass whose cutoff glides from `f0` to `f1`. */
function rush(d, sr, rng, at, len, f0, f1, vol, shape = k => Math.exp(-k * 5)) {
  const s = Math.floor(at * sr), n = Math.floor(len * sr);
  let a = 0, b = 0;
  for (let i = 0; i < n && s + i < d.length; i++) {
    const k = i / n, c = 1 - Math.exp(-TAU * (f0 + (f1 - f0) * k) / sr);
    a += (rng.range(-1, 1) - a) * c; b += (a - b) * c;
    d[s + i] += b * vol * shape(k);
  }
}

/** Rain as separate drops: many faint taps on the road, and a few round plops in puddles, over a low wash. Returns [left, right]. */
export function rain(sr, rng, seconds = 7) {
  const sides = [blank(sr, seconds), blank(sr, seconds)], n = sides[0].length;
  const both = (at, freq, decay, vol, slide) => { const pan = rng.next(); tap(sides[0], sr, at, freq, decay, vol * Math.sqrt(1 - pan), slide, true); tap(sides[1], sr, at, freq, decay, vol * Math.sqrt(pan), slide, true); };
  for (let i = 0; i < 190 * seconds; i++) both(rng.range(0, seconds), rng.range(700, 2600), rng.range(0.0008, 0.003), 0.05 + 0.5 * rng.next() ** 7);
  for (let i = 0; i < 9 * seconds; i++) both(rng.range(0, seconds), rng.range(420, 1100), rng.range(0.006, 0.016), rng.range(0.1, 0.34), rng.range(1.3, 1.9));
  // The wash is the distant downpour: dark, quiet, and swelling slowly. The ends overlap so it repeats unheard
  for (const d of sides) {
    const over = sr >> 1, wash = new Float32Array(n + over), c = 1 - Math.exp(-TAU * 320 / sr);
    let a = 0, b = 0;
    for (let i = 0; i < wash.length; i++) { a += (rng.range(-1, 1) - a) * c; b += (a - b) * c; wash[i] = b; }
    for (let i = 0; i < n; i++) {
      const k = Math.min(1, i / over), w = i < over ? wash[i] * k + wash[n + i] * (1 - k) : wash[i];
      d[i] += w * (0.16 + 0.05 * Math.sin(TAU * i / n * 2));
    }
  }
  let peak = 1e-9;
  for (const d of sides) for (const v of d) peak = Math.max(peak, Math.abs(v));
  for (const d of sides) for (let i = 0; i < n; i++) d[i] *= 0.9 / peak;
  return sides;
}

// Throat shapes: three resonances each
const VOWELS = [[620, 980, 2400], [430, 820, 2300], [340, 640, 2200], [560, 1150, 2500]];

function groan(sr, rng) {
  const len = rng.range(0.9, 1.9), d = blank(sr, len), from = rng.pick(VOWELS), to = rng.pick(VOWELS), f0 = rng.range(58, 92), rise = rng.range(0.1, 0.35), rough = rng.range(17, 27);
  const mem = [0, 0, 0, 0, 0, 0];
  let ph = 0, jitter = 0;
  for (let i = 0; i < d.length; i++) {
    const k = i / d.length, t = i / sr;
    jitter += (rng.range(-1, 1) - jitter) * 0.004;
    ph += f0 * (1 + rise * Math.sin(Math.PI * k) - 0.25 * k + jitter * 1.4) / sr;
    const buzz = (1 - (ph % 1)) ** 3 - 0.25, source = buzz * (0.72 + 0.28 * Math.sin(TAU * rough * t)) + rng.range(-1, 1) * 0.07;
    let out = 0;
    for (let v = 0; v < 3; v++) {
      const f = from[v] + (to[v] - from[v]) * k, r = Math.exp(-Math.PI * (70 + v * 45) / sr), y = source * (1 - r) + 2 * r * Math.cos(TAU * f / sr) * mem[v * 2] - r * r * mem[v * 2 + 1];
      mem[v * 2 + 1] = mem[v * 2]; mem[v * 2] = y;
      out += y * [1, 0.6, 0.16][v];
    }
    d[i] = out * Math.sin(Math.PI * Math.min(1, k * 1.02)) ** 0.7;
  }
  return finish(d, sr, 0.9, 0.02);
}

/** A boot on wet road. */
function step(sr, rng) {
  const d = blank(sr, 0.2);
  tap(d, sr, 0.002, rng.range(75, 100), 0.018, 0.9, 0.6);
  rush(d, sr, rng, 0.004, 0.07, 1900, 500, 1.5);
  for (let i = 0; i < 5; i++) tap(d, sr, rng.range(0.03, 0.11), rng.range(900, 2300), 0.0025, rng.range(0.05, 0.16), 1.5);
  return finish(d, sr);
}

/** A body dropping: a thud with something wet in it. */
function splat(sr, rng) {
  const d = blank(sr, 0.42);
  tap(d, sr, 0.001, rng.range(95, 130), 0.035, 0.8, 0.45);
  rush(d, sr, rng, 0, 0.16, 2100, 260, 2.2);
  for (let i = 0; i < 9; i++) tap(d, sr, rng.range(0.02, 0.26), rng.range(240, 720), 0.007, rng.range(0.08, 0.28), 1.8);
  return finish(d, sr);
}

function thump(sr, rng) { const d = blank(sr, 0.22); tap(d, sr, 0.001, rng.range(140, 190), 0.02, 0.9, 0.5); rush(d, sr, rng, 0, 0.06, 1500, 300, 1.5); return finish(d, sr); }

const METAL = [1370, 2210, 3480, 4630];
function clack(d, sr, rng, at, vol, pitch = 1) {
  METAL.forEach((f, i) => { tap(d, sr, at + i * 0.0006, f * pitch * rng.range(0.96, 1.04), 0.011 - i * 0.002, vol * [0.6, 0.8, 0.5, 0.25][i]); });
  tap(d, sr, at, 210 * pitch, 0.012, vol * 0.7, 0.7);
}
/** Magazine out, magazine in, slide back. */
function reload(sr, rng) { const d = blank(sr, 0.62); clack(d, sr, rng, 0.002, 0.5, 0.8); clack(d, sr, rng, 0.33, 0.9, 0.7); clack(d, sr, rng, 0.46, 0.7, 1.1); clack(d, sr, rng, 0.5, 0.9, 0.95); return finish(d, sr); }
function swap(sr, rng) { const d = blank(sr, 0.2); rush(d, sr, rng, 0, 0.08, 900, 2200, 0.5, k => Math.sin(Math.PI * k)); clack(d, sr, rng, 0.07, 0.8); return finish(d, sr); }

/** An empty case bouncing on the road. */
function casing(sr, rng) {
  const d = blank(sr, 0.5), f = rng.range(3600, 4700);
  let at = 0.002, vol = 0.9;
  for (let i = 0; i < 4; i++) { tap(d, sr, at, f * rng.range(0.98, 1.02), 0.02, vol); tap(d, sr, at, f * 1.62, 0.009, vol * 0.4); at += 0.13 * 0.62 ** i; vol *= 0.5; }
  return finish(d, sr);
}

function thunder(sr, rng) {
  const d = blank(sr, 5);
  rush(d, sr, rng, 0, 4.9, 210, 60, 1, k => Math.sin(Math.PI * Math.min(1, k * 1.6) / 2) * (1 - k) ** 1.5);
  for (let i = 0; i < 5; i++) rush(d, sr, rng, rng.range(0.1, 2.6), rng.range(0.6, 1.3), 260, 70, rng.range(0.6, 1.4), k => Math.min(1, k * 9) * (1 - k) ** 2);
  return finish(d, sr, 0.9, 0.1);
}

/** Two soft thuds, for low health. */
function heart(sr) { const d = blank(sr, 0.5); tap(d, sr, 0.002, 62, 0.045, 1, 0.7); tap(d, sr, 0.2, 54, 0.05, 0.7, 0.7); return finish(d, sr, 0.9, 0.006); }

/** Debris after an explosion. */
function debris(sr, rng) { const d = blank(sr, 1.5); for (let i = 0; i < 46; i++) { const at = 0.04 + 1.15 * rng.next() ** 1.6; tap(d, sr, at, rng.range(500, 3400), rng.range(0.003, 0.014), rng.range(0.1, 0.8) * (1.25 - at)); } return finish(d, sr); }

/** Rummaging: cloth, tins and paper. */
function rummage(sr, rng) { const d = blank(sr, 0.5); for (let i = 0; i < 4; i++) rush(d, sr, rng, i * 0.1 + rng.range(0, 0.05), 0.09, 2400, 900, rng.range(0.5, 1), k => Math.sin(Math.PI * k)); for (let i = 0; i < 3; i++) clack(d, sr, rng, rng.range(0.02, 0.38), rng.range(0.15, 0.4), rng.range(0.6, 1.2)); return finish(d, sr); }

/** One whoop of a car alarm. */
function alarm(sr) {
  const d = blank(sr, 0.5);
  let ph = 0;
  for (let i = 0; i < d.length; i++) { const k = i / d.length; ph += (k < 0.5 ? 760 : 560) / sr; d[i] = (Math.sin(TAU * ph) + Math.sin(TAU * ph * 3) * 0.28) * Math.sin(Math.PI * (k * 2 % 1)) ** 0.3; }
  return finish(d, sr, 0.9, 0.004);
}

/** One beat of the chopper's blades. */
function blade(sr, rng) { const d = blank(sr, 0.16); tap(d, sr, 0.001, 88, 0.022, 0.9, 0.55); rush(d, sr, rng, 0, 0.12, 620, 180, 1.9); return finish(d, sr, 0.9, 0.006); }

/** The tower lift: a bell, then a motor. */
function lift(sr) {
  const d = blank(sr, 2.6);
  for (const [f, v] of [[1046, 0.9], [2093, 0.3], [3140, 0.12]]) tap(d, sr, 0.002, f, 0.28, v);
  for (let i = Math.floor(sr * 0.5); i < d.length; i++) { const t = i / sr - 0.5; d[i] += (Math.sin(TAU * 74 * t) + 0.5 * Math.sin(TAU * 148.6 * t) + 0.25 * Math.sin(TAU * 223 * t)) * 0.3 * Math.min(1, t * 3, (2.1 - t) * 3); }
  return finish(d, sr);
}

export const SOUNDS = { groan, step, splat, thump, reload, swap, casing, thunder, heart, debris, rummage, alarm, blade, lift };
