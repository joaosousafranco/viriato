# Vikings and slavery: implementation plan

*Katherine Johnson, Tech lead, 2026-12-22. Written from the code at `3ef9c4e`, this branch's `f3e9675` and
`main` `ecd67c3`. No code was changed.*

- Requirements and acceptance criteria: `docs/scope/vikings-requirements.md`
- Decision this plan follows: `docs/scope/adr-vikings-kinds.md`. Kinds are roles; goods have their own
  ids; gods, money and patron are roles under the civilization's own words.
- Mock-ups: front page `be567d60` (option B, banner cards), Norse town `b6ec336b`. Deck `14860d13`.
- Project rules (CLAUDE.md) hold in every task. `src/sim` is pure and test-first, with `hash` and never
  `Math.random`. Old saves load. Level, partner and good ids are permanent. Art comes from `art/`. Text
  lives in `strings.ts`. There is one `.switch`. No new top-bar button. Phone and desktop both count.

## 0. Before anyone starts

> **PO note, 2026-12-22.** Slice 1 merged to `origin/main` in PR #1 (`30fd3f6`). The "5 commits" below were unpublished work on a local `main` (now kept on `origin/backup/local-main-ecd67c3` and `origin/office/katherine-johnson-72fc9e`); they are **not** on `origin/main`. Branch every slice from `origin/main`. The ids in point 2 are **confirmed** as written.

1. **This branch is behind `main`.** `main` has 5 commits this branch lacks: building steps,
   `Level.builds`, `Level.steps`, `GameState.opened`, `archesEarned`, `YARD`, and the "workshop needs
   its raw" rule in `offers()`. Slice 1 (`f3e9675`, the `textOf` reads) was committed here on the old
   base. Rebase it onto `main` first. Expect conflicts in `hud.ts`, `worldmap.ts`, `council.ts` and
   `home.ts`. Every later slice branches from `main` after slice 1 has merged.
2. **The PO confirms the ids**, because they become save keys:
   - CivIds `norse` and `andalus`.
   - Level `fjord` before slice 2. Before slice 7: `ribe`, `kaupang`, `hedeby`, `birka`, `dyflin`,
     `jorvik`, plus the coast levels `tagus` and `qabtil`.
   - Partners `kaupang_p`… (see 4.3).
   - The 13 good ids in the ADR.
3. Ten-year balance runs follow the `sim-change` skill: a throwaway test, and a count of what was lost
   and why, before and after.

## 1. Slice order and parallel lanes

```
            ┌─► 3 Norse art ───────────────────────────────(continues as kinds land)──┐
1 textOf ─► 2 The Fjord ─► 4 Goods & partners ─► 5 Voyages & seasons ─► 9b Norse slavery ─► 7 Ladder
            │                     ├─► 6 Gods & the Thing ─────────────────────────────────┘ ▲
            │                     └─► 8 Great work (Jarl's Hall) ─────────────────────────────┘
9a Slavery core + Rome  ── starts after 1, on its own branch; needs no Norse code ──────────┘
```

