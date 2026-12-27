# Saved-games page, soldiers under command, larger maps

Request (the owner, 2026-12-27): the home screen shows only the latest saved game of each civilization, and a page reached
from a menu there shows them all; when raiders attack, the player commands soldiers one by one, as in Augustus, and the
speed drops at once to 1×, free to be changed; level maps are larger.

Three independent parts, one branch, one pull request, in this order: **maps** (every tile number changes, so it goes
first), **home**, **battle**. Test first in `src/sim/` and `src/save/`. Commit after each task with the suite and build green.

## Acceptance criteria

| # | Criterion |
|---|---|
| M1 | Every level is 90 by 90. Its old 60 by 60 land is inside it, tile for tile. |
| M2 | A town saved at 60 by 60 loads with everything in its place, the new land round it, and its entry road joined to the map's edge. It plays on. |
| M3 | On every level at least 40% of the new land is grass or fertile, and at least 4% is fertile (mountain and Brattahlíð: 25% and 1%). |
| M4 | Raiders reach the town from every edge the level names; ships still reach a dock. |
| H1 | Home shows at most one saved game for each civilization: the one saved last. |
| H2 | A menu on the home page opens "Saved games", which lists every one, newest first, grouped by civilization. Back and Escape return. |
| H3 | Starting a level that has a saved town still asks before replacing it, even when that town is not shown on home. |
| B1 | The moment a band arrives, a speed of 3× or 10× becomes 1×. The player may change it at once, and it is not forced again until another band arrives. |
| B2 | During an attack one soldier can be picked and sent to a tile or against a raider; the others do not move. |
| B3 | Several soldiers, or a whole cohort, can be picked and sent together, each to his own tile. |
| B4 | When the attack is over, the men return to their standard, or to the fort if there is none. |
| B5 | A town whose player gives no such orders fights exactly as before. |
| A1 | All of it works by finger on a phone upright (360 by 740) and on its side, and by mouse and keyboard. |

## Decisions taken

- **"Individually, as in Augustus".** Augustus commands a legion at a time. This plan gives single soldiers and keeps the
  whole cohort one tap away, so both readings are covered.
- **Speed after the battle** stays where the player left it. It is not raised again for them.
- **Single-man orders last for the attack.** Between attacks the standard and the battle order rule, as today. So they need
  no 20-tile limit: any place he can walk to will do.
- **"Latest"** means saved last. Opening a town saves it, so it is also the last one played. A time was never stored, so old saves
  sort as: the town in `viriato.last` first, then the highest rung.
- Not included: deleting or naming saves, several saves for one level, drag-a-box selection.

---

# Part 1: larger maps

See `docs/decisions/0003-larger-maps-around-the-old-land.md`.

## Task 1.1 The larger map, core unchanged (large: it cannot be split and stay green)

**Files:** `src/sim/types.ts`, `src/sim/maps/*.ts`, `src/sim/levels.ts`; tests `tests/sim/maps.test.ts`, `new-levels.test.ts`,
`levels.test.ts`, `valley.test.ts`, and others holding a literal 60.

**Interfaces**
- `types.ts`: `MAP_SIZE = 90`, `CORE_SIZE = 60`.
- `maps/kit.ts`: `type Core = { x: number; y: number }`. `paintMap(core, at)` calls `at(x - core.x, y - core.y)`.
  `meadow` and `meadowAt` take `core` and go on speaking in core coordinates. `coast` uses `CORE_SIZE - 1`, not `MAP_SIZE - 1`.
