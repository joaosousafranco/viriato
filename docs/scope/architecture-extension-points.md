# Architecture extension points for the next big systems

*Katherine Johnson, Tech lead. 2026-12-22. Survey of the code at `dedad16`; no code changed.*

This says where each system the owner asked for would hook into the code: what state it adds, what could
break old saves, what it needs in the renderer and the HUD, and roughly how big it is (S = a day or less,
M = a few days, L = a week or more, art included). It is meant to be read with Kent Beck's scope
(`docs/scope/rome-campaign-and-completeness.md`) so the two can become one plan.

## 1. How the simulation is built today

### The tick (`src/sim/step.ts`)

```
step(s):  tick++
  every 10 ticks  stepStaffing      economy.ts   workers handed out by STAFF_ORDER, round-robin per kind
  every 20        stepImmigration   houses.ts    settlers come whenever a house has room. No mood check.
                  stepServices      economy.ts   caravans; house tax accrues; production; walkers spawned
                  stepWalkers       walkers.ts   movement, VISIT tops up house timers, soldiers hit raiders
                  stepShips         ships.ts
                  stepDefence       defence.ts   raids due, tower/fort volleys, raider AI
                  stepHouses        houses.ts    timers count down, food/goods eaten, evolve/devolve
                  stepFire          economy.ts   fire risk, burning, wear, collapse
  monthly         stepRatings       ratings.ts   culture, prosperity, peace drift
                  stepFavour        favour.ts    Viriato's requests, anger, warbands
                  stepPurse         purse.ts     governor's salary
                  stepMarket        market.ts    scripted price and quota events
  monthly         stepMoney         economy.ts   wages paid; lose under -500; win check; deadline
```

