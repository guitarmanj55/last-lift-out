// The Part A test street. Task 9 of the plan replaces it with Downtown.
const ALLEYS = [-44, -15, 14, 43], HALF_ALLEY = 1.7, FRONT = -8.9;
const edges = [-80, ...ALLEYS.flatMap(a => [a - HALF_ALLEY, a + HALF_ALLEY]), 80];
const rects = [];
for (let i = 0; i < edges.length; i += 2) rects.push({ x0: edges[i], x1: edges[i + 1], z0: -30, z1: FRONT });

const CARS = [
  { x: -39, z: 3.6, turn: 0.25, color: 0x7b3b2a }, { x: -26, z: -3.4, turn: -0.5, color: 0x3f5a66 },
  { x: -10, z: 4.3, turn: 0.12, color: 0x8d8a80 }, { x: 10, z: -3.2, turn: 0.7, color: 0x20242c, police: true },
  { x: 24, z: 3.8, turn: -0.3, color: 0x6e6a2e }, { x: 38, z: -3.6, turn: 0.35, color: 0x54303f },
];
const BINS = [-48, -18, 3, 31, 47].map(x => ({ x, z: -7.8 }));
const LAMPS = [{ x: -46 }, { x: -20 }, { x: -1, faulty: true }, { x: 19 }, { x: 44, faulty: true }].map(l => ({ ...l, z: 8.9 }));

export const STREET = {
  bounds: { x0: -57, x1: 57, z0: -17, z1: 8.6 },
  start: { x: 0, z: 1 },
  rects,
  circles: [
    ...CARS.flatMap(c => [-1.4, 0, 1.4].map(o => ({ x: c.x + Math.cos(c.turn) * o, z: c.z - Math.sin(c.turn) * o, r: 1.02 }))),
    ...BINS.flatMap(b => [-0.55, 0.55].map(o => ({ x: b.x + o, z: b.z, r: 0.65 }))),
    ...LAMPS.map(l => ({ x: l.x, z: l.z, r: 0.3 })),
  ],
  // Zombies may appear at a door even when it is on screen; they walk to its exit first
  doors: ALLEYS.map(x => ({ x, z: -14, exit: { x, z: -7 } })),
  barrels: [[-33, -1], [-20, 5.5], [-14, -5], [-3, -1.5], [4, 5.6], [15, 1.2], [19, -5.6], [30, -1], [43, 4], [-47, -3]].map(([x, z]) => ({ x, z })),
  horde: t => Math.min(200, 40 + Math.floor(t / 30) * 40),
  scene: { alleys: ALLEYS, halfAlley: HALF_ALLEY, front: FRONT, cars: CARS, bins: BINS, lamps: LAMPS, end: 58 },
};
