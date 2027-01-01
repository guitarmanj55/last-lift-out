# Last Lift Out, Release 1: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build all of Downtown as an offline iPhone home-screen game: a 12-minute day of searching, card choices and a roof escape by chopper, where gold cards are permanent and every new day starts stronger.

**Architecture:** A pure, seeded rules engine (`src/rules/`) steps a plain `day` object at 60 Hz and emits events. The renderer, HUD and sound only read the day and its events. One save module owns everything that outlives a day.

**Tech Stack:** Plain JavaScript modules, vendored Three.js r170, HTML/CSS interface, `localStorage`, Node 24 test runner, shared `e2e-kit`. No build step.

**Spec:** `docs/superpowers/specs/2026-12-31-last-lift-out-design.md`. Read it with this plan. Card, weapon and score tables live there and are not repeated here.

**Reference only:** `Code/zombie-spike`. Its look, shaders and stick feel were approved by Oli. Port ideas into the structure below; don't copy files whole.

## Global constraints

- `src/rules/` has no DOM, timers, `Date`, `Math.random` or Three.js. Randomness comes from `day.rng`
- Fixed step `STEP = 1/60`. At most 4 steps per frame. Game speed never depends on frame rate
- Cards, guns, zombies and the city are data. Effects read `day.stats`, never card ids, except behaviours listed in Task 11
- Percentages of the same stat add together: `1 + sum`
- Tests listed with an empty body assert exactly what their name says, with the numbers in the name or the spec
- Gold (`#f0b429`) is used only for permanent things. The coat becomes `#f2dc3c`; the health bar stays red
- Phone: iPhone 16 Pro landscape, 874 × 402. Safe areas on every edge, tap targets at least 44 px, no `100vh`
- Target: 60 fps average with 200 zombies, slowest 1% at least 40 fps
- Storage keys, caches and names use the prefix `last-lift-out`. Dev port 8150, e2e port 9150
- No Rockstar names, art, card text or music. No runtime downloads from other sites
- Every new file goes in `SHELL` in `sw.js`. Commit after each task. **Do not publish or create a GitHub repo without Oli's yes**

## Review focus

1. **iOS closes the app during a card choice.** Reopening shows the *same* three cards, not a fresh draw (Task 7)
2. **A call or app switch mid-fight.** The game pauses, the sticks let go, and no time passes (Task 3)
3. **Storage is full, blocked or damaged.** The game still plays, says that saving isn't working, and never overwrites a save it couldn't read (Task 5)
4. **Several things happen in one instant:** two level-ups and dying. Choices queue; death cancels them (Task 7)
5. **Every gold card is finished.** The guarantee stops, and all choices still show 3 cards (Task 4)

## Files

| File | Responsibility |
|---|---|
| `src/rules/rng.js` | Seeded randomness whose state can be saved |
| `src/rules/day.js` | Creates and steps a day; owns the event list |
| `src/rules/horde.js` | Spawning, steering, crowding, bites |
| `src/rules/combat.js` | Aim assist, shots, damage, explosions, burning and shocks |
| `src/rules/cards.js` | Offers, picking cards, turning cards into stats |
| `src/rules/score.js` | Score, the day's result and new records |
| `src/rules/quest.js` | Clock, searching, parts, lift, roof, pickups, crates |
| `src/rules/city.js` | Collisions and the path field towards the player |
| `src/data/{cards,guns,zombies,downtown}.js` | Content tables |
| `src/save.js` | Everything permanent, day snapshot, backup code |
| `src/render/{view,city,horde,hero,fx,quality}.js` | Three.js drawing |
| `src/ui/{input,hud,choice,morning,night,collection,settings}.js` | Sticks and screens |
| `src/audio.js`, `src/main.js` | Sound; loop and wiring |
| `scripts/bot.mjs` | Plays days without graphics, for balance |

---

## Part A: the core

### Task 1: Project shell

