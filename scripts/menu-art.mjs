// Draws the first screen's pictures with the game's own zombies and streets: node scripts/menu-art.mjs
//   art/horde.jpg  what you see between the lift doors   art/title.png  the stencil on the left door (needs the internet, for the font)
// They are pictures, not a live scene, so the first screen costs the phone almost nothing.
import { writeFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { serve } from './serve.mjs';

const PORT = 9160, save = (name, data) => writeFileSync(new URL(`../art/${name}`, import.meta.url), data);
const server = await serve(PORT), browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--enable-gpu', '--ignore-gpu-blocklist'] });
try {
  const page = await (await browser.newContext({ viewport: { width: 400, height: 402 }, deviceScaleFactor: 3, serviceWorkers: 'block' })).newPage();
  page.on('pageerror', e => console.error(e.message));
  await page.goto(`http://127.0.0.1:${PORT}/?debug=1`);
  await page.waitForFunction(() => window.debug?.day, null, { timeout: 20000 });
  const url = await page.evaluate(async () => {
    const THREE = await import('/vendor/three.module.min.js'), { makeRng } = await import('/src/rules/rng.js');
    const { view, day } = window.debug, { scene, city, hero: torch, renderer } = view, { hero, horde: h } = day, { range, next } = makeRng(7);
    window.debug.mode = 'art';
    const X = 65, Z = -17.2; // the lift doors, seen from inside, looking south
    h.state.fill(0); let n = 0;
    const put = (x, z, { kind = 0, size = range(0.95, 1.08), lean = range(0.05, 0.3), turn = 0 } = {}) => {
      const i = n++; h.state[i] = 1; h.x[i] = h.px[i] = x; h.z[i] = h.pz[i] = z; h.yaw[i] = Math.PI + turn + range(-0.2, 0.2); h.y[i] = h.flash[i] = h.burn[i] = 0;
      h.phase[i] = range(0, 9); h.gait[i] = range(0.3, 0.7); h.lean[i] = lean; h.size[i] = size; h.kind[i] = kind; h.seed[i] = next() * 0.97 + 0.01;
    };
    for (let k = 0; k < 46; k++) { const d = next() ** 1.2 * 13; put(X + range(-1.3 - d * 0.55, 1.3 + d * 0.55), Z + 1.5 + d, { kind: next() < 0.1 ? 1 : 0 }); }
    put(X - 0.5, Z + 0.62, { lean: 0.34, turn: 0.1 }); put(X + 0.5, Z + 0.8, { lean: 0.28, turn: -0.1 }); put(X + 0.05, Z + 1.5, { lean: 0.1 });
    put(X + 0.9, Z + 3.1, { kind: 2, size: 1.75 }); put(X - 1, Z + 2.1, { kind: 3 }); // a giant, and yesterday's you
    Object.assign(hero, { x: X, z: -60, px: X, pz: -60 });
    city.daily.visible = false;
    view.draw(day, [], 0.0001, 0);
    for (const [color, power, far, y, z] of [[0xffd9b0, 2.2, 5, 2.5, Z - 1.7], [0xff2a1a, 32, 14, 4.2, Z + 3]]) { const l = new THREE.PointLight(color, power, far, 1.45); l.position.set(X, y, z); scene.add(l); }
    torch.torch.position.set(X, 2.1, Z - 2); torch.torch.target.position.set(X, 1, Z + 7); torch.torch.intensity = 9; torch.beam.visible = torch.halo.visible = false;
    city.update(0, X, 59); city.rainMat.uniforms.uC.value.set(X, 0, -8);
    scene.fog = new THREE.Fog(0x0b1226, 6, 55); scene.background = new THREE.Color(0x0b1226);
    const eye = new THREE.PerspectiveCamera(52, 400 / 402, 0.1, 120); eye.position.set(X, 1.5, Z - 2.55); eye.lookAt(X, 1.55, Z + 4);
    renderer.setPixelRatio(3); renderer.setSize(400, 402, false); renderer.render(scene, eye);
    return renderer.domElement.toDataURL('image/jpeg', 0.84);
  });
  save('horde.jpg', Buffer.from(url.split(',')[1], 'base64'));

  await page.goto('about:blank'); // stops the game
  await page.setContent(`<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Big+Shoulders+Stencil:wght@900&display=swap"><style>body{margin:0;background:none}div{display:inline-block;padding:2px 3px 0 1px;font:900 84px/76px "Big Shoulders Stencil";color:#b3211b}</style><div>LAST<br>LIFT<br>OUT</div>`, { waitUntil: 'networkidle' });
  if (!await page.evaluate(async () => (await document.fonts.load('900 84px "Big Shoulders Stencil"', 'LASTIFOU')).length)) throw new Error('The stencil font did not load');
  save('title.png', await page.locator('div').screenshot({ omitBackground: true }));
} finally { await browser.close(); server.close(); }
