# Last Lift Out

Top-down zombie escape where every day makes you stronger. An iPhone home-screen PWA (static, no build step, no framework). Started 2026-12-31 from the `/new-app` template.

## Rules
- Offline first: every file the app needs is in `SHELL` in `sw.js`. Bump `CACHE` there and `APP_VERSION`/`APP_WHATS_NEW` in `index.html` on every release
- Data stays on the phone. localStorage keys go through `src/store.js` (prefix `last-lift-out:`); cache names start `last-lift-out-`. Don't rename either without a migration
- No runtime CDN: vendor any library or font into the repo and add it to `SHELL`
- Colours come from the tokens at the top of `index.html` (dark theme)

## Layout
- `index.html`: markup, CSS tokens and layout (safe areas, no browser gestures)
- `src/app.js`: UI wiring, service-worker registration. `src/store.js`: pure storage helpers (tested)
- `sw.js`: shell cache. `manifest.webmanifest`, `icons/` (from `scripts/make_icons.ps1`)
- `scripts/serve.mjs`: local static server. `tests/`: unit tests and the phone/offline e2e check

## Commands (use the Bash tool)
- Dev: `npm run dev` → http://127.0.0.1:8150/ (port 8150 is this app's own; preview name "last-lift-out")
- Tests: `npm test` (logic), `npm run e2e` (iPhone 16 Pro viewport, offline reload, read/write; screenshots in `tests/out/`)
- Icons: `npm run icons`

## State of play
- 2026-12-31: scaffolded. Not yet checked on a real iPhone

## Backlog
- Replace the template's add-an-item screen with the real app
- Design a proper icon in `scripts/make_icons.ps1`