**Files:** scaffolded app in `Code/last-lift-out`; modify `index.html`, `manifest.webmanifest`, `scripts/serve.mjs`, `tests/e2e.mjs`; create `vendor/three.module.min.js`, `vendor/three-LICENSE`

**Produces:** a running, offline, landscape shell; `npm test`, `npm run e2e`, `npm run check`

- [ ] **Step 1:** Stop the street test server, which holds port 8150. Move `docs/` to the scratchpad, because the scaffolder refuses a folder with files
- [ ] **Step 2:** Run `node ~/.claude/skills/new-app/scaffold.mjs --name "Last Lift Out" --desc "Top-down zombie escape where every day makes you stronger." --theme dark --bg "#05070C" --accent "#F0B429" --port 8150`. Move `docs/` back. Expected: JSON with `"port": 8150`
- [ ] **Step 3:** Add `last-lift-out 8150` to the "Taken:" list in `~/.claude/CLAUDE.md`
- [ ] **Step 4:** Run `npm install`, `npm run icons`, `npm test`, `npm run e2e`. All pass before going on
- [ ] **Step 5:** Replace the demo with `<canvas id="view">` and a `Start day 1` button. Set `"orientation": "landscape"` in the manifest. In portrait, show the full-screen message `Turn your phone sideways`. Copy Three.js and its licence from `zombie-spike/vendor`
- [ ] **Step 6:** `serve.mjs` takes `--lan` to listen on `0.0.0.0`; without it, only this computer can connect. It must refuse `.git`, `node_modules` and any path outside the app
- [ ] **Step 7:** Switch `tests/e2e.mjs` to `runPhoneCheck` with `port: 9150`, and a `flow` that sets 874 × 402 and checks that `Start day 1` is visible, then sets portrait and checks for the turn message. Run it. Expected: pass, including the offline reload
- [ ] **Step 8:** Commit: `v0.1: offline landscape shell`

### Task 2: Moving, shooting and the horde

**Files:** create `src/rules/{rng,day,horde,combat,city}.js`, `src/data/{guns,zombies}.js`; test `tests/{day,combat}.test.js`

**Produces:**
```js
makeRng(seed) // { state, next(): 0..1, range(a,b), int(n), pick(array) }; state is one number
createDay({ seed, dayNo = 1, city, gold = {}, gun = 'pistol', yesterday = null }) // -> day
stepDay(day, input, dt)       // input: { mx, mz, aim: radians|null, fire, sprint, swap, medkit }
takeEvents(day)               // returns and clears [{ type, ... }]
hurtZombie(day, i, { dmg, dx, dz, knock, lift, source }) // -> true if it died
```
`day` holds `rng`, `t`, `phase`, `hero {x,z,vx,vz,hp,stamina,aim}`, `z` (typed arrays: `x z y yaw hp kind state`), `alive`, `kills`, `stats`, `guns`, `events`. Phases: `play`, `choice`, `roof`, `dead`, `escaped`.

- [ ] **Step 1:** Write failing tests:
```js
test('same seed and inputs give the same day', () => assert.equal(hash(run(7, 1800)), hash(run(7, 1800))));
test('30 and 60 frames a second give the same day', () => assert.equal(hash(runFrames(7, 30, 10)), hash(runFrames(7, 60, 10))));
test('firing always wins over sprinting', () => { /* 1 s of sprint + fire */ assert.equal(d.hero.stamina, 100); assert.ok(shots(d) >= 5); });
test('health does not come back by itself', () => { d.hero.hp = 50; idle(d, 10); assert.equal(d.hero.hp, 50); });
test('a pistol kills a walker in 2 hits and reloads after its magazine', () => {});
test('a shotgun hits several zombies and throws them back', () => {});
test('200 zombies chasing a still hero never overlap the hero or a wall', () => {});
```
- [ ] **Step 2:** Run `npm test`. Expected: these fail because the modules are missing
- [ ] **Step 3:** Implement. Starting values: hero 100 health, 100 stamina, 5 m/s, sprint 7.5 m/s at 25 stamina a second, recovering at 15. Zombie and pistol/shotgun numbers come from `prototype/src/horde.js` (was `zombie-spike`) and `main.js`. Magazines: pistol 20 (0.7 s reload), shotgun 6 (1.2 s); firing cancels a top-up. Neighbour checks use a 1.2 m grid. `runFrames` uses the same accumulator as `main.js`, so export `advance(day, input, seconds)` from `day.js`
- [ ] **Step 4:** Run `npm test`. Expected: pass
- [ ] **Step 5:** Commit: `rules: hero, guns and horde`

