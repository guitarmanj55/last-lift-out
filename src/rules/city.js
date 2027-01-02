// The city's solid things, its day's wrecks, and the way round them.

const SQUARE = 4, SPARE = 3; // metres; SPARE covers a body's width and being pushed aside
const squares = new WeakMap();

/** The solid things that could touch a body near here: { rects, circles }. Sorted into squares once per city, so a crowd doesn't check every wall in town. */
export function nearby(city, x, z) {
  let s = squares.get(city);
  const { x0, x1, z0, z1 } = city.bounds;
  if (!s) { const w = Math.ceil((x1 - x0) / SQUARE); s = { w, d: Math.ceil((z1 - z0) / SQUARE), lists: [] }; squares.set(city, s); }
  const i = Math.min(s.w - 1, Math.max(0, Math.floor((x - x0) / SQUARE))), j = Math.min(s.d - 1, Math.max(0, Math.floor((z - z0) / SQUARE))), k = i + j * s.w;
  return s.lists[k] ??= listFor(city, x0 + i * SQUARE, z0 + j * SQUARE);
}
function listFor(city, x, z) {
  const touches = (ax, bx, az, bz) => bx > x - SPARE && ax < x + SQUARE + SPARE && bz > z - SPARE && az < z + SQUARE + SPARE;
  return { rects: city.rects.filter(r => touches(r.x0, r.x1, r.z0, r.z1)), circles: city.circles.filter(c => touches(c.x - c.r, c.x + c.r, c.z - c.r, c.z + c.r)) };
}

/** Moves `p` ({x, z}) the shortest way out of anything solid. */
export function pushOut(city, barrels, p, radius) {
  for (const c of nearby(city, p.x, p.z).circles) outOfCircle(p, c, c.r + radius);
  for (const b of barrels) if (!b.gone) outOfCircle(p, b, BARREL_R + radius);
  keepInside(city, p, radius);
}

export const BARREL_R = 0.42;

export function outOfCircle(p, c, r) {
  const dx = p.x - c.x, dz = p.z - c.z, d2 = dx * dx + dz * dz;
  if (d2 >= r * r) return false;
  if (d2 < 1e-12) { p.x += r; return true; }
  const d = Math.sqrt(d2), k = (r - d) / d;
  p.x += dx * k; p.z += dz * k;
  return true;
}

export function keepInside(city, p, radius) {
  for (const r of nearby(city, p.x, p.z).rects) {
    const l = p.x - (r.x0 - radius), rt = r.x1 + radius - p.x, t = p.z - (r.z0 - radius), b = r.z1 + radius - p.z;
    if (l <= 0 || rt <= 0 || t <= 0 || b <= 0) continue;
    const m = Math.min(l, rt, t, b);
    if (m === b) p.z += b; else if (m === l) p.x -= l; else if (m === rt) p.x += rt; else p.z -= t;
  }
  const { x0, x1, z0, z1 } = city.bounds;
  p.x = Math.min(x1, Math.max(x0, p.x)); p.z = Math.min(z1, Math.max(z0, p.z));
}

/** How far a bullet travels before something solid. Returns { t, barrel, nx, nz }: the last two point straight out of what it hit. */
export function rayStop(city, barrels, ox, oz, dx, dz, range) {
  let t = range, barrel = null, nx = 0, nz = 0;
  const circle = (c, r) => {
    const rx = c.x - ox, rz = c.z - oz, along = rx * dx + rz * dz, off = Math.abs(rx * dz - rz * dx);
    if (along <= 0 || off >= r) return false;
    const enter = Math.max(0, along - Math.sqrt(r * r - off * off));
    if (enter >= t) return false;
    t = enter; nx = (ox + dx * t - c.x) / r; nz = (oz + dz * t - c.z) / r;
    return true;
  };
  for (const c of city.circles) circle(c, c.r);
  for (const b of barrels) if (!b.gone && circle(b, BARREL_R)) barrel = b;
  for (const r of city.rects) {
    if (r.low) continue; // over the top
    const tx0 = (r.x0 - ox) / dx, tx1 = (r.x1 - ox) / dx, tz0 = (r.z0 - oz) / dz, tz1 = (r.z1 - oz) / dz;
    const a = Math.max(Math.min(tx0, tx1), Math.min(tz0, tz1)), b = Math.min(Math.max(tx0, tx1), Math.max(tz0, tz1));
    if (a > 0 && a < b && a < t) { t = a; barrel = null; const side = Math.min(tx0, tx1) > Math.min(tz0, tz1); nx = side ? -Math.sign(dx) : 0; nz = side ? 0 : -Math.sign(dz); }
  }
  return { t, barrel, nx, nz };
}

