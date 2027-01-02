// Phone + offline check. The runner lives in the shared ../e2e-kit. Run: npm run e2e
import { runPhoneCheck } from '../../e2e-kit/run.mjs';
import { fileURLToPath } from 'node:url';

// Eight parts: `node tests/e2e.mjs screens`, `controls`, `cards`, `days`, `escape`, `guns`, `settings` or `lift`. No name runs all, one after the other
const PART = process.argv[2], PORT = { controls: 9155, cards: 9151, days: 9152, escape: 9153, guns: 9154, settings: 9156, lift: 9157, screens: 9158 }[PART] ?? 9150, BASE = `http://127.0.0.1:${PORT}/`;

async function shell(page, { check }) {
  await page.setViewportSize({ width: 402, height: 874 });
  check('portrait asks you to turn the phone', await page.getByText('Turn your phone sideways').isVisible());
  await page.setViewportSize({ width: 874, height: 402 });
  check('landscape shows Start day 1', await page.locator('#play').isVisible() && !(await page.locator('#turn').isVisible()));
}

const shot = (page, n) => page.screenshot({ path: fileURLToPath(new URL(`../../e2e-kit/out/last-lift-out/${n}.png`, import.meta.url)) });

// Real touches: walk, sprint, aim and fire, get interrupted, die and start the next day.
async function play(page, { check }) {
  await page.setViewportSize({ width: 874, height: 402 });
  await page.setViewportSize({ width: 874, height: 340 });
  await page.goto(`${BASE}?debug=1`);
  await page.waitForSelector('#dbgTest');
  const box = await page.locator('#dbgTest').boundingBox();
  check('the speed test fits beside Safari bars', box.y >= 0 && box.y + box.height <= 340, JSON.stringify(box));
  await shot(page, 'speed-menu');
  await page.setViewportSize({ width: 874, height: 402 });
  await page.goto(`${BASE}?debug=1`);
  await page.waitForFunction(() => window.debug?.day);
  await page.waitForTimeout(400);
  await shot(page, 'menu');
  // A screen where nothing happens must leave the graphics chip alone, or the phone gets hot
  const draws = async (ms) => { const n = () => page.evaluate(() => window.debug.view.renderer.info.render.frame), from = await n(); await page.waitForTimeout(ms); return await n() - from; };
  let drawn = await draws(1000);
  check('the menu keeps one still picture', drawn === 0, String(drawn));
  await page.setViewportSize({ width: 874, height: 380 });
  await page.waitForTimeout(300);
  check('a new screen size draws it again', await page.evaluate(() => !window.debug.view.stale && document.getElementById('view').height === Math.floor(380 * window.debug.view.renderer.getPixelRatio())));
  await page.setViewportSize({ width: 874, height: 402 });
  const cdp = await page.context().newCDPSession(page);
  const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id]) => ({ x, y, id })) });
  const state = () => page.evaluate(() => { const { day: d, mode, controls } = window.debug; return { mode, t: d.t, x: d.hero.x, stamina: d.hero.stamina, kills: d.kills, dayNo: d.dayNo, sticks: controls.sticks.map((s) => [s.id, s.x, s.y]) }; });

  await page.tap('#play');
  // No level-ups here: this part is about the controls
  await page.evaluate(() => { window.debug.day.hero.hp = 1e6; window.debug.day.xp = -1e9; });
  await page.waitForTimeout(5000);
  // Some company in the line of fire: the real city starts quietly
  await page.evaluate(() => { const { day } = window.debug, h = day.horde; let n = 0; for (let i = 0; i < h.cap && n < 5; i++) if (h.state[i] === 1) { h.x[i] = h.px[i] = day.hero.x + 9 + n * 1.5; h.z[i] = h.pz[i] = day.hero.z; h.hunt[i] = 1e9; n++; } });
  await touch('touchStart', [[150, 280, 1]]);
  await touch('touchStart', [[150, 280, 1], [720, 280, 2]]);
  await touch('touchMove', [[190, 285, 1], [765, 278, 2]]);
  // Waits for the thing itself, not a fixed time: a busy laptop runs the game slower than the clock
  const until = (fn) => page.waitForFunction(fn, null, { timeout: 12000 }).catch(() => {});
  await page.waitForTimeout(2500);
  await until(() => window.debug.day.kills > 0 && window.debug.day.hero.x > -67);
  await shot(page, 'play');
  let s = await state();
  check('both thumbs: the hero moved and killed', s.x > -67 && s.kills > 0, JSON.stringify(s));
  await touch('touchMove', [[150, 180, 1], [765, 278, 2]]);
  await page.waitForTimeout(300);
  // A full magazine, so a reload can't fall inside the count
  const shotsBefore = await page.evaluate(() => { const { day } = window.debug; day.gun.ammo = 12; day.gun.reloading = 0; window.shots = 0; const push = day.events.push; day.events.push = function (...e) { window.shots += e.filter((x) => x.type === 'shot').length; return push.apply(this, e); }; window.countTo = day.t + 1.5; return window.shots; });
  // 1.5 seconds of the game's own time: without a graphics card it runs slower than the clock
  await until(() => window.debug.day.t >= window.countTo);
  const fired = await page.evaluate(() => window.shots);
  check('the gun keeps firing when the left thumb strays past its ring', fired - shotsBefore >= 4, String(fired));
  await touch('touchEnd', []);

  await touch('touchStart', [[150, 280, 3]]);
  await touch('touchMove', [[85, 280, 3]]);
  await until(() => window.debug.day.hero.stamina < 95);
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
  drawn = await draws(1000);
  check('carrying on moves the picture again', drawn > 5, String(drawn));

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
  const night = await page.evaluate(() => { const { day, save } = window.debug, c = save.data.city.downtown; const text = (id) => document.getElementById(id).textContent; return { score: text('nightScore'), best: c.best.toLocaleString('en-GB'), line: text('deadText'), kills: day.kills, best2: text('nightBest') }; });
  check('the night screen shows this day, and its records', night.score === night.best && night.line.includes(`${night.kills} ${night.kills === 1 ? 'kill' : 'kills'} New record`) && night.best2 === 'New best score', JSON.stringify(night));
  await page.waitForTimeout(450);
  await page.tap('#again');
  await page.waitForTimeout(200);
  s = await state();
  check('the next day starts fresh', s.dayNo === 2 && s.kills === 0 && s.t < 1, JSON.stringify(s));
}

