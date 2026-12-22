# Civilizations: the foundation (Rome only)

Goal: the game can hold more than one civilization under the Viriato name, without adding one.
Every level, building kind, good, trade partner, art set and string table belongs to a
civilization; each civilization has a time span; overlapping ones can meet through trade, favour
and raids; the front page and world map show the civilization. Rome is the only one. Old saves load
as Rome, the Valley stays the only start, tests and build pass, and the player sees nothing change
except where the civilization is now named.

## Decision (hard to undo, so recorded here)

**Context.** Today everything is Roman by implication: `KINDS`, `GOODS`, `LEVELS`, `PARTNERS`,
`public/models/*.glb` and `S` in `strings.ts` are flat, global tables.

**Options.**
1. *A `civ` field on every record* (on `KindDef`, each good, each partner, each level). This puts 60+
   edits into tables and gives each kind exactly one civilization. But a road, house or well will be
   shared by several, so it is the wrong shape.
2. *A civilization roster that lists what it has* (`Civ.kinds`, `Civ.goods`, `Civ.art`, `Civ.text`),
   plus a single `civ` on the things that belong to exactly one (a level, a trade partner, a saved
   town). Shared kinds and goods can be listed by several civilizations. The flat tables stay as
   they are.
3. *Split everything per civilization now* (`strings/rome.ts`, `models/rome/`, `kinds/rome.ts`). It is
   the cleanest end state, but it moves 91 models and most of the code for a civilization that does
   not exist yet.

**Choice: option 2.** Levels, partners and towns have exactly one civilization. Kinds and goods
belong to whichever civilizations list them. Rome's art set is the current `models/` folder and
Rome's string table is a view over the existing `S` tables, so no file moves and no callers churn.

**Consequences.** Adding a second civilization later means one roster entry, its levels and
partners, an art folder and a text table, and the checks below keep it complete. The cost is that
`S.tools`/`S.goods` are still read directly in many places; moving those reads to `textOf(civ)` is
left for when a second civilization actually needs different names.

## What changes where

### 1. `src/sim/civs.ts` (new, pure)
```ts
export type CivId = 'rome';
/** Years as integers, negative before Christ; there is no year 0. */
export interface Span { from: number; to: number }
export interface Civ extends Span {
  id: CivId;
  kinds: readonly Kind[];      // what it can build; shared kinds may appear in several civs
  goods: readonly Good[];
  art: string;                 // folder under public/ holding its .glb models
  first: LevelId;              // the only level a new game of this civ may start on
}
export const CIVS: Civ[] = [
  { id: 'rome', from: -218, to: 409, kinds: Object.keys(KINDS) as Kind[], goods: GOODS, art: 'models', first: 'valley' },
];
export const civById = (id: CivId): Civ => CIVS.find((c) => c.id === id) ?? CIVS[0];
export const isCivId = (v: unknown): v is CivId => CIVS.some((c) => c.id === v);
export const overlaps = (a: Span, b: Span): boolean => a.from <= b.to && b.from <= a.to;
/** The other civilizations alive at some time in this one's span. */
export const contemporaries = (c: Civ, roster: readonly Civ[] = CIVS): Civ[] => roster.filter((o) => o.id !== c.id && overlaps(c, o));

/** How two civilizations deal with each other. Null when they never lived at the same time. */
export interface Relation { trade: boolean; raids: boolean; favourPerRoute: number }
export function relation(a: Civ, b: Civ): Relation | null
//   same civ            → { trade: true,  raids: false, favourPerRoute: 0 }
//   overlapping, other  → { trade: true,  raids: true,  favourPerRoute: FOREIGN_ROUTE_FAVOUR } (-2)
//   no overlap          → null
```
Rome runs from 218 BC (Romans land in Hispania) to AD 409 (Suebi, Vandals and Alans cross the
Pyrenees). These are only data, so they are easy to change.

The pure functions take `Civ` objects, so tests can build a made-up second civilization without
widening `CivId`.

### 2. Tag the one-owner records
- `src/sim/levels.ts`: `Level.civ: CivId` (every level is `'rome'`). Optional `Level.raiders?: CivId[]`,
  meaning who may raid this level; when it is missing, only the level's own civilization raids.
  - `offers(id, kind)` also requires `civById(level.civ).kinds.includes(kind)`.
  - `unlocked(level, won)`: step 1 is free **only if** `level.id === civById(level.civ).first`. This
    keeps the Valley the only start even when a future civilization adds a step-1 level.
  - `createLevel` sets `civ: level.civ`.
- `src/sim/partners.ts`: `Partner.civ: CivId` (all `'rome'`).
- `src/sim/types.ts`: `GameState.civ: CivId`; `Raider.civ?: CivId` (missing means the town's own
  civilization, as today).

### 3. Hooks, wired into the simulation
- **Trade** (`trade.ts`): `partnersOf(s)` keeps only partners where `relation(civ(s), civById(p.civ))?.trade`.
  `openRoute` applies `shiftFavour(s, rel.favourPerRoute)` when that value is not 0. For Rome with
  Rome it is 0, so nothing changes.
- **Raids** (`defence.ts`): `spawnRaid` picks the sender from `raidersOf(level)`, which is
  `level.raiders ?? [level.civ]` filtered to those whose relation allows raids, or the civilization
  itself. It picks with `hash`, never `Math.random`. It writes `civ` on a raider only when that is
  not the town's own civilization, so Rome's saves and raiders stay byte-for-byte as they are.
  Viriato's warbands (`sent`) stay the town's own.
- **Favour** (`favour.ts`): no new state. The foreign-route penalty above is the hook. A later
  civilization with its own patron extends `Relation`, not `GameState`.

