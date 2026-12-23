# Implementation plan: the Rome campaign and the missing systems

*Katherine Johnson, Tech lead, for Leslie Lamport (PO). 2026-12-22. Code read at `1ea2126`. No code changed.*

Inputs: Kent Beck's scope `docs/scope/rome-campaign-and-completeness.md` (acceptance ids below refer to
its Given/When/Then blocks, numbered in order per section: **L-1..7** the ladder, **G-1..8** gods,
**T-1..5** taxes, **W-1..5** great works, **R-1..5** troops, **S-1..4** sickness, **O-1** overview), and
my `docs/scope/architecture-extension-points.md`.

PO decisions this plan follows: Viriato stays patron, Roman-era names, no dates. Direct push to main in
small playable commits. Build order **0 groundwork → 1 ladder → 2 mood, taxes, wages, ledger → 3 gods
and festivals → 4 sickness and coverage → 5 troops (rally point) → 6 great works**. No food variety, no
house tiers.

---

## 0. Ground rules for every slice

**Depends on phase 0 (Alan Kay, in progress, not re-planned here).** The plan assumes these names:
`src/ui/advisor.ts` with `AdvisorTab { id, label, render(s, body, update), key?(s) }` and
`addAdvisorTab(tab, before?)` (already on this branch at `1ea2126`, not yet on `origin/main`);
`settled(n, from, level, { needs: 'all' })` in `tests/sim/helpers.ts`; the `appeal()` cache;
`nextLevels()` filtered by civ; `Level.entry?: {x,y}` and `Level.raidFrom?: 'n'|'s'|'e'|'w'|…` used
by `createLevel` and `spawnRaid`; the "level ids are permanent" rule written in `levels.ts`.
**If any of these name differently when Alan lands, rename in this plan, do not fork the design.**

**Per commit (the definition of a slice being done):**
1. Failing test first (`src/sim/` and other pure logic), seen failing, then code. `sim-change` skill.
2. Every new field: a default in `src/save/save.ts` `loadGame` **and** a value in `createLevel`
   (`src/sim/levels.ts`), plus a test in `tests/save/save.test.ts` that loads a fixture save from
   before the change (`tests/save/fixtures/<slice>.json`, made by saving a town at the commit before).
3. New state goes into **one optional sub-object** where it is per-building (`b.temple?`, `b.build?`,
   `b.sick?`), so the absent case is "as before" and needs no per-building default.
4. All text in `src/ui/strings.ts`. Switches use `.switch`; steppers reuse the council pay stepper
   (`src/ui/council.ts`); cards scroll.
5. Checked in `?sandbox` at 360×740 upright, 740×360 on its side, and desktop 1440×900 (`check-in-sandbox`).
6. `pnpm test` and `pnpm build` green. Then code review **and** automation QA (both at once). Then
   `git push origin HEAD:main`. Afterwards the main checkout's local `main` is reset to `origin/main`
   (`git fetch origin && git reset --hard origin/main` there), so it never drifts.
7. Balance-affecting slices: a throwaway 10-year `?sandbox` run (`tests/sim/` temporary file, not
   committed) counting houses lost, fires, collapses, funds, population, before and after. Record the
   numbers in the commit message body.

**One shared constant**, added in slice 2.2 and used by gods, sickness and leaving: `PRESSURE_MIN_POP
= 150` in `types.ts`. One shared grace field: `s.grace: number` (tick before which no wrath or sickness
falls). `createLevel` sets `0`; `loadGame` sets `tick + 12 months` **when the field is absent** (Kent's
open question 5), so a town in progress is not punished in its first year on the new rules.

---

## 1. Decisions taken here (hard to undo)

### D1. Gods are a dedication on the existing `shrine` and `temple`, not one kind per god
- *Context.* My survey recommended one kind per god. Kent's scope chose a dedication chosen at
  placing. Old saves already hold `shrine` and `temple` kinds by the dozen.
- *Options.* (a) eight kinds (`shrine_nabia`, …): old buildings would have to be **migrated to new kinds**
  on load, every list in `new-building` grows by eight, eight models. (b) keep the two kinds, add
  `b.temple?: { god: God }`: one optional field, old buildings get `id % 4`, one banner model tinted
  per god, one segmented control at placing.
- *Choice:* **(b)**. Kind migration on load is the riskier, wider change; (b) keeps `KINDS`, the build
  menu, `offers()`, `lacks` and staffing untouched.
