# Last Lift Out: game design

31 December 2026. Draft for Oli's approval. No game code exists yet, only the throwaway street test in `Code/zombie-spike`.

Choices marked **(call)** were made while writing this, not by Oli. Numbers are starting points to tune.

## 1. What it is and why

A top-down zombie shooter for iPhone, inspired by Street Trash III: Dezombifier, the console game inside GTA 6. You search a dark city for lift parts, build a character from upgrade cards, and escape from a roof by chopper. When you die, a new day begins.

What pulled Oli back into Street Trash was that **some cards were permanent**, and that **each new day was a chance to beat the last run**. Everything here serves that. If a feature doesn't make the next day more tempting, it can wait.

**It works if:**
- after a death, you want to start the next day straight away
- choosing between a gold card and a normal card is often a hard choice
- you can feel that day 8 is stronger than day 1
- a first escape feels earned, and takes a typical player 8 to 12 days **(call)**

**It fails if:**
- gold cards are always, or never, the right pick
- a bad run leaves you with nothing
- grinding replaces playing well
- the horde makes the phone stutter

**Not included:** multiplayer, accounts, online leaderboards, adverts, purchases, a story campaign, or Rockstar's names, art, card text or music.

## 2. Decided with Oli

- Low-poly 3D seen from above, in the style of the street test: rain, neon, torchlight, moving shadows
- Landscape, with twin thumbsticks, as in the street test
- Death starts a new day, and you try to beat yesterday
- Gold cards are permanent and sit at the centre of the game
- A city's difficulty stays the same until you escape it. Escaping unlocks a tougher city

## 3. One day, start to finish

| Stage | Length | What happens |
|---|---|---|
| Morning | under 10 seconds | See yesterday's result, choose a starting gun, go |
| The search | up to 10 minutes | Find 4 lift parts, level up, choose cards |
| The tower lift | within the same 10 minutes | Carry all 4 parts to the tower to get up to the roof |
| The roof | 2 minutes | Hold out until the chopper arrives: the last lift out |
| Night | a few seconds | Escaped or dead: results, records, next day |