The order matters in three known places: staffing runs before services (so a building opens the same
tick it gets a crew), walkers run before houses (so a visit lands before the timer is checked), and money
runs last (so the win check sees this month's ratings). New systems should slot in as **new `stepX`
functions in their own files**, called from `step.ts`, and should run monthly where they can.

### Performance

Measured in a throwaway test (not committed): the `?sandbox` town, 117 buildings, 428 people, 10 game
years after warm-up: **0.10 ms per tick on average, worst tick 0.6 ms**. At top speed (30 ticks a second)
that is about 3 ms of each second. There is plenty of room for the systems below, including bigger maps of
towns. The hotspots to watch as towns grow, all O(houses × buildings) per tick:

- `appeal()` in `houses.ts` is worked out every tick for every house of level 5 or more, scanning all
  buildings. More tiers with appeal needs makes this worse. Fix: cache appeal per house, recomputed every
  ~32 ticks or when something is built or removed.
- `nearest()` in `economy.ts` runs a breadth-first road search per candidate building. Fine at today's
  size; bad if every new walker type uses it.
- `stepStaffing` does `s.buildings.filter` once per kind (≈35 kinds) every 10 ticks. Fine.

### Save model (`src/save/save.ts`)

- One JSON blob per level slot (`viriato.save.v1`, `viriato.save.v1.<level>`), `version: 1` forever, with
  hand-written defaults for every field added since. `valid()` checks only the oldest core fields. This
  works and is the pattern to keep: **every new field = a default in `loadGame` + a value in
  `createLevel` + a test in `tests/save/`**.
- Building and walker objects are flat bags of numbers (service timers `shrine`, `baths`, `health`, …,
  each a field). Adding a per-god or per-tier field to every building multiplies this. Prefer **one
  optional sub-object** for new systems (e.g. `b.temple?: { god }`, `s.gods: Record<God, …>`) so the
  default is a single line and houses do not grow another ten fields.
- `loadWins` and `savedGames` iterate `LEVELS`, so **adding a level id is safe**; a removed or renamed id
  silently drops its slot and its win. Level ids must be treated as permanent.

### Test helpers (`tests/sim/helpers.ts`)

`town()` (Valley + a road along y = 30), `beside()`, `houses()`, `settled(n, from, level)`, `run()`,
`reservoir()`. `settled()` hard-codes `water` and `shrine` timers to 1e6 and sets `wonOnce`. Any system
that adds a house need (gods, tiers, health) must extend `settled()` or every existing test that uses it
will start devolving houses. Suggest adding `settled(…, { needs: 'all' })` that fills every timer and
good, so new needs do not break 30 test files at once. 317 tests, ~2 s for the suite.

## 2. Candidate systems

### 2.1 Many more campaign levels (8–10) — **M per level, L overall**

**Where it hooks in**

| Place | What must change | Enforced by the type checker? |
|---|---|---|
| `types.ts` `LevelId` | add the id to the union | — |
| `levels.ts` `LEVELS` | a `Level` entry: `step`, `war?`, funds, goal, limit, raids, requests, lacks, partners, market events, `land`, `tiles` | no |
| `maps.ts` | a `xxxTiles()` generator and, if it has one, a `River` | no |
| `strings.ts` `S.levels` | name, line, heading, steps, win text | **yes** (`Record<LevelId,…>`) |
| `worldmap.ts` `SITES` | its lon/lat | **yes** |
| `worldmap.ts` `SEAWAYS` | ship routes, if it has a dock | no (Partial) |
| `partners.ts` | any new trade towns, plus `S.world.places` and worldmap coords | partly |
| `render/scene.ts` | reads `level.land` (hills, dryness, crags, river) for the country beyond the map | — |

**Land is generated by code, authored per level**: each level is a hand-tuned function of noise blobs,
ridges and a river curve (~20–40 lines each), deterministic by seed. That is a good fit for 10 levels:
cheap, small, testable (`tests/sim/maps.test.ts` already checks each map can be played). What is missing
is a shared vocabulary: `patch`, `meadow`, `RIDGES` are private to `maps.ts` and re-invented per map.
Recommend extracting a tiny map toolkit (river, lake, ridge-with-passes, fertile patch, forest belt, rock
field, coast) and writing each new map as a short recipe. Split `maps.ts` into `maps/` with one file per
level once there are more than six.

**Ladder**: `unlocked()` and `rankOf()` work on `step` within a civ and already allow two levels on a rung
(a peaceful one and a `war` one, as `plain`/`mountain`). Ten levels as five or six rungs with
branches fits without code change. `S.ranks` must have a title per rung.

**Constraints that are baked in and hurt variety**

- `MAP_SIZE = 60` is a global constant used by module-level `Int32Array` buffers in `paths.ts`,
  `defence.ts`, and by `save.valid()` (`tiles.length === 3600`). Per-level map sizes would be an L
  refactor. Recommend **keeping 60×60** for this campaign.
- `createLevel` always puts the entry road at (0, 30) heading east, and every map clears a meadow there.
  A level that enters from the north or by sea needs `Level.entry`. That is S, and a save default of
  `{x:0,y:30}` already exists (the field is in state).
- Raids always arrive on the north or south edge (`spawnRaid`). A level whose danger comes from one side
  needs `Level.raidFrom`. S.
- `nextLevels()` filters by step only, not by civ: a latent bug the moment a second civ has a level.
  One-line fix; do it with the first new level.

**Save risk**: low, additive. Each level gets its own slot. Keep ids permanent.

**Render/UI**: home page level list and world map scale with the roster; check on a narrow phone that 10
sites on the world map stay tappable (SITES are real coordinates, and Lusitania is small: sites will
crowd around the Tagus). A label-collision pass on `worldmap.ts` is likely needed. S–M.

### 2.2 Gods and festivals — **L**

**Today**: `shrine` and `temple` both send a `priest`, who tops up one house timer, `b.shrine`
(`walkers.ts` `VISIT`). The temple's only extra is appeal +3. Religion is 40 % of culture
(`ratings.ts`). There is no god, no mood, no festival. Viriato's favour (`favour.ts`) is a separate,
political meter and should stay separate.

**Hook points**

- `types.ts`: `type God = …` (5 Roman or Lusitanian gods; names from history, not from a game), a
  `GOD_OF` that gives each temple building its god. Two options:
  1. **One temple kind per god** (`temple_x`, five kinds). Fits the build menu, the art pipeline (one
     model each) and `KINDS` without new building state. Costs five models and five entries everywhere
     `new-building` lists.
  2. **One temple kind with `b.god`** chosen on placing. Fewer models, but a new placement control on
     phone, and a field on `Building` (needs a save default).
  Recommend option 1: it is what the build menu and `offers()` already handle, and each god can be
  missing from a level via `lacks`.
- Houses: replace the single `shrine` need by "visited by a priest" (keep `b.shrine` as the timer) and
  add a **per-town** coverage count per god, computed monthly, rather than a timer per god per house.
- New `src/sim/gods.ts` with `stepGods(s)` monthly, after `stepRatings`: for each god, mood moves toward
  a target from (temples of that god, share of people reached, festivals held recently). Thresholds
  give a **blessing** (one good effect per god: harvest, trade price, fewer fires, faster raid response,
  health) or **wrath** (a matching harm, always with warning news months before, per Principle 3).
- State: `s.gods: Record<God, { mood: number; lastFestival: number }>`, default in `loadGame`
  computed from the temples already standing (an old town is not punished on load).
- Festival action: a function `holdFestival(s, god, size)` that costs money (and maybe wine), sets
  `lastFestival`, raises that god's mood. Called from a new tab in the advisor sheet.

**Visible on the map (Principle 2)**: priests already walk; add temple idle/glow state in `activity.ts`
for a pleased or angry god (smoke from the altar, garlands), and a festival crowd/banners for a few
days at the temples of that god. Wrath effects must show where they hit (a struck building, a blighted
field). This visible part is most of the work.

**Save risk**: medium. The changed shrine need is the risky bit: if old houses suddenly lack a need they
had, they devolve on load. Keep `b.shrine` meaning "a priest called recently" so nothing changes for
existing towns.

**Size**: sim M, art and render M, UI S–M. L overall.

### 2.3 Setting taxes and wages — **M**

**Today**: `TAX_PER_PERSON_MONTH = 0.9` (×1.25 with a staffed curia) accrues on every house of level ≥ 1
and a forum's `taxman` collects it. Wages are a fixed `KINDS[k].wage` paid monthly in `stepMoney`.
`WORKER_SHARE = 0.45` is fixed. **Immigration has no mood at all**: settlers come whenever a house has
room (`stepImmigration`); `wellFed` only blocks the win.

**Hook points**

- State: `s.taxRate` (percent, default the value that reproduces 0.9) and `s.wageRate` (percent of a
  standard, default 100). Defaults in `loadGame`/`createLevel` keep old towns' income identical.
- `economy.ts` `stepServices`: multiply the tax accrual by `taxRate`. `wageBill()`: multiply by
  `wageRate`. Both one line.
- **A town mood** is the missing piece and the real work: a new `src/sim/mood.ts` with a monthly
  `townMood(s)` 0..100 from tax vs. normal, wages vs. normal, food, unemployment (`jobs` vs `workers`
  from `report()`), and maybe the gods. Then:
  - `stepImmigration`: below a threshold, slow or stop settlers; very low → some households leave
    (reuse `evict`). Must show: settlers turn back at the entry, "leaving" walkers with carts.
  - `stepStaffing`: `WORKER_SHARE` nudged by wages (higher wage → a little more of the town works).
- The same mood can feed gods and festivals, so build it once and share.

**UI**: two rate controls (−/+ like the governor's salary in `council.ts`, which phone already handles)
on a new Finance tab of the advisor sheet, with the projected monthly income and cost. Text in
`strings.ts`.

**Save risk**: low if defaults reproduce today's numbers exactly — write that as a test first.

**Balance**: a ten-year sandbox run with rates at default must match today's funds within rounding.

### 2.4 Housing evolution and service needs — **M**

**Today** (`houses.ts`): eight levels, `LEVEL_NEEDS` cumulative (road → water → food → shrine →
baths+health+pots → school+fun+oil → groom+books+furniture → games+races+wine), `LEVEL_APPEAL` from level
6, `HOUSE_CAPACITY` per level, evolve after 60 ticks of meeting the next level, devolve after 160 of
missing the current one, with eviction of the overflow. Visited needs are timers counted down per tick.
One model per level (`house0`…`house8`).

**Extending it** is mostly data: `LEVEL_NEEDS`, `LEVEL_APPEAL`, `HOUSE_CAPACITY`, `MAX_HOUSE_LEVEL` and
`GOOD_LEVEL` are arrays and records. Adding tiers (say 8 → 12: insulae and villas) means:

- extend those arrays; `MAX_HOUSE_LEVEL` is used by `prosperityNow` (rescales prosperity — old towns'
  prosperity would drop on load; ratings drift only 4/month, so mild, but goals tuned on 8 tiers change);
- new needs: two kinds of food (variety from farm/orchard/pig/fish), a second god, a second good;
  "food variety" needs granaries and markets to track food by type — **food is a single number today**
  (`b.food`), which is the biggest structural limit here. Changing it is L and touches carts, granaries,
  markets, houses, requests, and saves. Recommend not doing food variety in this campaign, or doing it as
  "a house counts as having variety if a market that served it had two or more food sources" without
  changing storage.
- models `house9…` in `art/` and `BUILDING_MODELS`; houses with 2×2 footprint for the top tiers would be
  a big change (houses are always size 1 and merge visually); keep size 1.
- `report().needs` and the house card list needs by name: keep it driven from `LEVEL_NEEDS`.
- Fix `appeal()` caching first (see performance).

**Save risk**: low for adding tiers above 8. Do **not** renumber existing levels.

### 2.5 Entertainment, health, education, religion coverage — **S each, mostly done**

| Need | Buildings | Walker | House timer | In culture? |
|---|---|---|---|---|
| Religion | shrine, temple | priest | `shrine` | 40 |
| Health | baths (needs piped water), clinic, barber | attendant, doctor, barber | `baths`, `health`, `groom` | — |
| Education | school, library | teacher, librarian | `school`, `books` | 20 + 10 |
| Entertainment | theatre, amphitheatre, circus | actor, gladiator, charioteer | `fun`, `games`, `races` | 20 + 5 + 5 |

All four exist and are on the map. Gaps worth closing: no **disease/health risk** (health is only a
house need, nothing bad happens without it — Principle 3 suggests a "Sickness risk" like fire risk, S–M
reusing `stepFire`'s pattern); no **training chain** for entertainers (genre classic: actors from a
school of actors) — optional; **coverage advisor** (see 2.6) is the main missing piece, since the data is
already in the timers.

### 2.6 Advisor and overview screens — **M**

**Today**: one advisor sheet with two tabs, `'town'` (goals, `report()` numbers) and `'viriato'`
(`council.ts`: favour, request, governor's purse). `standing.ts` is just the front-page rank line.
`hud.ts` is a single 750-line `createHud` closure that owns every sheet and card.

**Hook points**

- Add tabs: Labour (jobs vs workers by `STAFF_ORDER` group, idle buildings), Finance (income and costs
  by line over the last 12 months, the rate controls of 2.3), Coverage (per service: share of houses
  reached, from the timers), Gods (2.2), Military (2.7). Each should be a **pure function from state to
  numbers in `src/sim/`** (tested) plus a builder in its own `src/ui/<tab>.ts` like `council.ts`.
- Finance needs **history**: today there is only `taxCollected`, `tradeIncome`, `tradeSpent` running
  totals. Add `s.ledger: { month: number; tax; trade; wages; … }[]` capped to 12–24 entries, written in
  `stepMoney`. Default `[]`.
- **Fragile**: the advisor tab list is a hard-coded `'town' | 'viriato'` union inside `createHud`. Before
  adding five tabs, extract the advisor sheet into `src/ui/advisor.ts` with a tab registry
  (`{ id, label, key(s), build(s, changed) }`), the pattern `council.ts` already follows with
  `councilKey`. On a narrow phone, seven tabs do not fit in a row: they need a scrolling tab strip or a
  two-level menu. This is the one piece of prep I would insist on.

### 2.7 Commanding troops — **L**

**Today** (`defence.ts`): raiders are free agents on open ground with BFS pathing; towers and forts
fire volleys in range; a fort's `soldier` patrols the **roads** like any roamer and damages raiders
within 2 tiles (`walkers.ts`). Walls and gates block; raiders breach them. Nobody can be ordered
anywhere.

**Hook points**

- New entity list `s.troops: Troop[]` (not walkers: walkers are road-bound and owned by their building's
  cooldown loop). A `Troop` = a squad of N soldiers from a fort, `{ id, fort, x, y, path, hp, order:
  'hold' | 'go' | 'return', target }`. Default `[]`.
- Movement and pathing reuse `defence.ts`'s `seek()` over passable ground (make it shared with raiders).
- Combat: squads and raiders in contact trade damage each tick, arms in the fort raise squad strength.
- Command input: select a fort → "send squad" → tap ground. This is new input in `src/input/` and must
  work by touch (a tap target mode, like placing a building). The render needs a `troopsView.ts`
  similar to `walkersView.ts` with formation offsets.
- Forts today already exist and recruit nothing; recruitment from population (workers drawn away) can
  reuse staffing.

**Save risk**: low (new list). **Risk of the design**: high — it is a real-time tactics layer in a city
builder. A smaller alternative giving most of the value: **one order per fort** ("Guard the town" /
"Go to rally point", rally point set by tap), soldiers walk off-road to it and fight there. That is M.

### 2.8 Great works built in stages — **M–L**

**Today**: `place()` deducts cost and the building exists complete at once. Engineers' repairs already
draw scaffolding (`activity.ts`). The `arch` is the only monument, built instantly.

**Hook points**

- A building gets `b.build?: { stage: number; need: Stock & { money?: number }; got: Stock }`. Absent =
  finished, so **old saves need no default** and nothing else changes for ordinary buildings.
- New `src/sim/works.ts`, `stepWorks(s)`: an unfinished work requests materials (timber, clay/bricks,
  marble from a new quarry or import), carts deliver them from warehouses using the existing `fetch`
  porter path, and builders (workers from staffing with a new `STAFF_ORDER` slot) advance the stage.
- Unfinished works: `PASSIVE`-like (no fire, no walker), and excluded from appeal/services until done
  (one guard in `stepServices`, `appeal`, `stepFire`, `volleys`).
- Render: each stage a different model (`art/` exports `<kind>_stage1..N`), scaffolding from
  `activity.ts` around it, carts arriving. Strongly matches Principle 2.
- Goal type: `Goal.works?: Kind[]` in `levels.ts`, shown in goal lines.

## 3. Things that are structurally fragile — fix first

1. **`hud.ts` `createHud` is one 750-line closure.** Every screen in 2.2, 2.3, 2.6, 2.7 adds to it.
   Extract the advisor sheet into `src/ui/advisor.ts` with a tab registry, and a phone-safe tab strip.
   (M, no player-visible change except the tab strip.)
2. **No town mood.** Taxes, wages, gods and festivals all want one. Build `mood.ts` once, before any of
   them, with a default that changes nothing for existing towns. (S–M.)
3. **`settled()` in the test helpers hard-codes two timers.** Add an "all needs met" option before any
   new house need, or every new need breaks dozens of tests. (S.)
4. **`appeal()` every tick for every grand house.** Cache it before adding tiers. (S.)
5. **`nextLevels()` ignores the civ.** One line, with a test. (S.)
6. **Single `food` number** everywhere (house larder, granary, market, farm output) — not a fix-first,
   but a decision: either the campaign lives without food variety, or it is the first L refactor. I
   recommend living without it.
7. **Level ids are save keys.** Write it down (CLAUDE.md or `levels.ts` doc comment): never rename or
   remove a `LevelId`.
8. `Level.entry` and `Level.raidFrom` so new maps are not all "enter from the west, raided from north or
   south". (S.)

## 4. Recommended build order (architecture view)

1. **Prep** (S–M, no new mechanics): advisor sheet extracted with a tab registry; `settled()` option;
   appeal cache; `nextLevels` civ fix; `Level.entry`/`raidFrom`; map toolkit in `maps/`.
2. **Town mood + taxes and wages** (M): unlocks immigration pressure and the Finance tab; small and
   foundational.
3. **Advisor tabs** (M): Labour, Finance (with the ledger), Coverage — mostly reading state that exists.
4. **Gods and festivals** (L): uses mood and the advisor; most of the size is art and visible effects.
5. **Housing tiers 9+** (M): needs the second god / extra goods to have something to ask for; do after 4.
6. **New levels, in batches of two or three** (M each): can start in parallel with 2 once prep step 1 is
   done, and each batch can introduce the mechanics already built (a level per new system is the
   genre's way of teaching it).
7. **Great works in stages** (M–L): independent of the rest; a late level's goal.
8. **Commanding troops** (L, or M for the rally-point version): last, and I recommend the rally-point
   version.

Levels are the backbone of the campaign and can be written continuously from step 1 on; each system
above should arrive with the level that first asks for it.

## 5. What was and was not checked

- Read: `types.ts`, `step.ts`, `levels.ts`, `maps.ts`, `civs.ts`, `houses.ts`, `economy.ts`,
  `defence.ts`, `ratings.ts`, the head of `favour.ts` and `walkers.ts`, `save.ts`, `council.ts`,
  `standing.ts`, the level and site tables of `worldmap.ts`, the outline of `hud.ts` and `build.ts`,
  `tests/sim/helpers.ts`.
- Measured: tick cost on the sandbox town (numbers above), in a temporary test that was deleted.
- Ran: the whole suite, 317 tests passing, on this branch with nothing changed.
- Not read in depth: `render/` beyond the model list and activity header, `ships.ts`, `trade.ts`,
  `purse.ts`, `market.ts`, `home.ts`. Not looked at in the browser.