// Level up, choose, and keep a gold card through a sudden close
async function cards(page, { check }) {
  await page.setViewportSize({ width: 874, height: 402 });
  await page.goto(`${BASE}?debug=1`);
  await page.waitForFunction(() => window.debug?.day);
  await page.evaluate(() => window.debug.save.endDay({ t: 1, kills: 0 }));
  const day = await page.evaluate(() => window.debug.save.data.dayNo);
  await page.evaluate(() => { window.debug.begin(); });
  const offer = (ids) => page.evaluate((list) => { const { day } = window.debug; day.target = 0; day.choices.push('level'); return new Promise((ok) => { const wait = () => { if (document.getElementById('choice').hidden) { requestAnimationFrame(wait); return; } if (list) { day.offer = list; window.debug.choice.draw(); } const card = document.querySelector('[data-card]'); card.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); card.click(); ok(day.phase); }; wait(); }); }, ids);
  check('a tap the moment the cards appear chooses nothing', await offer(['hairTrigger', 'thickSkin', 'glassCannon']) === 'choice');
  await page.waitForTimeout(600);
  await shot(page, 'choice');
  const t = await page.evaluate(() => window.debug.day.t);
  await page.waitForTimeout(300);
  check('the clock stops while choosing', t === await page.evaluate(() => window.debug.day.t));
  const fits = await page.evaluate(() => [...document.querySelectorAll('.plate, .sheetTop button')].filter((e) => e.offsetParent).every((e) => { const b = e.getBoundingClientRect(); return b.top >= 0 && b.bottom <= innerHeight && b.right <= innerWidth && e.scrollHeight <= e.clientHeight + 1 && b.height >= 44; }));
  check('every plate and button fits the screen', fits);
  check('a card you have never had says New', (await page.locator('.tag').count()) === 1 && (await page.locator('[data-card=glassCannon] .tag').isVisible()));
  await page.tap('#redraw');
  check('a redraw is used up', (await page.textContent('#redraw')) === 'Redraw (2)');
  await page.waitForTimeout(450);
  await page.tap('[data-card]:not(.gold)');
  check('a card for today goes straight back to the fight', await page.evaluate(() => window.debug.mode) === 'play');
  await offer(['hairTrigger', 'thickSkin', 'glassCannon']);
  await page.waitForTimeout(450);
  const before = await page.evaluate(() => window.debug.save.data.gold.thickSkin ?? 0);
  await page.tap('[data-card=thickSkin]');
  await page.waitForTimeout(200);
  await shot(page, 'gold');
  // Closed at once, in the middle of the celebration
  await page.goto(`${BASE}?debug=1`);
  await page.waitForFunction(() => window.debug?.day);
  await page.evaluate(() => window.debug.choice && document.getElementById('play').click());
  await page.waitForTimeout(1100);
  // A new gun: taken, in your hands, and kept through a sudden close
  await offer(['hairTrigger', 'shotgun', 'padding']);
  await page.waitForTimeout(450);
  await shot(page, 'choice-new-gun');
  await page.tap('[data-card=shotgun]');
  await page.waitForTimeout(200);
  check('a gun card puts that gun in your hands', (await page.textContent('#gunName')) === 'Shotgun' && (await page.textContent('#gunAmmo')) === '6');
  await page.goto(BASE);
  check('the first screen counts your deck', (await page.textContent('#cardsFound')) === '8 of 55', await page.textContent('#cardsFound'));
  await page.tap('#collectionBtn');
  check('the gold card survives a sudden close', (await page.getAttribute('[data-gold=thickSkin] .foot', 'aria-label')) === `Level ${before + 1} of 5`);
  await shot(page, 'collection');
  await page.tap('#shelfTurn');
  check('the other shelf holds 43 cards, 6 found', (await page.locator('#shelf li').count()) === 43 && (await page.locator('[data-tile]').count()) === 6);
  await page.tap('[data-tile=shotgun]');
  check('tapping a found card reads it out', (await page.textContent('#found')) === 'Wide blast that throws bodies back');
  check('every small plate fits', await page.evaluate(() => [...document.querySelectorAll('#shelf .tile')].every((e) => { const b = e.getBoundingClientRect(); return b.bottom <= innerHeight && b.right <= innerWidth && b.height >= 44 && e.scrollHeight <= e.clientHeight + 1 && e.scrollWidth <= e.clientWidth + 1; })));
  await shot(page, 'other-cards');
  await page.tap('#collectionBack');
  check('the day number is kept too', (await page.textContent('#play')) === `Carry on day ${day}`);
}

