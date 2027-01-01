// every: seconds between shots. spread: radians each side. pierce: zombies one bullet can pass into.
export const GUNS = {
  pistol: { name: 'Pistol', dmg: 40, every: 0.17, mag: 20, reload: 0.7, pellets: 1, spread: 0.02, range: 24, pierce: 1, knock: 3, lift: 0, noise: 14 },
  shotgun: { name: 'Shotgun', dmg: 26, every: 0.72, mag: 6, reload: 1.2, pellets: 9, spread: 0.2, range: 11, pierce: 2, knock: 4.5, lift: 4, noise: 26 },
};
