/** Real frame time in seconds. Small wobbles around whole 60ths are evened out, so motion doesn't stutter. */
export function frameSeconds(ms) {
  const n = Math.round(ms * 60 / 1000);
  return n >= 1 && Math.abs(ms - n * 1000 / 60) < 2.5 ? n / 60 : ms / 1000;
}