| Slice | Depends on | Can run in parallel with | Size |
|---|---|---|---|
| 1 Text through `textOf` | — | 9a | **S**. Done in `f3e9675`. What is left: rebase, and the 38 "Viriato"/"denarii" sentences (task 2.3). |
| 2 The Fjord, playable | 1 | 9a | **L**. Roster, a ~60-entry text table, banner cards, a map recipe, the tinted fallback, two seams. |
| 3 Norse art | 2 (for the art folder and fallback) | 4, 5, 6, 8, 9a | **L**, the largest. ~45 building models, 3 crop-stage sets, figures, boat shed, ships, hall stages, al-Andalus figures. |
| 4 Goods and partners | 2 | 3, 9a | **M–L**. Recipes and house slots refactor, 13 goods, ~9 partners, a northern world map. |
| 5 Voyages and seasons | 4 | 3, 6, 8, 9a | **L**. A new mechanic: state, sim, render, card. |
| 6 Gods and the Thing | 2 (text), 4 (Njord's voyage blessing waits for 5) | 3, 5, 8, 9a | **M**. Mostly text and art. One Norse effect. |
| 7 Campaign ladder | 4, 5, 6, 8, 9b | 3 (late kinds) | **L**. 8 levels: map recipes, goals, balance runs. |
| 8 Great work | 4 (stage goods) | 3, 5, 6 | **M**. Data in `WORKS`, plus stage art. |
| 9a Slavery core, Rome | 1 | 2–6, 8 | **L**. Pool, staffing, unrest, revolt, freeing, buying, render, Labour tab. |
| 9b Slavery, Norse sources | 5, 9a | 6, 8 | **S–M**. Captives from raids, Norse partners selling, Norse figures. |

The requirements list slavery last (slice 9), and in **commit order** it can stay there. In **build order**,
9a can start on day one on its own branch, because it touches no Norse code. It must still merge only
after its own Rome balance run passes.

**Suggested split across engineers:**
- **A (sim core):** 2 → 4 → 5 → 7.
- **B (art, with the `game-art` skill):** 3 throughout.
- **C:** 9a, then 9b.
- **D:** 6 and 8 once 4 has landed.

**Hotspots for merge conflicts:** `types.ts` (`Kind`, `Good`, `GameState`), `save.ts`, `levels.ts`,
`strings.ts`, `economy.ts` (`STAFF_ORDER`), `models.ts`. Rule: each lane appends to the end of a union
or table, never reorders. Rebase on `main` daily. Each slice merges with `pnpm test` and `pnpm build`
clean.

**Guard for every slice except 9a:** the Rome playthrough (`tests/sim/playthrough.test.ts`), sandbox
(`tests/sim/sandbox.test.ts`) and campaign tests pass unchanged. A diff in them means Rome changed.
**9a** changes Rome on purpose and carries its own before/after run.

---

## 2. Slice 1 and 2: the Fjord, playable

Goal: start a Norse town in the Fjord from the Vikings banner card. Every name is Norse, the money is
silver and the patron is the Jarl. The art is Rome's, tinted. No Roman partner or raider appears. Saves
round-trip. The Fjord has **no trade partners and only timber, iron and arms** as goods until slice 4,
so no Roman good name can show.

### Files
| File | Change |
|---|---|
| `src/sim/civs.ts` | `CivId = 'rome' \| 'norse' \| 'andalus'`. `Civ` gains `playable: boolean`, `pipedBaths: boolean`, `houseGoods`, `makes`, `uses` (the last three in slice 4), and a `tint` for placeholder art. The role table from the ADR goes in a comment. |
| `src/sim/types.ts` | `LevelId` += `'fjord'`. |
| `src/sim/levels.ts` | The `fjord` entry (civ `norse`, step 1, `builds`, `steps`, `partners: []`). `unlocked()`, `nextLevels()` and `rankOf()` already filter by civ. `TOP_RANK` becomes per civ (`topRank(civ)`). |
| `src/sim/maps.ts` (or `maps/fjord.ts`) | `fjordTiles()`: a deep inlet along one edge, steep rock sides, a fertile shelf, forest. Plus a `Land` with high hills and a `coast`. |
| `src/sim/water.ts`, `economy.ts` | The baths seam: `civById(s.civ).pipedBaths` decides whether baths need water from a reservoir (Rome `true`, Norse `false`). |
| `src/save/save.ts` | Nothing new: `data.civ = levelById(level).civ` already makes a Fjord save Norse. Add a test. |
| `src/ui/strings.ts` | `S.civs.norse` (name "Vikings", adjective "Norse", line, three tags, emblem label). `S.civs.andalus`. A `NORSE` text table for `CivText` (tools, goods, levels, places, ranks, currency "Silver", patron "the Jarl", gods). The patron and currency sentences become functions (task 2.3). |
| `src/ui/home.ts`, `home.css` | `civChoice` becomes **banner cards** (option B): one `button` card per playable civ, with an inline SVG emblem, the name, the span, a line and three tags, and `aria-pressed`. Stacked under 520 px wide, side by side above. Rome is pressed by default. Picking a card filters the campaign list. |
| `src/render/models.ts` | Fallback: when `models/norse/<name>.glb` fails, load `models/<name>.glb` and multiply its colour by `civ.tint`. One warning per missing name in dev. |
| `src/ui/categories.ts`, `hud.ts` | The build menu lists only `offers()` kinds (already true). Check that every label goes through `textOf(s.civ)`. |
| Tests | `tests/sim/civs.test.ts`, `tests/sim/levels.test.ts`, `tests/civtext.test.ts`, `tests/save/save.test.ts`, `tests/modelUrl.test.ts`, new `tests/sim/fjord.test.ts`. |

### Interfaces given to later slices
```ts
// civs.ts
export interface Civ extends Span {
  id: CivId; playable: boolean; kinds: readonly Kind[]; goods: readonly Good[];
  art: string;            // 'models' | 'models/norse' | 'models/andalus'
  first: LevelId | null;  // null when not playable
  pipedBaths: boolean;
  tint: number;           // 0xRRGGBB for placeholder art; Rome 0xffffff
}
export const playableCivs = (roster = CIVS) => roster.filter((c) => c.playable);
// strings.ts
export interface CivText { tools; goods; levels; places; ranks; currency: string; patron: string; gods: Record<God, { name: string; domain: string }> }
```

### Tasks (test first: each test is written, run and seen failing before the code)
**2.1 Roster entry (S).** `civs.test.ts`:
- `norse spans 793..1066` and `relation(rome, norse) === null`.
- `relation(norse, andalus)` gives trade and raids, with favourPerRoute -2.
- `playableCivs()` is `['rome','norse']`.
- The completeness tests skip non-playable civs for `first`. Every playable civ's `first` is its own
  step-1 level.
- Every kind in `CIVS.norse.kinds` has Norse text.
- `norse.kinds` contains none of `aqueduct, reservoir, fountain, orchard, cryptoporticus, greattheatre`.

Check: `pnpm vitest run tests/sim/civs.test.ts`, green.

**2.2 The Fjord level (M).** `levels.test.ts`:
- `createLevel('fjord').civ === 'norse'`.
- With no wins, `unlocked` is true only for `valley` and `fjord`.
- `nextLevels` from `fjord` holds no Rome level.
- `offers('fjord', 'aqueduct')`, `offers('fjord', 'baths')` (it is offered: the Norse bathhouse), and
  `offers('fjord', 'olivegrove')` (offered from slice 4, false in slice 2).
- `maps.test.ts`: the Fjord map can be played: the entry road reaches a meadow, there is a fertile shelf
  and forest, and the water touches an edge.

**2.3 Patron and money sentences (S).** `civtext.test.ts`:
- No string reached from `textOf('norse')`, and no news line rendered for a Norse state, contains
  "Viriato", "denarii" or "Lusitan".
- Rome's rendered sentences are equal to today's (a snapshot of the 38).

Make each sentence take `(t: CivText)` or read `textOf(s.civ)`. Where the whole sentence is Roman (the
level win texts, for instance), it moves into the per-civ table.

**2.4 Baths seam (S).** `water.test.ts`:
- A Norse town's baths with no reservoir send an attendant.
- A Roman town's baths with no reservoir do not (unchanged).

**2.5 Save (S).** `save.test.ts`:
- A Fjord game saved and loaded is `civ: 'norse'`, with every building kind kept.
- A Rome fixture loads unchanged.
- A save in the `fjord` slot claiming `civ: 'rome'` loads as Norse (the level decides).

**2.6 Placeholder art (S).** `modelUrl.test.ts`:
- `modelUrl('/', 'models/norse', 'farm') === '/models/norse/farm.glb'`.
- A pure `fallbackChain('models/norse', 'farm')` gives `['models/norse/farm', 'models/farm']`.

The tint is checked in the sandbox.

**2.7 Banner cards (M, UI).** No DOM tests. Check in the browser at `pnpm dev --port 5190`:
- At 360×740, 740×360 and desktop: two cards, Rome pressed, years "218 BC – AD 409" and
  "AD 793 – 1066".
- Pressing Vikings lists only Norse levels, and only the Fjord can be started.
- Keyboard: Tab and Enter press a card.

**2.8 Ten-year run (S).** In a throwaway test: the Fjord built out like the Valley's balance town loses
no more buildings than the Valley over ten years. Write down the numbers in the commit.

Commit sentence: "A new town can now be started as the Vikings in the Fjord, with Norse names, silver
and the Jarl."

---

## 3. Slice 3: Norse art (parallel with 4–8)

Goal: every kind in `norse.kinds`, plus `boatshed`, `fishrack` and `jarlshall` stages, has a Norse
model. Norse figures exist. al-Andalus has caravan, ship and raider figures. Placeholder tinting stops.

### Files
- `art/norse/common.py`: palette (turf, tarred timber, wattle, soapstone grey) and helpers (turf roof,
  stave wall, boat-shaped long walls). It opens with the role dictionary from the ADR.
- `art/norse/houses.py` (`house0`–`house8`): pit house → longhouse → hall farmstead.
- `art/norse/civic.py`, `crafts.py`, `farms.py`. Crop stages for `farm` (barley), `olivegrove` (sheep:
  shorn → fleece → full fleece → shearing) and `vineyard` (skeps, bees on flowers).
- `art/norse/harbour.py`: jetty, boat shed with 0, 1 or 2 berths filled and a hull on the stocks,
  longship, knarr.
- `art/norse/defence.py`, `gods.py` (grove, hof), `works.py` (`jarlshall_stage1..4`).
- `art/norse/people.py`: Norse walkers, raiders, crew.
- `art/andalus/people.py`: caravan, ship, raider.
- `art/build_all.py`: writes to `public/models/norse/` and `public/models/andalus/`.
- `src/render/models.ts`: the per-civ model list is `civ.kinds`-driven (so Rome's list does not change).
  `walkersView.ts` and `shipsView.ts` already take the art folder.
- Test `tests/works-art.test.ts` pattern, extended. A new `tests/art-norse.test.ts` checks that every
  name `models.ts` will ask for in the Norse folder exists in `public/models/norse/`, which catches a
  forgotten export.

### Order (each a commit, all can be made before the kind exists in the sim)
1. Houses 0–8 (M).
2. Food, storage and market roles (M).
3. Crafts and the 3 crop-stage sets (M).
4. Faith, civic and culture (M).
5. Defence (S–M).
6. Harbour, boat shed and ships (M), which lands with slice 5.
7. Figures for both civs, plus the enslaved worker figure for Rome and Norse (M), which lands with 9a.
8. Jarl's Hall stages (S–M), with slice 8.
9. al-Andalus figures (S), with slice 7.

Check each commit with `python art/build_all.py`, then `pnpm test`, then the sandbox (a Norse
sandbox: `?sandbox&civ=norse`, added in this slice's first commit in `src/sim/sandbox.ts`, with one of
every Norse kind).

---

## 4. Slice 4: Norse goods and partners

Goal: the four Norse house-good chains work. Trade-only goods come by route. Five Norse partners and four
al-Andalus partners exist. The world map shows the North for Norse levels and Lusitania for the coast
levels.

### Files
| File | Change |
|---|---|
| `src/sim/types.ts` | `Good` += 13 ids. `GOODS` is the union. `PRICES` gets values for every good. `HOUSE_GOODS`/`HouseGood` are replaced by `HOUSE_SLOTS = ['goods5','goods6','goods7','goods8']`. `LevelId`: no change. |
| `src/sim/civs.ts` | `makes`, `uses`, `houseGoods` per civ. Rome's `makes` **is** the `PRODUCES` object and its `uses` **is** `CONSUMES`. Helpers `makesIn(civ, kind)`, `usesIn(civ, kind)`, `houseGoodOf(civ, slot)`, `yardOf(civ, good)`. |
| `economy.ts`, `walkers.ts`, `houses.ts`, `favour.ts`, `trade.ts`, `market.ts`, `levels.ts` (YARD), `ratings.ts`, `gods.ts` | Each of the 16 `PRODUCES`, 7 `CONSUMES`, 9 `HOUSE_GOODS`, 3 `GOOD_LEVEL` and 23 `GOODS` reads goes through the helpers, or through `civById(s.civ).goods`. `Needs` keys become `goods5..goods8`. `LEVEL_NEEDS` uses them. |
| `src/sim/partners.ts` | `PartnerId` += Norse partners `kaupang_p, ribe_p, hedeby_p, birka_p, dyflin_p` and al-Andalus `ishbiliya, ushbuna, qadis, qurtuba`. The `_p` suffix keeps partner ids apart from the level ids of the same towns. It is not shown to the player. The PO may pick other ids, but must do so before merge. |
| `src/sim/levels.ts` | `fjord.partners`: two or three Norse partners. `fjord.builds`/`steps` open the chains. |
| `src/ui/worldmap.ts`, `worldmap.css` | `REGIONS: Record<'lusitania' \| 'north', { at, coast, rivers, hills }>`. Today's constants become `lusitania`. The `north` region spans lon −10…20, lat 52…62 (Ireland to Birka). `Level.region?` defaults from the civ (Rome → lusitania, Norse → north). The coast levels set `lusitania`. `TOWNS` and `SITES` cover every new id. A label-collision check runs for both regions (`tests/worldmap-labels.test.ts`). |
| `src/ui/strings.ts` | Names for 13 goods in `S.goods` (shared). Norse overrides `ore: 'Iron'` and `silver: 'Silver bars'`. Place names. |
| Tests | New `tests/sim/norse-goods.test.ts`. `trade.test.ts`, `houses`/`services` tests, `worldmap.test.ts`. |

### Interfaces
```ts
export type HouseSlot = 'goods5' | 'goods6' | 'goods7' | 'goods8';
export const makesIn = (civ: CivId, k: Kind): Good | 'food' | undefined;
export const usesIn  = (civ: CivId, k: Kind): Good | undefined;
export const houseGoodOf = (civ: CivId, slot: HouseSlot): Good;
export const goodsOf = (s: GameState): readonly Good[];  // civById(s.civ).goods
```

### Tasks
**4.1 Seams with Rome unchanged (M).** Tests first, all on Rome:
- `makesIn('rome', k) === PRODUCES[k]` and `usesIn('rome', k) === CONSUMES[k]` for every kind.
- `houseGoodOf('rome', 'goods5') === 'pots'`, through to `goods8 → 'wine'`.
- The playthrough and sandbox tests are unchanged.

Then refactor the readers. Check: the whole suite is green, with the guard tests untouched.

**4.2 Norse chains (M).** `norse-goods.test.ts`, on the Fjord:
- A sheepfold makes `wool`. A loom house fed wool makes `cloth`. Bee yard → honey → mead brewery →
  `mead`. Quarry → soapstone → carver → `ware`.
- A silversmith with `silver` makes `brooches`. Bog-iron pit → `ore`, smithy → `arms`.
- A Norse level-5 house needs `ware` (not `pots`), and level 8 needs `brooches`.
- A Norse market's sellers carry only Norse house goods.
- `offers('fjord', 'carpenter')` is true only if a partner sells `silver` (the `main` rule, through
  `yardOf`).

**4.3 Partners (S).**
- Every Norse level's partners are Norse or al-Andalus.
- Every partner's `sells`/`buys` goods are in its own civ's `goods` **and** the town's (so nothing is
  offered that the town cannot hold).
- `partnersOf(fjordState)` holds no Rome partner.
- Opening an al-Andalus route from a Norse town costs 2 favour (`FOREIGN_ROUTE_FAVOUR`).
- Numbers are placeholders (deck slide 10) until the run in 4.5.

**4.4 Northern world map (M, UI).**
- `worldmap.test.ts`: `regionOf(level)` gives `north` for `fjord` and `lusitania` for `valley`.
- Every partner of a level has a `TOWNS` entry inside that level's region, or an `OFF_MAP` arrow.
- In the browser: phone and desktop, labels apart, the panel says "A Norse town." or "A town of
  al-Andalus.".

**4.5 Ten-year run (S).** The Fjord with its partners, against the Valley. Record the losses, and the
silver at year 10 against the Valley's denarii.

Save: no new `GameState` fields. Old Rome saves hold only Rome goods. Test: a Rome fixture loads, and
`goodsOf(s)` gives exactly the 10 Roman goods in order.

Commit sentence: "Norse towns weave cloth, brew mead, carve soapstone and make brooches, and trade with
Kaupang, Ribe, Hedeby, Birka and Dyflin."

---

## 5. Slice 5: Longship voyages and seasons

Goal: a boat shed builds longships. A ship is sent to trade or raid, and the card first shows its crew,
months away and risk. The ship is seen leaving, its berth stays empty, and its crew are missing from
work. It comes back with the reported cargo, or is lost as the risk said. Ships sail from spring to
autumn and stand hauled out in winter. A raid pleases the Jarl, closes that route for a stated time,
and raises (and shows) the chance of a raid back.

### Model
- **Calendar.** `monthOfYear(tick) = floor(tick / TICKS_PER_MONTH) % 12`, where 0 is March (the first
  month of spring), so every level begins in spring. `sailing(tick)` is months 0–7 (March–October).
  This is pure, in a new `src/sim/seasons.ts`. Rome reads it nowhere, so Rome is unchanged.
- **Boat shed** (`boatshed`: size 3, site `sea`, crew 8, cost and wage to balance). It holds
  `b.fleet?: { ships: number; got: Stock; worked: number }`, with at most `BERTHS = 2` ships.
  - A ship takes `SHIP_COST = { timber: 24, ore: 6, cloth: 8 }`, fetched by porters (the
    `economy.ts` `fetch` path, as great works use), and `SHIP_MONTHS = 4` of full-crew work.
  - Building goes on in winter, under the roof.
- **Voyage.** `s.voyages: Voyage[]`:
  ```ts
  interface Voyage {
    id: number; shed: number; aim: 'trade' | 'raid'; partner: PartnerId;
    crew: number; sailed: number;   // tick it left
    back: number;                   // tick it is due home (pushed to next spring if it would land in winter)
    risk: number;                   // 0..1, fixed when it sails, shown before
    cargo: Stock;                   // trade: what it carried out
    phase: 'out' | 'away' | 'home'; // 'out'/'home' while on the map's water, 'away' off it
    x: number; y: number; path: number[];
  }
  ```
- **Crew.** `crewAway(s)` is the sum of crews of voyages not yet home. `stepStaffing` takes it off the
  labour pool before handing out workers, so buildings go short and show it (idle marks). Crew per
  voyage: trade 12, raid 24 (tunable). Sending is refused if `crewAway + crew` exceeds the
  free labour pool, or the shed has no ship.
- **Risk** (`voyageRisk(s, aim, partner)`, pure, shown on the card before sending):
  - base by distance (months away),
  - plus 0.1 for a raid, less 0.05 per 4 arms carried (arms are taken from the warehouses when it sails),
  - plus the partner's `guard` for raids,
  - less Njord's blessing (slice 6),
  - clamped to 0.05…0.6.

  The text reads "Storms and fighting: about 1 in N ships is lost."
- **Outcome**, decided when it sails, with `hash(voyage.id, s.tick, partnerIndex)` against `risk`, so
  the same run twice is identical:
  - **Lost:** the ship and crew do not return, and `crew` people are taken from houses, spread by hash.
    News is posted, and the berth stays empty.
  - **Trade:** exported goods are sold at the partner's prices, inside its yearly `buys` limits (the
    shared `traded` counter). It brings back imports marked for import, inside the `sells` limits, and
    silver.
  - **Raid:** silver equal to `RAID_SILVER × crew` scaled by hash. Goods from the partner's `sells`, up
    to the ship's hold. Captives (slice 9b). Then:
    - Jarl favour +`RAID_FAVOUR`.
    - `s.closed[partner] = tick + months(RAID_CLOSE_MONTHS = 24)`. A closed route sends no ships or
      caravans, and cannot be reopened until then.
    - `s.feud += 1`: the next raid on the town comes `FEUD_SOONER` months sooner and one band bigger
      for each point of feud.
    - The feud falls by 1 each year without a raid.
