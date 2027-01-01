// speed and size are [least, most]. steady: how much of a shove or stagger gets through.
export const KINDS = ['walker', 'runner', 'giant', 'old'];
export const ZOMBIES = {
  walker: { points: 1, xp: 1, hp: 70, speed: [1.1, 1.9], size: [0.94, 1.08], bite: 7, steady: 1, stride: 4.2 },
  runner: { points: 2, xp: 2, hp: 45, speed: [3.1, 3.9], size: [0.95, 0.95], bite: 7, steady: 1, stride: 3 },
  giant: { points: 25, xp: 25, hp: 420, speed: [1.5, 1.5], size: [1.6, 1.6], bite: 22, steady: 0.25, stride: 4.2 },
  // Yesterday's you, in the yellow coat
  old: { points: 1, xp: 1, hp: 45, speed: [1.5, 1.5], size: [1.05, 1.05], bite: 7, steady: 1, stride: 4.2 },
};
