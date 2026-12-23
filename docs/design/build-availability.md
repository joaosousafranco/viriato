# Which buildings a town may build: design, decision and plan

*Katherine Johnson, Tech lead. 2026-12-22. Code read at `3ef9c4e`. Background: section 28 of
`docs/design/augustus-rules-for-viriato.md`.*

## 1. The request

> Levels' available buildings should be limited according to the level and also according to the ones
> already built, just like Augustus.

## 2. How it works today

- `src/sim/levels.ts:offers(levelId, kind)`: true when the civilization lists the kind
  (Rome lists every kind), the level's `lacks` does not name it (raw yards the land cannot support), and,
  for a dock, some partner is reached by sea. It is static: it never looks at the town.
- `src/sim/build.ts:canPlace` refuses `'locked'` when `offers` is false, and `'once'` for a second great
  work.
- `src/ui/hud.ts` (`update`, around line 728) hides menu buttons and empty groups from `offers`, but only
  when the level changes. `src/main.ts:199` toasts `S.errors.locked` when a hidden tool is picked by key.
- `src/ui/worldmap.ts:427` uses `offers` to say whether the town can make a good.
- `src/sim/sandbox.ts` builds the `?sandbox` town on the Valley level.
- Every level has raids. Goals use culture, prosperity, peace, favour, gods, years and great works.

## 3. Augustus's rule, in five layers

1. **Level list:** a level offers only its own set of buildings.
2. **Supply:** a raw yard only where the land yields it; a workshop only if its raw material is yielded
   here or sold by any of the level's trade towns (opened or not).
3. **Steps:** in the first (training) levels, buildings open as the town grows and meets its first
   troubles, with a message each time. What has opened stays open.
4. **What is built:** some buildings one per town, some limited in number, some need another first, the
   triumphal arch only when earned. These are refused when placing, with a reason; the arch is hidden
   until earned.
5. **Site and money:** as today.

The menu hides what layers 1 to 3 rule out, and a group left empty. Layer 4 refuses at placement.

## 4. Options considered

**A. Extend `offers` with more static data.** Add a per-level list, keep it a pure function of the level.
Cheap, but cannot do layers 3 and 4, which depend on the town. Does not meet the request.

**B. One availability function of the town state, data per level (recommended).** A new pure module
`src/sim/availability.ts` answers "may this town build this kind now, and if not, why", reading the level
data and the `GameState`. Levels gain a list of buildings and an optional list of steps. The town keeps
the set of kinds its steps have opened, so a fall in population never takes a building away. `offers`
stays as the static part (layers 1 and 2) for the world map.

**C. A general rules engine** (conditions and effects as data for unlocks, limits and dependencies).
Flexible, but heavier than the handful of rules Augustus has, harder to read, and nothing else in the sim
is built that way. Not worth it now; B can grow into it if the rule count explodes.

## 5. Decision (ADR)

**Context.** The owner wants Augustus's building availability. Availability must depend on the town, not
only the level. Saves must keep loading; level ids are save keys; the sim is pure and deterministic.

**Decision.** Option B.

**Consequences.**
- One new `GameState` field, `opened: Kind[]` (kinds opened by steps), and one counter,
  `archesEarned: number`. Both get defaults in `src/save/save.ts` and `createLevel`.
- An **old save** gets `opened` = every kind of every step of its level, so no town loses a building it
  could build before. Buildings already standing are never removed by any of these rules; a town that
  already has two curias keeps both and simply cannot place a third.
- The menu must be recomputed when availability changes, not only on a level change.
- Level data grows (a list per level). A test guards that each level's list can actually win it.
- Undoing is easy while the field is unused; once saves carry `opened`, removing it is harmless (the
  loader ignores unknown fields), so the decision is cheap to reverse.

## 6. The rules for Viriato

### 6.1 Per-level lists (layer 1)

A new field `Level.builds: readonly Kind[]` (required, so no level forgets it). Tile kinds (road, bridge,
roadblock, aqueduct, wall, gate) are listed like any other kind. Lists are built from named sets in
`levels.ts` so they read as a ladder. Proposed ladder (Viriato's own; adjust if the invariant tests in
8.2 fail):

| Set | Kinds |
|---|---|
| `CORE` | road, bridge, roadblock, house, well, farm, granary, market, prefecture, engineer, shrine, forum, garden, plaza, wall, gate, tower |
| `TOWN` | fountain, reservoir, aqueduct, orchard, fishery, claypit, pottery, lumberyard, carpenter, warehouse, tradepost, dock, clinic, barber, baths, school, theatre, temple, statue |
| `CITY` | pigfarm, olivegrove, oilpress, vineyard, winery, library, amphitheatre, curia |
| `ARMS` | mine, smithy, fort |
| `GREAT` | circus, arch, cryptoporticus, greattheatre |

