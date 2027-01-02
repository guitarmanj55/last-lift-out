// `with` (gun cards): changes to that gun alone. `needs`: offered only while you hold one of these.
// Every card. `max`: most levels (gold) or copies (the rest). `stats(level)`: what it adds; plain numbers sum, and names ending in X multiply.
const card = type => (id, name, max, text, stats, more) => ({ id, name, type, max, text: typeof text === 'function' ? text : () => text, stats, ...more });
const gold = card('gold'), normal = card('normal'), burst = card('burst'), cursed = card('cursed');
const weapon = card('weapon');
const gun = (gunId, ...cards) => cards.map(([id, name, text, change], i) => card('gun')(id, name, 1, text, undefined, { gun: gunId, step: i + 1, with: change }));
const rare = { rare: true }, ALWAYS = Infinity;

export const CARDS = [
  gold('thickSkin', 'Thick Skin', 5, '+6 maximum health', l => ({ maxHp: 6 * l })),
  gold('ironLungs', 'Deep Breaths', 5, '+6% stamina', l => ({ stamina: 0.06 * l })),
  gold('goodBoots', 'Good Boots', 5, '+2% movement speed', l => ({ speed: 0.02 * l })),
  gold('steadyHands', 'Steady Hands', 5, '+4% damage', l => ({ dmg: 0.04 * l })),
  gold('quickFingers', 'Quick Fingers', 5, '+5% reload speed', l => ({ reload: 0.05 * l })),
  gold('quickStudy', 'Quick Study', 5, '+4% XP', l => ({ xp: 0.04 * l })),
  gold('magnetHands', 'Magnet Hands', 3, 'Search for parts 8% faster', l => ({ search: 0.08 * l })),
  gold('secondLook', 'Second Look', 3, '+1 redraw every day', l => ({ redraws: l })),
  gold('luckyBreak', 'Lucky Break', 3, 'Rare cards appear more often', l => ({ rare: 0.02 * l })),
  gold('fieldMedic', 'First Aider', 2, 'Start each day with +1 medkit', l => ({ medkits: l })),
  gold('headStart', 'Head Start', 2, 'Start each day with a free normal card', l => ({ freeCards: l })),
  gold('lastStand', 'Last Stand', 2, l => `Survive one killing blow a day, with ${l > 1 ? 60 : 30} health`, l => ({ lastStand: 30 * l })),

  normal('hotLoads', 'Hot Loads', 4, '+16% damage', l => ({ dmg: 0.16 * l })),
  normal('hairTrigger', 'Hair Trigger', 4, '+15% fire rate', l => ({ rate: 0.15 * l })),
  normal('softSpot', 'Soft Spot', 4, '+8% chance of 2.5x damage', l => ({ crit: 0.08 * l })),
  normal('hollowPoint', 'Hollow Point', 2, 'Bullets pass through 1 more zombie', l => ({ pierce: l })),
  normal('heavyHitter', 'Heavy Hitter', 2, '+30% knockback', l => ({ knock: 0.3 * l })),
  normal('padding', 'Padding', 3, '+20 maximum health, and heal 20', l => ({ maxHp: 20 * l })),
  normal('slowDrip', 'Slow Drip', 2, 'Heal 1 health a second', l => ({ heal: l })),
  normal('quickStep', 'Quick Step', 3, '+8% movement speed', l => ({ speed: 0.08 * l })),
  normal('secondWind', 'Second Wind', 2, 'Each kill restores 4 stamina', l => ({ breath: 4 * l })),
  normal('nightSchool', 'Night School', 2, '+16% XP', l => ({ xp: 0.16 * l })),
  normal('scavenger', 'Scavenger', 2, 'Pickups appear 25% more often', l => ({ pickups: 0.25 * l })),
  normal('fireRounds', 'Fire Rounds', 3, '20% chance to set a zombie alight', l => ({ fire: 0.2 * l })),
  normal('shockRounds', 'Shock Rounds', 3, '15% chance to shock 2 nearby zombies', l => ({ shock: 0.15 * l })),
  normal('ricochet', 'Ricochet', 2, 'Bullets bounce once more', l => ({ bounce: l })),
  normal('oilTrail', 'Oil Trail', 1, 'Sprint to leave oil. Shoot zombies to light it', l => ({ oil: l }), rare),
  normal('chainReaction', 'Chain Reaction', 1, 'Burning zombies explode when they die', l => ({ chain: l }), { ...rare, needs: ['fireRounds', 'oilTrail', 'hotShells'] }),
  normal('conductor', 'Conductor', 1, 'Shocks spread twice as far on puddles', l => ({ conduct: l }), { ...rare, needs: ['shockRounds', 'liveWire'] }),
  normal('sparePart', 'Spare Part', 1, 'Gives you 1 lift part', undefined, rare),

  // A gun for the rest of the day. The id is the gun's id in guns.js
  weapon('smg', 'Micro SMG', 1, 'Fast spray that staggers zombies'),
  weapon('shotgun', 'Shotgun', 1, 'Wide blast that throws bodies back'),
  weapon('revolver', 'Revolver', 1, 'Slow, huge hits that pass through 2'),
  weapon('rifle', 'Hunting Rifle', 1, 'Long range, passes through 4, very loud'),

  burst('autoShotgun', 'Auto Shotgun', ALWAYS, 'Rapid shotgun with endless ammo'),
  burst('heavyGun', 'Heavy Machine Gun', ALWAYS, 'Heavy bullets with endless ammo'),
  burst('redMist', 'Red Mist', ALWAYS, 'Fire twice as fast', () => ({ rateX: 2 })),

  cursed('bloodBank', 'Blood Bank', 1, '3% of damage heals you. No health pickups', () => ({ leech: 0.03, noHearts: 1 })),
  cursed('glassCannon', 'Glass Cannon', 1, 'You deal and take double damage', () => ({ dmgX: 2, hurtX: 2 })),
  cursed('loudMouth', 'Loud Mouth', 1, '+50% XP, but noise carries twice as far', () => ({ xp: 0.5, noiseX: 2 })),

  ...gun('pistol', ['doubleTap', 'Double Tap', 'Every 4th shot fires twice', { echo: 4 }], ['trickShot', 'Trick Shot', '+10% critical hits, and they bounce', { crit: 0.1, hop: 1 }], ['twinPistols', 'Twin Pistols', 'A pistol in each hand', { twin: 1 }]),
  ...gun('smg', ['deepPockets', 'Deep Pockets', 'Half as many bullets again', { magX: 1.5 }], ['looseHips', 'Loose Hips', 'Tighter spray while moving', { spreadX: 0.8, moveX: 0.1 }], ['liveWire', 'Live Wire', 'Every 10th bullet shocks', { live: 10 }]),
  ...gun('shotgun', ['doorKicker', 'Door Kicker', '60% more knockback', { knockX: 1.6 }], ['hotShells', 'Hot Shells', 'Shells set zombies alight', { fire: 1 }], ['bothBarrels', 'Both Barrels', 'Every blast fires twice', { twin: 1 }]),
  ...gun('revolver', ['speedLoader', 'Speed Loader', 'Reloads in half the time', { reloadX: 0.5 }], ['oneBack', 'One Back', 'Kills refill a bullet', { refill: 1 }], ['bigFinish', 'Big Finish', '+15% critical hits, and they explode', { crit: 0.15, finish: 1 }]),
  ...gun('rifle', ['softSteps', 'Hushed', 'Shots carry less than half as far', { noiseX: 0.4 }], ['firstWord', 'First Word', 'The first hit on a zombie is always critical', { opener: 1 }], ['straightThrough', 'Straight Through', 'Bullets pass through everything', { pierce: 99 }]),
];