/** True if a body of this size can stand here. */
export function walkable(city, x, z, radius) {
  const { x0, x1, z0, z1 } = city.bounds;
  if (x < x0 || x > x1 || z < z0 || z > z1) return false;
  for (const r of city.rects) if (x > r.x0 - radius && x < r.x1 + radius && z > r.z0 - radius && z < r.z1 + radius) return false;
  for (const c of city.circles) if ((x - c.x) ** 2 + (z - c.z) ** 2 < (c.r + radius) ** 2) return false;
  return true;
}

const COLORS = [0x7b3b2a, 0x3f5a66, 0x8d8a80, 0x6e6a2e, 0x54303f, 0x2f4a3a], FAR = 65535, BODY = 0.5;

/** The same streets with this day's wrecks, barricades and barrels. Everything you need stays reachable. */
export function layOut(city, rng) {
  if (!city.daily) return city;
  for (let n = 0; n < 50; n++) {
    const laid = scatter(city, rng), field = pathField(makeGrid(laid), city.start.x, city.start.z);
    const canReach = at => [[1.6, 0], [-1.6, 0], [0, 1.6], [0, -1.6]].some(([x, z]) => walkable(laid, at.x + x, at.z + z, 0.4) && field.at(at.x + x, at.z + z) < FAR);
    if (walkable(laid, city.start.x, city.start.z, 1.5) && [...city.hides, city.tower].every(canReach)) { chooseVan(laid, field, rng); return laid; }
  }
  // Never expected: clear streets beat a day that can't be won
  return { ...scatter(city, rng), wrecks: [], barricades: [], rects: city.rects, circles: city.circles };
}

/** One of the day's wrecks is a lift engineer's van: a walk from the start, with room to stand at its side. */
function chooseVan(city, field, rng) {
  const beside = c => [1.7, -1.7].some(k => { const x = c.x + Math.sin(c.turn) * k, z = c.z + Math.cos(c.turn) * k; return walkable(city, x, z, 0.4) && field.at(x, z) < FAR; });
  const able = city.wrecks.filter(c => Math.hypot(c.x - city.start.x, c.z - city.start.z) > 40 && beside(c));
  if (able.length) Object.assign(rng.pick(able), { van: true, police: false, alarm: false });
}

function scatter(city, rng) {
  const { daily, streets } = city, wrecks = [], barricades = [], barrels = [], keep = [city.start, city.tower, ...city.hides];
  const clear = (x, z, gap, list, apart) => walkable(city, x, z, gap) && keep.every(k => Math.hypot(k.x - x, k.z - z) > 6) && list.every(o => Math.hypot(o.x - x, o.z - z) > apart);
  const spot = (gap, list, apart) => {
    for (let n = 0; n < 60; n++) {
      const s = rng.pick(streets), a = rng.range(s.from, s.to), b = s.mid + rng.range(-s.off, s.off), x = s.along === 'x' ? a : b, z = s.along === 'x' ? b : a;
      if (clear(x, z, gap, list, apart)) return { x, z, along: s.along };
    }
    return null;
  };
  while (wrecks.length < daily.wrecks) {
    const at = spot(2.5, wrecks, 8);
    if (!at) break;
    wrecks.push({ x: at.x, z: at.z, turn: (at.along === 'z' ? Math.PI / 2 : 0) + rng.range(-0.6, 0.6), color: rng.pick(COLORS), police: rng.next() < 0.14, alarm: rng.next() < 0.3 });
  }
  while (barricades.length < daily.barricades) {
    const at = spot(2.6, [...wrecks, ...barricades], 7);
    if (!at) break;
    const [w, d] = at.along === 'z' ? [2, 0.4] : [0.4, 2];
    barricades.push({ x: at.x, z: at.z, x0: at.x - w, x1: at.x + w, z0: at.z - d, z1: at.z + d, low: true });
  }
  while (barrels.length < daily.barrels) barrels.push(spot(1, [...wrecks, ...barricades, ...barrels], 3.5) ?? { ...city.spareSpots[barrels.length % city.spareSpots.length] });
  return {
    ...city, wrecks, barricades, barrels: barrels.map(({ x, z }) => ({ x, z })),
    rects: [...city.rects, ...barricades],
    circles: [...city.circles, ...wrecks.flatMap(c => [-1.4, 0, 1.4].map(o => ({ x: c.x + Math.cos(c.turn) * o, z: c.z - Math.sin(c.turn) * o, r: 1.02 })))],
  };
}

/** One-metre squares a body can stand in. */
export function makeGrid(city) {
  const { x0, x1, z0, z1 } = city.bounds, w = Math.ceil(x1 - x0), d = Math.ceil(z1 - z0), open = new Uint8Array(w * d).fill(1);
  const block = (ax, bx, az, bz, inside) => {
    for (let j = Math.max(0, Math.floor(az - z0 - 0.5)); j <= Math.min(d - 1, Math.ceil(bz - z0)); j++) for (let i = Math.max(0, Math.floor(ax - x0 - 0.5)); i <= Math.min(w - 1, Math.ceil(bx - x0)); i++) if (inside(x0 + i + 0.5, z0 + j + 0.5)) open[i + j * w] = 0;
  };
  for (const r of city.rects) block(r.x0 - BODY, r.x1 + BODY, r.z0 - BODY, r.z1 + BODY, (x, z) => x > r.x0 - BODY && x < r.x1 + BODY && z > r.z0 - BODY && z < r.z1 + BODY);
  for (const c of city.circles) { const r = c.r + BODY; block(c.x - r, c.x + r, c.z - r, c.z + r, (x, z) => (x - c.x) ** 2 + (z - c.z) ** 2 < r * r); }
  return { x0, z0, w, d, open, rects: city.rects, queue: new Int32Array(w * d) };
}

