// Phone + offline check. The runner lives in the shared ../e2e-kit. Run: npm run e2e
import { runPhoneCheck } from '../../e2e-kit/run.mjs';
import { fileURLToPath } from 'node:url';

async function shell(page, { check }) {
  await page.setViewportSize({ width: 402, height: 874 });
  check('portrait asks you to turn the phone', await page.getByText('Turn your phone sideways').isVisible());
  await page.setViewportSize({ width: 874, height: 402 });
  check('landscape shows Start day 1', await page.locator('#play').isVisible() && !(await page.locator('#turn').isVisible()));
}

const shot = (page, n) => page.screenshot({ path: fileURLToPath(new URL(`../../e2e-kit/out/last-lift-out/${n}.png`, import.meta.url)) });

// Real touches: walk, sprint, aim and fire, swap, get interrupted, die and start the next day.
async function play(page, { check }) {
  await page.setViewportSize({ width: 874, height: 402 });
  await page.setViewportSize({ width: 874, height: 340 });
  await page.goto('http://127.0.0.1:9150/');
  await page.tap('#menu .speed');
  await page.waitForSelector('#dbgTest');
  const box = await page.locator('#dbgTest').boundingBox();
  check('Speed test opens from the plain address and fits beside Safari bars', box.y >= 0 && box.y + box.height <= 340, JSON.stringify(box));
  await shot(page, 'speed-menu');
  await page.setViewportSize({ width: 874, height: 402 });
  await page.goto('http://127.0.0.1:9150/?debug=1');
  await page.waitForFunction(() => window.debug);
  await page.waitForTimeout(400);
  await shot(page, 'menu');
  const cdp = await page.context().newCDPSession(page);
  const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id]) => ({ x, y, id })) });
  const state = () => page.evaluate(() => { const { day: d, mode, controls } = window.debug; return { mode, t: d.t, x: d.hero.x, stamina: d.hero.stamina, kills: d.kills, gun: d.guns[d.gunIx].id, dayNo: d.dayNo, sticks: controls.sticks.map((s) => [s.id, s.x, s.y]) }; });

  await page.tap('#play');
  await page.evaluate(() => { window.debug.day.hero.hp = 1e6; });
  await page.waitForTimeout(6000);
  await touch('touchStart', [[150, 280, 1]]);
  await touch('touchStart', [[150, 280, 1], [720, 280, 2]]);
  await touch('touchMove', [[190, 285, 1], [765, 278, 2]]);
  await page.waitForTimeout(2500);
  await shot(page, 'play');
  let s = await state();
  check('both thumbs: the hero moved and killed', s.x > 3 && s.kills > 0, JSON.stringify(s));
  await touch('touchMove', [[150, 180, 1], [765, 278, 2]]);
  await page.waitForTimeout(300);
  const shotsBefore = await page.evaluate(() => { const { day } = window.debug; window.shots = 0; const push = day.events.push; day.events.push = function (...e) { window.shots += e.filter((x) => x.type === 'shot').length; return push.apply(this, e); }; return window.shots; });
  await page.waitForTimeout(1500);
  const fired = await page.evaluate(() => window.shots);
  check('the gun keeps firing when the left thumb strays past its ring', fired - shotsBefore >= 4, String(fired));
  await touch('touchEnd', []);

  await touch('touchStart', [[150, 280, 3]]);
  await touch('touchMove', [[85, 280, 3]]);
  await page.waitForTimeout(700);
  s = await state();
  check('pushing past the ring sprints', s.stamina < 95, JSON.stringify(s));

  // Interrupted with a thumb still down, as by a phone call
  await page.evaluate(() => { Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
  const before = await state();
  await page.waitForTimeout(3000);
  await page.evaluate(() => { delete document.hidden; document.dispatchEvent(new Event('visibilitychange')); });
  await page.waitForTimeout(300);
  const after = await state();
  check('an interruption pauses, stops time and lets go of the sticks', after.mode === 'paused' && after.t === before.t && after.sticks.every((k) => k[0] === null && k[1] === 0 && k[2] === 0), JSON.stringify([before, after]));
  await touch('touchEnd', []);
  await shot(page, 'paused');
  await page.tap('#carryOn');
  await page.waitForTimeout(300);
  s = await state();
  check('carrying on adds no lost time', s.mode === 'play' && s.t - before.t < 0.8, JSON.stringify([before.t, s.t]));

  await page.tap('#gunBtn');
  await page.waitForTimeout(200);
  check('one tap swaps the gun', (await state()).gun === 'shotgun');
  await page.setViewportSize({ width: 402, height: 874 });
  await page.waitForTimeout(200);
  check('turning to portrait pauses', (await state()).mode === 'paused');
  await page.setViewportSize({ width: 874, height: 402 });
  await page.tap('#carryOn');

  await page.evaluate(() => { const d = window.debug.day; d.target = 200; });
  await page.waitForTimeout(9000);
  await shot(page, 'swarm');
  await page.evaluate(() => { window.debug.day.hero.hp = 1; });
  await page.waitForSelector('#dead:not([hidden])', { timeout: 20000 });
  await shot(page, 'dead');
  await page.tap('#again');
  await page.waitForTimeout(200);
  s = await state();
  check('the next day starts fresh', s.dayNo === 2 && s.kills === 0 && s.t < 1, JSON.stringify(s));
}

await runPhoneCheck({
  name: 'last-lift-out',
  appDir: fileURLToPath(new URL('..', import.meta.url)),
  port: 9150,
  flow: async (page, ctx) => { await shell(page, ctx); await play(page, ctx); },
});