// Meet your old body, and carry on after the app closes
async function days(page, { check }) {
  await page.setViewportSize({ width: 874, height: 402 });
  await page.goto(`${BASE}?debug=1`);
  await page.waitForFunction(() => window.debug?.day);
  const day = await page.evaluate(() => {
    const g = window.debug;
    g.save.endDay({ t: 60, kills: 30, score: 300, parts: 0, cards: { hotLoads: 1 }, fellAt: { x: 30, z: 2 }, escaped: false });
    g.begin(); g.day.target = 0; g.day.xp = -1e9;
    return g.day.dayNo;
  });
  await page.evaluate(() => { const { day } = window.debug, h = day.horde, i = day.oldBody; h.x[i] = h.px[i] = day.hero.x + 5; h.z[i] = h.pz[i] = day.hero.z; h.speed[i] = 0; day.target = 25; });
  await page.waitForTimeout(3500);
  check('nothing on screen races yesterday', !/yesterday/i.test(await page.textContent('#hud')));
  await shot(page, 'old-body');
  await page.evaluate(() => { const { day } = window.debug; day.target = 0; day.hero.hp = 100; day.horde.hp[day.oldBody] = 1; day.barrels.forEach((b) => { b.gone = true; b.back = 1e9; }); day.horde.x[day.oldBody] = day.hero.x + 4; });
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 720, y: 280, id: 9 }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 772, y: 280, id: 9 }] });
  await page.waitForFunction(() => window.debug.day.today.hotLoads === 1, null, { timeout: 5000 });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  check('the old body gives a card back and says so', (await page.textContent('#note')) === 'Your old body gave back Hot Loads');
  await shot(page, 'gave-back');
  await page.evaluate(() => { const { day } = window.debug; day.points = 400; day.choices.push('level'); });
  await page.locator('#choice').waitFor();
  const look = () => page.evaluate(() => { const { day: d } = window.debug; return JSON.stringify([document.getElementById('plates').textContent, d.t, d.points, d.today, d.hero.x, d.redrawsUsed]); });
  const before = await look();
  await page.goto(`${BASE}?debug=1`);
  await page.waitForFunction(() => window.debug?.day);
  check('after closing, the first screen offers to carry on', (await page.textContent('#play')) === `Carry on day ${day}`);
  await shot(page, 'carry-on');
  await page.tap('#play');
  await page.locator('#choice').waitFor();
  check('the same cards and the same day are waiting', (await look()) === before, `${before} ${await look()}`);
  await page.waitForTimeout(450);
  await page.tap('#skip');
  await page.evaluate(() => { const d = window.debug.day; d.xp = -1e9; d.hero.hp = 1; d.target = 200; d.gained = ['thickSkin', 'goodBoots']; window.debug.save.addGold('thickSkin'); window.debug.save.addGold('goodBoots'); });
  await page.locator('#dead').waitFor({ timeout: 30000 });
  check('the night screen lists the gold you gained', (await page.textContent('#nightGold')).includes('Good Boots, level 1'));
  await shot(page, 'night-gold');
  await page.waitForTimeout(450);
  await page.tap('#homeBtn');
  await shot(page, 'morning');
  await page.goto(BASE);
  check('a finished day cannot be carried on', (await page.textContent('#play')) === `Start day ${day + 1}`);
}