- *Consequence.* A level cannot "lack" a god (no one asks for that). Placing needs a choice control
  (slice 3.4). Render tints by god from a table, so the god's colour lives in `src/render/`, not art.

### D2. One town mood, made of additive parts, drives settlers
- *Context.* PO asked for "town mood + taxes & wages". Kent's rules state exact settler effects per tax
  step, and require that defaults change nothing.
- *Choice.* `townMood(s) = clamp(50 + tax + wages + hunger + idle, 0, 100)` with parts that are
  **zero in a fed, employed town on default settings**:
  tax Light +15, Fair 0, Heavy −20, Crushing −45; wages Low −10, Standard 0, Generous +10;
  hungry −15; unemployed above 10% −10. Settler bands: **≥ 65 ×1.25 more often; 35–64 as today;
  15–34 groups halved; < 15 none come, and 1 house in 20 a month sends a quarter of its people away as
  homeless.** Kent's T-2/T-3 hold exactly in a fed employed town; Generous wages can offset Heavy tax,
  which is a real decision for the player. Gods do **not** feed mood in this campaign (keeps G and T
  tests independent); the parts table makes adding it later one line.
- *Consequence.* Starting numbers, tuned by the 10-year run. The advisor shows the parts, so the player
  can see why mood is what it is (principle 3).

### D3. Levels ship before their system; the goal joins when the system lands
- Every new goal field is **optional on `Goal`** (`gods?: number`, `work?: Kind`), added to the type in
  the slice that builds the system, never before.
- A level ships in phase 1 with the goal types that exist (people, ratings, favour, years, limit).
  Its intro `steps` in `strings.ts` teach only what exists. When the system lands, **the same commit**
  adds the goal field to that level, its goal line, its `S.goals.names/how` text and rewrites its
  intro steps. Kent's mirobriga G-8 and aeminium W-4 are written in that commit.
- A town **already won** (`wonOnce`, or in `viriato.won`) keeps its win; the win list is never
  re-checked. A town in progress simply sees a new unmet goal line; a test covers it per slice.
- A guard test, `tests/sim/levels.test.ts` "every goal field a level uses has a goal line and text",
  stops a level from naming a goal the game cannot show.
- Balsa (taxes), vipasca and bracara (troops) need **no** new goal type: their system is how the goals
  are reached. Their intro text gains the lesson when the system lands.

### D4. Maps stay 60×60, authored as recipes in `src/sim/maps/`
Per-level map size is an L refactor across `paths.ts`, `defence.ts`, `save.valid()`. Not this campaign.

---

## 2. Phase 1: the ladder (10 levels on 7 rungs)

### 1.1 Ranks, salary and council for seven rungs — S
- **Files:** `src/ui/strings.ts` (`S.ranks` → 8 entries: the 4 existing + `Elder of the Council`,
  `Lord of the Hill Forts`, `Keeper of the Peace`, `Heir of Viriato`), `src/sim/purse.ts` (`SALARY`
  → 9 entries, first 5 unchanged `[0, 2, 5, 10, 20, …]`; propose `30, 45, 60, 80`), `src/ui/council.ts`
  (cap already reads `SALARY.length`), `src/ui/hud.ts:481` end screen.
- **Interfaces:** `export const TOP_RANK = 7` in `levels.ts`, or derived `maxStep(civ)`; a test asserts
  `S.ranks.length >= maxStep('rome')` and `SALARY.length === maxStep + 2`.
- **Tests first:** `tests/sim/purse.test.ts` "salary exists for every rung" (L-4, salary part);
  `tests/sim/campaign.test.ts` "rank name exists for every rung of every civ" (L-4); council "+"
  disabled at top (`tests/advisor.test.ts`, DOM). `tests/standing.test.ts` with rank 7.
- **Visible/UI:** none new. **Risk:** `civs.ts` per-civ string table (`strings.ts:552`) must carry the
  longer ranks.

### 1.2 Display names Salacia, Pax Julia, Mons Herminius; Salacia's pin — S
- **Files:** `src/ui/strings.ts` `S.levels.estuary/plain/mountain` names and lines (no dates);
  `src/ui/worldmap.ts` `SITES.estuary` → (−8.51, 38.37).
- **Tests:** L-1: `tests/save/save.test.ts` fixture with wins `["valley","estuary","plain"]` and a
  `viriato.save.mountain` slot: wins kept, mountain loads (ids untouched). No sim change.

