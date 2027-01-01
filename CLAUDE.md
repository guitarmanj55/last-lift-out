# Last Lift Out

Top-down zombie escape where every day makes you stronger. An iPhone home-screen PWA (static, no build step, no framework). Started 2026-12-31 from the `/new-app` template.

Design: `docs/superpowers/specs/2026-12-31-last-lift-out-design.md`. Build plan: `docs/superpowers/plans/2026-12-31-last-lift-out-release-1.md`. Read both before changing anything.

## Rules
- `src/rules/` is pure: no DOM, `Date`, `Math.random` or Three.js. Randomness is `day.rng`, the step is 1/60 s, and a test proves the same seed gives the same day at any frame rate
- `src/render/`, `src/ui/` and `src/audio.js` only read the day and its events
- Gold is only for permanent things. Ordinary buttons are pale, the coat is yellow
- Offline first: every file is in `SHELL` in `sw.js` (a test checks it). Bump `CACHE` on every release
- Nothing is tracked against yesterday (Oli's decision); records and the old body stay
- Landscape only; storage keys and caches start `last-lift-out`
- Not published, no GitHub repo: ask Oli first

- Firing always beats sprinting, a top-up reload gives way to firing, and things are drawn with `seenHero`/`seenZombie` so uneven frames still glide. Breaking any of these made aiming feel much worse than the first build

## Commands (use the Bash tool)
- `npm run dev` (port 8150, this computer only), `npm run phone` (also the home Wi-Fi)
- `npm test` (rules), `npm run e2e` (touch play and offline, port 9150; quicker as three parts side by side: `node tests/e2e.mjs controls`, `cards` and `days`, on 9150 to 9152; screenshots in `../e2e-kit/out/last-lift-out/`)
- `prototype/` is the first street test, kept on this computer only (git-ignored) as the yardstick for how aiming should feel
- `?debug=1` or the Speed test button (remove the button before release): speed test at 150/200/300 zombies, speed over time, quality switch, `window.debug`

## State of play
- 2026-12-31: Part A built on branch `release-1`: a test street with two guns, sprint, reloading, barrels and a horde growing from 40 to 200. No cards, saving or city yet. First phone check: aiming felt worse than the prototype; fixed 2027-01-01. Second check passed: Oli says shooting is as good as the prototype; iPhone holds 60 fps at 150, 200 and 300 zombies (worst 1%: 48, 59, 56) at 2x sharpness with 1024 shadows. 15-minute heat not measured yet. Part A done
- 2027-01-01: Part B built: 51 cards (20 on offer, listed in `READY` in `src/data/cards.js`), levelling, permanent save, the lift plate card screen (picked by Oli) and the gold collection. Passed: Oli says gold against a card for today is a hard choice, so keep the card numbers
- 2027-01-01: Part C built: score, records, your old body in the yellow coat, carrying on a closed day (`src/rules/{score,resume}.js`), and lift panel night and morning screens. Oli removed the race against yesterday (live comparison, free card, score to pass): don't bring it back. Waiting for Oli's play check: after dying, is another day tempting? Then Part D, the city

## Backlog
- The build plan from Task 4 on. Then Docks, Hospital, 666 Mode, daily city, challenges, other survivors
