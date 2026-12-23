# Vikings balance, measured against real play

Ten-year runs (`tests/sim/dyflin-run.ts`): a town built on the level's own ground the way a player would, with a road, houses,
markets, stores, the Norse workshop chain, a trading post and a dock, silver bought from the sea towns, and no goods put in
any warehouse by hand. Houses get their services (water, shrine, baths...) monthly, not their goods. Committed checks:
`dyflin-real`, `vikings-balance`, `warehouse-room`, `norse-prices`, `ships-load-order` in `tests/sim/`.

## 1. Jarl's Hall on Dyflin

Why the real chain "delivered almost nothing": a warehouse holds 320 units of *everything*, and nothing capped one good. Timber, ore,
wool, honey and soapstone, which little buys, filled all three stores, so the stone carvers' ware had nowhere to go; every house
above level 4 needs ware, so the houses fell and then took no cloth or mead either (sellers serve only houses near that level).

| | before (origin/main) | after |
|---|---|---|
| Houses out of ware, mean of 24 (calm, no hall) | 18 | 10 |
| Mean house level (calm) | 4.25 | 4.56 |
| People at ten years (calm) | 528 | 572 |
| Hall finished (calm, rich) | month 23 | month 23 (stages need 22) |
| Hall cost to the ring (mean level, with vs without) | +0.05 | +0.02 (none) |
| Dyflin limit | none is set (`limit` is empty), so the only clock is the stages | unchanged |

Under raids (5 in ten years, four towers) the hall is built in 22 months and then lost to a raid; so are 6 to 7 houses with or without it.
Not measured as a fix: the hall costs 2,020 silver in stage money plus about 120 a month in wages, against Dyflin's 6,000 start; a
town as large as the test one cannot be paid for from the start funds, so the test runs on 1e7 to isolate goods.

## 2. Norse partner numbers

Net of what was bought, ten years, each level selling its own cloth, ware, mead, brooches, wool, arms, buying silver and iron:

| Level | before | after (silver 8 to 5) |
|---|---|---|
| Birka | +1,528 | +2,428 |
| Dyflin | +1,408 | +2,596 |
| Jorvik | +2,580 | +3,840 |
| Fjord, Ribe, Kaupang, Hedeby | +2,624, +416 (no dock) / +2,708, +660, +1,412 with a dock | same run |

Found: silver cost 12 to bring in (8 x 1.5) and a brooch, made one for one from it, sold for 9: the one workshop in either civilization
that lost money on every unit sold. Silver now 5 (cost 8). Re-export always loses a third (IMPORT_MARKUP 1.5): not changed.
Goods nobody buys on any of the seven Norse levels: furs, amber, ivory, beads (also timber and ore, silver). Route fees (250 to 500
each) take most of a level's net: Kaupang's four sea routes cost 1,650 and net 660. Not changed: for the owner to decide.

## 3. Vipasca

| Run | pool | risk peak | flights | revolts | net money |
|---|---|---|---|---|---|
| No slavery | 0 | 0 | 0 | 0 | -16.3k |
| Start pool of 16, three farms | 16 | 0 | 0 | 0 | -13.9k |
| Buys full yearly allowance (28), three farms | 44 to 128 | 100 | 7 | 0 | -45.9k (31.6k of it bought people) |
| Same, six farms | 44 to 156 | 100 | 6 | 0 | -48.1k |

The start holds: risk 0 for ten years with farms; 34 at year ten with no farms; 57 in an 8-house town with no farms (never at 70).
The 600 stocked granary does not last a year once the markets draw on it. No numbers changed.

## 4. Gods

| Run (ten years, Fjord) | strikes | months a god angry | cost |
|---|---|---|---|
| No worship | 66 (19, 19, 19, 9 Njord) | 115 of 115 each | 82 blighted building-months; money, people, ruins as with wrath off |
| 2 groves per god | 16 | 11 to 84 | 6 |
| 2 groves + small yearly festival | 10 | 8 to 61 | 0 |
| 4 groves + a hof each + small festival | 0 | 2 and 59 | 0 |

Warned once (mood 30), first strike at least 6 months later, then every 6 months while the god stays at 15 or less. The warning
names the grove and the festival, not the hof. Wrath costs less than worship: the groves and festivals cost 5k to 9k more over ten
years than being struck. No numbers changed.


## Walls hold: before