### Task 3: See it, feel it, measure it

**Files:** create `src/render/*.js`, `src/ui/{input,hud}.js`, `src/audio.js`, `src/main.js`; test `tests/input.test.js`, extend `tests/e2e.mjs`

**Consumes:** Task 2. **Produces:** `new View(canvas)` with `setDay(day)`, `draw(day, events, dt)`, `setQuality(level)`; `stickToInput(left, right)`; `window.debug` only when the address has `?debug=1`

- [ ] **Step 1:** Write failing tests for `stickToInput`: under 0.2 push is nothing; left push past 1.15 of the ring sprints; right push over 0.35 fires; diagonal movement is never faster than 1
- [ ] **Step 2:** Implement input, then port the approved look from the spike: wet street, neon, torch shadows, rain, tracers, falling bodies, ring under the hero. Use the new coat colour. Sharpness is capped at 2×
- [ ] **Step 3:** When the page is hidden, loses focus or turns to portrait, pause and release both sticks. On return, show `Paused` with `Carry on`; discard the elapsed time
- [ ] **Step 4:** Extend e2e: drag both sticks and check that the hero moved and kills went up; hide the page for 3 seconds mid-game and check that `day.t` hasn't moved and both sticks read zero
- [ ] **Step 5:** `?debug=1` adds the spike's speed test at 150, 200 and 300 zombies, plus a frame-rate graph for 15 minutes of play. Run it here first. Expected: no errors
- [ ] **Step 6:** Commit: `playable street`
- [ ] **Step 7: Phone check with Oli** over home Wi-Fi (`serve.mjs --lan`): speed at 200 and 300, thumb feel, sprint, heat. If 200 misses the target, reduce sharpness, then shadow detail, then horde size, and update the spec before Part B

---

## Part B: gold cards

### Task 4: Card rules

**Files:** create `src/data/cards.js`, `src/rules/cards.js`; test `tests/cards.test.js`

**Produces:**
```js
CARDS // [{ id, name, type: 'normal'|'gold'|'burst'|'cursed'|'gun', rare?, max, gun?, step?, text(level), stats?(level) }]
makeOffer(day)          // -> [cardId, cardId, cardId]; also updates day.goldDry
pickCard(day, id)       // applies it; emits { type: 'gold', id, level } for gold cards
redraw(day)             // false when none are left
statsFor(gold, today)   // -> stats object used everywhere else
```