- **On the map.** Ships use `sea.ts` (water leading off the map towards the partner) and the existing
  `shipsView.ts` with a longship model. The shed model shows 0, 1 or 2 hulls, a hull on the stocks
  while building, and ships drawn up on rollers in winter. `activity.ts`: an empty berth in sailing
  season has a mooring post and coiled rope. Crew walk from the shed to the ship as walkers of role
  `crew` (they are not added to the house count).
- **Card** (boat shed, `src/ui/voyage.ts`, built like `council.ts`), with two tabs:
  - **Ships:** berths, building progress, and what is short.
  - **Voyage:** a Trade / Raid choice as two side-by-side buttons of one size (it is a choice, not
    on/off, so it is not a switch). Then a list of destinations with months away and risk, a crew line,
    and the expected cargo. For a raid, it shows "The Jarl is pleased; this route closes for 2 years;
    raids on your town come sooner". The Send button is disabled in winter, with "The sea is closed
    until spring."
  - The card scrolls and never grows past the screen.

### Files
`src/sim/seasons.ts` (new), `src/sim/voyages.ts` (new, with `stepVoyages` called monthly and per tick
for movement), `types.ts` (`boatshed`, `Voyage`, `GameState.voyages/closed/feud`, `Building.fleet?`,
the walker role `crew`, the news ids `sailed`, `voyageHome`, `voyageLost`, `raidedRoute`, `seaClosed`),
`economy.ts` (staffing pool, porters for ships), `trade.ts` (`closed` respected), `defence.ts` (feud
in `nextRaid` and band size), `favour.ts` (`RAID_FAVOUR`), `step.ts`, `save.ts`, `levels.ts`
(`createLevel`), `render/shipsView.ts`, `render/activity.ts`, `src/ui/voyage.ts`, `hud.ts`,
`strings.ts`, `categories.ts`. Tests: `tests/sim/seasons.test.ts`, `tests/sim/voyages.test.ts`.

