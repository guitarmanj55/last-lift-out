// Small line icons, drawn here so nothing is downloaded.
const PATHS = {
  bolt: 'M13 3 5 14h6l-1 7 8-11h-6z', shield: 'M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6z', wind: 'M3 9h11a3 3 0 1 0-3-3M3 14h15a3 3 0 1 1-3 3',
  run: 'M5 6l6 6-6 6M12 6l6 6-6 6', sight: 'M12 4v4M12 16v4M4 12h4M16 12h4M12 6a6 6 0 1 0 0 12 6 6 0 0 0 0-12', reload: 'M20 12a8 8 0 1 1-2.5-5.8M20 3v5h-5',
  book: 'M12 6c-2-1.500-5-2-8-2v14c3 0 6 .5 8 2 2-1.500 5-2 8-2V4c-3 0-6 .5-8 2zM12 6v14', search: 'M10 4a6 6 0 1 0 0 12 6 6 0 0 0 0-12M15 15l5 5',
  cards: 'M8 7h11v14H8zM5 17V3h11', star: 'M12 3l2.700 5.800 6.300.800-4.600 4.400 1.200 6.300L12 17.200l-5.600 3.100 1.200-6.300L3 9.600l6.300-.800z',
  heart: 'M12 20C6 16 3 12.500 3 9a4.500 4.500 0 0 1 9-1 4.500 4.500 0 0 1 9 1c0 3.500-3 7-9 11z', through: 'M3 12h17M15 7l5 5-5 5M8 5v4M8 15v4', fist: 'M4 8l5 4-5 4M11 5v14M15 8l5 4-5 4',
  flame: 'M12 3c1 4 6 6 6 11a6 6 0 0 1-12 0c0-2 1-3.500 2-4.500 0 2 1 3 2 3 1.500-2 .500-6 2-9.500z', gear: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8M12 3v3M12 18v3M3 12h3M18 12h3M5.600 5.600l2.100 2.100M16.300 16.300l2.100 2.100M5.600 18.400l2.100-2.100M16.300 7.700l2.100-2.100',
  gun: 'M3 8h17v4h-9l-1 2H8l-2 5H3l2-7H3zM11 12v2', timer: 'M12 6a7 7 0 1 0 0 14 7 7 0 0 0 0-14M12 9v4l3 2M9 3h6', skull: 'M12 3a8 8 0 0 0-5 14v3h10v-3a8 8 0 0 0-5-14M9 11v1M15 11v1M10 20v-2M14 20v-2',
};
const CARD = {
  thickSkin: 'shield', padding: 'shield', lastStand: 'shield', ironLungs: 'wind', secondWind: 'wind', goodBoots: 'run', quickStep: 'run', steadyHands: 'bolt', hotLoads: 'bolt', hairTrigger: 'bolt',
  quickFingers: 'reload', speedLoader: 'reload', quickStudy: 'book', nightSchool: 'book', magnetHands: 'search', scavenger: 'search', secondLook: 'cards', headStart: 'cards', luckyBreak: 'star',
  fieldMedic: 'heart', slowDrip: 'heart', softSpot: 'sight', hollowPoint: 'through', straightThrough: 'through', heavyHitter: 'fist', doorKicker: 'fist', fireRounds: 'flame', oilTrail: 'flame', chainReaction: 'flame', hotShells: 'flame',
  shockRounds: 'bolt', conductor: 'bolt', liveWire: 'bolt', sparePart: 'gear',
};
export function iconFor(card) {
  const name = card.type === 'cursed' ? 'skull' : card.type === 'burst' ? 'timer' : card.type === 'weapon' ? 'gun' : CARD[card.id] ?? 'sight';
  return `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="${PATHS[name]}"/></svg>`;
}