- [ ] **Step 1:** Enter all 51 cards from spec sections 5 and 6, with exact numbers. Give every card original text of at most 9 words
- [ ] **Step 2:** Write failing tests:
```js
test('51 cards: 12 gold, 18 normal, 3 burst, 3 cursed, 15 gun', () => {});
test('gold levels total 45', () => {});
test('the first level-up of day 1 shows a gold card', () => {});              // 200 seeds
test('never 4 level-ups in a row without gold, never 2 gold in one offer', () => {}); // 200 seeds x 30
test('about 12% of free slots are gold', () => {});                            // 10.5% to 13.5% of 60,000 slot rolls
test('no repeats in an offer; finished cards never appear', () => {});
test('with every gold card finished, offers still have 3 cards and no gold', () => {});
test('gun cards appear in order and only for the starting gun', () => {});
test('Hot Loads x2 plus Steady Hands 3 gives 1.44 damage', () => {});
test('at most 3 redraws, plus 1 for each Second Look level', () => {});
```
- [ ] **Step 3:** Implement `makeOffer` in this order: if `goldDry >= 3`, or it is day 1's first level-up, one random slot is gold. Every other slot rolls once: gold 12% (if none yet), cursed 5%, burst 10%, rare `6% + 2 × Lucky Break`, otherwise normal, which includes the next gun card. An empty pool falls back to normal, then to burst. `goldDry` counts level-ups where no draw, including redraws, showed gold. The guarantee covers the first draw only, so redrawing can lose it
- [ ] **Step 4:** Only cards in `day.enabled` can be offered, so unfinished effects never reach a player. Enable now: Thick Skin, Iron Lungs, Good Boots, Steady Hands, Quick Fingers, Quick Study, Second Look, Lucky Break, Hot Loads, Hair Trigger, Soft Spot, Hollow Point, Heavy Hitter, Padding, Slow Drip, Quick Step, Second Wind, Night School, Glass Cannon and Red Mist. Tests that count the deck enable everything
- [ ] **Step 5:** Add XP to `stepDay`: walker 1, runner 2, giant 25, times `stats.xp`. The next level needs `12 × level` (was `8 + 4 × level`: simulated days gave 11 level-ups in the first minute). Reaching it queues a choice in `day.choices` and sets phase `choice`, which stops the clock
- [ ] **Step 6:** Run `npm test`. Expected: pass. Commit: `rules: cards, stats and levelling`

### Task 5: Saving

**Files:** create `src/save.js`; delete the template's `src/store.js` and its test; test `tests/save.test.js`

**Produces:**
```js
openSave(storage) // -> { data, status: 'ok'|'fresh'|'recovered'|'blocked', addGold(id), endDay(result),
                  //      addGunKills(gun, n), setSetting(k, v), saveDay(day), loadDay(), clearDay(), exportCode(), importCode(text) }
// data: { version: 1, dayNo, gold: {id: level}, gunKills: {}, city: { downtown: { best, longest, kills, fastest, escapedDay, yesterday } }, unlocked: ['downtown'], settings }
```

- [ ] **Step 1:** Write failing tests:
```js
test('a gold card is in storage as soon as addGold returns', () => {});
test('gold never passes its maximum level', () => {});
test('damaged save: uses the previous copy, status recovered', () => {});
test('both copies damaged: starts fresh and keeps the damaged text under a :damaged key', () => {});
test('storage that throws: play continues, status blocked', () => {});
test('a save from a newer version is left untouched, status blocked', () => {});
test('backup code round-trips; a wrong or cut-off code changes nothing', () => {});
test('endDay raises the day number by exactly 1 and clears the day in progress', () => {});
```
- [ ] **Step 2:** Implement. Keep two copies, `save` and `save-old`, writing the old one first. The backup code is `LLO1.` + base64url JSON + `.` + an 8-character checksum. Validate every field on import. Upgrades run through `UPGRADES[version]`
- [ ] **Step 3:** Call `navigator.storage.persist()` after the first gold card. When status is `blocked`, the menu says `Saving isn't working on this phone, so gold cards won't be kept.`
- [ ] **Step 4:** Run `npm test`. Expected: pass. Commit: `permanent save with recovery and backup`

### Task 6: The card choice

**Files:** create `src/ui/{choice,collection}.js`; modify `src/main.js`, `index.html`, `tests/e2e.mjs`

**Consumes:** `makeOffer`, `pickCard`, `redraw`, `addGold`

- [ ] **Step 1:** Load `frontend-design`. Show Oli 2 or 3 card-choice mock-ups at 874 × 402 and wait for a pick before writing the screen
- [ ] **Step 2:** Build the chosen version: 3 cards, `Redraw (n)`, `Skip`. Each card shows its name, effect, type icon, and `Today`, `30 seconds` or `Forever 2/5`. Ignore taps for the first 350 ms, so a firing thumb can't choose by accident
- [ ] **Step 3:** On a gold pick, `addGold` runs before the celebration starts. Celebration: 0.6 s of slow motion, warm light, its own sound
- [ ] **Step 4:** Build the collection: all 12 gold cards with levels, silhouettes for those not found
- [ ] **Step 5:** e2e: force a gold offer through `debug`, tap the card, reload at once, open the collection and check the card is there. Tap at 100 ms and check nothing was chosen. Run it. Expected: pass
- [ ] **Step 6:** Commit: `gold cards you keep`
- [ ] **Step 7: Play check with Oli.** Is gold against normal a hard choice? Adjust the numbers and the spec before going on

