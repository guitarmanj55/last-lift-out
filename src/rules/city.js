// Solid things: keeps a body inside the city and out of walls, wrecks and barrels.

/** Moves `p` ({x, z}) the shortest way out of anything solid. */
export function pushOut(city, barrels, p, radius) {
  for (const c of city.circles) outOfCircle(p, c, c.r + radius);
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
  for (const r of city.rects) {
    const l = p.x - (r.x0 - radius), rt = r.x1 + radius - p.x, t = p.z - (r.z0 - radius), b = r.z1 + radius - p.z;
    if (l <= 0 || rt <= 0 || t <= 0 || b <= 0) continue;
    const m = Math.min(l, rt, t, b);
    if (m === b) p.z += b; else if (m === l) p.x -= l; else if (m === rt) p.x += rt; else p.z -= t;
  }
  const { x0, x1, z0, z1 } = city.bounds;
  p.x = Math.min(x1, Math.max(x0, p.x)); p.z = Math.min(z1, Math.max(z0, p.z));
}

/** How far a bullet travels before something solid. Returns { t, barrel }. */
export function rayStop(city, barrels, ox, oz, dx, dz, range) {
  let t = range, barrel = null;
  const circle = (c, r) => {
    const rx = c.x - ox, rz = c.z - oz, along = rx * dx + rz * dz, off = Math.abs(rx * dz - rz * dx);
    if (along <= 0 || off >= r) return false;
    const enter = Math.max(0, along - Math.sqrt(r * r - off * off));
    if (enter >= t) return false;
    t = enter;
    return true;
  };
  for (const c of city.circles) circle(c, c.r);
  for (const b of barrels) if (!b.gone && circle(b, BARREL_R)) barrel = b;
  for (const r of city.rects) {
    const tx0 = (r.x0 - ox) / dx, tx1 = (r.x1 - ox) / dx, tz0 = (r.z0 - oz) / dz, tz1 = (r.z1 - oz) / dz;
    const a = Math.max(Math.min(tx0, tx1), Math.min(tz0, tz1)), b = Math.min(Math.max(tx0, tx1), Math.max(tz0, tz1));
    if (a > 0 && a < b && a < t) { t = a; barrel = null; }
  }
  return { t, barrel };
}
