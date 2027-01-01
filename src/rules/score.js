// Scoring a day and racing the one before it.
export const SAMPLE = 5;
const PART = 150, ROOF = 500, ESCAPED = 1000;
const whole = t => Math.floor(t + 1e-6);

export const scoreOf = day => whole(day.t) + day.points + day.parts * PART + (day.roof ? ROOF : 0) + (day.escaped ? ESCAPED : 0);

/** Yesterday's or half your best, whichever is higher, so dying on purpose never makes the bonus easy. */
export const bonusTarget = (yesterday, best) => Math.max(yesterday.score, Math.floor(best / 2));

/** Days saved before scores existed can't be raced. */
export const canRace = y => Boolean(y && Number.isFinite(y.score) && Number.isFinite(y.t) && Array.isArray(y.timeline) && y.timeline.length);

/** How far ahead of the same moment yesterday. Null when there is nothing to race. */
export function compareAt(day) {
  const y = day.yesterday;
  if (!y) return null;
  return { delta: scoreOf(day) - Math.round(scoreAt(y, day.t)) };
}

function scoreAt({ timeline, t: end, score }, t) {
  if (t >= end) return score;
  const k = Math.min(timeline.length - 1, Math.floor(t / SAMPLE)), from = k * SAMPLE, next = timeline[k + 1];
  const [to, goal] = next === undefined ? [end, score] : [from + SAMPLE, next];
  return timeline[k] + (goal - timeline[k]) * Math.min(1, (t - from) / Math.max(1e-6, to - from));
}

/** Records the score, and gives the bonus the moment the target is passed. */
export function stepRace(day) {
  while (day.t >= day.timeline.length * SAMPLE - 1e-6) day.timeline.push(scoreOf(day));
  if (day.pass === null || day.passed || scoreOf(day) <= day.pass) return;
  day.passed = true; day.choices.push('bonus'); day.events.push({ type: 'past' });
}

export function dayResult(day) {
  const { hero, escaped } = day;
  return { score: scoreOf(day), t: day.t, kills: day.kills, parts: day.parts, timeline: [...day.timeline], cards: { ...day.today }, fellAt: escaped ? null : { x: hero.x, z: hero.z }, escaped };
}