// Find a part, get hurt, ride the lift, hold the roof, pick gold and wake up on the next day
async function getOut(page, { check }) {
  await page.setViewportSize({ width: 874, height: 402 });
  await page.goto(`${BASE}?debug=1`);
  await page.waitForFunction(() => window.debug?.day);
  const day = await page.evaluate(() => { const g = window.debug; g.begin(); g.day.target = 12; g.day.xp = -1e9; g.day.hero.hp = 1e6; return g.day.dayNo; });
  await page.waitForTimeout(700);
  await shot(page, 'marker');
  const marker = await page.locator('#marker').boundingBox();
  const note = await page.locator('#note').boundingBox();
  check('the marker keeps clear of messages', marker && (marker.y >= note.y + note.height || marker.y + marker.height <= note.y || marker.x >= note.x + note.width || marker.x + marker.width <= note.x), JSON.stringify({ marker, note }));
  check('the marker points the way, inside the screen', marker && marker.x >= 0 && marker.x + marker.width <= 874 && marker.y >= 0 && marker.y + marker.height <= 402, JSON.stringify(marker));
  const go = (pick) => page.evaluate((what) => { const { day, view } = window.debug, q = day.quest, h = what === 'tower' ? { x: 65, z: -16 } : q.hides.find((o) => (what === 'part' ? o.part : o.gift === 'medkit') && !o.done); const x = h.x + (what === 'tower' ? 0 : -1.3); Object.assign(day.hero, { x, px: x, z: h.z, pz: h.z, vx: 0, vz: 0 }); view.at.x = h.x; view.at.z = h.z; }, pick);
  await go('part'); await page.waitForTimeout(1300);
  await shot(page, 'searching');
  check('standing close searches', await page.locator('#searching').isVisible());
  await page.waitForFunction(() => window.debug.day.parts === 1, null, { timeout: 8000 });
  check('a found part lights up', (await page.locator('#parts b.on').count()) === 1 && (await page.textContent('#note')) === 'Lift part 1 of 4');
  await go('medkit'); await page.locator('#healBtn').waitFor({ timeout: 9000 });
  await page.evaluate(() => { window.debug.day.hero.hp = 20; window.debug.day.target = 0; window.debug.day.horde.state.fill(0); window.debug.day.alive = 0; });
  await page.tap('#healBtn'); await page.waitForTimeout(250);
  check('a medkit heals fully and is used up', await page.evaluate(() => window.debug.day.hero.hp === window.debug.day.hero.maxHp && window.debug.day.quest.medkits === 0) && !(await page.locator('#healBtn').isVisible()));
  // The engineer's van: opens, then gives its part to whoever stands beside it
  await page.evaluate(() => { const { day, view } = window.debug, v = day.quest.van, w = day.city.wrecks.find((c) => c.van); v.open = true; v.work = 7.5; const x = v.x + Math.sin(w.turn) * 1.7, z = v.z + Math.cos(w.turn) * 1.7; Object.assign(day.hero, { x, px: x, z, pz: z, vx: 0, vz: 0, hp: 1e6 }); view.at.x = x; view.at.z = z; });
  await page.waitForTimeout(700);
  check('the van says you are breaking in', (await page.textContent('#searching span')) === 'Breaking in' && await page.locator('#searching').isVisible());
  await shot(page, 'van');
  await page.waitForFunction(() => window.debug.day.parts === 2, null, { timeout: 8000 });
  await page.evaluate(() => { const { day } = window.debug; day.parts = 4; day.quest.drops.push({ kind: 'heart', x: 62, z: -14, t: 0 }, { kind: 'part', x: 68, z: -14, t: 0 }); day.quest.medkits = 2; });
  await go('tower'); await page.waitForTimeout(500);
  await shot(page, 'tower');
  const cdp = await page.context().newCDPSession(page), touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts });
  await touch('touchStart', [{ x: 150, y: 280, id: 1 }]); await touch('touchMove', [{ x: 150, y: 235, id: 1 }]);
  await page.waitForFunction(() => window.debug.day.roof, null, { timeout: 8000 });
  await touch('touchEnd', []);
  check('walking into the lift with 4 parts goes up to the roof', true);
  await page.evaluate(() => { window.debug.day.target = null; window.debug.day.hero.hp = 1e6; window.debug.day.quest.roofClock = 100; });
  await page.waitForTimeout(5000);
  await shot(page, 'roof');
  // Closed on the roof, and carried on
  await page.evaluate(() => { window.debug.day.hero.hp = 90; window.debug.pause(); });
  await page.goto(`${BASE}?debug=1`);
  await page.waitForFunction(() => window.debug?.day);
  check('closing on the roof keeps you on the roof', await page.evaluate(() => window.debug.day.roof && window.debug.day.quest.roofClock < 100));
  await page.tap('#play');
  await page.evaluate(() => { window.debug.day.hero.hp = 1e6; window.debug.day.xp = -1e9; window.debug.day.quest.roofClock = 4; });
  await page.waitForTimeout(2600);
  await shot(page, 'chopper');
  await page.locator('#choice').waitFor({ timeout: 15000 });
  check('the chopper saves you and offers 3 gold cards', (await page.textContent('#levelNo')) === 'You escaped' && (await page.locator('[data-card].gold').count()) === 3);
  await shot(page, 'escaped');
  await page.waitForTimeout(450);
  await page.tap('[data-card]');
  // Closed in the middle of the celebration
  await page.reload(); await page.waitForFunction(() => window.debug?.day);
  check('closing during the celebration loses nothing', await page.evaluate(() => window.debug.mode === 'dead' && Object.values(window.debug.save.data.gold).reduce((a, b) => a + b, 0) === 1));
  await page.locator('#dead').waitFor({ timeout: 8000 });
  check('the night says so and keeps the card', (await page.textContent('#deadTitle')) === `Escapedon day ${day}` && await page.evaluate(() => Object.keys(window.debug.save.data.gold).length === 1 && window.debug.save.data.city.downtown.escapedDay > 0));
  const fits = await page.evaluate(() => { const e = document.querySelector('.report'); return e.scrollHeight <= e.clientHeight + 1; });
  check('the night panel fits its words', fits);
  await page.waitForTimeout(500); // the doors have shut
  await shot(page, 'night-escaped');
  await page.waitForTimeout(450);
  await page.tap('#again');
  check('the next day starts back in the streets', await page.evaluate((n) => window.debug.day.dayNo === n + 1 && !window.debug.day.roof && window.debug.day.parts === 0, day));
}