### 1.3 Two trade towns: Hispalis (land) and Ostia (sea) — S
- **Files:** `src/sim/partners.ts` (`PartnerId` + entries: hispalis sells oil, furniture; buys pots,
  timber. ostia `sea: true`, fee 600, sells furniture, wine; buys oil, wine, arms; quotas 48–72 to start),
  `src/ui/strings.ts` `S.world.places`, `src/ui/worldmap.ts` coords (Hispalis −5.99, 37.39; Ostia drawn
  as an off-map arrow east, since Italy is off the map) and `SEAWAYS.ostia`.
- **Tests:** L-7 in `tests/sim/trade.test.ts`: every level's partners exist in `PARTNERS`, none shares a
  level id. Not yet listed by any level (they appear with balsa and emerita).

### 1.4 Map toolkit: `src/sim/maps/` — M (no player change)
- **Files:** `src/sim/maps.ts` → `src/sim/maps/index.ts` (re-exports), `kit.ts` (`river`, `lake`,
  `lagoon`, `ridge(passes)`, `fertile`, `forest`, `rocks`, `coast`, `meadowAt(entry)`), one file per
  existing level (`valley.ts`, `estuary.ts`, `plain.ts`, `mountain.ts`).
- **Tests first:** `tests/sim/maps.test.ts` "existing maps are unchanged": a hash of each level's
  `tiles()` taken **before** the refactor, asserted after. This is the whole safety net: the four maps
  are in saves only as tiles, but new games must not change.
- **Risk:** float order in noise changes tiles. The hash test catches it.

### 1.5 – 1.10 One level per commit
Order: **1.5 mirobriga (4) → 1.6 balsa (5 peace) → 1.7 vipasca (5 war) → 1.8 aeminium (6 peace) →
1.9 bracara (6 war) → 1.10 emerita (7)**. The ladder is playable after each: a rung with only one of its
fork shipped still opens the next rung (`unlocked` reads any level on the rung below).

Each level commit touches:
- `src/sim/types.ts` `LevelId`; `src/sim/levels.ts` `LEVELS` entry (Kent's table: step, `war`, funds
  5000/5500/5000/6000/6000/8000, goal **without** gods/work, `limit`, `firstRaid`/`raidEvery`,
  `requests` tightening 12→20 / 12→18, `lacks`, `partners`, `market` events, `land`, `entry`,
  `raidFrom`); `src/sim/maps/<id>.ts` recipe + `River` if any; `src/ui/strings.ts` `S.levels[id]`
  (name, line, heading, steps, win); `src/ui/worldmap.ts` `SITES[id]`, `SEAWAYS` if it has a dock.
- Land per level (all 60×60, deterministic): mirobriga hills to the coast west, sanctuary hilltop;
  balsa lagoon and salt marsh south, narrow farm strip, enters from the north; vipasca dry rock and ore
  fields, passes, raided from the east; aeminium a river bend below a hill; bracara wet green hills and
  forest belts, raided from the north and east; emerita a broad river (the Anas) with a bridge site.
- Provisional goals (D3): mirobriga ships without "gods ≥ 50", aeminium without the Cryptoporticus,
  emerita without "gods ≥ 60" and the Great Theatre.
- **Tests first** (in `tests/sim/levels.test.ts`, `maps.test.ts`, `campaign.test.ts`):
  L-6 tiles identical twice, entry reaches land (now at `level.entry`), `berthOf` valid for a sea
  partner; L-2/L-3 `unlocked` for the new rung (balsa won, vipasca not → aeminium and bracara open);
  L-7 partners; `offers()` honours `lacks`; `maps.test.ts` "map can be played" (room for a town, water,
  farmland unless lacked, a road from entry). Emerita commit adds L-5: end screen names the top rank and
  `S.end.complete` (`hud.ts:481` via a pure `endLine(s)` moved to `src/ui/standing.ts` so it is testable).
- **Balance:** per level, a throwaway run of the existing `playthrough` helper on that map for its time
  limit or 10 years, checking funds never pass `LOSE_FUNDS` with a plain build order. Record.
- **Phone:** home list of 10 scrolls inside its card, locked rows dimmed and ≥ 44 px (`home.css`).
- **Size:** M each (the map recipe and its tuning are the work).

### 1.11 World map: ten sites that stay tappable — S–M (after 1.7, when sites crowd)
- **Files:** `src/ui/worldmap.ts`, `worldmap.css`: label collision pass (offset labels by a small
  fixed table or a greedy nudge), tap targets ≥ 44 px, pins of locked levels dimmed.
- **Tests:** a pure `placeLabels(sites, box)` in `worldmap.ts` with a test that no two label boxes
  overlap at 360 px width. Checked on a phone in the sandbox.

