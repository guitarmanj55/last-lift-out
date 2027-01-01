// Scoring a day, and the records it beats.
const PART = 150, ROOF = 500, ESCAPED = 1000;

export const scoreOf = day => Math.floor(day.t + 1e-6) + day.points + day.parts * PART + (day.roof ? ROOF : 0) + (day.escaped ? ESCAPED : 0);

export function dayResult(day) {
  const { hero, escaped } = day;
  return { score: scoreOf(day), t: day.t, kills: day.kills, parts: day.parts, cards: { ...day.today }, fellAt: escaped ? null : { x: hero.x, z: hero.z }, escaped };
}

/** Which of the city's records this day beat: best, longest, kills. Ask before the day is saved. */
export const newRecords = (city, { score, t, kills }) => [['best', score], ['longest', t], ['kills', kills]].filter(([k, v]) => v > city[k]).map(([k]) => k);
