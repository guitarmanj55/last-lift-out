// every: seconds between shots. spread: radians each side; move: more of it while walking. pierce: zombies one bullet can hit. stun: seconds a hit staggers.
// Every gun has endless ammo, but reloads. You start with the pistol, weak on purpose; the rest are cards.
export const GUNS = {
  pistol: { name: 'Pistol', dmg: 24, every: 0.26, mag: 12, reload: 1, pellets: 1, spread: 0.02, range: 24, pierce: 1, knock: 2, lift: 0, noise: 14 },
  smg: { name: 'Micro SMG', short: 'SMG', dmg: 24, every: 1 / 12, mag: 30, reload: 0.6, pellets: 1, spread: 0.05, move: 0.09, range: 19, pierce: 1, knock: 1.6, lift: 0, noise: 16, stun: 0.3 },
  shotgun: { name: 'Shotgun', dmg: 26, every: 0.72, mag: 6, reload: 1.2, pellets: 9, spread: 0.2, range: 11, pierce: 2, knock: 4.5, lift: 4, noise: 26 },
  revolver: { name: 'Revolver', dmg: 110, every: 0.5, mag: 6, reload: 0.95, pellets: 1, spread: 0.01, range: 26, pierce: 3, knock: 6, lift: 2, noise: 20 },
  rifle: { name: 'Hunting Rifle', short: 'Rifle', dmg: 160, every: 0.75, mag: 5, reload: 1.2, pellets: 1, spread: 0, range: 34, pierce: 5, knock: 7, lift: 3, noise: 34 },
  // Burst cards: 30 seconds, no reloading
  autoShotgun: { name: 'Auto Shotgun', dmg: 24, every: 0.2, mag: Infinity, reload: 0, pellets: 8, spread: 0.2, range: 12, pierce: 2, knock: 4, lift: 4, noise: 26, burst: true },
  heavyGun: { name: 'Heavy Machine Gun', short: 'Heavy Gun', dmg: 48, every: 1 / 12, mag: Infinity, reload: 0, pellets: 1, spread: 0.05, range: 26, pierce: 3, knock: 3.5, lift: 2, noise: 26, burst: true },
};
export const shortName = id => GUNS[id].short ?? GUNS[id].name;
export const BURST_GUNS = Object.keys(GUNS).filter(id => GUNS[id].burst), ALL_GUNS = Object.keys(GUNS).filter(id => !GUNS[id].burst);