// Guns in your hands, the card effects, a full deck, and the night's list of new cards
async function guns(page, { check }) {
  await page.setViewportSize({ width: 874, height: 402 });
  await page.goto(`${BASE}?debug=1`);
  await page.waitForFunction(() => window.debug?.day);
  await page.evaluate(() => { const g = window.debug; g.begin(); g.day.target = 0; g.day.xp = -1e9; g.day.hero.hp = 1e6; });
  check('a new day starts with the pistol', (await page.textContent('#gunName')) === 'Pistol');
  await shot(page, 'pistol');
  await page.evaluate(() => { const { day } = window.debug; day.gun = { id: 'smg', ammo: 30, reloading: 0 }; });
  // A crowd, and every effect at once
  await page.evaluate(() => {
    const { day } = window.debug, { hero, horde: h } = day;
    Object.assign(hero, { x: -68, px: -68, z: 27, pz: 27 }); Object.assign(day.stats, { shock: 0.5, fire: 0.3, chain: 1, oil: 1, bounce: 2, conduct: 1 });
    day.target = 60;
    for (let n = 0; n < 14; n++) day.oil.push({ x: -67 + n * 0.9, z: 24.5 + Math.sin(n) * 0.5, t: 20, lit: n > 6 ? 4 : 0 });
    window.place = () => { let n = 0; for (let i = 0; i < h.cap && n < 24; i++) if (h.state[i] === 1) { h.x[i] = h.px[i] = -62 + (n % 6) * 1.2; h.z[i] = h.pz[i] = 24 + Math.floor(n / 6) * 1.3; h.burn[i] = n % 4 ? 0 : 4; n++; } return n; };
  });
  await page.waitForTimeout(4000);
  const cdp = await page.context().newCDPSession(page), touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts });
  await page.evaluate(() => { window.debug.day.oil.forEach((o, n) => { o.t = 20; o.lit = n > 6 ? 4 : 0; }); window.place(); });
  await touch('touchStart', [{ x: 720, y: 280, id: 1 }]); await touch('touchMove', [{ x: 770, y: 275, id: 1 }]);
  await page.waitForTimeout(700);
  await shot(page, 'effects');
  await page.waitForTimeout(600);
  await shot(page, 'effects-later');
  check('fire, oil and chains kill the crowd', await page.evaluate(() => window.debug.day.kills > 5), String(await page.evaluate(() => window.debug.day.kills)));
  await page.evaluate(() => { const { day } = window.debug; day.gun = { id: 'rifle', ammo: 1, reloading: 0 }; });
  await page.waitForFunction(() => window.debug.day.gun.reloading > 0, null, { timeout: 20000 });
  // 5 in the magazine, or 4 if a slow frame already fired the next one (it had 1 before)
  await page.waitForFunction(() => window.debug.day.gun.ammo >= 4, null, { timeout: 20000 });
  check('an empty gun reloads and is never lost', (await page.textContent('#gunName')) === 'Hunting Rifle');
  await page.evaluate(() => { const { day } = window.debug; day.bursts.heavyGun = 30; });
  await page.waitForTimeout(500);
  await shot(page, 'burst-gun');
  check('a burst gun shows its name and no bullet count', (await page.textContent('#gunName')) === 'Heavy Machine Gun' && (await page.textContent('#gunAmmo')) === '');
  await touch('touchEnd', []);
  await page.evaluate(() => { const { day } = window.debug; day.fresh = ['rifle', 'thickSkin', 'chainReaction', 'heavyGun', 'straightThrough']; day.gained = ['thickSkin', 'goodBoots', 'ironLungs']; day.gold = {}; for (const id of day.gained) window.debug.save.addGold(id); day.hero.hp = 1; day.stats.leech = 0; day.target = 200; });
  await page.locator('#dead').waitFor({ timeout: 30000 });
  check('the night lists the new cards, and they fit', (await page.textContent('#nightNew')).includes('New in your deck: Hunting Rifle, Chain Reaction, Heavy Machine Gun, Straight Through') && await page.evaluate(() => { const e = document.querySelector('.report'); return e.scrollHeight <= e.clientHeight + 1; }));
  await shot(page, 'night-new');
  await page.waitForTimeout(450);
  // A full deck still fits on the shelf
  await page.evaluate(async () => { const { CARDS } = await import('./src/data/cards.js'); for (const c of CARDS) { window.debug.save.addCard(c.id); window.debug.save.addGold(c.id); } });
  await page.tap('#homeBtn');
  await page.evaluate(() => { window.debug.debug.show(false); });
  await shot(page, 'morning-full');
  check('a full deck is counted', (await page.textContent('#cardsFound')) === '55 of 55');
  await page.tap('#collectionBtn'); await page.tap('#shelfTurn');
  check('all 43 plates fit their names', await page.evaluate(() => { const all = [...document.querySelectorAll('#shelf .tile')]; return all.length === 43 && all.every((e) => { const b = e.getBoundingClientRect(); return b.bottom <= innerHeight && b.right <= innerWidth && b.height >= 44 && e.scrollHeight <= e.clientHeight + 1 && e.scrollWidth <= e.clientWidth + 1; }); }));
  await shot(page, 'other-cards-full');
}

