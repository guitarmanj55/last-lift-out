// Seeded randomness. The whole state is one number, so a day can be saved and carried on exactly.
export function makeRng(seed) {
  const rng = {
    state: seed >>> 0,
    next() {
      rng.state = (rng.state + 0x6d2b79f5) >>> 0;
      let t = rng.state;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
    range: (a, b) => a + rng.next() * (b - a),
    int: n => Math.floor(rng.next() * n),
    pick: list => list[Math.floor(rng.next() * list.length)],
  };
  return rng;
}