const cellOf = (g, x, z) => Math.min(g.w - 1, Math.max(0, Math.floor(x - g.x0))) + g.w * Math.min(g.d - 1, Math.max(0, Math.floor(z - g.z0)));

/** Steps to (x, z) from every square: everyone hunting reads the same field. Pass the last one back in to reuse its memory. */
export function pathField(g, x, z, field = null) {
  const { w, d, open, queue } = g, dist = field?.dist ?? new Uint16Array(w * d);
  dist.fill(FAR);
  let head = 0, tail = 0;
  const from = cellOf(g, x, z), ci = from % w, cj = (from / w) | 0;
  // Pressed against a wall, the hero's own square may count as blocked
  for (let r = 0; r < 4 && !tail; r++) for (let j = Math.max(0, cj - r); j <= Math.min(d - 1, cj + r); j++) for (let i = Math.max(0, ci - r); i <= Math.min(w - 1, ci + r); i++) { const k = i + j * w; if (open[k] && dist[k] === FAR) { dist[k] = 0; queue[tail++] = k; } }
  while (head < tail) {
    const k = queue[head++], n = dist[k] + 1, i = k % w;
    if (i > 0 && open[k - 1] && dist[k - 1] === FAR) { dist[k - 1] = n; queue[tail++] = k - 1; }
    if (i < w - 1 && open[k + 1] && dist[k + 1] === FAR) { dist[k + 1] = n; queue[tail++] = k + 1; }
    if (k >= w && open[k - w] && dist[k - w] === FAR) { dist[k - w] = n; queue[tail++] = k - w; }
    if (k < w * (d - 1) && open[k + w] && dist[k + w] === FAR) { dist[k + w] = n; queue[tail++] = k + w; }
  }
  return field ?? { g, dist, at: (ax, az) => dist[cellOf(g, ax, az)] };
}

const SLIM = 0.25, inWall = (g, x, z) => g.rects.some(r => x > r.x0 - SLIM && x < r.x1 + SLIM && z > r.z0 - SLIM && z < r.z1 + SLIM);
/** True if a wall, or its corner, lies between a body and the middle of a square. */
function fenced(g, x, z, cell) {
  const cx = g.x0 + cell % g.w + 0.5, cz = g.z0 + ((cell / g.w) | 0) + 0.5;
  for (let n = 1; n < 10; n++) if (inWall(g, x + (cx - x) * n / 10, z + (cz - z) * n / 10)) return true;
  return false;
}

/** Puts the middle of a square nearer the hero into `out`. Looks two squares on in the open, but only one beside a wall, where the second would cut the corner. False if there is no way. */
export function nextStep({ g, dist }, x, z, out) {
  const { w, d } = g;
  let k = cellOf(g, x, z), moved = false, tight = false;
  for (let n = 0; n < 2 && !tight; n++) {
    const i = k % w, j = (k / w) | 0;
    let best = dist[k], to = -1;
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
      const ni = i + a, nj = j + b;
      if (ni < 0 || nj < 0 || ni >= w || nj >= d) continue;
      const c = ni + nj * w;
      tight ||= dist[c] === FAR;
      // Never cut a blocked corner, unless this square is itself blocked and any way out will do
      if (dist[c] >= best || (a && b && dist[k] !== FAR && (dist[i + a + j * w] === FAR || dist[i + (j + b) * w] === FAR)) || (dist[k] === FAR && fenced(g, x, z, c))) continue;
      best = dist[c]; to = c;
    }
    if (to < 0) break;
    k = to; moved = true;
  }
  if (moved) { out.x = g.x0 + k % w + 0.5; out.z = g.z0 + ((k / w) | 0) + 0.5; }
  return moved;
}

/** True if nothing solid stands between two places. */
export function clearWay(g, ax, az, bx, bz) {
  const n = Math.ceil(Math.hypot(bx - ax, bz - az) * 2);
  for (let i = 1; i < n; i++) if (!g.open[cellOf(g, ax + (bx - ax) * i / n, az + (bz - az) * i / n)]) return false;
  return true;
}

/** True if the camera might show this place. It looks north from above, so it sees further that way. */
export function inView(hero, x, z) {
  const dx = Math.abs(x - hero.x), dz = z - hero.z;
  return dz > -25 && dz < 8.5 && dx < 16.6 + 0.66 * Math.max(0, -dz);
}
