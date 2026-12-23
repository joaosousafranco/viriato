# Implementation plan: walls that hold raiders, and wall damage seen on the map

Tech lead: Katherine Johnson, for Leslie Lamport (PO). Written 2026-12-23, on `origin/main` at 7056fb0.
Slices 3 and 4 of the Vikings follow-ups. The requirements are `docs/scope/vikings-requirements.md`, section
"Owner decisions 2026-12-23", item **A** (rules A1 to A14, acceptance criteria A-1 to A-16). The owner said yes:
walls must really stop raiders, in Rome and in the North.

This plan says what to build, in what order, and which test shows each step works. It holds the decisions an
engineer should not have to make alone. It contains no code.

---

## 1. What the code does today

These are read from the code, not guessed.

- **Paths.** `src/sim/ground.ts` `passable()` is false for a wall tile (`occ === WALL`), a gate (a road tile listed in
  `s.gates`), water, rock and buildings. `passableToFriends()` also lets the town's own people through gates. `seek()`
  is the one breadth-first search over the map.
- **Choosing a target.** `src/sim/defence.ts` `hunt()` runs one `seek` from the raider. It stops at the first tile next
  to a building that is not `PASSIVE`, and remembers on the way the first wall or gate tile it saw (`barrier`,
  `barrierAt`). If no building can be reached, the raider walks to `barrierAt` and attacks `barrier`.
- **Breaking in.** In `stepDefence`, a raider standing still with a `prey` counts up `r.work`. At `SACK_TICKS` (60)
  he sacks a building. At `breachTicks(s)` (`BREACH_TICKS` = 150, shortened by Bandua's wrath through
  `breachTicksIn` in `gods.ts`) a wall or gate falls (`sack()`, wall branch). The progress lives on the raider: it is
  lost when he dies, ten raiders break in no sooner than one, and nothing shows until the tile falls.
- **Walls never wear.** `stepFire` in `economy.ts` wears and burns only `s.buildings`. Wall and gate tiles are not
  buildings (`TILE_KINDS`), so today they can only be lost to raiders. Engineers (`walkers.ts` `serve`, `finish`, and
  the "in passing" loop) mend `b.wear` on buildings within `SERVICE_RADIUS` (2) of where they walk.
- **Drawing.** Walls and gates are **not Blender models**. They are instanced pieces made in TypeScript:
  `wallPost`, `wallArm`, `gate`, `gateDoors` in `src/render/models.ts` (around line 373), and the Norse `wallPostN`,
  `wallArmN`, `gateN`, `gateRoofN` in `src/render/norsePieces.ts`, chosen with `pieceFor(norse, name)`. The pieces
  are rebuilt only when the layout signature changes (`sync()` in `models.ts`, the `sig` string that includes
  `s.gates` and a sum over wall tiles).
- **Cards.** No card opens for a wall or gate tile today. The plan view (`src/ui/plan.ts`) colours wall tiles.
- **Tests that name today's breach.** `tests/sim/gods.test.ts` lines 285 to 287 (`breachTicks` under wrath) and
  `tests/sim/coast-qa.test.ts` line 474 (a closed palisade costs raiders at least `BREACH_TICKS / 2`).
- **Ten-year runs.** `tests/sim/ladder-run.ts` `tenYears(id)` builds a looked-after town with two towers and **no
  walls** along a long road, lets the level's raids come, and counts what was lost. `ladder-run.test.ts` pins its
  results for the Norse rungs and the Valley.
- **The raid-warning slice.** Alan Kay is building it on `office/vikings-raidwarn` (not yet committed when this was
  written). It adds `src/sim/exposure.ts` with `exposure(s): { exposed, gap }`, a read-only flood from every raid-side
  edge tile, and `wallWatched(s)`. That slice covers rules A9 (the warning's first line) and A10 (the gap marker and
  moving the camera there). **This plan reuses `exposure.ts` and does not build its own reachability check.**

## 2. Design decisions