### Save defaults
`voyages: []`, `closed: {}`, `feud: 0` in `loadGame` and `createLevel`. `Building.fleet` is optional
(absent means no ships). Test: a Rome fixture and a slice-4 Fjord save load with these defaults, and an
old Fjord save keeps its sheds with 0 ships.

### Tasks
1. **Seasons (S).** `monthOfYear(0) === 0`. `sailing` is true for months 0–7 and false for 8–11.
   `nextSpring(t)` is the first tick of month 0 after `t`.
2. **Shed builds a ship (M).** With a stocked warehouse and a full crew, after `SHIP_MONTHS`, `fleet.ships`
   is 1 and the goods are used exactly. It stops at `BERTHS`. Without cloth it waits, and the card
   names cloth. It builds in winter too.
3. **Send and refuse (M).**
   - `canSail(s, shed, aim, partner)` gives one reason (winter, no ship, too few hands, route closed)
     and the reason's text.
   - Sending takes one ship, sets `back`, and adds crew to `crewAway`.
   - A voyage that would return after October has `back = nextSpring`, and the card says "back in
     spring".
4. **Crew away (S).** With a 24-man voyage out, `stepStaffing` hands out 24 fewer workers, and they
   come back the tick the ship docks.
5. **Outcomes (M).**
   - With a fixed seed, outcomes match `hash`.
   - Over 1000 sailings at risk 0.1, between 80 and 120 are lost.
   - A lost voyage removes `crew` people and the ship.
   - A trade voyage conserves goods (warehouse out = sold, plus 0 left aboard) and respects the
     partner's yearly limits.
   - A raid adds silver, sets `closed`, raises favour by `RAID_FAVOUR`, and adds 1 to `feud`.