---

## 3. Phase 2: town mood, taxes and wages, the yearly ledger

### 2.1 Tax and wage settings in the sim, defaults identical — S
- **State:** `s.tax: 0|1|2|3` (Light, Fair, Heavy, Crushing; default **1**), `s.wages: 0|1|2` (Low,
  Standard, Generous; default **1**). `loadGame` and `createLevel` defaults.
- **Files:** `src/sim/types.ts` (`TAX_STEPS = [0.5, 1, 1.5, 2]`, `WAGE_STEPS = [0.8, 1, 1.25]`,
  `WORKER_SHARES = [0.40, 0.45, 0.50]`), `src/sim/economy.ts` (`economy.ts:200` multiply by
  `TAX_STEPS[s.tax]`; `wageBill()` × `WAGE_STEPS[s.wages]`; `stepStaffing` uses
  `workerShare(s)` instead of `WORKER_SHARE`), `src/sim/step.ts:70` (`report` uses `workerShare(s)`).
- **Tests first** (`tests/sim/economy.test.ts`, new): T-1 — a settled sandbox town run for a year
  with defaults gives funds **equal** to a recorded number taken before the change; T-4 — Low wages:
  bill is 0.8× and workers = floor(pop × 0.40); T-2 (tax part) — Heavy: tax due is 1.5×.

### 2.2 Town mood and settlers — M
- **State:** none stored (mood is computed); `s.grace` (see ground rules) added here.
- **Files:** new `src/sim/mood.ts`: `moodParts(s): { tax, wages, hunger, idle }`, `townMood(s)`,
  `settlerBand(mood): 'eager'|'normal'|'few'|'none'`. `src/sim/houses.ts` `stepImmigration`: eager →
  interval × 0.8 (a quarter more often), few → `group = ceil(group / 2)`, none → return; plus monthly
  `stepLeaving(s)` (in `mood.ts`, called monthly from `step.ts`): when `none`, pick `ceil(houses / 20)`
  houses by `hash` and `evict` a quarter of their people as homeless (`walkers.ts` `evict`).
- **Tests first** (`tests/sim/mood.test.ts`): parts are all 0 in a fed employed default town (mood 50);
  T-2 settler groups halved under Heavy; T-3 Crushing and 20 houses → no settler spawned in a month and
  ≥ 1 homeless walker leaves; Light → settlers spawn on 4 of every 5 intervals where before 1 of 1…
  (assert count over 10 intervals is ≥ 1.25× the Fair count); hunger and unemployment parts.
- **Visible:** homeless leaving carry a bundle: add a `bundle` prop to the walking figure in
  `art/figures.py` (`game-art` skill), shown for `role === 'homeless'` with a "leaving" flag in
  `src/render/walkersView.ts`. Sparser settlers need nothing new.
- **Balance:** 10-year sandbox run on Fair/Standard must equal the pre-change run exactly; one run per
  non-default setting, recorded.

### 2.3 The yearly ledger — S–M
- **State:** `s.ledger: { now: Ledger; last: Ledger; year: number }` with
  `Ledger = Record<'taxes'|'trade'|'gifts'|'wages'|'building'|'festivals'|'requests'|'fees', number>`.
  Defaults: zeros, `year = floor(tick / 12 months)`.
- **Files:** `src/sim/ledger.ts` (`book(s, line, amount)`, `rollLedger(s)` monthly), and one call to
  `book` at each money movement: tax collected (`walkers.ts` taxman), trade (`trade.ts`, `ships.ts`),
  gifts to the town (`purse.ts` `donate`), wages (`economy.ts` `stepMoney`), building (`build.ts` place),
  requests paid in money (`favour.ts`), route fees (`trade.ts`). Festivals book in 3.3.
- **Tests first** (`tests/sim/ledger.test.ts`): T-5 (500 tax, 300 wages → last year shows them, this
  year 0); a property test: over a year, `funds change == sum(income) − sum(spending)` for the sandbox
  town (catches a missed `book`). This identity test is the important one.

### 2.4 Treasury tab — S–M
- **Files:** new `src/ui/treasury.ts` (`addAdvisorTab({ id: 'treasury', … key })`), `hud.css` only if
  the stepper needs a shared class (reuse council's), `strings.ts` (`S.treasury`: step names, one
  consequence sentence per step, ledger line names, mood line and its parts).
- **UI:** two steppers styled as the council pay stepper (same size and lettering), mood with its
  parts as plain sentences, the ledger as a two-column card (this year / last year) that scrolls.
