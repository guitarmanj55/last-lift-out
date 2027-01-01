// The tower's roof, where you hold out for the chopper. It sits far to the east of the streets, so both can be drawn in one world.
const X = 300;
const box = (x0, x1, z0, z1, h) => ({ x0: X + x0, x1: X + x1, z0, z1, h });
const UNITS = [box(-11, -7.5, -6, -4, 1.3), box(6.5, 10, -7, -5, 1.3), box(-12, -10, 4, 7, 1.1), box(9, 11, 3.5, 6.5, 1.1)];

export const ROOF = {
  name: 'Roof', bounds: { x0: X - 18, x1: X + 18, z0: -12, z1: 12 }, start: { x: X, z: 2 }, pad: { x: X, z: -2, r: 4.6 },
  units: UNITS, rects: UNITS.map(u => ({ ...u, low: true })), circles: [], barrels: [], puddles: [{ x: X - 8, z: 1, r: 2.2 }, { x: X + 6, z: 4, r: 2.4 }, { x: X + 1, z: -8, r: 2 }],
  // They climb over the edge, all the way round
  doors: [[-17, -8], [-17, 0], [-17, 8], [17, -8], [17, 0], [17, 8], [-9, -11.4], [0, -11.4], [9, -11.4], [-9, 11.4], [9, 11.4]].map(([x, z]) => ({ x: X + x, z })),
  doorsOnly: true,
  // A last stand, not a place to grow: fewer card stops, faster zombies
  xp: 0.35, runners: 0.28,
  horde: (_, day) => Math.min(120, 40 + Math.floor((120 - day.quest.roofClock) * 0.8)),
};