6. **Feud (S).** With feud 2, `nextRaid` comes `2 × FEUD_SOONER` months sooner and bands are bigger.
   The feud falls each year without a raid. The card and advisor show "Raids on your town come sooner
   (feud)".
7. **Closed routes (S).** No ship or caravan from a closed partner. `openRoute` refuses until the date,
   and the world map panel says when it reopens.
8. **Render and card (M, UI).**
   - In the sandbox: the ship leaves along the water, the berth is empty, the crew walk to it, and it
     returns. In winter, ships are drawn up.
   - The card at 360×740 and on desktop. Keys: Esc closes it.
9. **Same run twice (S).** Two Fjord runs with voyages, ten years each, give identical states.
10. **Ten-year run (S).** The Fjord with a shed and a trade voyage a season, then the same with a raid
    a year. Record silver, losses, and the raids received.

Commit sentence: "Norse towns build longships and send them to trade or raid from spring to autumn."

---

## 6. Slice 6: Gods and the Thing

Goal: Odin, Thor, Freyja and Njord, with festivals, wrath and blessings as Rome's gods have. The Thing
stead serves as the curia, the steward's hall as the forum. Both have Norse art.

- `strings.ts`: `NORSE.gods` maps `ataegina → Freyja`, `nabia → Njord`, `bandua → Thor`,
  `endovelicus → Odin`, with their domains and the blessing and wrath sentences in Norse terms. The
  gods card, notices and festivals read `textOf(s.civ).gods` (the 11 + 2 + 1 `S.gods` reads in
  `strings.ts`, `notice.ts` and `gods.ts`).