- **Tests:** `tests/advisor.test.ts` (DOM): the tab exists, the stepper changes `s.tax` and is
  disabled at both ends, the ledger shows last year's numbers. Phone: tab strip scrolls (phase 0).

### 2.5 Ratings say what holds them back (Kent slice 7) — S
- **Files:** `src/sim/ratings.ts` (`ratingGaps(s): { culture: Gap; prosperity: Gap; peace: Gap }`
  reusing `cultureNow` parts), `src/ui/advisor.ts` town tab, `strings.ts`. Labour split by
  `STAFF_ORDER` group in `report()`.
- **Tests:** O-1 in `tests/sim/ratings.test.ts`.
- Balsa's intro steps gain the taxes lesson in this commit.

---

## 4. Phase 3: gods and festivals

### 3.1 Dedication and mood drift — M
- **State:** `b.temple?: { god: God }` on shrines and temples; `s.gods: Record<God, { mood: number;
  lastFestival: number; low: number; lastBlessing: number; until: number }>`; `b.faith?: number` on
  houses, a bitmask of gods whose priest called this month, cleared monthly. Defaults in `loadGame`:
  shrine/temple without `temple` → `{ god: GODS[b.id % 4] }`; moods 50; other fields 0. `createLevel`:
  moods 50.
- **Files:** `src/sim/types.ts` (`GODS = ['ataegina','nabia','bandua','endovelicus'] as const`,
  `type God`), `src/sim/build.ts` (`place(s, kind, x, y, opts?: { god?: God })`, default last chosen,
  stored in `s.lastGod`), `src/sim/walkers.ts` priest visit sets `b.faith |= bit(god)` and keeps
  topping `b.shrine` (any god meets the need, so no house devolves on load), new `src/sim/gods.ts`
  `stepGods(s)` monthly after `stepRatings`: coverage per god = houses visited by that god (temple
  priest weight 3) / houses, target = coverage×100 + festival effect − 5 per year without a festival;
  mood moves 4/month toward target.
- **Tests first** (`tests/sim/gods.test.ts`): G-1 (two Nabia shrines → Nabia rises, others fall); G-7
  (old save, shrines ids 4,5,6 → gods 0,1,2; moods 50; plays on), in `tests/save/save.test.ts`;
  a settled town keeps every house level across the load (no devolving).

