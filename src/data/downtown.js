// Downtown, 160 x 120 metres. North is -z, the top of the screen. The streets never change; layOut() in rules/city.js adds each day's wrecks, barricades and barrels.
//
//   north street      z -52..-40     west street    x -58..-47
//   neon high street  z -16..-2      middle street  x -12..-1
//   south street      z 22..34       east street    x 38..49
import { ROOF } from './roof.js';

const building = (x0, x1, z0, z1, h, style = 'shops') => ({ x0, x1, z0, z1, h, style });
const wall = (x0, x1, z0, z1) => ({ x0, x1, z0, z1, low: true }); // bullets pass over

const BUILDINGS = [
  // Behind the north street, with two dark gaps
  building(-80, -40, -62, -52, 8), building(-36, -2, -62, -52, 10), building(-2, 24, -62, -52, 7), building(28, 80, -62, -52, 9),
  // Between the north street and the high street
  building(-80, -58, -40, -27, 7, 'plain'), building(-47, -32, -40, -16, 9), building(-27, -12, -40, -16, 11),
  building(-1, 16, -40, -16, 10), building(21, 38, -40, -16, 8), building(56, 74, -40, -21, 24, 'tower'),
  // Market alleys, and the blocks east of them
  building(-1, 9, -2, 8, 5), building(14, 24, -2, 8, 6), building(29, 38, -2, 8, 5), building(-1, 9, 13, 22, 6), building(14, 24, 13, 22, 5), building(29, 38, 13, 22, 6),
  building(49, 62, -2, 22, 8), building(67, 80, -2, 22, 10),
  // South side
  building(-80, -62, 38, 60, 6, 'plain'), building(-47, -32, 34, 60, 7), building(-27, -12, 34, 60, 8), building(6, 22, 38, 45, 3.6, 'kiosk'), building(49, 80, 54, 60, 5, 'plain'),
];

const WALLS = [
  wall(-79, -72, -1.3, -0.9), wall(-66, -59, -1.3, -0.9), wall(-59.4, -59, -1, 6), wall(-59.4, -59, 14, 21), // car park
  wall(-45, -33, 1, 1.2), wall(-27, -15, 1, 1.2), wall(-45, -33, 20, 20.2), wall(-27, -15, 20, 20.2), // basketball court
  wall(-45, -44.8, 1, 8), wall(-45, -44.8, 13, 20), wall(-15.2, -15, 1, 8), wall(-15.2, -15, 13, 20),
  wall(-79, -72, -17, -16.7), wall(-66, -59, -17, -16.7), // scrap yard
];
const STALLS = [wall(9, 10.1, 1, 4), wall(12.9, 14, 15, 18), wall(24, 25.1, 2, 5), wall(27.9, 29, 16, 19), wall(17, 20, 8, 9.1)];
const PUMPS = [10, 18, 26].map(x => wall(x - 0.45, x + 0.45, 50.1, 51.9));
const BUSES = [{ x0: 53, x1: 63, z0: 45.5, z1: 48.1 }, { x0: 67, x1: 77, z0: 49, z1: 51.6 }];

const PARKED = [[-75, 4, 1.5, 0x54303f], [-70, 4.2, 1.62, 0x3f5a66], [-64, 9, 0.1, 0x6e6a2e], [-70, 18, 1.5, 0x8d8a80], [-64, 18, 1.45, 0x2f4a3a], [-72, -23, 0.5, 0x5a4636], [-64, -24, -0.3, 0x4a4d52]].map(([x, z, turn, color]) => ({ x, z, turn, color }));
const LAMPS = [
  ...[-70, -40, -20, 8, 32, 60].map(x => [x, -3.1]), ...[-66, -30, 4, 30, 66].map(x => [x, -41.1]), ...[-40, -6, 20, 56, 74].map(x => [x, 32.9]),
  ...[-44, 2, 44].map(z => [-48.1, z + 14]), ...[6, 46].map(z => [-2.1, z]), ...[-28, 12, 44].map(z => [48, z]),
].map(([x, z], i) => ({ x, z, faulty: i % 5 === 3 }));
const TREES = [[-50, 20], [-50, -30], [-10, 40], [-10, -30], [41, -26], [41, 30], [60, 37], [70, 37]].map(([x, z]) => ({ x, z }));

