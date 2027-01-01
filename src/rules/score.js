// Scoring a day, and the records it beats.
import { DOWNTOWN } from '../data/downtown.js';

const TOWER = DOWNTOWN.tower; // a body lost on the roof turns up at the tower's doors
const PART = 150, ROOF = 500, ESCAPED = 1000;

export const scoreOf = day => Math.floor(day.t + 1e-6) + day.points + day.parts * PART + (day.roof ? ROOF : 0) + (day.escaped ? ESCAPED : 0);

export function dayResult(day) {
  const { hero, escaped } = day;
  return { score: scoreOf(day), t: day.t, kills: day.kills, parts: day.parts, gunKills: { ...day.gunKills }, cards: { ...day.today }, fellAt: escaped ? null : day.roof ? TOWER : { x: hero.x, z: hero.z }, escaped };
}

/** Which of the city's records this day beat: best, longest, kills, fastest. Ask before the day is saved. */
export const newRecords = (city, { score, t, kills, escaped }) => [...[['best', score], ['longest', t], ['kills', kills]].filter(([k, v]) => v > city[k]).map(([k]) => k), ...(escaped && t < (city.fastest ?? Infinity) ? ['fastest'] : [])];