### 4. Old saves (`src/save/save.ts`)
In `loadGame`, after `data.level = level`: `data.civ = levelById(level).civ`. The slot decides the
level, and the level decides the civilization, so an old save, or one carrying an unknown civ,
becomes Rome. `Raider.civ` is optional and needs no default. Slot keys stay the same.

### 5. Art set (`src/render/models.ts`)
`loadModel(name, art = 'models')` with the cache keyed by `${art}/${name}`. `fetchModel` builds the
URL with a pure `modelUrl(base, art, name)` (export it, then test it). `createBuildingLayer`,
`walkersView` and `shipsView` take the art folder, and `main.ts:460` passes
`civById(state.civ).art`. Rome's URLs are identical to today's.

### 6. String table (`src/ui/strings.ts`)
- `S.civs: Record<CivId, { name: 'Rome'; line: string; adjective: 'Roman' }>` and
  `S.civSpan(from, to)` → "218 BC – AD 409". Also `S.home.civ` ("Civilization"), `S.home.civNote`,
  and `S.world.ofCiv(adjective)` → "A Roman town."
- `textOf(civ: CivId): CivText` where `CivText = { tools, goods, levels, places, ranks }`. For Rome it
  returns the existing `S.tools`, `S.goods`, `S.levels`, `S.world.places` and `S.ranks`. The new UI
  below reads names through `textOf`; the old callers stay as they are.

### 7. Front page (`src/ui/home.ts`, `home.css`)
Above the difficulty choice in the campaign section, add a **Civilization** group built exactly like
`difficultyChoice()`: the same `.difficulty .choice` markup and button style, `role="group"`, one
pressed button "Rome", and a note under it with `S.civs.rome.line` and the span. The campaign list
shows only levels whose `civ` is the chosen one. `onNew(level, difficulty)` keeps its signature,
because the level brings the civilization. The chosen civilization is not saved yet (there is only
one). Nothing goes in the top bar, and on a narrow phone the group fits on one line.

### 8. World map (`src/ui/worldmap.ts`, `worldmap.css`)
- At the top of `townPanel()` when nothing is selected, and in the `choose` panel: a small line
  "Rome · 218 BC – AD 409" naming the town's civilization.
- In a partner's panel, under its name: `S.world.ofCiv(...)` from the partner's civilization. This
  is where a foreign town will later show who it belongs to.

### What stays
Map, rules, numbers, balance, `KINDS`/`GOODS`/`PARTNERS` contents, save slot keys, model files and
art scripts, the top bar, and the Valley as the only start.

## Tasks, in order (test first for every `src/sim` step)
1. `tests/sim/civs.test.ts` → `civs.ts`. Tests: `overlaps` handles touching, disjoint and nested
   spans; `contemporaries` with a made-up roster; `relation` for same, overlapping and
   non-overlapping civilizations; Rome's span is `from < to`.
2. Completeness tests (`tests/sim/civs.test.ts`): every `Kind` is in at least one civilization's
   `kinds`; every `Good` is in at least one civilization's `goods`; every level's and every partner's
   `civ` is in `CIVS`; every level's partners can trade with the level's civilization; every level's
   `raiders` are its own civilization or a contemporary that may raid; every civilization's `first`
   is a step-1 level of that civilization; every civilization has `S.civs` text, and `textOf`
   covers its kinds, goods, levels and partners.
3. Tag levels and partners, add `GameState.civ` and `createLevel`. In `tests/sim/levels.test.ts`:
   `createLevel(id).civ === 'rome'` for every level; with no wins, `unlocked` is true **only** for
   the Valley; a made-up step-1 level that is not its civilization's `first` stays locked.
4. Trade and favour hooks. In the trade tests: `partnersOf` is unchanged for every level (a snapshot
   of ids); opening a Rome route leaves favour where it was.
5. Raid hook. In `tests/sim/defence.test.ts`: raiders spawned in a Roman level carry no `civ`;
   `raidersOf` falls back to the level's civilization.
6. Save. In `tests/save/save.test.ts`: a save JSON with no `civ` loads with `civ === 'rome'`, and so
   does one with `civ: 'atlantis'`. The existing old-save fixtures still load.
7. Models: `modelUrl('/', 'models', 'farm') === '/models/farm.glb'`. Thread the art folder through
   the render layer.
8. Strings, front page and world map (UI; no DOM test environment). Check them in the browser.
9. `pnpm test` and `pnpm build` must be clean. The playthrough and sandbox tests must not change,
   which shows the balance is untouched.

## How it is checked
- Automated: the tests above, plus the whole suite and the build.
- In the browser: run on a separate port, so the owner's autosaved town is not touched
  (`pnpm dev --port 5190`; another origin has its own local storage). On that port:
  - The front page shows the Civilization group with Rome pressed and its span, and only the Valley
    can be started.
  - Starting the Valley and opening the world map shows "Rome · 218 BC – AD 409", and a partner reads
    "A Roman town.".
  - Check it at phone width, upright and on its side (360×740 and 740×360), and at desktop width.
  - `?sandbox` still loads.
- Old save: paste an old save from the save fixtures into the separate origin's local storage, then
  check that Resume works.

## Risks
- **The `unlocked` change** could lock a level by mistake. Task 3 covers it, and so do the campaign
  tests.
- **Model cache key change** could load models twice. The cache is keyed by folder and name, and
  Rome uses a single folder.
- **A decorative hook** (principle 4: nothing that looks joined and isn't). Every hook here is
  called by the simulation and has a test. Rome simply takes the neutral branch of each one.