// Every switch works at once and is kept; a backup brings everything back; erasing asks twice.
async function settings(page, { check }) {
  await page.setViewportSize({ width: 874, height: 402 });
  await page.goto(`${BASE}?debug=1`);
  await page.waitForFunction(() => window.debug?.day);
  const now = () => page.evaluate(() => { const g = window.debug, { shakes, shadows, fx } = g.view; return { mode: g.mode, sound: g.sound.on, ac: g.sound.ac?.state, shake: shakes, blood: fx.bloody, shadows, torch: g.view.hero.torch?.castShadow, swapped: g.controls.swapped, day: g.save.data.dayNo, gold: g.save.data.gold }; });
  await page.evaluate(() => { const { save } = window.debug; save.addGold('thickSkin'); save.addGold('thickSkin'); save.endDay({ score: 9, t: 80, kills: 4 }); });
  check('no sound before the first tap', (await now()).ac === undefined);
  await page.tap('#menu .settingsBtn');
  const music = await page.waitForFunction(() => window.debug.sound.score, null, { timeout: 20000 }).then(() => true, () => false);
  check('the first tap starts the music', music && (await now()).ac === 'running');
  const volume = () => page.evaluate(() => window.debug.sound.score?.out.gain.value);
  await page.tap('[data-key=music]'); await page.waitForTimeout(1500);
  check('Music off is silent and leaves the other sounds', (await volume()) < 0.02 && (await now()).ac === 'running', String(await volume()));
  await page.tap('[data-key=music]'); await page.waitForTimeout(1500);
  check('Music on brings it back', (await volume()) > 0.9, String(await volume()));
  await shot(page, 'settings');
  for (const key of ['sound', 'shake', 'blood', 'shadows', 'swapSticks']) await page.tap(`[data-key=${key}]`);
  const off = await now();
  check('each switch works at once', !off.sound && !off.shake && !off.blood && !off.shadows && off.swapped, JSON.stringify(off));
  await shot(page, 'settings-off');
  await page.reload(); await page.waitForFunction(() => window.debug?.day);
  const again = await now();
  check('and is still set after reopening', !again.sound && !again.shake && !again.blood && !again.shadows && again.swapped, JSON.stringify(again));

  // Swapped thumbs, and no sound at all while it is off
  await page.tap('#play'); await page.locator('#pauseBtn').waitFor();
  await page.evaluate(() => { const { day } = window.debug; day.target = 0; day.xp = -1e9; });
  const cdp = await page.context().newCDPSession(page), touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts });
  const from = await page.evaluate(() => window.debug.day.hero.x);
  await touch('touchStart', [{ x: 720, y: 280, id: 1 }]); await touch('touchMove', [{ x: 765, y: 280, id: 1 }]);
  await page.waitForTimeout(900);
  const walked = await page.evaluate(() => window.debug.day.hero.x) - from;
  await touch('touchEnd', []);
  check('with thumbs swapped, the right one walks', walked > 1.5, String(walked));
  check('sound off starts no sound', (await now()).ac === undefined || (await now()).ac === 'suspended', String((await now()).ac));
  // A second finger on the buttons while a thumb holds its stick
  await page.evaluate(() => { const { day } = window.debug; day.quest.medkits = 1; day.hero.hp = 20; day.horde.state.fill(0); day.alive = 0; });
  await page.locator('#healBtn').waitFor();
  const mid = async id => { const b = await page.locator(id).boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2, id: 2 }; }, thumb = { x: 720, y: 280, id: 1 };
  await touch('touchStart', [thumb]); await touch('touchStart', [thumb, await mid('#healBtn')]); await page.waitForTimeout(250); await touch('touchEnd', []);
  check('the medkit works while a thumb holds its stick', await page.evaluate(() => window.debug.day.quest.medkits === 0 && window.debug.day.hero.hp > 20));
  await touch('touchStart', [thumb]); await touch('touchStart', [thumb, await mid('#pauseBtn')]); await touch('touchEnd', []); await page.waitForTimeout(250);
  check('and so does Pause, which stays open', (await now()).mode === 'paused');
  await page.tap('#paused .settingsBtn'); await page.tap('[data-key=sound]');
  await page.waitForFunction(() => window.debug.sound.ac?.state === 'running', null, { timeout: 5000 });
  check('switching sound on starts it from that tap', true);
  await page.tap('#settingsBack');
  check('Back returns to the paused game', (await now()).mode === 'paused' && await page.locator('#paused').isVisible());

  // Pause fades the sound out before stopping it: cut mid-wave, it clicks. A steady tone stands in for rain, music and guns
  await page.tap('#carryOn'); await page.waitForTimeout(600);
  await page.evaluate(() => {
    const { sound } = window.debug, { ac } = sound, tone = ac.createOscillator(), vol = ac.createGain(), ear = window.ear = ac.createAnalyser();
    vol.gain.value = 0.3; tone.connect(vol).connect(sound.out); tone.start(); (sound.master ?? sound.out).connect(ear);
  });
  const loudest = () => page.evaluate(() => { const d = new Float32Array(2048); window.ear.getFloatTimeDomainData(d); return Math.max(...d.map(Math.abs)); });
  await page.waitForTimeout(300);
  const playing = await loudest();
  await page.tap('#pauseBtn');
  await page.waitForFunction(() => window.debug.sound.ac.state === 'suspended', null, { timeout: 5000 });
  const cut = await loudest();
  check('Pause fades out before the sound stops', playing > 0.1 && cut < 0.01, `playing ${playing}, when stopped ${cut}`);
  await page.tap('#carryOn'); await page.waitForTimeout(600);
  check('and Carry on brings it back', (await loudest()) > 0.1, String(await loudest()));
  // Straight back in, before the fade is over: the late stop must not silence the game
  await page.evaluate(() => { const g = window.debug; g.pause(); g.setMode('play'); }); await page.waitForTimeout(700);
  check('a very quick pause leaves the sound on', (await now()).ac === 'running' && (await loudest()) > 0.1);
  await page.tap('#pauseBtn');

  // Backup out, erase, backup in
  await page.tap('#paused .settingsBtn');
  const code = await page.evaluate(() => window.debug.save.exportCode());
  await page.tap('#eraseBtn'); await shot(page, 'erase-first');
  await page.tap('#askNo'); check('Cancel erases nothing', (await now()).day === 2);
  await page.tap('#eraseBtn');
  const first = await page.locator('#askYes').boundingBox();
  await page.tap('#askYes');
  check('the second question is asked, and a double tap would only cancel', (await now()).day === 2 && await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.id !== 'askYes', { x: first.x + first.width / 2, y: first.y + first.height / 2 }));
  await shot(page, 'erase-second');
  await page.tap('#askYes');
  const gone = await now();
  check('erasing goes back to day 1 with no cards, and no day to carry on', gone.day === 1 && !gone.gold.thickSkin && gone.mode === 'menu' && (await page.textContent('#play')) === 'Start day 1', JSON.stringify(gone));
  await page.tap('#menu .settingsBtn'); await page.tap('#pasteCode'); await page.fill('#askCode', code.slice(0, -3)); await page.tap('#askYes');
  check('half a code is refused and explained', (await page.textContent('#askError')).includes("isn't complete") && (await now()).day === 1);
  await shot(page, 'paste');
  await page.fill('#askCode', ` ${code}\n`); await page.tap('#askYes');
  const back = await now();
  check('the whole code brings back the day, gold and settings', back.day === 2 && back.gold.thickSkin === 2 && back.swapped && back.mode === 'menu', JSON.stringify(back));
  await page.evaluate(() => { const g = window.debug; g.newDay(); g.setMode('play'); const { day } = g; day.xp = -1e9; day.target = 0; day.hero.hp = 1e6; for (const i in day.horde.state) if (day.horde.state[i] === 1) { day.horde.state[i] = 0; day.alive--; } });
  // Every kind side by side, to tell apart at a glance
  await page.evaluate(async () => { const { putZombie } = await import('./src/rules/horde.js'), { day } = window.debug, { hero, horde: h } = day; hero.aim = hero.pAim = 0; ['walker', 'runner', 'giant', 'old', 'walker', 'runner'].forEach((k, n) => { const i = putZombie(day, k, hero.x - 5 + n * 2.2, hero.z - 4); h.stun[i] = 9; }); });
  await page.waitForTimeout(250);
  await shot(page, 'kinds');
}