### 3.2 Wrath and blessings — M
- **Files:** `src/sim/gods.ts` (`blessings`, `wraths` tables: one function per god), touching
  `crops.ts` (Ataegina: advance every crop / lose one farm's crop, `b.blight?: number` tick),
  `ships.ts`/`economy.ts` (Nabia: fill a load / turn a ship back or stop a fishery 3 months),
  `defence.ts` (Bandua: next band halved via `s.gods.bandua.until` flag / gates break faster for a
  year), `houses.ts` (Endovelicus: refill health timers / empty one house's health timer — becomes
  "falls sick" in 4.1).
- **Rules:** wrath only when pop ≥ `PRESSURE_MIN_POP` and `tick ≥ s.grace`; news "X is angry" when mood
  ≤ 30 (once per descent); falls after 3 months ≤ 15; blessing at ≥ 80 at most once a year.
- **Tests first:** G-2, G-3, G-6; grace: an old save loaded at mood 0 suffers nothing for 12 months.
- **Balance:** 10-year sandbox run with no festivals and default temples: count wraths and what they
  cost; target "a town with a temple per god never sees wrath".

### 3.3 Festivals — S–M
- **Files:** `src/sim/gods.ts` `canHoldFestival(s, god, size): { ok: true } | { ok: false; why:
  'money'|'wine'|'year'|'temple' }` and `holdFestival(s, god, size)` (costs money, grand also wine from
  warehouses, raises mood, small favour bonus, `lastFestival`, books `festivals` in the ledger).
  Sizes in `types.ts` `FESTIVALS = { small, medium, grand }` with cost, wine, mood bonus.
- **Tests first:** G-4, G-5 (`why: 'wine'`), and refused without a temple of that god.

### 3.4 Placement choice, temple card, Gods tab — M
- **Files:** `src/ui/hud.ts` placement card (segmented control of four gods, touch-sized, last choice
  preselected), shrine/temple card ("Dedicated to X", "Divine mood" line red at ≤ 30, "Hold festival"),
  new `src/ui/gods.ts` (`addAdvisorTab({ id: 'gods' … })`: four rows, mood meter, shrines/temples
  count, festival button with the three sizes and the disabled reason), `strings.ts` (`S.gods`: names,
  domains, blessing and wrath news naming the remedy).
- **Tests:** DOM tests in `tests/advisor.test.ts`; `tests/plan.test.ts` if placement goes through
  `plan.ts`. Phone: segmented control fits 360 px; no top-bar button.

### 3.5 Seen on the map — M–L
- **Art:** `art/` one `banner` (altar flame + cloth) piece exported once, tinted per god in render;
  `garland` piece; `blight` crop variant (`art/crops.py`). Re-export, never hand-edit `.glb`.
- **Render:** `src/render/activity.ts`: banner and flame on dedicated buildings, flame out when that
  god's mood ≤ 30, garlands on the temple and plazas within 4 tiles for a month after a festival, a
  procession (priest figures in a line) from the temple along roads for the festival's first days;
  blighted farms; a ship turning back (`shipsView.ts`). `tests/sim/activity.test.ts` for the pure
  "what to show" functions.

### 3.6 Mirobriga and Emerita gain the gods goal — S
- `Goal.gods?: number`, `goalLines` line = lowest god's mood; `S.goals.names.gods`, `how.gods`;
  mirobriga `gods: 50`, emerita `gods: 60`; mirobriga's intro steps teach gods.
- **Tests first:** G-8 (all 50 → won; one at 49 → not); D3 test: a mirobriga town already won keeps its
  win after the goal is added.

---

## 5. Phase 4: sickness and the coverage tab

### 4.1 Sickness risk — M
- **State:** `b.sick?: { risk: number; until: number }` on houses (absent = 0 risk, can evolve).
- **Files:** `src/sim/houses.ts` (or new `src/sim/sickness.ts` `stepSickness(s)`, the `stepFire`
  pattern): houses level ≥ 3 with empty `health` timer gain risk; faster with more people within 3
  tiles and near standing water (marsh/still water tile types, so balsa and bracara feel it), slower
  within reach of a clinic; doctor visit (`walkers.ts`) sets risk 0, baths visit halves it; at 100 the
  house falls sick: half its people leave as homeless (`evict`), `until = tick + 6 months` blocks
  evolving. Only when pop ≥ `PRESSURE_MIN_POP` and `tick ≥ s.grace`. Endovelicus wrath (3.2) now sets a
  house's risk to 100.
- **Tests first** (`tests/sim/sickness.test.ts`): S-1, S-2, S-3, S-4; baths halve; still-water
  factor; old save loads with no risk.
- **Balance:** 10-year sandbox run: houses fallen sick per year with today's clinics; target "a town
  whose houses are all in a doctor's reach loses none".

### 4.2 Seen on the map and on the card — S–M
- **Art:** a pale `cloth` door piece (`art/`). **Render:** `activity.ts` cloth and dimmed roof on sick
  houses. **Card:** "Sickness risk", red from 70% (same component as "Fire risk"). Advisor tip counts
  houses at risk. Strings in `S.sickness`.

### 4.3 Coverage tab — S–M
- **Files:** new `src/sim/coverage.ts` `coverage(s): Record<Service, { reached: number; houses:
  number }>` from the house timers; `src/ui/coverage.ts` tab (`addAdvisorTab`): one row per service with
  a bar and the share, and the houses at sickness risk. **Tests:** `tests/sim/coverage.test.ts`.
- Balsa and bracara intro steps gain the sickness lesson.

---

## 6. Phase 5: troops, rally-point version

### 5.1 Cohorts and the standard — M
- **State:** `s.troops: Troop[]`, `Troop = { fort: number; men: Soldier[]; standard: number | null }`,
  `Soldier = { x: number; y: number; hp: number; path: number[]; state: 'home'|'out'|'wounded' }`.
  Default `[]`. Not walkers, not population.
- **Files:** new `src/sim/troops.ts`: `muster(s)` (size = fort crew + floor(arms / 4), max 12),
  `canSetStandard(s, fort, tile): { ok } | { ok: false; why: 'far'|'water'|'rock' }` (≤ 20 tiles, open
  ground), `setStandard`, `recall`. Extract `seek()` from `defence.ts` into `src/sim/ground.ts` so
  raiders and soldiers share off-road pathing.
- **Tests first** (`tests/sim/troops.test.ts`): R-1 (10 workers + 8 arms → 12), R-3 (25 tiles, water,
  rock refused with reason).

### 5.2 March, camp, fight, heal, recall — M
- `stepTroops(s)` each tick after `stepDefence`: march along path, camp within 1 tile of the standard,
  melee raiders within 2 tiles each volley (soldier hp > raider hp, wear down), wounded walk home and
  heal at the fort, recall returns all.
- **Tests first:** R-2 (15 tiles away → all within 1 tile), R-4 (raider slain before reaching a
  building), R-5 regression: no standard → the defence test suite and a recorded raid outcome unchanged.
- **Balance:** vipasca and bracara raids for 10 years with and without a standard; record buildings lost.

### 5.3 Command input — S–M
- **Files:** `src/input/` new mode "set standard" (like placing: tap fort → "Set standard" on its card →
  tap a tile), cancel chip visible until the tile tap, Esc cancels on desktop; fort card shows
  "here / out / wounded". Strings in `S.troops`. **Tests:** `tests/input/` mode test.

### 5.4 Seen on the map — M
- **Art:** `standard` banner piece, soldier figure variant (`art/figures.py`). **Render:** new
  `src/render/troopsView.ts` (formation offsets, march in step, clash animation), banner on the tile,
  empty fort yard when the cohort is out (`activity.ts`).
- Vipasca and bracara intro steps gain the troops lesson.

---

## 7. Phase 6: great works in stages

### 6.1 Two monument kinds, one per town — S–M
- **Files:** `new-building` skill list: `KINDS.cryptoporticus` (3×3), `KINDS.greattheatre` (5×5),
  `categories.ts`, `civs.ts` kinds, strings. **State:** `b.build?: { stage: 0..4; got: Stock; since:
  number; started: boolean }` (absent = finished; ordinary buildings untouched). `WORKS` table in
  `types.ts`: per kind, four stages of `{ money, goods: Stock (timber, clay, ore), months, crew }`.
- **Rules:** `place` refuses a second of the same work (`why: 'once'`). Unfinished works are skipped by
  `stepServices`, `appeal`, `stepFire`, volleys (one guard each).
- **Tests first** (`tests/sim/works.test.ts`): W-3; unfinished work gives no appeal or service.

### 6.2 Building a stage — M
- `src/sim/works.ts` `startStage(s, b)` (pays money, books `building`), `stepWorks(s)`: requests goods,
  carts from warehouses via the existing porter path (`economy.ts` fetch), crew from staffing (add both
  kinds to `STAFF_ORDER` after `engineer`), completes when goods are in and months passed with a crew.
- **Tests first:** W-1, W-2 (missing 10 timber → not complete; card data shows it).

### 6.3 Finished effects and loss — S–M
- Finished: large appeal; Cryptoporticus adds to culture (`ratings.ts`); Great Theatre gives `fun`
  over a wide radius. Demolish or burn → a ruin remembering the site, no refund, demolish confirm warns.
- **Tests first:** W-5; culture rises when finished.

### 6.4 Seen on the map — M per monument (split: Cryptoporticus, then Great Theatre)
- **Art:** four stage models each (`art/` exports `<kind>_stage1..4`), scaffolding from `activity.ts`
  while building, carts arriving, idle sign when unstaffed; card lists each stage's goods "have /
  need" and a finger-sized "Start next stage". Stage list scrolls inside the card.

### 6.5 Aeminium and Emerita gain the work goal — S
- `Goal.work?: Kind` + goal line + strings; aeminium `work: 'cryptoporticus'`, emerita
  `work: 'greattheatre'`. **Tests first:** W-4; D3 test for an already-won town.

---

## 8. Slice list in order

| # | Slice | Size | Can run in parallel with |
|---|---|---|---|
| 1.1 | Ranks, salary, council for 7 rungs; end screen | S | 1.2, 1.3, 1.4 |
| 1.2 | Salacia / Pax Julia / Mons Herminius names, Salacia pin | S | 1.1, 1.3, 1.4 |
| 1.3 | Hispalis and Ostia partners | S | 1.1, 1.2, 1.4 |
| 1.4 | Map toolkit `src/sim/maps/`, existing maps unchanged | M | 1.1–1.3 |
| 1.5 | Mirobriga (rung 4) | M | 2.1 |
| 1.6 | Balsa (rung 5 peace) | M | 2.x |
| 1.7 | Vipasca (rung 5 war) | M | 2.x |
| 1.11 | World map: ten sites tappable, labels apart | S–M | 1.8 |
| 1.8 | Aeminium (rung 6 peace) | M | 2.x |
| 1.9 | Bracara (rung 6 war) | M | 2.x |
| 1.10 | Emerita (rung 7, finale) | M | 2.x |
| 2.1 | Tax and wage settings, defaults identical | S | 1.5+ |
| 2.2 | Town mood and settlers, leaving under Crushing | M | |
| 2.3 | Yearly ledger | S–M | 2.2 |
| 2.4 | Treasury tab | S–M | |
| 2.5 | Ratings say what holds them back; labour split | S | 2.4 |
| 3.1 | Gods: dedication and mood | M | |
| 3.2 | Wrath and blessings | M | 3.3 |
| 3.3 | Festivals | S–M | 3.2 |
| 3.4 | Placement choice, temple card, Gods tab | M | 3.5 |
| 3.5 | Gods seen on the map (art + activity) | M–L | 3.4 |
| 3.6 | Mirobriga and Emerita gain the gods goal | S | |
| 4.1 | Sickness risk | M | |
| 4.2 | Sickness seen on the map and card | S–M | 4.3 |
| 4.3 | Coverage tab | S–M | 4.2 |
| 5.1 | Cohorts and the standard | M | |
| 5.2 | March, camp, fight, heal, recall | M | |
| 5.3 | Command input (phone and desktop) | S–M | 5.4 |
| 5.4 | Troops seen on the map | M | 5.3 |
| 6.1 | Two monument kinds, once per town | S–M | |
| 6.2 | Building a stage | M | |
| 6.3 | Finished effects and loss | S–M | 6.4 |
| 6.4 | Stage models (Cryptoporticus, then Great Theatre) | M ×2 | 6.3 |
| 6.5 | Aeminium and Emerita gain the work goal | S | |

**35 commits** (6.4 is two). Phase 2 can start alongside 1.5+ since they touch different files
(`levels.ts`/`maps/` vs `economy.ts`/`mood.ts`); everything else is sequential within its phase.
Direct push to one `main` means parallel engineers must rebase on `origin/main` before each push.

## 9. Coverage of Kent's acceptance criteria

L-1 → 1.2 · L-2, L-3 → 1.5–1.10 · L-4 → 1.1 · L-5 → 1.10 · L-6 → 1.4, 1.5–1.10 · L-7 → 1.3, 1.5–1.10 ·
T-1, T-4 → 2.1 · T-2, T-3 → 2.1/2.2 · T-5 → 2.3 · O-1 → 2.5 · G-1, G-7 → 3.1 · G-2, G-3, G-6 → 3.2 ·
G-4, G-5 → 3.3 · G-8 → 3.6 · S-1..S-4 → 4.1 · R-1, R-3 → 5.1 · R-2, R-4, R-5 → 5.2 · W-3 → 6.1 ·
W-1, W-2 → 6.2 · W-5 → 6.3 · W-4 → 6.5. **No gaps.** Added beyond Kent: maps-unchanged hash (1.4),
ledger identity (2.3), grace period (3.2, 4.1), already-won-keeps-win (3.6, 6.5), goal-field guard (D3).

## 10. Risks

| Risk | Likelihood | Impact | Answer |
|---|---|---|---|
| A default that is not exactly neutral changes old towns (tax, wages, gods' need) | M | H | T-1 recorded-funds test; settled town keeps levels across load (3.1); fixture saves per slice |
| Map toolkit refactor changes the four existing maps | M | M | tile hash test before refactor (1.4) |
| Ten pins crowd the world map on a phone | H | M | 1.11 right after the 7th site |
| Ledger misses a money movement | M | L | funds-change identity test (2.3) |
| Wrath feels unfair | M | H | pressure ≥ 150, grace 12 months, news at 30, 3 months at ≤ 15, remedy named; 10-year run |
| Troops' melee changes raid balance on old war levels | M | M | R-5 regression and the defence suite unchanged with no standard |
| Art volume (banners, cloth, bundle, standard, 8 stage models) slows slices | H | M | art split out per slice; sim ships with placeholder geometry only if it stays visible (principle 2), never invisible |
| Direct push with several engineers: two pushes race | M | M | rebase on `origin/main`, full suite, then push; never force |
| Phase 0 names differ from this plan | L | L | rename here; no design change |

## 11. Open questions (none blocks phase 1)

1. Salary values for rungs 5–8 (proposed 30, 45, 60, 80) and the rank names: owner may reword.
2. Ostia on the world map: an off-map arrow east, or extend the map frame to show Italy's coast? Assumed arrow.
3. Whether gods should feed town mood later (D2 leaves it out for now). **Decided: no**, see
   [adr-gods-and-mood.md](adr-gods-and-mood.md).