### D1. Damage is stored on the tile, as damage taken (A4, A13)
`GameState.wallDamage: Record<number, number>` maps a tile index to the points that tile has lost. A tile with no
entry is at full strength. So an old save, a new level and a newly built tile need no data at all, and the map stays
small, because only tiles that have been hit have an entry. Storing damage taken, not strength left, means a missing
entry can only ever mean "whole".

### D2. One new pure module, `src/sim/walls.ts`
It holds everything about a wall or gate tile's strength. `defence.ts` (raiders), `walkers.ts` (engineers),
`build.ts` (building and demolishing) and the renderer all call it. Nothing else reads `wallDamage` directly. It
imports only `types`, `paths` and `ground`, so `walkers.ts` can use it without an import cycle through `defence.ts`.

### D3. The band's attack point is worked out from the raiders, not stored
"The first raider to choose picks the nearest tile, and the rest go to the same tile" (A3) is worked out from the
raiders themselves: the attack point is the wall or gate tile that raiders are already attacking. If none is under
attack, the raider takes the nearest one. No new field on `GameState` and nothing to save. The attack point is
forgotten by itself when the tile falls or the raiders die.

The choice is **one small exported function**, `pickBreach(s, from)`, so the owner's open question A-Q1 ("do
raiders prefer gates?") changes one function and its test. Until the owner answers, the plan assumes the nearest wall
or gate tile.

### D4. A tile holds at most `ASSAULT_PER_TILE` attackers (A3 "or the tile next to it if it is full")
`ASSAULT_PER_TILE` = 6. A seventh raider takes the wall or gate tile among the eight around the attack point that has
the fewest attackers. Ties go to the lowest tile index. This keeps big bands (Jorvik sends 16 or more) from piling onto
one spot, which would look wrong. The cap must be at least 6 so that A-5 (6 raiders against 3) measures one tile.

### D5. Strength values
- `WALL_HP` = 450, which is 3 × `BREACH_TICKS`. A band of 3 breaks one wall tile in 150 ticks, as A4 asks.
- `GATE_HP` = 300. With 3 raiders a gate falls in 100 ticks (A-6).
- Each raider next to his tile takes `breachHit(s)` off it per tick: 1, or `GATE_CURSE_SPEED` while Bandua's wrath is
  on. That keeps the god's effect (A4). `breachHit` replaces `breachTicks`. `BREACH_TICKS` stays exported with its
  comment changed to "ticks a band of three needs for one wall tile". That way `coast-qa.test.ts` still reads true.
- These are starting values. Task 7 (the balance run) sets the final ones.

### D6. Repair follows the pattern engineers already use for wear (A6)
An engineer within `SERVICE_RADIUS` of a damaged wall or gate tile:
- mends it at once in passing if it has lost less than `MEND_AT` (a quarter of its strength), the way `REPAIR_AT`
  works;
- otherwise stops for `REPAIR_TICKS` with `w.mend = tile`. When he finishes, every damaged wall or gate tile within
  his reach is back to full.

**A tile under attack is not mended.** That is any tile some living raider stands next to with it as his `prey`.
Without this rule, an engineer walking past would make a closed ring with no towers last forever, which breaks A12 and
A-13. Walls still never wear (they do not today), so a tile is only ever lost to raiders. That keeps the "never lost
through wear" half of A6 true, as it is now.

Engineers walk roads, so they reach only wall tiles within 2 tiles of a road they use. The gate is always on a road.
The wall card says so (task 10), so the player knows the remedy and how far it reaches (principle 3).

### D7. Damage stages are made the way walls are already drawn (A-16). **The PO must confirm this.**
The requirement asks for damage stages "drawn as Blender model variants in `art/`". But walls and gates are not
Blender models today. They are TypeScript geometry, instanced per tile, that joins to its neighbours. The options:

| Option | Cost | What it leaves |
|---|---|---|
| **a. Stage variants made in the same TypeScript files** (`models.ts`, `norsePieces.ts`), as `wallPost1/2`, `gate1/2` and the Norse versions (recommended) | Small. The same instancing, the same code that joins neighbours, no new loading path | The art stays code-generated, which CLAUDE.md allows ("art is generated, not hand-edited"). It is just not in `art/`. |
| b. Move walls and gates to Blender, all stages | Large. New `.glb` files for 2 civs × 2 kinds × 3 stages, a new way to load tile pieces, and the joined arms done again | Every wall look comes from one Blender source. That is more work than the feature needs. |

**Recommendation: a.** If the PO wants b, it can be its own art slice later. Rule A-16 can be checked either way.

### D8. What stays exactly the same (the regression guard, A11)
Only the branch of `hunt()` for "no building can be reached" changes, along with what a raider does when his prey is
a wall or gate. The search for a building, the path following, sacking a building, `flee`, spawning, `bandBonus`,
volleys and the raid timetable are all left alone. That is why a town with no walls must play **tick for tick** as it
does today. Task 0 pins this with a golden made on `main` *before* any change.

---

## 3. Files

| File | Change | Responsibility |
|---|---|---|
| `src/sim/walls.ts` | **new** | `WALL_HP`, `GATE_HP`, `MEND_AT`, `ASSAULT_PER_TILE`; `isBarrier`, `hpOf`, `damageOf`, `strengthOf`, `wallStage`, `strike`, `mend`, `forget`, `underAttack`, `pickBreach` |
| `src/sim/types.ts` | change | `GameState.wallDamage: Record<number, number>`; `Walker.mend?: number` |
| `src/sim/defence.ts` | change | `hunt()` uses `pickBreach` when nothing can be reached; damage instead of `r.work` for walls and gates; `sack()`'s wall branch becomes `fall(s, tile)`; `breachTicks` becomes `breachHit`; `isBarrier` moves to `walls.ts` |
| `src/sim/gods.ts` | change | `breachHitIn(s)`: the multiplier while the wrath is on (beside `breachTicksIn`, or in its place) |
| `src/sim/walkers.ts` | change | Engineers mend wall and gate tiles in `serve`, `finish` and the "in passing" loop; `w.mend` |
| `src/sim/build.ts` | change | `place` (wall, gate) and `demolish` call `forget(s, tile)` |
| `src/sim/levels.ts` | change | `createLevel`: `wallDamage: {}` |
| `src/save/save.ts` | change | Default `wallDamage` to `{}`, drop entries that are not finite numbers ≥ 0, drop a `w.mend` that is not a number |
| `src/render/models.ts` | change | Stage pieces for the Roman wall and gate; choose the piece from `wallStage`; add the stages to `sig` |
| `src/render/norsePieces.ts` | change | Stage pieces for the palisade and gatehouse; `pieceFor(norse, name, stage)` |
| `src/render/walkersView.ts` | change | A raider at a wall or gate turns to it and strikes (the soldier's `foe` pose) |
| `src/render/activity.ts` | change | Dust or splinters at a tile under attack; scaffolding on a tile with an engineer's `mend` |
| `src/ui/hud.ts`, `hud.css` | change | A short card when a wall or gate tile is tapped: strength, stage, remedy |
| `src/ui/strings.ts` | change | Stage names, card lines, the damage line of the warning (if not already in the raid-warning slice) |
| `src/ui/raidwarn.ts` | change, only if the raid-warning slice has not done it | A9's second line once the ring is closed |
| `tests/sim/raid-golden.ts`, `tests/sim/raid-golden.test.ts`, `tests/sim/fixtures/raid-golden.json` | **new** | The open-town golden (task 0) |
| `tests/sim/walled-run.ts`, `tests/sim/walls-balance.test.ts` | **new** | Ten-year runs of walled towns, before and after (tasks 1 and 7) |
| `tests/sim/walls.test.ts` | **new** | A-1 to A-9, A-13, A-15, A-16 (the stage function) |
| `tests/sim/gods.test.ts`, `tests/sim/compat.test.ts` | change | The wrath assertion moves to `breachHit`; an old save that has walls |
| `docs/scope/vikings-requirements.md`, `docs/scope/vikings-balance.md` | change | The before and after numbers (A-14) |

---

## 4. Tasks

Every sim task is test first (the `sim-change` skill): write the test, run it and see it fail for the stated reason,
write the code, run the test and the **whole suite** (`pnpm test`), then commit. Each task is one small commit
with a sentence saying what the player gets. The golden from task 0 must pass at every commit after it.

### Task 0. Pin how an open town plays today (do this first, on unchanged `main`)
- **Files:** new `tests/sim/raid-golden.ts`, `tests/sim/raid-golden.test.ts`, `tests/sim/fixtures/raid-golden.json`.
- **Steps:**
  1. `raidGolden(id)` runs `tenYears(id)` from `ladder-run.ts`, which builds no walls, on every level in `LEVELS`
     that sends raids. It returns an exact fingerprint: `s.raids`, `s.raidersSlain`, the `cause`, `kind`, `x`, `y` and
     `tick` of every ruin with `cause === 'raid'`, `s.funds`, and the final `tick`. If `tenYears` cannot set up a town
     on a level (some Rome maps may lack its long road), record it in the fixture and use a fallback town from
     `tests/sim/helpers.ts` (`town()`, `settled()`, `run()`) with a tower and no walls. The point is that raids come and
     land.
  2. Write the fixture once, from 7056fb0 (`UPDATE_GOLDEN=1 pnpm vitest run raid-golden` writes it). The test
     compares with `toEqual`.
  3. Also pin one case where walls have a gap (A-2): `coast-qa`'s Qabtil town with one wall tile left out of the
     ring.
- **Check:** `pnpm vitest run raid-golden` passes on unchanged code. Change `SACK_TICKS` by one on purpose and it
  fails. Undo that change.
- **Size:** medium (the fallback town for Rome levels).

### Task 1. Ten-year runs of walled towns, before the change
- **Files:** new `tests/sim/walled-run.ts`, new `tests/sim/walls-balance.test.ts`.
- **Interfaces:** `walledYears(id: LevelId, opts: { towers: boolean }, years = 10): Walled`, where
  `Walled = Ten & { wallLost: number; gatesLost: number; closed: boolean }`.
- **Steps:**
  1. Build the same town as `tenYears`. Then ring the bounding box of every building, plus 2 tiles: turn forest on
     the ring into grass (as `coast-qa` does), place `wall` where `canPlace` allows, and place a `gate` where a road
     crosses the ring. Water and rock close the rest.
  2. `closed` = `exposure(s).exposed === 0` after the ring is built (from `src/sim/exposure.ts`, Alan Kay's slice).
     A level where the ring cannot be closed is reported, not left out silently.
  3. Run each level with towers and without. Print a table: buildings sacked, houses lost, wall tiles lost, gates lost,
     raiders slain, raids, final status.
  4. Write these "before" numbers into `docs/scope/vikings-balance.md` under a new heading "Walls hold: before".
- **Depends on:** `exposure.ts` being on `main`, or this branch being based on `office/vikings-raidwarn`. **Do not**
  write a second flood fill.
- **Check:** `pnpm vitest run walls-balance` prints the table and passes. At this stage it only asserts `closed` for
  the levels where a ring is possible.
- **Size:** medium.

### Task 2. Wall damage is state, and old saves load (A13, A-15)
- **Files:** `src/sim/types.ts`, `src/sim/walls.ts` (new), `src/sim/levels.ts`, `src/save/save.ts`,
  `src/sim/build.ts`, `tests/sim/walls.test.ts` (new), `tests/sim/compat.test.ts`.
- **Interfaces (`walls.ts`):**
  - `isBarrier(s, i): boolean`, moved from `defence.ts`
  - `hpOf(s, i): number`, which is `GATE_HP` for a gate and `WALL_HP` for a wall
  - `damageOf(s, i): number`, which is `s.wallDamage[i] ?? 0`
  - `strengthOf(s, i): number`, between 0 and 1
  - `wallStage(s, i): 0 | 1 | 2`, where 0 is strength above 2/3, 1 is strength above 1/3, and 2 is the rest
  - `forget(s, i): void`, which deletes the entry
- **Tests:**
  - A new level has `wallDamage` equal to `{}`.
  - A save from before this field (delete the key) loads with `{}`, and its walls are at strength 1.
  - Bad entries (`NaN`, a negative number, a string) are dropped on load.
  - `demolish` on a damaged wall or gate removes its entry, and so does placing a wall again on that tile.
  - `wallStage` gives 0, 1 and 2 at strengths 0.9, 0.5 and 0.2, for a wall and for a gate.
- **Check:** `pnpm test`, with the golden still green.
- **Size:** small.

### Task 3. Damage belongs to the wall, a bigger band breaks it sooner, a gate is weaker (A4, A5, A-5, A-6, A-7)
- **Files:** `src/sim/walls.ts`, `src/sim/defence.ts`, `src/sim/gods.ts`, `tests/sim/walls.test.ts`,
  `tests/sim/gods.test.ts`.
- **Interfaces:**
  - `strike(s, i, hit): boolean`, which adds `hit` to the tile's damage and returns true when it reaches `hpOf`
  - `breachHit(s): number` in `defence.ts`
  - `fall(s, i)`: the body of today's wall branch of `sack()`. It removes the gate, or turns the wall into rubble with
    a ruin, breaks the peace by `PEACE_LOSS_BREACH`, tells `'breach'` and calls `forget`. After it, every raider whose
    `prey === i` has `prey = -1`.
- **Steps:** In `stepDefence`, a standing raider whose `prey` is a barrier and who is next to it calls
  `strike(s, prey, breachHit(s))`. Building prey keeps `r.work` and `SACK_TICKS` exactly as now.
- **Tests:** These use a small closed test ring, built in the test with `place` (a 9×9 box of walls with a gate,
  in a `town()`).
  - **A-5:** 6 raiders on one wall tile break it in `WALL_HP / 6` ticks, plus or minus 10% of the time 3 raiders
    need (`WALL_HP / 3`).
  - **A-6:** with the same band of 3, a gate falls in `GATE_HP / 3` ticks, sooner than a wall.
  - **A-7:** take a tile to half strength, kill the band (set `hp` to 0), step until the raiders are gone. The tile is
    still at half strength, and the next band starts from there.
  - **Wrath:** with `s.gods.bandua.until > s.tick`, `breachHit(s)` equals `GATE_CURSE_SPEED`. The `gods.test.ts`
    assertion moves from `breachTicks` to this.
  - The golden from task 0 is unchanged.
- **Check:** `pnpm test`.
- **Size:** medium.

### Task 4. The whole band attacks one point (A3, A12, A-1, A-2, A-4, A-13)
- **Files:** `src/sim/walls.ts`, `src/sim/defence.ts`, `tests/sim/walls.test.ts`.
- **Interfaces:**
  - `pickBreach(s, from): { tile: number; stand: number[] } | null`, where `stand` is the path to an open tile next
    to `tile`. In order:
    1. If some living raider already has a barrier as his `prey`, take the one with the most attackers (lowest index
       on a tie), if an open tile beside it can be reached from `from`.
    2. If that tile has `ASSAULT_PER_TILE` attackers or more, take the barrier among its eight neighbours that has
       the fewest attackers and can be reached (lowest index on a tie).
    3. Otherwise take the nearest barrier, found by one `seek` from `from` (as today's `barrierAt` is found).
  - `underAttack(s, i): boolean`, true when a living raider stands next to `i` with `prey === i`. Task 6 uses it.
  - In `hunt()`, only the `else if (barrier >= 0)` branch changes, to use `pickBreach`. The search for a building is
    left alone.
- **Tests:**
  - **A-1:** a closed ring (walls, a gate, water on one side). Send a band of 6. Every tick until the first
    `'breach'`, no raider stands on a tile that `exposure.ts`'s flood does not reach. Ask Alan Kay to export that
    flood (`outside(s): Uint8Array`) from `exposure.ts`, so the test reuses it rather than copying it.
  - **A-2:** the same ring with one wall tile missing. The raiders walk through the gap to the nearest building, with
    no wall damage. The task 0 gap golden is unchanged.
  - **A-3** (for this slice's part of it): a gap of forest only. The buildings behind it are sacked, as in A-2.
  - **A-4:** a closed ring and a band of 6. All 6 `prey` values are the same tile or its eight neighbours, and the
    tile is the same in two runs built the same way (compare the sequences of `prey`).
  - **D4:** a band of 9. No tile has more than 6 attackers.
  - **A-13:** a closed ring with no towers, a band of the Valley's first size. The first building is sacked before
    the next raid is due (`s.nextRaid`).
- **Check:** `pnpm test`, golden green.
- **Size:** medium.

### Task 5. Gates stay one-way (A7, A-9). Can run in parallel with tasks 3 and 4.
- **Files:** `tests/sim/walls.test.ts`, plus whichever walker code the tests prove wrong.
- **Tests:** a closed ring with a gate on the only road out.
  - A settler, a caravan, an envoy, a troop marching out of a fort, and a boat-shed crew each cross the gate. Assert
    each reaches the far side.
  - A town raider and a `sent` warband raider never stand on the gate tile until the gate has fallen.
- **Steps:** write the tests first. Today's code may already pass some of them, because `passableToFriends` and road
  walking let people through. Fix only the roles that fail, each in its own commit. Use `passableToFriends`; do not
  add a new rule.
- **Size:** small, or medium if a role fails.

### Task 6. Engineers mend walls, but not under attack (A6, A-8)
- **Files:** `src/sim/walls.ts` (`mend(s, i)`), `src/sim/walkers.ts`, `src/sim/types.ts` (`Walker.mend?`),
  `src/save/save.ts`, `tests/sim/walls.test.ts`.
- **Steps:** Check the wall and gate tiles in the 5×5 square around the engineer. Do not scan the whole map. Apply
  D6 in `serve` (stop or mend at once), in `finish` (mend everything in reach not under attack), and in the
  "in passing" loop (only damage below `MEND_AT`).
- **Tests:**
  - **A-8:** a wall tile beside a road with an engineer post on it, taken to 60% strength. Within **3 months**
    (`3 * TICKS_PER_MONTH`) it is back to full, and `wallStage` is 0 again. The model follows from the stage (task 8).
  - A tile with a raider striking it keeps its damage while the engineer passes.
  - A tile more than `SERVICE_RADIUS` from any road the engineer walks is not mended.
  - An old walker with no `mend` loads.
- **Check:** `pnpm test`, golden green (open towns have no damage, so engineers behave as before).
- **Size:** medium.

### Task 7. The balance run after the change, and the final numbers (A11, A-14)
- **Files:** `tests/sim/walls-balance.test.ts`, `src/sim/walls.ts` (constants only),
  `docs/scope/vikings-balance.md`, `docs/scope/vikings-requirements.md`.
- **Steps:**
  1. Run task 1's table again on the changed code.
  2. Change `WALL_HP`, `GATE_HP` and `ASSAULT_PER_TILE` until the rules below hold. Do not change `bandBonus`,
     `Level.war`, the spawn scan or the raid timetable.
  3. Turn the rules into assertions in `walls-balance.test.ts`, with the numbers measured.
- **Accepted when:**
  - for every level with a closed ring and towers, buildings sacked after ≤ before;
  - the open-town golden is identical, which is the "no walls loses the same" rule;
  - with a closed ring and no towers, every level has at least one breach in ten years (A12);
  - war rungs still lose more than peace rungs (`ladder-run.test.ts` pins stay green);
  - `bandBonus` is still Vipasca 4, Bracara 6, Hedeby 5, Jorvik 13, Qabtil 2 (an assertion in this file);
  - every win-proof test from PR #18 passes (the whole suite).
- **Output:** the before and after table under A-14 in `vikings-requirements.md`, and the reasoning in
  `vikings-balance.md`.
- **Size:** medium.

### Task 8. Damage stages on the map (A-16, principle 2). Can run in parallel with tasks 3 to 7 once task 2 is in.
- **Files:** `src/render/models.ts`, `src/render/norsePieces.ts`.
- **Steps (D7, option a):**
  - **Roman wall:** `wallPost1` has two merlons gone and a dark crack box down one face. `wallPost2` is lower
    (0.4 high), leans about 8° and has three rubble boxes at its foot. `wallArm1` is notched. At stage 2 the wall draws
    no arm towards the broken post's neighbours, so a broken tile visibly gapes.
  - **Roman gate:** `gate1` has a missing crenel and the doors hang askew. `gate2` has one tower cut down and no
    doors.
  - **Norse:** `wallPostN1` has two stakes leaning. `wallPostN2` has stakes snapped short and splinters at the foot.
    `gateN1` and `gateN2` follow the same pattern, and at stage 2 the turf roof (`gateRoofN`) slides.
  - `pieceFor(norse, name, stage)` returns `${name}${norse ? 'N' : ''}${stage || ''}`. Give the stage pieces a
    small instance count (256).
  - Add `Σ (i + 1) × stage` over the tiles in `wallDamage` to `sig`, so the pieces are rebuilt only when a stage
    changes.
- **Test:** `tests/sim/walls.test.ts` already covers `wallStage` (task 2). Add a render-free test that
  `pieceFor(false, 'wallPost', 2) === 'wallPost2'` and `pieceFor(true, 'gate', 1) === 'gateN1'`.
- **Check:** in the sandbox (`?sandbox`, never the owner's tab), set `wallDamage` from the console for one wall and
  one gate at each stage, for a Rome level and a Norse level. Take screenshots of each.
- **Size:** medium.

### Task 9. Raiders strike the wall, dust flies, scaffolding goes up (principle 2). Can run in parallel with task 8.
- **Files:** `src/render/walkersView.ts`, `src/render/activity.ts`.
- **Steps:**
  - A raider with an empty path and a barrier as his `prey` gets `foe` set to that tile's centre, which reuses the
    soldier's strike pose.
  - For each tile that `underAttack` reports, `activity.ts` puts out a puff every few frames: grey dust for stone,
    brown splinters for a Norse town.
  - An engineer with `w.work` and `w.mend` gets the scaffolding piece on the side of that tile facing him, as for a
    building.
- **Check:** in the sandbox, a band at a closed ring, with screenshots on a desktop and on a 360×740 phone.
- **Size:** small.

### Task 10. A card for a wall or gate tile (principles 3 and 5)
- **Files:** `src/ui/hud.ts`, `src/ui/hud.css`, `src/ui/strings.ts`.
- **Steps:** Tapping or clicking a wall or gate tile, which opens nothing today, opens a short card built from
  `strings.ts` through `textOf(s.civ)`:
  - the name (wall or palisade, gate or gatehouse);
  - the strength as a percentage, red at or below 33%;
  - the stage name: "Whole", "Cracked" (in the North, "Splintered"), "Broken";
  - the remedy: "An engineer mends walls within two tiles of his road", with the Norse word for the worker
    (Wright);
  - "Under attack" while `underAttack` is true.
  It reuses the existing card styles, scrolls if needed, and adds no top-bar button.
- **Test:** a pure function `wallCard(s, i): string[]` in `src/ui/`, with a unit test for the lines at full, 50% and
  20% strength, Roman and Norse.
- **Check:** in the sandbox, on desktop and on a phone upright and on its side.
- **Size:** small.

### Task 11. The warning's damage line (A9, second line). Only if the raid-warning slice has not done it.
- **Files:** `src/ui/raidwarn.ts`, `src/ui/strings.ts`.
- **Steps:** once `exposure(s).exposed === 0`, and some wall or gate tile has a stage of 1 or more, the line names the
  engineer or wright.
- **Test:** a unit test in the raid-warning slice's test file.
- **Size:** small.

### Task 12. Final checks
- `pnpm test` (the whole suite, golden included) and `pnpm build`, both clean.
- In the sandbox: a closed ring that holds, the band at one point, the three stages, the breach, the repair with
  scaffolding, and the card, on desktop and on a phone upright and on its side.
- The report says what was seen in the sandbox and what is covered by tests only.

### Order and what can run in parallel
`0 → 1 → 2 → 3 → 4 → 6 → 7 → 12`. Task 5 can go any time after 2. Tasks 8, 9 and 10 can go any time after 2, in
parallel with the sim work, because they only read `wallStage` and `underAttack` (`underAttack` arrives with task 4).
Task 11 waits for the raid-warning slice.

## 5. Coverage of the acceptance criteria

| Criterion | Task | | Criterion | Task |
|---|---|---|---|---|
| A-1 | 4 | | A-9 | 5 |
| A-2 | 0, 4 | | A-10, A-11, A-12 | raid-warning slice (Alan Kay) |
| A-3 | 4 (sim part); raid-warning slice (warning part) | | A-13 | 4, 7 |
| A-4 | 4 | | A-14 | 1, 7 |
| A-5 | 3 | | A-15 | 2 |
| A-6 | 3 | | A-16 | 2, 8 |
| A-7 | 3 | | A6, "never lost to wear" | 6 (walls do not wear; nothing changes that) |
| A-8 | 6 | | A14, deterministic | 4 (A-4 runs twice), 0 |

## 6. Risks

| Risk | Likelihood | Impact | Answer |
|---|---|---|---|
| A change leaks into how an open town plays, for example by touching the building search in `hunt()` or the order of `s.raiders` | Medium | High: every level's balance and the PR #18 proofs move | Task 0's exact golden, made before any change and run at every commit. Only the barrier branch is edited. |
| `tenYears` cannot set up a town on some Rome maps, so a level has no before/after numbers | Medium | Medium | Task 0 has the fallback town, and every level that falls back is named in the table. |
| Walls make war levels too easy (closed ring plus towers means nothing lost) | Medium | Medium: the war rungs lose their bite | Task 7 asserts war > peace and that unguarded rings fall. The levers are only `WALL_HP`, `GATE_HP` and `ASSAULT_PER_TILE`. |
| An engineer makes a ring with no towers last forever | High without D6 | High: breaks A12 and A-13 | No mending under attack (D6), with its own test in task 6. |
| Bands from two sides choose an attack point that half of them cannot reach | Low | Low: raiders mill about | `pickBreach` only follows an attack point it can reach a tile beside; otherwise it picks its own. Tested with a two-side level in task 4. |
| A role cannot pass a gate (A-9) | Unknown until task 5 | Medium | Tests come first. Each failing role is fixed alone, with `passableToFriends`. |
| The PO does not accept D7 (art in TypeScript, not Blender) | Low | Medium: task 8 becomes a large art slice | Ask before task 8 starts. The sim does not depend on it. |
| The raid-warning slice is late, or changes `exposure.ts` | Medium | Low | Tasks 1 and 4 need `exposure()`, plus an exported `outside()` flood. Either base this branch on `office/vikings-raidwarn`, or wait for its merge. Do not write a second flood. |
| The pieces are rebuilt every tick while a band strikes | Low | Medium on phones | `sig` changes only when a stage changes (three times per tile at most). Dust lives in `activity.ts`, which is drawn every frame already. |

## 7. Open questions

- **A-Q1 (owner): do raiders prefer gates?** This plan assumes the nearest wall or gate tile. If the answer is yes,
  only `pickBreach` step 3 and its test change.
- **A-Q2:** can an engineer restore a fallen gate? Assumed no: the player rebuilds it at the build cost. Nothing
  here depends on the answer.
- **D7 (PO):** may the damage stages be TypeScript geometry, as the walls are today, instead of Blender models?
  Recommended yes. This blocks task 8 only.
- **For Alan Kay:** please export the outside flood from `exposure.ts` (`outside(s): Uint8Array`). Tasks 1 and 4 need
  it, so the reachability check exists in one place only.
