# Last Lift Out

Top-down zombie escape where every day makes you stronger. An iPhone home-screen PWA (static, no build step, no framework). Started 2026-12-31 from the `/new-app` template.

Design: `docs/superpowers/specs/2026-12-31-last-lift-out-design.md`. Build plan: `docs/superpowers/plans/2026-12-31-last-lift-out-release-1.md`. Read both before changing anything.

## Rules
- `src/rules/` is pure: no DOM, `Date`, `Math.random` or Three.js. Randomness is `day.rng`, the step is 1/60 s, and a test proves the same seed gives the same day at any frame rate
- `src/render/`, `src/ui/` and `src/audio.js` only read the day and its events
- Gold is only for permanent things. Ordinary buttons are pale, the coat is yellow
- Offline first: every file is in `SHELL` in `sw.js` (a test checks it). Bump `CACHE` on every release
- Landscape only; storage keys and caches start `last-lift-out`
- Not published, no GitHub repo: ask Oli first

## Commands (use the Bash tool)
- `npm run dev` (port 8150, this computer only), `npm run phone` (also the home Wi-Fi)
- `npm test` (rules), `npm run e2e` (touch play and offline, port 9150; screenshots in `../e2e-kit/out/last-lift-out/`)
- `?debug=1`: speed test at 150/200/300 zombies, speed over time, quality switch, `window.debug`

## State of play
- 2026-12-31: Part A built on branch `release-1`: a test street with two guns, sprint, reloading, barrels and a horde growing from 40 to 200. No cards, saving or city yet. Waiting for Oli's phone check (speed at 200 and 300, thumb feel, sprint, heat) before Part B

## Backlog
- The build plan from Task 4 on. Then Docks, Hospital, 666 Mode, daily city, challenges, other survivors