Measured 2026-12-23 on the code before walls held raiders (tests/sim/walled-run.ts, `WALLS_TABLE=file pnpm vitest run walls-balance`).
The town is the ten-year town of `ladder-run.ts` (twenty lived-in houses, two markets, two warehouses, an engineer, a prefect, two
watchtowers rebuilt when lost), with a wall ring two tiles outside its buildings, a gate where the long road crosses it, forest on
the line levelled. "no towers" is the same town without its watchtowers. Today a band breaks one wall tile in 150 ticks and walks
in; "walls lost" counts the tiles it broke. "sacked" is buildings (not wall tiles) razed by raiders. Vipasca's ring cannot be closed
(rock and the map edge leave a way round), so it stays open and is reported as such.

| level | defence | ring | raids | slain | sacked | houses lost | walls lost | gates lost | status |
|---|---|---|---|---|---|---|---|---|---|
| valley | two towers | closed | 6 | 33 | 9 | 9 | 1 | 0 | playing |
| valley | no towers | closed | 4 | 0 | 18 | 18 | 1 | 0 | playing |
| estuary | two towers | closed | 4 | 18 | 0 | 0 | 1 | 0 | playing |
| estuary | no towers | closed | 4 | 0 | 7 | 7 | 1 | 0 | playing |
| plain | two towers | closed | 6 | 31 | 9 | 9 | 1 | 0 | playing |
| plain | no towers | closed | 6 | 0 | 5 | 2 | 1 | 0 | playing |
| mountain | two towers | closed | 10 | 62 | 9 | 9 | 2 | 0 | playing |
| mountain | no towers | closed | 4 | 0 | 18 | 18 | 1 | 0 | playing |
| mirobriga | two towers | closed | 3 | 7 | 6 | 19 | 2 | 0 | playing |
| mirobriga | no towers | closed | 3 | 0 | 4 | 20 | 1 | 0 | playing |
| balsa | two towers | closed | 4 | 13 | 11 | 11 | 2 | 0 | playing |
| balsa | no towers | closed | 4 | 0 | 18 | 18 | 2 | 0 | playing |
| vipasca | two towers | OPEN | 11 | 103 | 2 | 0 | 0 | 0 | playing |
| vipasca | no towers | OPEN | 11 | 0 | 3 | 0 | 0 | 0 | playing |
| aeminium | two towers | closed | 5 | 13 | 12 | 12 | 2 | 0 | playing |
| aeminium | no towers | closed | 4 | 0 | 18 | 18 | 2 | 0 | playing |
| bracara | two towers | closed | 9 | 107 | 2 | 3 | 1 | 0 | playing |
| bracara | no towers | closed | 9 | 0 | 6 | 3 | 1 | 0 | playing |
| emerita | two towers | closed | 7 | 33 | 9 | 9 | 1 | 0 | playing |
| emerita | no towers | closed | 7 | 0 | 7 | 7 | 1 | 0 | playing |
| fjord | two towers | closed | 6 | 33 | 0 | 0 | 1 | 0 | playing |
| fjord | no towers | closed | 6 | 0 | 9 | 7 | 1 | 0 | playing |
| ribe | two towers | closed | 4 | 13 | 0 | 0 | 2 | 0 | playing |
| ribe | no towers | closed | 4 | 0 | 18 | 18 | 1 | 0 | playing |
| kaupang | two towers | closed | 6 | 31 | 0 | 0 | 1 | 0 | playing |
| kaupang | no towers | closed | 6 | 0 | 9 | 7 | 1 | 0 | playing |
| hedeby | two towers | closed | 10 | 105 | 0 | 0 | 1 | 0 | playing |
| hedeby | no towers | closed | 10 | 0 | 4 | 4 | 1 | 0 | playing |
| birka | two towers | closed | 6 | 31 | 0 | 0 | 2 | 0 | playing |
| birka | no towers | closed | 6 | 0 | 8 | 7 | 1 | 0 | playing |
| dyflin | two towers | closed | 5 | 25 | 9 | 9 | 1 | 0 | playing |
| dyflin | no towers | closed | 5 | 0 | 8 | 7 | 1 | 0 | playing |
| jorvik | two towers | closed | 9 | 171 | 5 | 2 | 1 | 0 | playing |
| jorvik | no towers | closed | 2 | 0 | 20 | 20 | 1 | 0 | playing |
| tagus | two towers | closed | 4 | 18 | 0 | 0 | 1 | 0 | playing |
| tagus | no towers | closed | 4 | 0 | 4 | 4 | 1 | 0 | playing |
| qabtil | two towers | closed | 11 | 101 | 12 | 12 | 2 | 0 | playing |
| qabtil | no towers | closed | 4 | 0 | 20 | 20 | 2 | 0 | playing |


## Walls hold: after