- `gods.ts`: no change for Rome. Njord's blessing in a Norse town also sets
  `s.gods.nabia.ward = true`, which takes `NJORD_WARD = 0.05` off the next voyage's risk. It is shown
  on the voyage card. This needs slice 5. If 6 lands first, the ward is recorded and only read once
  `voyageRisk` exists.
- Render: grove and hof models (slice 3). Festival banners use the Norse art set.
- Tests in `gods.test.ts`:
  - A Norse town's festival to `bandua` is announced as Thor's.
  - Njord's blessing lowers the next voyage's risk by 0.05, and only that one.
  - Rome's gods tests are unchanged.
  - `civtext`: no Lusitanian god name appears in a Norse town.
- The Thing stead: there is no sim change (it is the `curia` role). There is a text test, and the art is
  checked in the sandbox.

Size **M**. Commit sentence: "The Norse keep faith with Odin, Thor, Freyja and Njord, and meet at the
Thing."

---

## 7. Slice 7: Campaign ladder (with the coast levels)

| Step | Peace | War | Partners (examples) | Land |
|---|---|---|---|---|
| 1 | `fjord` | — | kaupang_p, ribe_p | inlet, rock, a fertile shelf |
| 2 | `ribe` | — | hedeby_p, kaupang_p, dyflin_p | marsh, a river mouth, little rock |
| 3 | `kaupang` | `hedeby` (war: raids from the south and the Danevirke) | | bay with soapstone / flat land with the rampart |
| 4 | `birka` | — | the eastern trade (furs, silver) | lake island, no sea edge, so voyages leave by river |
| 5 | `dyflin` | `jorvik` (war) | | river estuary / Roman ruins under the town (a quiet nod, no Roman kinds) |
| 6 | `tagus` (844 camp at the river mouth; trade and raids on al-Andalus) | `qabtil` (winter camp on the Guadalquivir; `raiders: ['andalus']`) | ishbiliya, ushbuna, qadis, qurtuba | Lusitanian region; `land.coast` |

The Norse top rank is 6 (`topRank('norse')`). The Norse ranks, from history (`bóndi` → `hersir` →
`jarl's man` and so on), are in `NORSE.ranks`. The Jarl's Hall is the work goal of `dyflin` or
`jorvik` (the PO chooses).

**Per level**, one task of **M** each, test first:
- the map recipe and a `maps.test.ts` playability check;
- the `Level` entry: goal, limit, raids, requests, `builds`/`steps`, partners, market events;
- the strings: name, line, heading, steps, win text;
- the `SITES` entry;
- a `campaign`-style test that the goals can be met;
- a ten-year run, compared with the Valley, recorded in the commit;
- each level's `requests` for the Jarl.

**al-Andalus raiders** on `qabtil` use `Raider.civ = 'andalus'` (foundation hook) and al-Andalus figures.

**Tests across the ladder** (`tests/sim/norse-ladder.test.ts`):
- Winning `fjord` unlocks `ribe` only.
- Winning step 3 (either branch) unlocks `birka`.
- No Norse level unlocks or lists a Rome level, and the other way round.
- Every Norse level's raiders are `norse` or `andalus`.
- `tagus` and `qabtil` have region `lusitania`.
- Every level id has a save slot and win record (`loadWins` iterates `LEVELS`).

Size **L** (8 levels × M, made in batches of two or three per commit).

---

## 8. Slice 8: Great work, the Jarl's Hall

- `types.ts`: `Kind` += `jarlshall` (size 5, crew 12). `WorkKind` += `jarlshall`. `WORKS.jarlshall` has 4
  stages: foundations (timber, iron), posts and walls (timber), roof (timber, cloth for the hangings,
  iron), finish (brooches and mead for the feast). These are this game's numbers.
- `APPEAL.jarlshall` and its culture are like the great theatre's, scaled.
- `civs.ts`: `jarlshall` is in `norse.kinds` only. Rome's two works are not in `norse.kinds`.
- `works.ts` needs no change. The tests reuse the great-works suite, parameterised by work kind:
  - porters on the road;
  - goods conserved;
  - money booked;
  - fire leaves a crewed unfinished work alone;
  - save and load mid-stage;
  - the goal line drops when the work is lost;
  - the same run twice is identical.
- Stage art: `art/norse/works.py`.
- Size **M**. Commit sentence: "Norse towns can raise the Jarl's Hall in four stages."

---

## 9. Slice 9: Slavery, for both civilizations

### Design (history, shown plainly)
- **Who.** Enslaved people are a **town pool**, `s.enslaved`. They do not live in houses and do not count
  towards the people goal, culture or prosperity. (This is stated in the Labour tab, and it keeps
  slavery from being a quick way to win.) They eat from the granaries.
- **Where they work.** Only in the kinds listed in `ENSLAVED_WORK`:
  - Rome: `farm`, `olivegrove`, `vineyard`, `pigfarm`, `claypit`, `lumberyard`, `mine`.
  - Norse: the same roles, plus `fishrack`.

  The player chooses, kind by kind, with the one `.switch` in the **Labour** tab of the advisor sheet
  (the tab registry in `advisor.ts`). A workplace card also has a switch, "Enslaved workers here",
  bound to the same per-kind setting. `stepStaffing` fills the allowed crews from the pool first, and
  free workers fill the rest. `b.enslaved` is how many of `b.workers` are enslaved. The wage bill pays
  only free workers.