| Level (rung) | `builds` |
|---|---|
| valley (1) | every kind (principle 6), reached through steps, 6.3 |
| estuary (2) | CORE + TOWN |
| plain (3, peace) | CORE + TOWN + CITY |
| mountain (3, war) | CORE + TOWN + ARMS + curia, pigfarm |
| mirobriga (4) | CORE + TOWN + CITY + ARMS |
| balsa (5, peace) | CORE + TOWN + CITY + mine, smithy + circus |
| vipasca (5, war) | CORE + TOWN + CITY + ARMS |
| aeminium (6) | every kind |
| bracara (6, war) | every kind except circus, greattheatre |
| emerita (7) | every kind |

Walls, gate and tower are in `CORE` because every level has raids (principle 3: a threat always has a
remedy). The `arch` is still also subject to 6.4.

### 6.2 Supply (layer 2)

Already true for raw yards (`lacks`). Add, in `offers`:
- A workshop (`CONSUMES[kind]` names its raw good) is offered only if the raw yard for that good is
  offered here, or some partner of the level `sells` that good.
- Dock stays as today (a sea partner). Tradepost needs a land partner.

### 6.3 Steps (layer 3)

A new optional field `Level.steps?: Step[]`, each `{ when: Trigger; kinds: Kind[] }`, where a trigger is
one of `{ people: n }`, `{ risk: 'fire' | 'wear' }` (any building's risk reaches the warning line, 70),
`{ month: n }`, `{ built: Kind }`. A level without steps has everything in `builds` open from the start.
With steps, the open set is `builds` minus every step's kinds, plus `s.opened`.

`stepUnlocks(s)` runs monthly and also every services pass for `risk` (risk crosses 70 between months).
When a step's trigger holds, its kinds are added to `s.opened` and a news item `opened` is pushed naming
them; the HUD shows "New buildings: …" from `strings.ts`.

Valley steps, as built. Every remedy for a risk is open from the first day, so it is on offer long before
the risk turns red (the prefecture, engineer, forum, and the wall, gate and tower named by the standing raid
warning); the steps hold back only the rest, and there is no `risk` trigger.

| Trigger | Opens |
|---|---|
| start | road, bridge, roadblock, house, well, farm, granary, market, shrine, garden, plaza, prefecture, engineer, forum, wall, gate, tower |
| 40 people | fountain, reservoir, aqueduct, orchard, pigfarm, fishery, **clinic**, barber |
| 80 people | school, theatre, temple, statue, **baths**, warehouse, tradepost, dock, claypit, pottery, lumberyard, carpenter, olivegrove, oilpress, vineyard, winery |
| `built: forum` and 120 people | library, amphitheatre, curia, mine, smithy, fort, circus, arch, cryptoporticus, greattheatre |

Sickness begins past 150 people, so the clinic (40) and the baths (80) are open well before it. A risk
line on a card names its remedy even while the remedy is locked.

The sandbox calls a helper that opens every step, so `?sandbox` keeps one of everything.

### 6.4 What is built (layer 4)

These limits apply only on levels that list their buildings (`Level.builds`, Rome's). The Norse levels are not
gated: the arch, curia, circus and forts are offered there as they always were, with no forum needed, no fort
cap and no earned arch. A great work stays one per town on every level.

`placeLimit(s, kind)` returns a reason or null:

| Rule | Kinds | Refusal |
|---|---|---|
| One per town | curia (`'oneCuria'`); great works keep today's `'once'` | `'oneCuria'`, `'once'` |
| Count limit | fort: at most `MAX_FORTS` (Viriato's own, proposed 4) | `'limit'` |
| Earned | arch: placed arches < `s.archesEarned` | listed but locked ("A won battle"); `'earned'` if forced |
| Needs another first | curia needs a forum | `'needs'` |

`s.archesEarned` goes up by one each time a raid band is driven off (where `defence.ts` pushes the
`repelled` news). This stands in for Augustus's distant-battle victory until distant battles exist.

Soft warnings, shown in the placement hint but not refusing: granary with no market; theatre or
amphitheatre with no performers' building (once those exist).

### 6.5 The menu

- Left out: only what the level never offers (layer 1). What is merely locked (a later step, an arch not yet
  earned) is listed, dimmed, with the reason and when it opens under the button.
- Shown but refused on placing, with a toast naming the reason from `strings.ts`: one curia, limit, needs
  another first. The refusal text names the fix.
- Recompute when an availability key changes: `level`, `opened.length`, `archesEarned`, and the count of
  limited kinds. Cheap to build as a short string each `update`.

## 7. Implementation plan (for the software engineer)

All sim work is test first (the `sim-change` skill): write the test, see it fail, implement, run
`pnpm test`. Commit after each step with a sentence saying what the player gets.

**Step 1. Availability module, level lists, supply.**
- New `src/sim/availability.ts`: `type Lock = 'level' | 'land' | 'supply' | 'later' | 'once' | 'limit' |
  'needs' | 'earned'`; `lockOf(s: GameState, kind: Kind): Lock | null` (all layers, placement view);
  `inMenu(s, kind): boolean` (layers 1 to 3 plus the arch); `placeLimit(s, kind)`.
- `src/sim/levels.ts`: the named sets, `builds` on every level, the supply rule in `offers`.
- `src/sim/build.ts:canPlace`: replace the `offers` and `'once'` checks with `lockOf`; extend
  `PlaceError` with the new reasons.
- Tests: new `tests/sim/availability.test.ts`: a level without a kind refuses it; a workshop with
  neither yard nor seller is refused, with a seller is allowed; every level offers every kind in
  `builds` that passes supply.

**Step 2. Limits and the arch.**
- `GameState.archesEarned` with defaults in `createLevel` and `src/save/save.ts`; increment in
  `src/sim/defence.ts` where `repelled` is pushed.
- `MAX_FORTS` in `src/sim/types.ts`.
- Tests: second curia refused `'once'`; fifth fort `'limit'`; arch refused until a band is repelled,
  then allowed once; fort `'needs'` rule; an old save with two curias loads and keeps both.

**Step 3. Steps.**
- `Level.steps`, `GameState.opened` (default in `createLevel` = `[]`; in `save.ts`, when missing, every
  step kind of the level), `stepUnlocks` in a new section of `availability.ts`, called from
  `src/sim/step.ts` (monthly, plus the risk check on the services pass), news `opened`.
- `src/sim/sandbox.ts`: open every step.
- Tests: a new Valley offers only the start kinds; a building at fire risk 70 opens the prefecture and
  pushes the news; 40 people open the step; opening survives a fall in population; the raid step opens
  before `FIRST_RAID`; the sandbox offers everything; an old Valley save without `opened` keeps every
  building; same run twice gives the same `opened`.

**Step 4. Menu and messages.**
- `src/ui/hud.ts`: use `inMenu` and the availability key in `update`; toast the placement reason.
- `src/main.ts:199`: use `lockOf` and the matching string.
- `src/ui/strings.ts`: one sentence per lock reason, the "New buildings: …" news line, the raid warning.
- `src/ui/worldmap.ts`: keep `offers` (static view).
- Check in the sandbox and in a fresh Valley in a separate tab (never the owner's game), on a narrow
  phone width upright and sideways and on desktop: menu groups appear as steps open, the toast fits.

**Step 5. CLAUDE.md.** Principle 6 to read: "The Valley offers every building, opening them step by step
as the town grows; the sandbox offers all of them at once." (Only if the owner agrees, section 9.)

## 8. Tests that show it works

### 8.1 Unit (listed per step above)

### 8.2 Invariants over every level (`tests/sim/availability.test.ts`)

- Every level offers wall, gate and tower by the first raid (raids are everywhere).
- A level with `goal.work` offers that work; a `culture` goal offers temple or shrine, theatre and school;
  a `gods` goal offers shrine and temple; a `peace` goal at 60 or more offers tower and fort.
- Every workshop offered has its raw material from the land or a partner.
- Every good a partner of the level buys can be made or is not required.
- Every kind in `CATEGORIES` (`src/ui/categories.ts`) is in some level's `builds` (nothing orphaned).

### 8.3 The long run

- The existing campaign and level tests (`tests/sim/campaign.test.ts`, `levels.test.ts`,
  `new-levels.test.ts`, `finale-levels.test.ts`) must still win each level with its new list; add the
  Valley run that passes through every step and confirm every kind is open by the time 150 people are
  reached.
- `pnpm test` and `pnpm build` clean.

## 9. Open questions for the owner

1. **The Valley.** Principle 6 says the Valley offers every building. Recommended: the Valley opens them
   step by step as in Augustus's training missions and ends with every building; the sandbox offers all
   at once. Alternative: the Valley keeps everything from the start and limits apply only from level 2.
   The plan assumes the recommended answer; switching is one data change (drop `steps` from the Valley).
2. **Fidelity.** The plan follows the rule in section 0 of the rules document: Augustus's mechanics,
   Viriato's own lists and numbers. If the owner wants Augustus's numbers copied as well, that overrides
   CLAUDE.md principle 1 and needs a decision on the AGPL licence.
3. **How the arch is earned.** Proposed: one arch per raid band driven off, until distant battles exist.