// The lift doors, the records and starting again
async function lift(page, { check }) {
  await page.setViewportSize({ width: 874, height: 402 });
  await page.goto(`${BASE}?debug=1`);
  await page.waitForFunction(() => window.debug?.day);
  await page.evaluate(() => window.debug.debug.show(false));
  const now = () => page.evaluate(() => { const { save, mode, live } = window.debug; return { mode, live, day: save.data.dayNo, gold: Object.keys(save.data.gold).length, cards: save.data.cards.length, best: save.data.city.downtown.best, shake: save.data.settings.shake, kept: save.loadDay() !== null, doors: document.getElementById('menu').dataset.doors }; });
  check('both pictures are there', await page.evaluate(async () => { const i = new Image(); i.src = 'art/horde.jpg'; await i.decode(); return i.width > 1000 && document.querySelector('.door img').naturalWidth > 300; }));
  check('a fresh day 1 has nothing to start again from', !(await page.locator('#newGameBtn').isVisible()));
  await shot(page, 'lift-first');
  await page.evaluate(() => { const g = window.debug; g.save.setSetting('shake', false); g.save.addGold('thickSkin'); g.save.addCard('shotgun'); g.save.endDay({ score: 1245, t: 293, kills: 406 }); g.home(); g.debug.show(false); });
  await shot(page, 'lift');
  check('the doors, the gap and the panel all fit', await page.evaluate(() => { const box = s => document.querySelector(s).getBoundingClientRect(), k = box('.keys'); return box('.door.left').right < box('.door.right').left - 200 && k.bottom <= innerHeight && [...document.querySelectorAll('.keys button')].every((b) => { const r = b.getBoundingClientRect(); return r.height >= 44 && r.bottom <= k.bottom && b.scrollWidth <= b.clientWidth; }) && box('#menuText').bottom < innerHeight; }));
  await page.tap('#recordsBtn');
  check('the records are behind their button', /1,245.*4:53.*406.*Not set yet/.test(await page.textContent('#recordList')));
  await shot(page, 'records');
  await page.tap('#recordsBack');
  // Something takes over while the doors move: the day must wait, paused
  await page.tap('#play');
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  const cut = await now(); await page.waitForTimeout(1000);
  check('a call as the doors close leaves the day paused', cut.mode === 'paused' && (await now()).mode === 'paused' && (await now()).kept, JSON.stringify(cut));
  await page.reload(); await page.waitForFunction(() => window.debug?.day);
  await page.evaluate(() => window.debug.debug.show(false));
  await page.evaluate(() => { const m = document.getElementById('menu'); window.seen = []; new MutationObserver(() => { window.seen.push(m.dataset.doors); }).observe(m, { attributes: true, attributeFilter: ['data-doors'] }); });
  const t = await page.evaluate(() => window.debug.day.t);
  await page.tap('#play'); await page.waitForTimeout(230); await shot(page, 'lift-shut');
  await page.locator('#pauseBtn').waitFor({ timeout: 3000 });
  check('Start slams the doors, then opens them on the street', (await page.evaluate(() => window.seen.join())) === 'shut,away' && await page.evaluate((t) => window.debug.day.t - t < 0.5, t));
  await page.goto(`${BASE}?debug=1`); await page.waitForFunction(() => window.debug?.day);
  await page.evaluate(() => window.debug.debug.show(false));
  await page.tap('#newGameBtn'); await shot(page, 'new-game');
  check('it says what you lose and keep', (await page.textContent('#askText')) === 'You go back to day 1 with the pistol and the first 7 cards. You lose 1 gold card, 1 other card and the day in progress. Your records and settings stay.', await page.textContent('#askText'));
  await page.tap('#askNo');
  const before = await now();
  check('Cancel changes nothing', before.day === 2 && before.gold === 1 && before.kept && before.mode === 'menu', JSON.stringify(before));
  await page.tap('#newGameBtn'); await page.tap('#askYes');
  const after = await now();
  check('New game goes back to day 1 and keeps records and settings', after.day === 1 && !after.gold && !after.cards && !after.kept && !after.live && after.best === 1245 && !after.shake && (await page.textContent('#play')) === 'Start day 1' && !(await page.locator('#newGameBtn').isVisible()), JSON.stringify(after));
  await page.reload(); await page.waitForFunction(() => window.debug?.day);
  check('and that is still so after reopening', (await now()).day === 1 && (await now()).gold === 0);
}