/** What a new player's level-ups are drawn from. Everything else is found along the way, and then stays. */
export const FIRST_DECK = ['thickSkin', 'goodBoots', 'hotLoads', 'hairTrigger', 'padding', 'quickStep', 'slowDrip'];

/** The first day each other card can be found: simple ones early, strong ones late, and all four guns at once on day 5. Cards for later cities go on the end. */
const OPENS = {
  1: ['steadyHands', 'ironLungs', 'nightSchool', 'secondWind', 'heavyHitter', 'doubleTap'],
  2: ['quickFingers', 'softSpot', 'scavenger'],
  3: ['trickShot', 'fireRounds', 'ricochet', 'magnetHands'],
  4: ['shockRounds', 'redMist', 'quickStudy'],
  5: ['smg', 'shotgun', 'revolver', 'rifle', 'deepPockets', 'doorKicker', 'speedLoader', 'looseHips', 'softSteps', 'hollowPoint', 'fieldMedic', 'hotShells', 'oneBack', 'firstWord', 'bloodBank', 'loudMouth'],
  6: ['autoShotgun', 'sparePart', 'oilTrail', 'twinPistols', 'secondLook', 'headStart'],
  7: ['glassCannon', 'chainReaction', 'conductor', 'liveWire', 'bothBarrels', 'luckyBreak'],
  8: ['heavyGun', 'lastStand', 'bigFinish', 'straightThrough'],
};
for (const c of CARDS) c.opens = Number(Object.keys(OPENS).find(d => OPENS[d].includes(c.id)) ?? 1);

/** What a card is about, which decides how it looks. Anything not listed is a weapon card. */
const KINDS = {
  health: ['thickSkin', 'padding', 'slowDrip', 'fieldMedic', 'lastStand'], move: ['goodBoots', 'ironLungs', 'quickStep', 'secondWind', 'oilTrail'],
  skill: ['quickStudy', 'nightSchool', 'magnetHands', 'scavenger', 'secondLook', 'headStart', 'luckyBreak', 'sparePart'],
};
for (const c of CARDS) c.kind = c.type === 'cursed' ? 'cursed' : Object.keys(KINDS).find(k => KINDS[k].includes(c.id)) ?? 'weapons';

const byId = new Map(CARDS.map(c => [c.id, c]));
export const cardById = id => byId.get(id);