---

## Part C: the next day

### Task 7: Racing yesterday

> **Changed 2027-01-01:** Oli decided not to track against yesterday. `compareAt`, `bonusTarget`, the timeline and the free card were built and then removed. Score, the old body, records (`newRecords`) and resuming (`src/rules/resume.js`) stay. Don't rebuild the race.

**Files:** create `src/rules/score.js`; modify `src/rules/{day,cards}.js`; test `tests/score.test.js`

**Produces:**
```js
scoreOf(day)                 // spec section 4 values
compareAt(day)               // { delta } or null on day 1
bonusTarget(yesterday, best) // Math.max(yesterday.score, Math.floor(best / 2))
dayResult(day)               // { score, time, kills, parts, timeline, cards, fellAt|null, escaped }
snapshotDay(day), restoreDay(snapshot)
```

- [ ] **Step 1:** Write failing tests:
```js
test('score matches the spec for a known day', () => {});
test('the comparison uses the same moment of yesterday, then its final score', () => {}); // samples every 5 s
test('day 1 has no comparison, bonus or old body', () => {});
test('dying at once lowers the target no further than half the best', () => assert.equal(bonusTarget({ score: 3 }, 1000), 500));
test('passing the target gives one free choice, once a day', () => {});
test('the old body starts 25 m or more from the hero and returns 1 normal card, or a medkit', () => {});
test('an escaped yesterday leaves no body', () => {});
test('two level-ups and the bonus in one step queue 3 choices', () => {});
test('dying in the same step as a level-up ends the day with no choice', () => {});
test('a restored choice shows the same 3 cards and the same redraws', () => {});
test('a restored day keeps time, score, cards, health, ammo, parts and position', () => {});
```
- [ ] **Step 2:** Implement. The snapshot stores `rng.state` and the current offer. On restore, zombies are placed afresh at least 14 m away
- [ ] **Step 3:** Save a snapshot when each choice opens, after each pick, and when the page is hidden. Delete it in `endDay`
- [ ] **Step 4:** Run `npm test`. Expected: pass. Commit: `rules: racing yesterday and resuming`

### Task 8: Morning and night

**Files:** create `src/ui/{morning,night}.js`; modify `src/ui/hud.js`, `src/main.js`, `tests/e2e.mjs`

- [ ] **Step 1:** Build the morning screen to the spec's section 7 sketch, and the night screen: result, records broken, gold gained today, `Start day N`
- **Step 2:** Removed: nothing on screen compares with yesterday
- [ ] **Step 3:** e2e: die, check the night figures match `debug`, start the next day, check the day number. Force a level-up, reload during the choice, check the same 3 cards. Death to playing takes at most 3 taps
- [ ] **Step 4:** Run `npm test` and `npm run e2e`. Expected: pass. Commit: `days, results and records`
- [ ] **Step 5: Play check with Oli.** After dying, is another day tempting? Settle this before building the city

---

## Part D: Downtown

### Task 9: The city

**Files:** create `src/data/downtown.js`; modify `src/rules/{city,horde}.js`, `src/render/city.js`; test `tests/city.test.js`

**Produces:** `DOWNTOWN = { w: 160, d: 120, blocks, walls, start, tower, hides: [10], crates, wrecks, barrels }`; `layOut(city, rng)` for the day's moving parts; `pathField(city, x, z)`; `walkable(city, x, z, radius)`

