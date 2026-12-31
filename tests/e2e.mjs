// Phone + offline check, the way Oli uses the app: iPhone 16 Pro (402 × 874, DPR 3), home-screen style.
// Uses the installed Microsoft Edge (playwright-core, no browser download). Run: npm run e2e
// Screenshots land in tests/out/ (gitignored); look at them before calling a layout done.
import { chromium } from 'playwright-core';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { serve } from '../scripts/serve.mjs';

const PORT = 8150;
const URL = `http://127.0.0.1:${PORT}/`;
const OUT = fileURLToPath(new globalThis.URL('./out/', import.meta.url));
const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok, detail }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  (' + detail + ')' : ''}`); };

await mkdir(OUT, { recursive: true });
const server = await serve(PORT);
const browser = await chromium.launch({ channel: 'msedge' });
try {
  const context = await browser.newContext({
    viewport: { width: 402, height: 874 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true,
    serviceWorkers: 'allow',
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

  await page.goto(URL);
  // First visit installs the worker; reload once so it controls the page.
  await page.evaluate(() => navigator.serviceWorker.ready);
  if (!(await page.evaluate(() => !!navigator.serviceWorker.controller))) await page.reload();
  check('service worker controls the page', await page.evaluate(() => !!navigator.serviceWorker.controller));

  const layout = async () => page.evaluate(() => ({
    scrollW: document.documentElement.scrollWidth, w: innerWidth,
    smallInputs: [...document.querySelectorAll('input, textarea, select')].filter((el) => parseFloat(getComputedStyle(el).fontSize) < 16).length,
    smallTargets: [...document.querySelectorAll('button, a, [role=button]')].filter((el) => { const r = el.getBoundingClientRect(); return r.width && (r.height < 44 || r.width < 44); }).length,
  }));
  let l = await layout();
  check('no horizontal scroll at 402px', l.scrollW <= l.w, `${l.scrollW} vs ${l.w}`);
  check('inputs ≥16px (no zoom on focus)', l.smallInputs === 0, `${l.smallInputs} too small`);
  check('tap targets ≥44px', l.smallTargets === 0, `${l.smallTargets} too small`);

  // The template's add-an-item flow; replace with the app's own main flow as it grows.
  await page.fill('#text', 'online item');
  await page.click('button[type=submit]');
  await page.screenshot({ path: OUT + 'portrait.png' });

  await context.setOffline(true);
  await page.reload();
  check('opens offline', await page.locator('h1').isVisible());
  check('reads saved data offline', (await page.locator('#items li').count()) >= 1);
  await page.fill('#text', 'offline item');
  await page.click('button[type=submit]');
  await page.reload();
  check('writes data offline (survives reload)', await page.getByText('offline item').isVisible());
  await page.screenshot({ path: OUT + 'offline.png' });
  await context.setOffline(false);

  await page.setViewportSize({ width: 874, height: 402 });
  l = await layout();
  check('landscape: no horizontal scroll', l.scrollW <= l.w, `${l.scrollW} vs ${l.w}`);
  await page.screenshot({ path: OUT + 'landscape.png' });

  check('console clean', errors.length === 0, errors.slice(0, 3).join(' | '));
} finally {
  await browser.close();
  server.close();
}
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} passed. Screenshots: tests/out/`);
process.exit(failed.length ? 1 : 0);
