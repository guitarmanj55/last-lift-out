# Last Lift Out

Top-down zombie escape where every day makes you stronger. An iPhone home-screen PWA (static, no build step, no framework). Started 2026-12-31 from the `/new-app` template.

Design: `docs/superpowers/specs/2026-12-31-last-lift-out-design.md`. Build plan: `docs/superpowers/plans/2026-12-31-last-lift-out-release-1.md`. Read both before changing anything. Cards and guns since 2027-01-01: `docs/superpowers/specs/2027-01-01-new-cards-design.md`.

## Rules
- `src/rules/` is pure: no DOM, `Date`, `Math.random` or Three.js. Randomness is `day.rng`, the step is 1/60 s, and a test proves the same seed gives the same day at any frame rate
- `src/render/`, `src/ui/` and `src/audio.js` only read the day and its events
- Gold is only for permanent things. Ordinary buttons are pale, the coat is yellow
- Offline first: every file is in `SHELL` in `sw.js` (a test checks it). Bump `CACHE` on every release
- Nothing is tracked against yesterday (Oli's decision); records and the old body stay
- Landscape only; storage keys and caches start `last-lift-out`
- Not published, no GitHub repo: ask Oli first

- Keep the phone cool: 60 fps doesn't mean cool. A screen where nothing moves draws nothing (set `view.stale` to draw it once), and every extra light is paid for by every pixel it reaches
- Firing always beats sprinting, a top-up reload gives way to firing, and things are drawn with `seenHero`/`seenZombie` so uneven frames still glide. Breaking any of these made aiming feel much worse than the first build

## Commands (use the Bash tool)
- `npm run dev` (port 8150, this computer only), `npm run phone` (also the home Wi-Fi)
- `npm test` (rules), `npm run e2e` (touch play and offline, port 9150; quicker as six parts, two at a time (this laptop runs short of memory with more): `node tests/e2e.mjs controls`, `cards`, `days`, `escape`, `guns` and `settings`, on 9151 to 9156 (9150 is for a full run; other sessions' tests sometimes hold it); screenshots in `../e2e-kit/out/last-lift-out/`)
- `prototype/` is the first street test, kept on this computer only (git-ignored) as the yardstick for how aiming should feel
- `node scripts/bot.mjs --days 300 --habit mixed` (or `gold`, `today`): balance. Results from fewer than about 20 lives move by 3 days or more, so don't tune on them
- `?debug=1`: speed test at 150/200/300 zombies, speed over time, quality switch, `window.debug`

## State of play
- 2026-12-31: Part A built on branch `release-1`: a test street with two guns, sprint, reloading, barrels and a horde growing from 40 to 200. No cards, saving or city yet. First phone check: aiming felt worse than the prototype; fixed 2027-01-01. Second check passed: Oli says shooting is as good as the prototype; iPhone holds 60 fps at 150, 200 and 300 zombies (worst 1%: 48, 59, 56) at 2x sharpness with 1024 shadows. 15-minute heat not measured yet. Part A done
- 2027-01-01: Part B built: 51 cards (20 on offer then; all of them since Task 11), levelling, permanent save, the lift plate card screen (picked by Oli) and the gold collection. Passed: Oli says gold against a card for today is a hard choice, so keep the card numbers
- 2027-01-01: Part C built: score, records, your old body in the yellow coat, carrying on a closed day (`src/rules/{score,resume}.js`), and lift panel night and morning screens. Oli removed the race against yesterday (live comparison, free card, score to pass): don't bring it back. Passed: Oli wants another day, and the old body stays
- 2027-01-01: Sound rebuilt after Oli said the rain was white noise (it was): `src/synth.js` makes every sound as samples, tested without ears; `src/audio.js` places them and caps them at 16. Never use plain filtered noise as a background
- 2027-01-01: Part D, Tasks 9 and 10 built: Downtown (`src/data/downtown.js`, daily wrecks from `layOut`), pathfinding by one shared field, parts, clock, tower lift, roof, chopper (`src/rules/quest.js`, `src/data/roof.js`, `src/render/escape.js`). A bot that rushes the roof at about 1:30 always died there; one that stayed out 7 minutes escaped 3 days of 4 with full gold and never with none, so keep those numbers (measured before Task 11). Oli said go on to the guns and leave the sound as it is
- 2027-01-01: Task 11 built: five guns and two burst guns (`src/data/guns.js`), 6 crates a day, gun cards (`with` in `src/data/cards.js`), starting guns unlocked by 150 kills (`src/rules/guns.js`), fire, oil, shocks and blasts (`src/rules/effects.js`), puddles, gun picker on the morning screen. You start with one gun; the other comes from a crate. The roof gives 0.3 XP, sends more runners and tops out at 160, because bots doubled their level up there. Chain Reaction was in every winning bot day, so a blast lights only the nearest zombie, half the time, for 25 damage; still the strongest card, so look at it first in Task 12. Waiting for Oli's play check of Part D, then Part E
- 2027-01-01: Oli's phone got very hot after two days in the game. The heat is pixels times lights, not zombies, shadows or glows. Three fixes: play starts at 1.5x sharpness (`START` in `src/render/quality.js`; 2x is still on the Speed test's quality button), lamps skip pixels they can't reach (shader patch in `src/render/kit.js`, same picture), and menus, cards and the night screen keep a still picture (`view.stale`, `settle` in `src/main.js`; before, they drew 60 times a second). Drawing takes about half the time on the laptop (18.1 to 8.6 ms). Heat on the phone not rechecked yet. If still hot, next: simpler road shading (about 35% less before these fixes), then a 30 fps choice
- 2027-01-01: The deck now grows, and guns are cards (Oli's decision; `docs/superpowers/specs/2027-01-01-new-cards-design.md`). This replaces the crates, found guns, swapping, gun picker and 150-kill unlocks above: don't bring them back. You start with the pistol (3 hits a walker, weak on purpose) and 10 basic cards (`FIRST_DECK`). The 2nd choice of a day and every 3rd after has a New card (`newCard` in `src/rules/cards.js`); taking it saves it for good (`save.addCard`). Never a gun on day 1, then a gun first. Every gun has endless ammo and still reloads. 55 cards. Bots (`node scripts/bot.mjs`), 18 lives of up to 20 days: day 1 lasts 1:30, 2 in 3 end day 2 with another gun, 39 cards known by day 20, but the middle first escape is about day 20 against a target of 8 to 12, so Task 12 has to tune that
- 2027-01-01: Part E built. Balance: streets start at 30 zombies, the roof grows 40 to 120, `xpNeeded` is 14 * level - 2, and once you know a gun the first choice of a day always has one. Middle first escape in 23 or 24 bot lives each: day 10 mixed, 11 always gold, 10 never gold (but 3 of 23 of those never escaped in 20 days). Hollow Point is the strongest card in every habit (about +28 points from the roof); left alone because Oli said to keep the card numbers. Each zombie checks only nearby walls (`nearby` in `src/rules/city.js`), which halved the cost of the rules. Settings (`src/ui/settings.js`, layout picked by Oli): sound, shake, blood, shadows, swapped thumbs, backup code, erase (asks twice, the last button far from the first). The picture drops a step after 3 slow, uneven seconds (`SlowWatch`) and stays there until the app is reopened. Zombie outlines by kind in `src/render/horde.js`. Not checked on the phone: 15-minute heat, copying the backup code, a real call mid-game

## Backlog
- Docks, Hospital, 666 Mode, daily city, challenges, other survivors