The clock pauses while you choose a card. If the 10 minutes run out before you reach the roof, the city is bombed and the day ends. **(call: shorter than Street Trash's 18 + 6 minutes, to suit a phone)**

### Finding parts
- The city has 10 possible hiding places. Each day, 4 of them hold a part.
- A marker at the edge of the screen points to the nearest unsearched area, but not to the exact spot.
- Searching takes 2 seconds of standing close, and makes noise.
- A giant appears at 5:00 carrying a fifth part, so you can skip one hiding place if you win that fight.
- Parts are lost when you die.

### The city
Downtown's streets are the same every day, so you learn them. Parts, weapon crates, wrecks, barricades and barrels move each day. **(call: this replaces the earlier idea of reshuffling the streets, because learning the map is part of beating yesterday)**

Downtown is about 160 × 120 metres, built from hand-placed blocks: neon high street, car park, petrol station, basketball court, market alleys and the lift tower. You always start at the opposite side from the tower.

## 4. Beating yesterday

**Score:** 1 per second survived, 1 per walker, 2 per runner, 25 per giant, 150 per part, 500 for reaching the roof, 1,000 for escaping.

- **Live comparison.** The game records your score every 5 seconds. During the next day you see how far ahead or behind you are *at the same moment* of yesterday's run.
- **Passing yesterday.** When your score passes yesterday's final score, you get a "Past yesterday" moment and one free card choice. This happens once a day.
- **No cheating the bonus.** The score to pass is yesterday's or half your best in that city, whichever is higher. Dying on purpose never makes the bonus easier than that.
- **Your old body.** Yesterday's you is a zombie in a yellow coat, near where you fell. Kill it to get back one normal card you held yesterday, chosen at random (or a medkit if you held none). It has the health of a runner and is never closer than 25 metres to your start.
- **Records.** Each city keeps your best score, longest day, most kills, fastest escape and the day you first escaped.

On day 1 there is no comparison, bonus or old body.

## 5. Cards

Kills drop XP straight to you. Each level-up pauses the game and shows 3 cards. Take one, skip, or redraw all three. You get 3 redraws a day. A full 12-minute day should give about 18 level-ups.

```
LEVEL 6                          Redraw (3)   Skip
┌───────────┐   ┌───────────┐   ┌═══════════┐
│ RICOCHET  │   │ HAIR      │   ║ THICK     ║
│ Bullets   │   │ TRIGGER   │   ║ SKIN      ║
│ bounce    │   │ +15% fire │   ║ +6 max    ║
│ once      │   │ rate      │   ║ health    ║
│           │   │           │   ║           ║
│ Today     │   │ Today  2/4│   ║ Forever2/5║
└───────────┘   └───────────┘   └═══════════┘
```

| Type | Border | How long it lasts |
|---|---|---|
| Normal | White | Until you die or escape |
| Gold | Gold | **Forever** |
| Burst | Blue | 30 seconds |
| Cursed | Red | Until you die or escape |

Each type also has its own icon and wording, so colour is never the only clue.

### Gold cards
**The rules**
1. A gold card is saved the moment you pick it. Dying one second later doesn't lose it.
2. It works immediately, and on every later day in every city.
3. Each card slot has a 12% chance of being gold. If 3 level-ups in a row show no gold card, the 4th always does. There is never more than one gold card in a choice.
4. The first level-up of day 1 always includes one, to teach the idea.
5. For the same effect, a normal card is about **3 to 5 times stronger today** than one gold level. That gap creates the choice: win today, or be stronger every day.
6. Gold cards have maximum levels, so power can't grow without limit. A finished card leaves the deck.
7. Escaping gives you one extra pick from 3 gold cards.

**Downtown's 12 gold cards (45 levels in total)**

| Card | Each level | Levels |
|---|---|---|
| Thick Skin | +6 maximum health | 5 |
| Iron Lungs | +6% stamina | 5 |
| Good Boots | +2% movement speed | 5 |
| Steady Hands | +4% damage | 5 |
| Quick Fingers | +5% reload speed | 5 |
| Quick Study | +4% XP | 5 |
| Magnet Hands | Search parts 8% faster | 3 |
| Second Look | +1 redraw a day | 3 |
| Lucky Break | Rare cards appear more often | 3 |
| Field Medic | Start with +1 medkit | 2 |
| Head Start | Start the day with +1 free normal card choice | 2 |
| Last Stand | Survive one killing blow a day, with 30 health, then 60 | 2 |

A collection screen shows every gold card, its level, and silhouettes for those not yet found.

**Expected pace:** 2 to 4 gold picks on a typical day, so roughly half the Downtown levels by the first escape. A skilled player could escape sooner; nobody has to finish the collection.

### Normal cards: 18 for Downtown

| Card | Effect today | Most copies |
|---|---|---|
| Hot Loads | +16% damage | 4 |
| Hair Trigger | +15% fire rate | 4 |
| Soft Spot | +8% chance of a critical hit (2.5× damage) | 4 |
| Hollow Point | Bullets pass through 1 more zombie | 2 |
| Heavy Hitter | +30% knockback | 2 |
| Padding | +20 maximum health, and heal 20 | 3 |
| Slow Drip | Heal 1 health a second | 2 |
| Quick Step | +8% movement speed | 3 |
| Second Wind | Each kill restores 4 stamina | 2 |
| Night School | +16% XP | 2 |
| Scavenger | Pickups appear 25% more often | 2 |
| Fire Rounds | 20% chance to set a zombie alight | 3 |
| Shock Rounds | 15% chance to shock 2 nearby zombies | 3 |
| Ricochet | Bullets bounce once more | 2 |
| Oil Trail (rare) | Sprinting leaves oil that burns when lit | 1 |
| Chain Reaction (rare) | Burning zombies explode when they die | 1 |
| Conductor (rare) | Shocks spread twice as far on puddles | 1 |
| Spare Part (rare) | Gives you 1 lift part | 1 |

**Builds to aim for:** burning streets (Fire Rounds, Oil Trail, Chain Reaction); lightning in the rain (Shock Rounds, Conductor, Ricochet); hold the line (shotgun, Heavy Hitter, Padding); glass sniper (revolver, Soft Spot, Glass Cannon).

### Burst cards: 3
- **Auto Shotgun** and **Heavy Machine Gun:** replace your gun for 30 seconds, with endless ammo
- **Red Mist:** double fire rate for 30 seconds

### Cursed cards: 3
- **Blood Bank:** 3% of damage dealt heals you, but health pickups stop appearing
- **Glass Cannon:** you deal and take double damage
- **Loud Mouth:** +50% XP, but your noise carries twice as far

Rare cards have a 6% chance per slot, cursed 5% and burst 10%. Lucky Break raises the rare chance by 2 points a level.

## 6. Weapons

You carry two guns and swap with one button:
- **Your gun:** chosen in the morning. Endless ammo, reloads by itself.
- **A found gun:** from crates, with limited ammo. It is dropped when empty.

| Weapon | Feel | Available |
|---|---|---|
| Pistol | Quick, precise, always reliable | From day 1 |
| Micro SMG | Fast spray, staggers zombies, short reloads | Downtown crates |
| Shotgun | Wide blast, throws bodies backwards | Downtown crates |
| Revolver | Slow, huge hits, passes through 2 zombies | Downtown crates |
| Hunting rifle | Long range, passes through 4, very loud | Downtown crates |
| Assault rifle, nail gun | Set with the Docks design | Later city |
| Rocket launcher, chainsaw | Set with the Hospital design | Later city |

**Unlocking a starting gun:** get 150 kills with a found gun, added up across days. It then becomes a permanent choice on the morning screen. Each gun should suit a different style, not simply beat the pistol.

**Gun cards:** each of the 5 guns has 3 white cards, offered in order and only while it is your starting gun.

| Gun | First | Second | Third |
|---|---|---|---|
| Pistol | Double Tap: every 4th shot fires twice | Trick Shot: critical hits bounce | Twin Pistols |
| Micro SMG | Bigger magazine | Tighter spray while moving | Every 10th bullet shocks |
| Shotgun | More knockback | Fire shells | Double blast |
| Revolver | Faster reload | Kills refill a bullet | Critical hits explode |
| Hunting rifle | Quieter shots | First hit always critical | Passes through everything |

This makes 15 gun cards. Release 1 therefore has **51 cards**: 12 gold, 18 normal, 3 burst, 3 cursed and 15 gun cards.

## 7. Playing it

**Controls**
- **Left thumb:** move. Push past the ring to sprint, which uses stamina. Aiming or firing always wins: it drops you to a walk, so a stray left thumb never stops the gun. **(call: saves a button; changed 2027-01-01 after Oli's phone check)**
- **Right thumb:** aim, and fire when pushed further, with the street test's gentle aim assist
- **Buttons at the top right:** swap gun and use medkit
- Pause is at the top centre. The game also pauses itself when you leave the app

**Health:** you start with 100, and it doesn't come back by itself. Hearts heal 25. A medkit heals fully; you can carry 3. **(call: the street test healed you slowly, which would make Slow Drip and medkits pointless)**

**Noise:** shots, searching and car alarms draw zombies from around them. The rifle and shotgun carry furthest. Shooting an alarmed car is a mistake or a trap, depending on where you stand.

**Zombies in Downtown**

| Type | Behaviour |
|---|---|
| Walker | Slow, dangerous in numbers |
| Runner | Fast and weak, breaks your aim |
| Giant | Very tough, hits hard, carries a part |

The horde grows from about 40 on the streets to 150 by minute 10, and up to 200 on the roof. Zombies never appear in view, except from alleys and doors.

**The screen while playing**
```
DAY 7   ♥ ███████░░          ║ 6:42          [Shotgun 12] [Medkit 1]
Lift parts ■ ■ □ □       +38 on yesterday

                         (street)                    ◆ search area →

   ( move )                                             ( aim )
```

**The morning screen**
```
DAY 8                        Downtown
Yesterday   6:42   318 kills   2 of 4 parts     Score to pass: 1,060
New forever: Thick Skin 3, Second Look 1

Starting gun:  [ Pistol ]  [ Shotgun ]  [ SMG 92/150 ]
                                                 [ Start day 8 ]
Collection     Records     Settings
```

## 8. Getting harder

| City | New threat | Status |
|---|---|---|
| Downtown | Walkers, runners, giants | Release 1 |
| Docks | Armoured zombies, fog, narrow container lanes | Later |
| Hospital | Screamers that call hordes, power cuts | Later |
| 666 Mode | Any escaped city with a far larger horde | Later |

- Your first Downtown escape unlocks the Docks. In release 1 the game says so and invites you to beat your records.
- A city never changes difficulty by itself, so your growth is always felt there.
- Each new city adds about 6 gold cards and 2 weapons, and is balanced for a player with around half of the previous cities' gold levels.
- The day count carries on across cities. Yesterday's comparison uses your last day *in that city*.
- 666 Mode's horde size depends on what the iPhone can handle.

## 9. Look and sound

- Keep the street test's look: wet road, coloured neon, a warm torch, a yellow coat and a ring at the hero's feet
- Give every zombie type a clear outline and way of moving, so you can read a crowd at a glance
- Gold cards get the strongest celebration in the game: slow motion, warm light and a distinct sound
- The interface is calm and dark; gold is used only for permanent things. The coat and health bar must not use the same gold **(call)**
- Sound is generated in the app: guns, hits, rain, groans by direction, and a pulse that quickens in the last minute
- Settings: sound, screen shake, blood on/off, shadows, swapped thumbsticks

## 10. How it's built

### Approaches considered
| Approach | Trade-off | Result |
|---|---|---|
| **Low-poly 3D with Three.js** | Real light and shadow, reusable pieces, already known from Fjordhaven; big hordes need care | **Chosen by Oli after the street test** |
| 2D sprites with lighting | Safest for speed, but far more artwork and flatter hits | Kept as a fallback |
| Godot or similar | Strong tools, but a heavier download and less predictable in iPhone Safari | Rejected |

### Structure
Write clean code, using the street test as reference rather than as a base.
- **Game rules** are separate from the graphics, with a fixed time step and seeded randomness, so a whole day can run in a test without a screen
- **Cards, weapons, zombies and cities** are data, so adding one rarely means new code
- **Graphics** only read the game state. The horde stays one instanced mesh with limbs animated on the graphics chip
- **Interface** is ordinary HTML over the game

### Saving
- Everything stays on the phone. No account or server
- Gold cards, gun progress, records, day number and settings save as soon as they change, with a version number so later releases can upgrade old saves
- The day in progress saves at each card choice and when you leave the app: time, score, cards, health, ammo, parts and position. If iOS closes the app, you can continue; the horde is placed afresh around you. That save is deleted when the day ends
- A backup code can be copied out and pasted in, because deleting a home-screen app deletes its data

### iPhone
- Home-screen app, fully offline after the first visit, designed for iPhone 16 Pro in landscape (874 × 402)
- Everything stays clear of the Dynamic Island and home bar. In portrait, the game pauses and asks you to turn the phone
- Local port 8150, taken over from the street test. App name, caches and saves use the prefix `last-lift-out`

### Speed
- **Target on iPhone 16 Pro:** 60 fps on average with 200 zombies, and the slowest 1% of frames no lower than 40 fps
- **Laptop:** 58 fps average with 200 zombies, with the slowest 1% at 30
- **Oli's iPhone, 150 zombies, street test:** 60 fps average with everything on, and the slowest 1% at 56. It was the same at the end of the 40-second test. **200 zombies and longer play are not yet measured on the phone**
- An earlier screenshot showed 27 fps. Low Power Mode's 30 fps limit is the likely cause, but this wasn't confirmed
- Early in the build, measure 200 and 300 zombies on the phone, and 15 minutes of play for heat. If the game misses the target, reduce sharpness, then shadow detail, then horde size
- The game must also play properly at a steady 30 fps, because Low Power Mode limits it to that. Game speed never depends on frame rate
- The game lowers sharpness by itself if it stays slow for 3 seconds, but not when the phone is simply limiting it to a steady 30 fps

## 11. Checking it works

- **Rules:** tests for card limits, gold saving, the gold guarantee, score comparison, the bonus rule, and save upgrades
- **Balance:** a simple computer player runs hundreds of days without graphics. Look for a first escape around days 8 to 12, about 18 level-ups in a full day, and no card far ahead of the others. A computer player is only a guide; Oli's own days decide
- **Phone-size test:** touch controls, every screen, offline start, and closing and reopening mid-day
- **On the real iPhone:** thumb feel, sound, speed and heat over 15 minutes. Only Oli can check these

## 12. Release 1

**Included:** all of Downtown, the full day from morning to escape, 51 cards, 5 guns plus 2 burst guns, 3 zombie types, yesterday's comparison and old body, collection, records, settings, backup code, offline play.

**Build order**
1. The core of moving, shooting and the horde, with the speed target confirmed at 200 zombies on the real iPhone
2. Cards, levelling and gold saving, on a single street. **Stop and play:** is gold versus normal a hard choice?
3. Death, mornings and beating yesterday. **Stop and play:** do you want another day?
4. The full Downtown map, parts, lift and roof
5. Guns, remaining cards, balance, sound and finishing

**Later:** Docks, Hospital, 666 Mode, a shared daily city, challenges and other survivors.

Publishing it, and making its code public, both need Oli's go-ahead first.

## 13. Left to the builder

Exact XP amounts, horde timing, gun statistics, block layout, card icons, sounds and animation details, as long as they meet the targets above.