Measured 2026-12-23 on the code where walls hold raiders (`WALL_HP` 600, `GATE_HP` 400, six raiders at most to a tile; same
town and same table as "before"; `pnpm vitest run walls-balance --reporter=verbose` prints it). Raiders go for the nearest
gate they can reach, else the nearest wall; every raider at a tile takes one point a tick off it (two in Bandua's wrath); a band
of three breaks a wall tile in 200 ticks and a gate in 133, a band of six in 100 and 67. Engineers mend damaged tiles within two
tiles of their road, never one raiders are at; nothing rebuilds a fallen gate or wall, so in these runs a breach is permanent,
as it was before.

| level | defence | ring | raids | slain | sacked | houses lost | walls lost | gates lost | status |
| valley | two towers | closed | 6 | 15 | 0 | 0 | 0 | 1 | playing |
| valley | no towers | closed | 4 | 0 | 18 | 18 | 0 | 1 | playing |
| estuary | two towers | closed | 4 | 7 | 0 | 0 | 0 | 1 | playing |
| estuary | no towers | closed | 4 | 0 | 0 | 0 | 0 | 1 | playing |
| plain | two towers | closed | 6 | 14 | 0 | 0 | 0 | 1 | playing |
| plain | no towers | closed | 6 | 0 | 3 | 0 | 0 | 1 | playing |
| mountain | two towers | closed | 10 | 51 | 14 | 14 | 0 | 1 | playing |
| mountain | no towers | closed | 4 | 0 | 18 | 18 | 0 | 1 | playing |
| mirobriga | two towers | closed | 3 | 5 | 9 | 19 | 0 | 1 | playing |
| mirobriga | no towers | closed | 3 | 0 | 16 | 20 | 0 | 1 | playing |
| balsa | two towers | closed | 4 | 13 | 11 | 11 | 0 | 1 | playing |
| balsa | no towers | closed | 4 | 0 | 20 | 19 | 0 | 1 | playing |
| vipasca | two towers | OPEN | 11 | 103 | 2 | 0 | 0 | 0 | playing |
| vipasca | no towers | OPEN | 11 | 0 | 3 | 0 | 0 | 0 | playing |
| aeminium | two towers | closed | 5 | 11 | 1 | 0 | 0 | 1 | playing |
| aeminium | no towers | closed | 5 | 0 | 1 | 0 | 0 | 1 | playing |
| bracara | two towers | closed | 9 | 73 | 1 | 3 | 2 | 1 | playing |
| bracara | no towers | closed | 3 | 0 | 20 | 20 | 2 | 1 | playing |
| emerita | two towers | closed | 7 | 19 | 0 | 0 | 0 | 1 | playing |
| emerita | no towers | closed | 4 | 0 | 18 | 18 | 0 | 1 | playing |
| fjord | two towers | closed | 6 | 15 | 0 | 0 | 0 | 1 | playing |
| fjord | no towers | closed | 4 | 0 | 18 | 18 | 0 | 1 | playing |
| ribe | two towers | closed | 4 | 8 | 0 | 0 | 0 | 1 | playing |
| ribe | no towers | closed | 4 | 0 | 18 | 18 | 0 | 1 | playing |
| kaupang | two towers | closed | 6 | 14 | 0 | 0 | 0 | 1 | playing |
| kaupang | no towers | closed | 4 | 0 | 21 | 20 | 0 | 1 | playing |
| hedeby | two towers | closed | 10 | 77 | 0 | 0 | 2 | 1 | playing |
| hedeby | no towers | closed | 10 | 0 | 0 | 0 | 2 | 1 | playing |
| birka | two towers | closed | 6 | 17 | 0 | 0 | 0 | 1 | playing |
| birka | no towers | closed | 6 | 0 | 0 | 0 | 0 | 1 | playing |
| dyflin | two towers | closed | 5 | 8 | 2 | 0 | 0 | 1 | playing |
| dyflin | no towers | closed | 4 | 0 | 18 | 18 | 0 | 1 | playing |
| jorvik | two towers | closed | 9 | 137 | 0 | 0 | 2 | 1 | playing |
| jorvik | no towers | closed | 2 | 0 | 18 | 18 | 2 | 1 | playing |
| tagus | two towers | closed | 4 | 11 | 0 | 0 | 0 | 1 | playing |
| tagus | no towers | closed | 4 | 0 | 0 | 0 | 0 | 1 | playing |
| qabtil | two towers | closed | 10 | 80 | 17 | 17 | 0 | 1 | playing |
| qabtil | no towers | closed | 3 | 0 | 18 | 18 | 0 | 1 | playing |

What the two tables say:

- **Open towns are untouched.** `tests/sim/raid-golden.test.ts` pins every level's ten-year run with no walls, and a ring with one
  tile left out, exactly as taken on `main` before this change, and passes at every commit.
- **Walls with towers: 55 buildings sacked in all, against 93 before**, across the 18 levels whose ring closes. 15 levels sack no
  more than before (valley, plain, aeminium, emerita, jorvik and dyflin fall from 9, 9, 12, 9, 5 and 9 to 0, 0, 1, 0, 0 and 2).
  **Three sack more: mountain (14, was 9), mirobriga (9, was 6) and qabtil (17, was 12).** The rule that a closed ring with towers
  never sacks more than before is therefore **not met on those three**. It does not depend on the strength of the walls: runs with
  `WALL_HP` from 150 to 3000, `GATE_HP` from 100 to 2000 and tiles of three or six give the same numbers. What decides it looks to be where
  the first breach is (seen in the Mountain run: the east gate fell in the first raid, and the houses at the end of the road were
  sacked one by one; not looked at on the other two). Raiders now go for a gate, and this town's gates stand at the two ends of its one road, so the first breach is
  at the end of the road, beside the houses; before, the nearest wall tile fell first. In a town whose watchtowers stand in the
  centre, nothing shoots the band at a gate at the edge, so any breach there costs the same, and no wall can be strong enough to
  stop it. (Choosing the nearest tile of either kind, instead of a gate first, sacks 120 in all, which is worse.) The owner's
  question about gates is in `pickBreach`, one function.
- **Walls with no towers always fall in the end** (A12): every closed ring is broken at least once in ten years, and the town is
  then sacked as before.
- **`WALL_HP` is not free to choose.** The honest governors that win Aeminium, Bracara and Emerita (PR #18's win proofs, unchanged)
  have walls across passes, and their margins are thin. At 450 points a wall tile (the plan's first value) Bracara at Fair tax
  is not won; at 525, 570 and 600 all twelve proofs hold; at 630 and above Aeminium and Emerita are not won, and 750, 900, 1200,
  1500 and 2250 each lose one or two. It is a narrow window, so `WALL_HP` stays at 600 and the gate is set at two thirds of it.
  Treat any change to it as a change to those proofs.
- `bandBonus` is as it was (Vipasca 4, Bracara 6, Hedeby 5, Jorvik 13, Qabtil 2), and asserted in `walls-balance.test.ts`.

### Why mountain, mirobriga and qabtil sack more with a ring (traced 2026-12-23, after merging main)

Traced raid by raid with a throwaway test (not kept): the same town with the old code (a ring that only delays) and the new.

- **What decides the count is where the first breach lands, not how strong the wall is.** A breach is permanent in these runs, so from the
  first raid on the ring is a hole and the town plays like an open one with the hole where the first band made it. That is why `WALL_HP` from 150 to 3000 gives
  the same numbers.
- **The old code broke the wall tile nearest where the band came on**, and in these towns that tile stood by the watchtowers (Mountain: the first
  band came on at x 15 from the south, hit the wall at x 17, four tiles from a tower, and all three died there; no house lost). The new code
  sends the band to the nearest *gate*; the gates stand at the two ends of the one road, 12 to 20 tiles from the towers (both towers sit at
  the west end). The band stands at the gate out of reach, breaks it, walks in along the road and sacks the east-end houses one by one: Mountain 3, 4 and 3
  houses in the first three raids against 0, 4 and 5 before; later raids, on a road already open, take one house each at the edge of tower reach.
  Mirobriga and Qabtil are the same: gate at the far end, east-end houses first.
- **Ruled out by experiment** (each over all 18 levels): the band stringing out or not at the breach (no change); each raider picking his own nearest tile
  with no shared point (identical to "nearest tile" below); rebuilding fallen tiles between raids (161 sacked in all, far worse, since every raid then has to
  break the unwatched gate again); a free gate guard firing on raiders within three tiles (93 in all, but chaotic: mirobriga and balsa fall; valley, estuary,
  plain, kaupang and dyflin rise, because a gate that holds the small early bands is broken in the end by a bigger one).
- **"Nearest tile of any kind" gives the old numbers exactly on 15 levels** (120 in all), but estuary, kaupang and tagus then sack 9 each where gate-first sacks 0. Neither rule is
  below the other on all 18 levels. Gate-first takes the total from 93 to 55.
- **For the owner:** a wall saves a house only when raiders stand within reach of a manned tower while they work at the breach. Which rule puts the band
  there depends on where the towers stand against the gates and against the first tile the band meets, so no wall strength and no rule of choice gives "never more than
  before" on every town; a rule that chose the breach with the towers in mind would be a cleverer raider, which is ruled out. What the player can do is put a manned tower by
  each gate. The raid warning (`wallWatched`) is satisfied by a tower reaching any one wall tile and does not say the gates are unwatched; changing that is the one change
  left that makes the defence right, and it is not made here.