- [ ] **Step 1:** Write failing tests:
```js
test('every hiding place, crate and the tower can be reached from the start, for 200 seeds', () => {});
test('streets are the same for every seed; wrecks, crates and parts differ', () => {});
test('zombies from any walkable point reach a still hero', () => {});       // 100 random points, 90 s limit
test('zombies never appear in view except from alleys and doors', () => {}); // view: 28 x 16 m around the hero
test('one path field takes under 4 ms on average', () => {});
```
- [ ] **Step 2:** Implement the path field as a breadth-first fill over a 1 m grid, refreshed every 0.25 s and read by all zombies. Within 6 m and in clear sight, they walk straight at the hero
- [ ] **Step 3:** Build the six areas from the spec. No building south of a street may hide the hero: keep it low, or fade it when the hero is behind it. Join still objects into one mesh per 40 m block and draw only nearby blocks
- [ ] **Step 4:** Check screenshots of all six areas at 874 × 402. Run `npm test`. Commit: `Downtown`

### Task 10: Parts, clock, tower lift, roof and chopper

The 4 parts open the tower lift up to the roof. The rescue itself is a chopper (Oli, 2027-01-01): it arrives when the roof clock runs out.

**Files:** create `src/rules/quest.js`; modify `src/rules/{day,horde}.js`, `src/ui/hud.js`, `src/render/*.js`; test `tests/quest.test.js`

**Produces:** `stepQuest(day, dt)`; `day.quest { clock, parts, hides, searching, roofClock }`; `makeNoise(day, x, z, radius)`

- [ ] **Step 1:** Write failing tests:
```js
test('4 of 10 hiding places hold a part', () => {});
test('searching takes 2 s standing close; walking away resets it', () => {});
test('the giant arrives at 5:00 and drops a part', () => {});
test('the lift opens only with 4 parts', () => {});
test('at 10:00 before the roof the day ends in death', () => {});
test('the roof lasts 2:00, then the day is escaped and Docks is unlocked', () => {});
test('dying and escaping in the same step counts as escaped', () => {});
test('the clock stops during a card choice', () => {});
test('hearts heal 25, medkits heal fully, at most 3 medkits', () => {});
test('noise draws zombies inside its radius only', () => {});
test('the street horde goes from 40 to 150 by 10:00, and to 200 on the roof', () => {});
```
- [ ] **Step 2:** Implement. Noise radius in metres: pistol 14, micro SMG 16, search 10, revolver 22, shotgun 26, rifle 34, car alarm 40 for 8 s. Heart drop 4% per kill. The marker points to the middle of the nearest unsearched 30 m area
- [ ] **Step 3:** Escaping offers 3 gold cards, or fewer if fewer remain. Night then says that the Docks are coming and invites the player to beat their records
- [ ] **Step 4:** Enable Magnet Hands, Field Medic, Head Start, Last Stand, Scavenger, Spare Part and Loud Mouth, each with one test of its spec value
- [ ] **Step 5:** e2e: use `debug` to hold 4 parts, walk into the lift, skip to the roof's last second, escape, pick gold, reach day 2. Expected: pass. Commit: `the escape`

### Task 11: Guns and the remaining cards

**Files:** modify `src/data/guns.js`, `src/rules/{combat,quest,cards}.js`, `src/ui/{hud,morning}.js`, `src/render/{hero,fx}.js`; test `tests/{guns,effects}.test.js`