/** Where a lift part may be. Each stands on its own, so you learn its shape and place. */
const HIDES = [
  { x: -77, z: 12, kind: 'cases' }, { x: -18, z: 17.5, kind: 'locker' }, { x: 13.3, z: 12.3, kind: 'skip' }, { x: 20, z: 46, kind: 'locker' }, { x: 75.5, z: 41.5, kind: 'skip' },
  { x: -77, z: -20, kind: 'skip' }, { x: -31.2, z: -36, kind: 'locker' }, { x: 10, z: -51, kind: 'cases' }, { x: 66, z: 12, kind: 'locker' }, { x: -28, z: 50, kind: 'skip' },
];

const car = c => [-1.4, 0, 1.4].map(o => ({ x: c.x + Math.cos(c.turn) * o, z: c.z - Math.sin(c.turn) * o, r: 1.02 }));

export const DOWNTOWN = {
  roof: ROOF,
  name: 'Downtown', w: 160, d: 120,
  bounds: { x0: -79, x1: 79, z0: -57.5, z1: 59.5 },
  start: { x: -70, z: 28 },
  tower: { x: 65, z: -19.5 }, // the lift doors, on the tower's south side
  buildings: BUILDINGS, walls: WALLS, stalls: STALLS, pumps: PUMPS, buses: BUSES, parked: PARKED, lamps: LAMPS, trees: TREES, hides: HIDES,
  rects: [...BUILDINGS, ...WALLS, ...STALLS, ...PUMPS, ...BUSES],
  circles: [...PARKED.flatMap(car), ...LAMPS.map(l => ({ x: l.x, z: l.z, r: 0.3 })), ...TREES.map(t => ({ x: t.x, z: t.z, r: 0.4 })), ...HIDES.map(h => ({ x: h.x, z: h.z, r: 0.75 }))],
  barrels: [],
  // Dark gaps a zombie may step out of, even in view
  doors: [[-38, -55], [26, -55], [-29.5, -29], [18.5, -29], [-29.5, 56], [64.5, 9], [11.5, 10.5], [26.5, 10.5]].map(([x, z]) => ({ x, z })),
  // Streets that get wrecks: along x or z, with the middle line and how far off it a wreck may stand
  streets: [
    { along: 'x', from: -76, to: 76, mid: -46, off: 3.6 }, { along: 'x', from: -76, to: 76, mid: -9, off: 4.6 }, { along: 'x', from: -60, to: 76, mid: 28, off: 3.6 },
    { along: 'z', from: -38, to: 56, mid: -52.5, off: 3.2 }, { along: 'z', from: -38, to: 56, mid: -6.5, off: 3.2 }, { along: 'z', from: -38, to: 56, mid: 43.5, off: 3.2 },
  ],
  // For a barrel that finds no room in the streets
  spareSpots: [[-70, 9], [-53, -46], [-30, 8], [2, -43], [30, -50], [43, -30], [52, -30], [77, -30], [43, 15], [26.5, 11.5], [-6, 15], [-52, 50], [30, 41], [43, 50], [70, 41], [-20, 26], [0, 55]].map(([x, z]) => ({ x, z })),
  // Standing water: shocks reach further here with the right card
  puddles: [[-70, -45, 2], [-45, -48, 1.6], [-22, -44, 2.2], [3, -48, 1.8], [22, -43.5, 1.7], [50, -47, 2.2], [70, -44, 1.8], [-66, -11, 1.8], [-38, -7, 2.3], [-20, -12, 1.7], [5, -6, 2], [24, -11, 2.2], [56, -8, 1.9], [72, -12, 1.7],
    [-54, 24, 2], [-38, 30, 2.1], [-18, 24.5, 1.6], [6, 29, 2.2], [28, 25, 1.8], [56, 30, 2], [72, 26, 1.7], [-53, 4, 2], [-51, -30, 1.7], [-5, 8, 1.8], [-8, 44, 2], [44, 2, 2], [42, 42, 1.8], [-68, 13, 2.2], [-30, 11, 1.8], [52, -24, 1.7]].map(([x, z, r]) => ({ x, z, r })),
  daily: { wrecks: 20, barricades: 7, barrels: 26 },
  horde: t => Math.min(150, 30 + Math.floor(t / 600 * 120)),
  wander: t => Math.max(0, 0.55 - t / 700), // share of newcomers that haven't noticed you yet
};