const start = async (page) => { await page.click('#play'); await page.locator('#pauseBtn').waitFor(); };

await runPhoneCheck({
  name: 'last-lift-out',
  draws3d: true,
  appDir: fileURLToPath(new URL('..', import.meta.url)),
  port: PORT,
  orientations: ['landscape'], // upright it only asks you to turn the phone
  screens: PART && PART !== 'screens' ? [] : [
    { name: 'menu', open: async () => {} },
    { name: 'records', open: async (page) => { await page.click('#recordsBtn'); }, overlay: '#records' },
    { name: 'new game', path: '/?debug=1', overlay: '#ask', open: async (page) => { await page.evaluate(() => { const g = window.debug; g.save.addGold('thickSkin'); g.home(); }); await page.click('#newGameBtn'); } },
    { name: 'playing', open: start },
    { name: 'collection', open: async (page) => { await page.click('#collectionBtn'); }, overlay: '#collection' },
    { name: 'other cards', open: async (page) => { await page.click('#collectionBtn'); await page.click('#shelfTurn'); }, overlay: '#collection' },
    { name: 'settings', open: async (page) => { await page.click('#menu .settingsBtn'); }, overlay: '#settings' },
    { name: 'paste code', open: async (page) => { await page.click('#menu .settingsBtn'); await page.click('#pasteCode'); }, overlay: '#ask' },
    { name: 'erase', open: async (page) => { await page.click('#menu .settingsBtn'); await page.click('#eraseBtn'); }, overlay: '#ask' },
    { name: 'pause', open: async (page) => { await start(page); await page.click('#pauseBtn'); }, overlay: '#paused' },
    { name: 'died', path: '/?debug=1', overlay: '#dead', open: async (page) => {
      await start(page);
      await page.evaluate(() => { const d = window.debug.day; d.target = 200; d.hero.hp = 1; d.xp = -1e9; });
      await page.locator('#dead').waitFor({ timeout: 30000 });
    } },
  ],
  flow: async (page, ctx) => { if (!PART || PART === 'controls') { await shell(page, ctx); await play(page, ctx); } if (!PART || PART === 'cards') await cards(page, ctx); if (!PART || PART === 'days') await days(page, ctx); if (!PART || PART === 'escape') await getOut(page, ctx); if (!PART || PART === 'guns') await guns(page, ctx); if (!PART || PART === 'settings') await settings(page, ctx); if (!PART || PART === 'lift') await lift(page, ctx); },
});