- `Level.core?: Core` (missing: 0,0). `Level.tiles(core: Core): number[]`, and every generator takes `core`.
- `levels.ts`: `coreOf(level)`, `entryAt(level): Entry` (the entry on the new map's edge) and `entryRoad(level): number[]`
  (tiles from that edge to the sixth tile inside the core). `Level.entry`, rubble and the exported gap and pass lists stay in core
  coordinates; `createLevel` translates them.

| Core at | Levels |
|---|---|
| (0, 30) | estuary, mirobriga, aeminium, tarentum, aquileia, ribe, tagus, qabtil, brattahlid |
| (15, 30) | balsa |
| (30, 0) | fjord, kaupang, dyflin, syracusae |
| (0, 0) | all others |

**Steps**
1. In `maps.test.ts`, "existing maps are unchanged" hashes the **core crop**. The ten recorded hashes stay as they are. Add the
   other levels, with hashes taken from `main` before any change. See it fail.
2. Make the change. Direct uses of `idx` or `MAP_SIZE` inside generators need the core: `valley.ts` (springs, meadow),
   `hedeby.ts` (gaps now run to the new edge), `birka.ts` (`MAP_SIZE - 4` is 56).
3. Clear `entryRoad` and one tile either side to grass, then lay it. `Land.river` is read by the renderer in map coordinates:
   shift it once in `levels.ts` (`{ x: r(y - core.y).x + core.x, half }`).
4. New ground is poor on some levels (fertile share of the rim today: plain, vipasca, mirobriga, kaupang, birka, dyflin,
   brattahlid 0%; mountain 1%). Add to `kit.ts` a `rim(tiles, core, seed, { fertile, rock })` that turns **grass outside the
   core** to soil, with ore where the level has mines, in patches. Test M3. Do not touch the core.
5. Move tests from literal 60, 59 and 3600 to `MAP_SIZE`, `idx` or `coreOf`. A test naming places on a level whose core moved
   adds the core. Never loosen an assertion.
6. Records of long runs (`raid-golden.json`, `main-a88bb64-golden.json`, digests in slavery-qa, thralls-qa, troops-qa, voyage-compat,
   gods-golden, phase2-qa) change because raiders walk further and tile numbers feed hashes. Write each again only
   after confirming that is the cause, and say so in the commit.
7. Levels that are won by the governor in tests (`win-*.test.ts`) must still be won. If one is not, find out why: the governor
   placing on new land is a test matter; a harder level is a balance matter to report, not to hide.

**Check:** `pnpm test && pnpm build`. The core hashes pass unaltered.

## Task 1.2 Old saves move onto the larger map (medium)

**Files:** create `src/save/grow.ts`; change `src/save/save.ts`; test `tests/save/grow.test.ts`.

**Interface:** `growMap(data: Record<string, unknown>, level: Level): void`, called in `loadGame` after the version check and
**before** `valid`, only when `tiles` and `occ` both have 3,600 entries. Any other length is still 'corrupt'.

What moves, with `from = y * 60 + x` and `to = (y + core.y) * 90 + x + core.x`:

| Where | What |
|---|---|
| state | `tiles`, `occ` (core copied from the save, rim from `level.tiles`), `entry` |
| tile lists | `rubble`, `blocks`, `pipes`, `gates` |
| keyed by tile | `passes`, `wallDamage` |
| x and y | `buildings`, `walkers`, `raiders`, `ships`, `voyages`, `ruins`, `troops[].men[]` |
| paths | `path` of walkers, raiders, ships, voyages, men |
| single tiles | walkers `prev`, `seen`, `mend`; raiders `prey`; troops `standard` (null stays null, -1 stays -1) |

`site`, `target`, `home`, `shed`, `dock` and `fort` are building ids: leave them. The save is not yet validated, so skip anything that is
not the expected type and never throw.
The entry moves to `entryAt(level)` and the road is laid from there to the old entry, clearing water, rock and forest in the rim only.

**Tests**
- A 60 by 60 Valley and a Balsa save (core moved both ways): each building stands at its place plus the core, `occ` under it holds its id,
  the old entry reaches the new one by `roadPath`, two years play without throwing, and settlers arrive.
- One of each row in the table lands on the right tile.
- Every file in `tests/fixtures/` that is a save loads, including the voyages at sea, and the ship finishes her voyage.
- Damaged: `path: 'x'`, `troops: [null]`, no `entry`. No throw; today's result.
- The first `saveGame` over a 60 by 60 slot copies the old text to `slotKey(level) + '.before90'`, once only; if that copy fails, the save still goes ahead.
- A 90 by 90 save is not changed; saving and loading a grown town twice gives the same town.

**Check:** `pnpm vitest run tests/save`.

## Task 1.3 Draw and play the larger map (medium)

**Files:** `src/render/cameras.ts`, `scene.ts`, `models.ts`, `walkersView.ts`; test `tests/cameras.test.ts`.

- `cameras.ts`: the opening view is a literal (14, 30). `Rig.reset(at?)` takes the look-at point; `main.ts` passes the entry plus 14
  tiles inwards. `MAX_DISTANCE` 90 becomes `MAP_SIZE * 1.5`.
- `scene.ts`: the distant ground (`x0 = -170`, 160 cells of 2.5) is centred on the old map. Centre it on `MAP_SIZE / 2`.
- `models.ts`: fixed limits for tile pieces. Raise in step with the land: pipes 2048 to 4608, posts 1024 to 2304, arms 4096 to 9216,
  gates and blockers 64 to 144, joins and bridges 256 to 576. `walkersView.ts` `CAPACITY` 256 to 512.
- Measure and report: time for 10,000 ticks of the sandbox and of a grown ten-year town, before and after, and frame time in the browser
  with a phone profile at 4× slowdown. **Limit: no worse than 1.5 times before for ticks, and 30 frames a second on the phone profile.**
  Over it: first reuse floods within a tick, then lower the size to 80 (one constant plus the core table) and say so.

**Check:** in `?sandbox`, zoom right out in both views, pan to all four edges, and look at a coast and a river running off the map
(`?look=balsa`, `?look=fjord`, `?look=estuary`).

---

# Part 2: home and saved games

## Task 2.1 Know when each town was saved (small)

**Files:** `src/save/save.ts`; test `tests/save/save.test.ts`.

- `SAVED_AT_KEY = 'viriato.savedAt'`: a record of level id to milliseconds. `saveGame(s, store?, now = Date.now())` writes it last; a failure to
  write it does not make the save fail. `clearSave` removes the level's entry.
- `SavedGame` gains `at: number | null`. A damaged record, or an entry that is not a finite number above zero, reads as null.
- `savedGames()` sorts by: `at` descending, nulls last; among nulls the `LAST_KEY` town, then the higher `step`. (`main.ts` shows the first readable one
  behind the page; that still holds.)
- `latestByCiv(saved: SavedGame[]): SavedGame[]`: the first readable town of each civilization, or its first unreadable one when it has no other. Keeps the order.

**Tests:** newest first; two Roman towns and one Norse give two; old saves without times; damaged newest with a readable older one gives the readable one; damaged
record; storage full on the last write.

## Task 2.2 The menu and the page (medium)

**Files:** `src/ui/home.ts`, `src/ui/home.css`, `src/ui/strings.ts`; test `tests/home-ui.test.ts`.

```
            VIRIATO                              VIRIATO
   [ Play ]  [ Saved games (7) ]        [ Play ]  [ Saved games (7) ]
 Continue                               Saved games
  Lusitania  Balsa ...    [Continue]     Lusitania
  Vikings    Kaupang ...  [Continue]       Level 5: Balsa ... 27 Dec 2026  [Continue]
 Campaign ...                              Level 3: The Plain ...          [Continue]
                                          Vikings ...
```

- A `nav` under the title with two buttons and `aria-current="page"` on the open one. `show()` always opens Play.
- Play: the section is headed "Continue" and holds `latestByCiv`, each row naming its civilization. Without saves it keeps today's lines.
- Saved games: groups in the order of `playableCivs()`, empty groups left out, each row as today plus the date saved
  (`toLocaleDateString`; nothing when unknown). Move `savedSection`'s row into one function used by both pages.
- Changing page moves focus to its heading and scrolls to the top. Escape first withdraws a pending "Replace saved town", then goes back to Play.
- **Trap (H3):** `campaign(new Set(saved...))` must keep receiving **all** saves, not the shortened list.

**Tests:** H1, H2 and H3 each, plus: none saved, storage off, one unreadable.

---

# Part 3: soldiers under command

## Task 3.1 Orders for single men (large in care, medium in size)

**Files:** `src/sim/types.ts`, create `src/sim/battle.ts`, change `src/sim/troops.ts`, `src/save/save.ts`; test `tests/sim/battle-control.test.ts`.

**Interfaces**
- `Soldier` gains `post?: number` (a tile to hold) and `foe?: number` (a raider's id). Never both. Missing means today's rules.
- `canCommand(s, m: Soldier): boolean`: an attack is on, the fort is staffed, and he is 'out', or 'home' with `hp >= SOLDIER_HP - 2`.
- `sendMen(s, men: Soldier[], tile: number): Sent` and `attackWith(s, men: Soldier[], raider: number): Sent`, where
  `type Sent = { ok: true; sent: number } | { ok: false; why: StandardRefusal | 'hurt' | 'over' }`.
- `releaseMen(s, men)`: clear both, and walk him by `wayTo` to the standard, or by `headHome` without one. Do not merely empty
  `path`: the camp code then sets a single far tile as his path, and he would walk through walls.

**Rules in `stepTroops`**
1. No raiders left: release every man with an order.
2. A man at home with an order leaves by the gate nearest his goal, one man a fort each `FILE_TICKS`, as today.
3. A man with a `post` walks there and stands. `sendMen` gives each man his own tile: the open ones nearest the tile chosen, found by one flood. If his post is built over he is released.
4. A man with a `foe` finds his way again every `PURSUE_TICKS = 10` while further than `MELEE_RANGE`. Raider dead or gone: he holds the tile he is on.
5. `fight`: his `foe` when in reach, else the nearest, as now.
6. Wounded, recalled, orphaned, fort without crew, or a standard newly set for his cohort: the order is cleared. A battle order (shields, spears, horns) stays and still counts.

**Save:** drop a `post` that is not a whole tile on the map, and a `foe` that names no raider. `grow.ts` moves `post`.

**Tests:** B2 (one goes, the other eleven keep their places), B3 (twelve sent to one tile stand on twelve), B4 with and without a standard and with a wall between,
B5 (existing `troops*.test.ts` and `battle-orders.test.ts` pass untouched), each rule above, and refusals: water, rock, cut off, hurt, no raiders.

## Task 3.2 Down to 1× when a band arrives (small)

**Files:** `src/loop.ts`, `src/main.ts`; test `tests/loop.test.ts`.

- `newestRaider(s): number` (highest raider id, 0 if none) and `alarmSpeed(before: number, after: number, speed)`: 1 when `after > before` and `speed > 1`, else `speed`.
- In `tick`, compare around each `step`. When the speed drops, set `carry = 0` and **leave the loop**, so the ticks left over from 10× are not run. Update the HUD at once.
- Not on loading a town already under attack: nothing is compared across a load.

**Tests:** B1: 10× to 1×; 1× and pause untouched; raised again by the player it stays up; a second band lowers it again.

## Task 3.3 Pick and send (medium)

**Files:** create `src/input/battle.ts`, `src/ui/battlebar.ts`, `src/render/battleMarks.ts`; change `src/main.ts`, `src/render/walkersView.ts`,
`src/ui/hud.ts`, `hud.css`, `strings.ts`; tests `tests/input/battle.test.ts`, `tests/battlebar-ui.test.ts`.

- `createSelection()` in `input/battle.ts` holds the `Soldier` objects themselves (they have no id, and their place in the list changes when one falls).
  `toggle(m)`, `pickCohort(t)`, `clear()`, `prune(s)`, `men`. Prune each frame, and clear on `adopt`, on home and when the attack ends.
- `nearestFigure(points: { x; y }[], x, y, reach): number`: pure; `main.ts` projects the figures. Reach 24 px by touch, 14 by mouse.
- **A tap during an attack**, after the standard and the build tool have had their turn, and not in street view:
  1. on a soldier: he joins or leaves the selection;
  2. with men picked, on a raider: attack; on ground: go there. Then the selection clears, ready for the next man;
  3. otherwise as today (cards).
  A refusal shows its reason as a toast and keeps the selection.
- **Battle bar**, only while raiders are on the map and a fort has men: the count of raiders, a chip for each cohort, and for the open cohort a scrolling row with a
  button for each man showing his health and whether he is in the fort, on the field or hurt. The row is how a finger picks one man from a
  crowd, or one still inside. Also "All" and "Clear". Picking there puts the build tool away.
- Place it where `.confirm` sits, above the build strip on a phone. It hides while a card, the hint or the confirm bar is open. Buttons at least 44 px. Nothing goes in the top bar.
- Escape clears the selection before anything else it does on the map.
- **Seen on the map:** a ring under each picked man, green to red by health; a small flag on each `post`; a ring under a raider being hunted. Share the position
  worked out in `walkersView.ts` so rings do not slide off the men. A man with a `foe` faces him.
- `strings.ts`: bar labels, refusals 'hurt' and 'over', and the fort's help text.

**Check:** `?sandbox` (a band comes at tick 600): pick one man, send him, attack with another, send a cohort, at 1× and 10×, at 360 by 740, 740 by 360 and 1440 by 900.

---

# Last

- `CLAUDE.md`: the layout rows for `battle.ts`, `grow.ts` and the core rule ("maps are 90 by 90; a level's own coordinates are those of its 60 by 60 core").
- Smoke test by QA: home, saved games, a new town, a raid. Automation QA adds what the tasks above leave out, chiefly old saves of every level.
- Code review with attention to `grow.ts` and `releaseMen`.

## Risks

| Risk | Likelihood | Answer |
|---|---|---|
| A player's town is damaged when it is moved onto the larger map | low, but the worst outcome | Task 1.2 covers every tile-holding field; before the first write of a grown town, the untouched original is copied to `<slot>.before90` when storage allows, and never overwritten |
| Re-recorded runs hide a real change | medium | Task 1.1 step 6; the reviewer checks each |
| Slow on phones | medium | Limits in 1.3, with 80 as the fallback |
| Attacks become too easy or a level too hard | medium | Ten-year runs before and after, with no orders given; report the losses |