- **Where they come from.**
  - Bought on routes whose partner `slaves.sells > 0`. They arrive with the next caravan or ship, as
    walkers who go to the workplace, so you see them come.
  - Sold to partners with `slaves.buys > 0`.
  - Norse: captives from raids (slice 5's outcome, task 9b).
  - Rome: captives in war. When a cohort drives off a raid band, a third of the band's survivors are
    taken (news: "Captives were taken after the fighting.").
  - A level may start with some (`Level.enslaved`). Vipasca's mines start with enslaved miners, as
    history had them.

  Prices, and the partners who sell or buy, are this game's own. Nothing plays when they are bought:
  no sound, no coins and no reward animation.
- **Unrest** (0..100, monthly, pure `unrestTarget(s)`). The target rises:
  - with the share of enslaved to free people;
  - with hunger (granaries short);
  - for harsh work (mines and quarries count 1.5×).

  It falls:
  - with guards in reach (the share of enslaved workplaces within reach of a watchman/prefecture,
    tower or fort);
  - for some months after people are freed.

  The mood moves towards the target by `UNREST_STEP` a month.
  - **Card.** "Revolt risk N%" shows on the Labour tab and on every workplace holding enslaved people.
    It turns red from 70% and names the remedy: "Fewer enslaved workers, full granaries, guards within
    reach, or free some."
  - **News** at 70%, once per rise.
  - **At 100 for `REVOLT_MONTHS = 2`:**
    - If guards reach less than half of them, there is a **revolt**: the workplace with the most
      enslaved catches fire (the existing fire, seen with smoke), and a share flee.
    - Otherwise there is **flight**: a share leave.

    Either way, those who leave are seen walking to the edge of the map (the `leaving` path that
    homeless people use) and are gone. Afterwards, unrest drops by half.
- **Freeing (manumission).** "Free 5" or "Free all" on the Labour tab. Freed people become settlers and
  walk to houses with room (or wait at the entry like other settlers). They count as people from then
  on. Freeing lowers unrest for 6 months. It costs nothing and gives no reward beyond that, as in
  history, where the freed joined the town (Roman *liberti*, Norse *leysingjar*).
- **What is never there:** no punishment button, no harsher treatment for more output, no comic tone,
  no celebration. The figures do the same work as free workers, in plain undyed clothes, so they can be
  told apart. They are never shown chained. All sentences are in `strings.ts`, and the PO reviews the
  text.

### State and save defaults
```ts
interface Enslaved { people: number; unrest: number; kinds: Kind[]; warned: boolean; high: number /* months at 100 */; freedAt: number }
GameState.enslaved: Enslaved     // default { people: 0, unrest: 0, kinds: [], warned: false, high: 0, freedAt: 0 }
Building.enslaved?: number       // absent = 0
Partner.slaves?: { sells: number; buys: number; price: number }   // data only
Level.enslaved?: { people: number; kinds: Kind[] }                // createLevel only
```
An old Vipasca save loads with `people: 0`. No one is added to a town mid-game. Walker roles:
`bought`, `fleeing`, `freed` (the last is `settler` with a flag, so it adds no new path).

### Files
`src/sim/slavery.ts` (new: `stepSlavery` monthly, plus `unrestTarget`, `buyEnslaved`,
`sellEnslaved`, `free`), `economy.ts` (staffing and wage bill), `houses.ts` (granary consumption by the
pool), `defence.ts` (captives in war), `voyages.ts` (captives, 9b), `partners.ts`, `levels.ts`
(Vipasca, `createLevel`), `types.ts`, `save.ts`, `src/render/fieldwork.ts` (enslaved figures at work,
by `b.enslaved`), `walkersView.ts`, `src/ui/labour.ts` (the advisor tab), the workplace card in
`hud.ts`, `strings.ts`, and the art figure (slice 3, step 7).

### Tasks, 9a (Rome, no Norse code)
1. **Pool and staffing (M).**
   - With 10 enslaved and `farm` allowed, a farm's crew takes them first.
   - `b.enslaved` is correct.
   - The wage bill falls by their share.
   - With `farm` not allowed, they stay idle.
   - Free workers' total is unchanged when the pool is 0. This is the guard: with an empty pool, Rome is
     byte-identical.
2. **Food (S).** The pool eats `FOOD_PER_PERSON_MONTH` each from the granaries. When the granaries are
   short, hunger shows in `unrestTarget`.
3. **Unrest (M).** `unrestTarget` rises with the ratio, hunger and mines, and falls with guards in reach
   and recent freeing. The mood moves by `UNREST_STEP`. The warning fires once at 70.
4. **Revolt and flight (M).**
   - At 100 for 2 months with no guards, one workplace burns and a share flee as walkers to the edge.
   - With guards, there is flight only.
   - Unrest halves afterwards.
   - It is deterministic by hash.
5. **Freeing (S).** Freeing 5 removes them from the pool, sends 5 settlers, lowers unrest for 6 months,
   and they then count in `population(s)`.
6. **Buying and selling (S).**
   - Buying on an open route with `slaves.sells` is limited per year and costs the price.
   - The people arrive with the next caravan or ship.
   - Selling is limited by `slaves.buys`.
7. **Captives in war (S).** A band driven off by a cohort yields `floor(survivors / 3)` to the pool,
   with news.
8. **Vipasca (S).** `createLevel('vipasca')` starts with its enslaved miners and `mine` allowed. The
   Vipasca campaign test is updated **deliberately**, with the before/after numbers in the commit.
9. **Save (S).** Defaults for a fixture with no `enslaved`. A round-trip keeps the pool, the per-kind
   choices and `b.enslaved`.
10. **UI (M).**
    - The Labour tab: pool, at work, idle, revolt risk with its remedy, per-kind switches, Free 5 /
      Free all, and buy/sell on the trade tab.
    - Workplace card lines.
    - Figures at work in `fieldwork.ts`.
    - Check at 360×740 and on desktop.
11. **Rome balance (S).** Ten years of the sandbox town, before and after, with the pool empty (it must
    be identical) and with 30 bought for the mines (record losses, revolts and money). Also Vipasca
    before/after.

Commit sentence: "Enslaved people can be bought, taken in war and freed. They are seen at work, and
their unrest warns before it turns to flight or revolt."

### Tasks, 9b (Norse sources), after 5
1. A raid voyage brings captives (`RAID_CAPTIVES × crew`, scaled by hash). They step off at the shed.
2. Norse partners (Hedeby, Dyflin) sell and buy on routes, with their own numbers.
3. `fishrack` is in Norse `ENSLAVED_WORK`.
4. The Norse enslaved figure (slice 3, step 7).
5. A ten-year Fjord run with raids, recorded.

Size: 9a **L**, 9b **S–M**.

---

## 10. Requirements traceability

| Acceptance criterion | Task |
|---|---|
| Two banner cards, spans, Rome pressed; phone stacking | 2.7 |
| Vikings card filters to Norse levels, only the Fjord starts | 2.2, 2.7 |
| Build menu Norse names, silver, no Roman-only kinds | 2.1, 2.2, 2.3 |
| Top bar silver and the Jarl, no new button | 2.3 (text only, `hud.ts` reads `textOf`) |
| World map: only Norse/period partners, "A Norse town." | 4.3, 4.4 |
| Norse save round-trip with ships, voyages and enslaved; old Rome saves unchanged | 2.5, 5 (save), 9a.9 |
| Voyage card shows crew, months and risk before sending | 5.3, 5.8 |
| Ship seen leaving, berth empty, crew missing, returns or is lost | 5.4, 5.5, 5.8 |
| Winter: no sailing, ships hauled out | 5.1, 5.3, 5.8 |
| Raid: favour up, route closes for a stated time, raid-back chance raised and shown | 5.5, 5.6, 5.7 |
| Bought enslaved join, no wage, assignable | 9a.1, 9a.6 |
| Seen at work, distinct | 9a.10, 3 step 7 |
| Revolt risk shown, red from 70%, remedy named; revolt or flight seen | 9a.3, 9a.4, 9a.10 |
| Vipasca enslaved miners | 9a.8 |
| Rome balance with slavery, before and after | 9a.11 |
| Suite passes, same run twice identical, each Norse level's ten-year run ≤ the Valley's, build clean | every slice; 5.9; 7 per level |

**Gaps, stated:** seasons change only sailing. There is no snow or winter food rule (not asked for).
Domestic slavery in houses is not modelled, only in the listed workplaces. No mechanic is added to the
Thing (see the ADR).

## 11. Risks

| Risk | Likelihood | Impact | Answer | Owner |
|---|---|---|---|---|
| Art volume (~45 models, 3 crop sets, figures for two civs and al-Andalus, ship states, hall stages) sets the pace | High | High | The tinted fallback lets every slice ship without art. Art is its own lane from day one. | Art engineer |
| `main` moved under slice 1. The rebase conflicts in the HUD and world map | Certain | Low | Rebase before anything else (section 0) | Slice 1 engineer |
| A Roman rule hidden in a role (pipes, crop stages, the forum before the curia, `YARD`) leaks into Norse towns | Medium | Medium | Each known seam has a Norse test. A ten-year Fjord run from slice 2 on catches the rest. | Lane A |
| The recipes and house-slot refactor (slice 4) changes Rome by accident | Medium | High | 4.1 lands alone, with the playthrough and sandbox tests unchanged, before any Norse good | Lane A |
| Voyage crews and seasons starve Norse towns of workers, or raids are too rich | Medium | Medium | Crew limited by the free pool. Raid silver tuned in 5.10. Feud and closed routes are the cost. | Lane A |
| Free enslaved labour makes the economy trivial | Medium | Medium | The people goal counts only free people. Food, guards, unrest, price and the per-kind limits apply. Run in 9a.11. | Lane C |
| The tone of slavery or raids reads as glorifying | Low | High | The rules in section 9 ("what is never there"). The PO reviews every sentence and the figure before merge. | PO |
| Parallel lanes collide in `types.ts`, `save.ts`, `strings.ts`, `STAFF_ORDER` | High | Low | Append-only, daily rebase, small commits | Every engineer |
| Ids chosen in a hurry become permanent save keys | Medium | High | The PO confirms them in section 0, before the first Norse save exists | PO |
| The world map gets crowded at Danish and Swedish latitudes on a phone | Medium | Low | The label-collision test for both regions (4.4) | Lane A |
| Determinism broken by voyage or revolt randomness | Low | High | Only `hash`. Same-run-twice tests in 5.9, 9a.4 and 7. | Every engineer |

## 12. Open questions (the defaults are taken, so no task is blocked)

1. Mead from honey alone, and iron to arms in one step (the ADR's changes from the deck). Default: as
   in the ADR.
2. The silver good is shown as "Silver bars", so it never reads like the money. Default: yes.
3. The Thing stead is the `curia` role, with no new mechanic. Default: yes.
4. The ids in section 0. Default: as listed.
5. Which step-5 level has the Jarl's Hall as its goal. Default: `dyflin`.
6. Enslaved people do not count towards the people goal. Default: yes.
7. Captives in war for Rome, a third of the survivors of a band driven off by a cohort. Default: yes.

## 13. How each slice is checked before it is reported done
- `pnpm test` all green, and `pnpm build` clean.
- The Rome guard tests are unchanged (except in 9a, which carries its own run).
- The slice's ten-year run is recorded in the commit message.
- Seen at `http://localhost:5183/?sandbox` (or the Norse sandbox) or on `pnpm dev --port 5190`, never
  in the owner's game.
- Seen on a phone, upright and on its side, and on desktop.
- The report says what was seen, what is covered by tests only, and what was not tried.