- [ ] **Step 1:** Write failing tests:
```js
test('a found gun drops when empty and the starting gun comes back', () => {});
test('150 kills with a found gun, over several days, unlocks it as a starting gun', () => {});
test('each gun card does what its text says', () => {});                 // 15 table-driven cases
test('burst guns last 30 s, need no ammo, then give the old gun back', () => {});
test('Ricochet bounces off walls once per copy', () => {});
test('Fire Rounds light about 20% of hits per copy; Oil Trail burns when lit', () => {});
test('Chain Reaction can set off a crowd but always ends', () => {});    // 200 burning zombies, no endless loop
test('Shock Rounds jump to 2 zombies; Conductor doubles the reach on puddles', () => {});
test('Blood Bank heals 3% of damage and stops hearts and medkits appearing', () => {});
```
- [ ] **Step 2:** Implement. Starting values, damage / shots a second / magazine / found ammo: micro SMG 18 / 12 / 30 / 150; shotgun 9 × 26 / 1.4 / 6 / 30; revolver 110 / 2 / 6 / 36; hunting rifle 160 / 1.1 / 5 / 25. Each day has 6 crates
- [ ] **Step 3:** Behaviours that aren't plain stats live in one `EFFECTS` table in `combat.js`: ricochet, fire, shock, oil, chain, conductor and the gun cards. A stat table entry handles everything else
- [ ] **Step 4:** Remove `day.enabled`; every card is now live. Run `npm test`. Expected: pass. Commit: `all guns and cards`

---

## Part E: finishing

### Task 12: Balance

**Files:** create `scripts/bot.mjs`; test `tests/bot.test.js`

- [ ] **Step 1:** The computer player searches, kites, shoots and picks cards using one of three habits: `gold` (always gold), `today` (never gold) or `mixed`. `node scripts/bot.mjs --days 300 --habit mixed` prints days to first escape, level-ups, time, and win rate with and without each card
- [ ] **Step 2:** Test that 20 days finish without an error, stuck player or invalid number
- [ ] **Step 3:** Tune the XP curve, horde timing and card numbers until, for `mixed`: the middle first escape is day 8 to 12, a full day gives 16 to 20 level-ups, and it escapes sooner than both `gold` and `today`. Look again at any card that changes the win rate by more than twice the typical card
- [ ] **Step 4:** Copy changed numbers into the spec. Commit: `balance pass`, with the results in the message

### Task 13: Settings, sound and polish

**Files:** create `src/ui/settings.js`; modify `src/audio.js`, `src/render/{quality,fx,horde}.js`; test `tests/quality.test.js`

- [ ] **Step 1:** Settings: sound, screen shake, blood, shadows, swapped sticks, copy and paste backup code, erase everything (asks twice). All saved, and all applied without a restart
- [ ] **Step 2:** Write failing tests for `chooseQuality(frameTimes, level)`: slow and uneven for 3 seconds lowers it one step; a steady 30 fps doesn't; it never goes up mid-day. Then implement
- [ ] **Step 3:** Sound: each gun, hits, groans by direction, rain, gold pick, and a quickening pulse in the last minute. Limit to 16 at once. It starts from the first tap and comes back after a call
- [ ] **Step 4:** Give walkers, runners, giants and the old body clearly different outlines. Check in a screenshot of 150 mixed zombies
- [ ] **Step 5:** Run `npm test` and `npm run e2e`. Commit: `settings, sound and polish`

### Task 14: Release check

**Files:** modify `sw.js`, `tests/e2e.mjs`, `CLAUDE.md`, `README.md`

- [ ] **Step 1:** Test that every file under `src/` and `vendor/` is listed in `SHELL`. Set the cache to `last-lift-out-v1`
- [ ] **Step 2:** e2e offline: play, pick a gold card, die, start the next day, reload; everything is still there. Check every screen in landscape for sideways scrolling, small tap targets and console errors
- [ ] **Step 3:** Run `npm run check`, `npm run lint`, `npm test`, `npm run e2e`. Expected: all pass
- [ ] **Step 4:** Write `CLAUDE.md`: what it is, rules, state of play, and a backlog of Docks, Hospital, 666 Mode, daily city, challenges and other survivors
- [ ] **Step 5: Final phone check with Oli** over Wi-Fi: 15 minutes of play, sound, a call mid-game, closing and reopening mid-day
- [ ] **Step 6:** Commit: `v1.0: Downtown`. **Then ask Oli about publishing.** Offline play on the iPhone needs a secure web address, so it can only be confirmed there after that. A separate address suits this game, because it holds progress worth protecting. Progress made over Wi-Fi moves across with the backup code
