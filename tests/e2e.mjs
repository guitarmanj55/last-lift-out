// Phone + offline check. The runner lives in the shared ../e2e-kit. Run: npm run e2e
import { runPhoneCheck } from '../../e2e-kit/run.mjs';
import { fileURLToPath } from 'node:url';

async function shell(page, { check }) {
  await page.setViewportSize({ width: 402, height: 874 });
  check('portrait asks you to turn the phone', await page.getByText('Turn your phone sideways').isVisible());
  await page.setViewportSize({ width: 874, height: 402 });
  check('landscape shows Start day 1', await page.locator('#play').isVisible() && !(await page.locator('#turn').isVisible()));
}

await runPhoneCheck({
  name: 'last-lift-out',
  appDir: fileURLToPath(new URL('..', import.meta.url)),
  port: 9150,
  flow: async (page, ctx) => { await shell(page, ctx); },
});
