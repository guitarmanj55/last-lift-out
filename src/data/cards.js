// Every card. `max`: most levels (gold) or copies (the rest). `stats(level)`: what it adds; plain numbers sum, and names ending in X multiply.
const card = type => (id, name, max, text, stats, more) => ({ id, name, type, max, text: typeof text === 'function' ? text : () => text, stats, ...more });
const gold = card('gold'), normal = card('normal'), burst = card('burst'), cursed = card('cursed');
const gun = (gunId, ...cards) => cards.map(([id, name, text, stats], i) => card('gun')(id, name, 1, text, stats, { gun: gunId, step: i + 1 }));
const rare = { rare: true }, ALWAYS = Infinity;

export const CARDS = [
  gold('thickSkin', 'Thick Skin', 5, '+6 maximum health', l => ({ maxHp: 6 * l })),
  gold('ironLungs', 'Iron Lungs', 5, '+6% stamina', l => ({ stamina: 0.06 * l })),
  gold('goodBoots', 'Good Boots', 5, '+2% movement speed', l => ({ speed: 0.02 * l })),
  gold('steadyHands', 'Steady Hands', 5, '+4% damage', l => ({ dmg: 0.04 * l })),
  gold('quickFingers', 'Quick Fingers', 5, '+5% reload speed', l => ({ reload: 0.05 * l })),
  gold('quickStudy', 'Quick Study', 5, '+4% XP', l => ({ xp: 0.04 * l })),
  gold('magnetHands', 'Magnet Hands', 3, 'Search for parts 8% faster', l => ({ search: 0.08 * l })),
  gold('secondLook', 'Second Look', 3, '+1 redraw every day', l => ({ redraws: l })),
  gold('luckyBreak', 'Lucky Break', 3, 'Rare cards appear more often', l => ({ rare: 0.02 * l })),
  gold('fieldMedic', 'Field Medic', 2, 'Start each day with +1 medkit', l => ({ medkits: l })),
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
  normal('oilTrail', 'Oil Trail', 1, 'Sprinting leaves oil that burns when lit', l => ({ oil: l }), rare),
  normal('chainReaction', 'Chain Reaction', 1, 'Burning zombies explode when they die', l => ({ chain: l }), rare),
  normal('conductor', 'Conductor', 1, 'Shocks spread twice as far on puddles', l => ({ conduct: l }), rare),
  normal('sparePart', 'Spare Part', 1, 'Gives you 1 lift part', undefined, rare),

  burst('autoShotgun', 'Auto Shotgun', ALWAYS, 'Rapid shotgun with endless ammo'),
  burst('heavyGun', 'Heavy Machine Gun', ALWAYS, 'Heavy bullets with endless ammo'),
  burst('redMist', 'Red Mist', ALWAYS, 'Fire twice as fast', () => ({ rateX: 2 })),

  cursed('bloodBank', 'Blood Bank', 1, '3% of damage heals you. No health pickups', () => ({ leech: 0.03, noHearts: 1 })),
  cursed('glassCannon', 'Glass Cannon', 1, 'You deal and take double damage', () => ({ dmgX: 2, hurtX: 2 })),
  cursed('loudMouth', 'Loud Mouth', 1, '+50% XP, but noise carries twice as far', () => ({ xp: 0.5, noiseX: 2 })),

  ...gun('pistol', ['doubleTap', 'Double Tap', 'Every 4th shot fires twice'], ['trickShot', 'Trick Shot', 'Critical hits bounce'], ['twinPistols', 'Twin Pistols', 'A pistol in each hand']),
  ...gun('smg', ['deepPockets', 'Deep Pockets', 'A bigger magazine'], ['looseHips', 'Loose Hips', 'Tighter spray while moving'], ['liveWire', 'Live Wire', 'Every 10th bullet shocks']),
  ...gun('shotgun', ['doorKicker', 'Door Kicker', 'More knockback'], ['hotShells', 'Hot Shells', 'Shells set zombies alight'], ['bothBarrels', 'Both Barrels', 'Every blast fires twice']),
  ...gun('revolver', ['speedLoader', 'Speed Loader', 'Faster reload'], ['oneBack', 'One Back', 'Kills refill a bullet'], ['bigFinish', 'Big Finish', 'Critical hits explode']),
  ...gun('rifle', ['softSteps', 'Hushed', 'Quieter shots'], ['firstWord', 'First Word', 'The first hit is always critical'], ['straightThrough', 'Straight Through', 'Bullets pass through everything']),
];

const byId = new Map(CARDS.map(c => [c.id, c]));
export const cardById = id => byId.get(id);
export const ALL_CARDS = CARDS.map(c => c.id);
/** Cards whose effects work so far. Only these are offered. */
export const READY = ['thickSkin', 'ironLungs', 'goodBoots', 'steadyHands', 'quickFingers', 'quickStudy', 'secondLook', 'luckyBreak',
  'hotLoads', 'hairTrigger', 'softSpot', 'hollowPoint', 'heavyHitter', 'padding', 'slowDrip', 'quickStep', 'secondWind', 'nightSchool', 'glassCannon', 'redMist',
  'magnetHands', 'fieldMedic', 'headStart', 'lastStand', 'scavenger', 'sparePart', 'loudMouth'];
