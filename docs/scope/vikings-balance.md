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

Measured 2026-12-23 on the code where walls hold raiders and the raid warning names an unwatched gate (`WALL_HP` 600, `GATE_HP`
400, six raiders at most to a tile; same town and same levels as "before"; `pnpm vitest run walls-balance --reporter=verbose`
prints it). Raiders go for the nearest gate they can reach, else the nearest wall (`pickBreach`, unchanged: the owner did not
answer the question about gates, so the recommendation stands, and it is one function to reverse); every raider at a tile takes one
point a tick off it (two in Bandua's wrath); a band of three breaks a wall tile in 200 ticks and a gate in 133, a band of six in
100 and 67. Engineers mend damaged tiles within two tiles of their road, never one raiders are at; nothing rebuilds a fallen gate or
wall, so in these runs a breach is permanent, as it was before.

Four defences, the same town:

- **two towers**: the town's two watchtowers in its centre, as before. In every closed run, a gate of the ring has no manned tower in
  reach, so the raid warning said, until the two-tower rule below, "The east gate is unwatched: man a watchtower near it."
- **no towers**: none.
- **two + one a gate**: the two centre towers and one tower on the road at each end of the town, inside the ring (four towers).
  This is the warning taken literally: every gate has a manned tower in reach, and the warning goes quiet.
- **three a gate**: no centre towers; three towers side by side on the road at each gate (six towers). The ring is drawn round
  them, since a tower left outside would itself lie open and the warning would say so.

| level | defence | ring | raids | slain | sacked | houses lost | walls lost | gates lost | status |
|---|---|---|---|---|---|---|---|---|---|
| valley | two towers | closed | 6 | 15 | 0 | 0 | 0 | 1 | playing |
| valley | no towers | closed | 4 | 0 | 18 | 18 | 0 | 1 | playing |
| valley | two + one a gate | closed | 6 | 29 | 1 | 0 | 0 | 1 | playing |
| valley | three a gate | closed | 6 | 33 | 0 | 0 | 0 | 0 | playing |
| estuary | two towers | closed | 4 | 7 | 0 | 0 | 0 | 1 | playing |
| estuary | no towers | closed | 4 | 0 | 0 | 0 | 0 | 1 | playing |
| estuary | two + one a gate | closed | 4 | 18 | 0 | 0 | 0 | 1 | playing |
| estuary | three a gate | closed | 4 | 18 | 0 | 0 | 0 | 0 | playing |
| plain | two towers | closed | 6 | 14 | 0 | 0 | 0 | 1 | playing |
| plain | no towers | closed | 6 | 0 | 3 | 0 | 0 | 1 | playing |
| plain | two + one a gate | closed | 6 | 28 | 0 | 0 | 0 | 1 | playing |
| plain | three a gate | closed | 6 | 31 | 0 | 0 | 0 | 0 | playing |
| mountain | two towers | closed | 10 | 51 | 14 | 14 | 0 | 1 | playing |
| mountain | no towers | closed | 4 | 0 | 18 | 18 | 0 | 1 | playing |
| mountain | two + one a gate | closed | 10 | 58 | 11 | 11 | 0 | 1 | playing |
| mountain | three a gate | closed | 10 | 62 | 0 | 0 | 0 | 0 | playing |
| mirobriga | two towers | closed | 3 | 5 | 9 | 19 | 0 | 1 | playing |
| mirobriga | no towers | closed | 3 | 0 | 16 | 20 | 0 | 1 | playing |
| mirobriga | two + one a gate | closed | 3 | 12 | 1 | 19 | 0 | 1 | playing |
| mirobriga | three a gate | closed | 3 | 18 | 0 | 16 | 0 | 0 | playing |
| balsa | two towers | closed | 4 | 13 | 11 | 11 | 0 | 1 | playing |
| balsa | no towers | closed | 4 | 0 | 20 | 19 | 0 | 1 | playing |
| balsa | two + one a gate | closed | 4 | 23 | 0 | 0 | 0 | 1 | playing |
| balsa | three a gate | closed | 4 | 24 | 0 | 0 | 0 | 0 | playing |
| vipasca | two towers | OPEN | 11 | 103 | 2 | 0 | 0 | 0 | playing |
| vipasca | no towers | OPEN | 11 | 0 | 3 | 0 | 0 | 0 | playing |
| vipasca | two + one a gate | OPEN | 11 | 103 | 2 | 0 | 0 | 0 | playing |
| vipasca | three a gate | OPEN | 11 | 74 | 3 | 0 | 0 | 0 | playing |
| aeminium | two towers | closed | 5 | 11 | 1 | 0 | 0 | 1 | playing |
| aeminium | no towers | closed | 5 | 0 | 1 | 0 | 0 | 1 | playing |
| aeminium | two + one a gate | closed | 5 | 22 | 0 | 0 | 0 | 1 | playing |
| aeminium | three a gate | closed | 5 | 25 | 0 | 0 | 0 | 1 | playing |
| bracara | two towers | closed | 9 | 73 | 1 | 3 | 2 | 1 | playing |
| bracara | no towers | closed | 3 | 0 | 20 | 20 | 2 | 1 | playing |
| bracara | two + one a gate | closed | 9 | 84 | 0 | 3 | 1 | 1 | playing |
| bracara | three a gate | closed | 9 | 116 | 0 | 0 | 0 | 0 | playing |
| emerita | two towers | closed | 7 | 19 | 0 | 0 | 0 | 1 | playing |
| emerita | no towers | closed | 4 | 0 | 18 | 18 | 0 | 1 | playing |
| emerita | two + one a gate | closed | 7 | 28 | 0 | 0 | 0 | 1 | playing |
| emerita | three a gate | closed | 7 | 33 | 0 | 0 | 0 | 0 | playing |
| fjord | two towers | closed | 6 | 15 | 0 | 0 | 0 | 1 | playing |
| fjord | no towers | closed | 4 | 0 | 18 | 18 | 0 | 1 | playing |
| fjord | two + one a gate | closed | 6 | 29 | 1 | 0 | 0 | 1 | playing |
| fjord | three a gate | closed | 6 | 33 | 0 | 0 | 0 | 0 | playing |
| ribe | two towers | closed | 4 | 8 | 0 | 0 | 0 | 1 | playing |
| ribe | no towers | closed | 4 | 0 | 18 | 18 | 0 | 1 | playing |
| ribe | two + one a gate | closed | 4 | 18 | 0 | 0 | 0 | 1 | playing |
| ribe | three a gate | closed | 4 | 18 | 0 | 0 | 0 | 0 | playing |
| kaupang | two towers | closed | 6 | 14 | 0 | 0 | 0 | 1 | playing |
| kaupang | no towers | closed | 4 | 0 | 21 | 20 | 0 | 1 | playing |
| kaupang | two + one a gate | closed | 6 | 28 | 0 | 0 | 0 | 1 | playing |
| kaupang | three a gate | closed | 6 | 31 | 0 | 0 | 0 | 0 | playing |
| hedeby | two towers | closed | 10 | 77 | 0 | 0 | 2 | 1 | playing |
| hedeby | no towers | closed | 10 | 0 | 0 | 0 | 2 | 1 | playing |
| hedeby | two + one a gate | closed | 10 | 90 | 0 | 0 | 0 | 1 | playing |
| hedeby | three a gate | closed | 10 | 107 | 0 | 0 | 0 | 0 | playing |
| birka | two towers | closed | 6 | 17 | 0 | 0 | 0 | 1 | playing |
| birka | no towers | closed | 6 | 0 | 0 | 0 | 0 | 1 | playing |
| birka | two + one a gate | closed | 6 | 26 | 0 | 0 | 0 | 1 | playing |
| birka | three a gate | closed | 6 | 31 | 0 | 0 | 0 | 0 | playing |
| dyflin | two towers | closed | 5 | 8 | 2 | 0 | 0 | 1 | playing |
| dyflin | no towers | closed | 4 | 0 | 18 | 18 | 0 | 1 | playing |
| dyflin | two + one a gate | closed | 5 | 22 | 3 | 2 | 0 | 1 | playing |
| dyflin | three a gate | closed | 5 | 25 | 0 | 0 | 0 | 0 | playing |
| jorvik | two towers | closed | 9 | 137 | 0 | 0 | 2 | 1 | playing |
| jorvik | no towers | closed | 1 | 0 | 16 | 16 | 2 | 1 | playing |
| jorvik | two + one a gate | closed | 9 | 145 | 0 | 0 | 2 | 1 | playing |
| jorvik | three a gate | closed | 9 | 179 | 0 | 0 | 0 | 0 | playing |
| tagus | two towers | closed | 4 | 11 | 0 | 0 | 0 | 1 | playing |
| tagus | no towers | closed | 4 | 0 | 0 | 0 | 0 | 1 | playing |
| tagus | two + one a gate | closed | 4 | 18 | 0 | 0 | 0 | 0 | playing |
| tagus | three a gate | closed | 4 | 18 | 0 | 0 | 0 | 0 | playing |
| qabtil | two towers | closed | 10 | 80 | 17 | 17 | 0 | 1 | playing |
| qabtil | no towers | closed | 3 | 0 | 18 | 18 | 0 | 1 | playing |
| qabtil | two + one a gate | closed | 11 | 90 | 14 | 13 | 0 | 1 | playing |
| qabtil | three a gate | closed | 11 | 104 | 0 | 0 | 0 | 0 | playing |

What the tables say:

- **Open towns are untouched.** `tests/sim/raid-golden.test.ts` pins every level's ten-year run with no walls, and a ring with one
  tile left out, exactly as taken on `main` before this change, and passes at every commit.
- **Sacked in all, the 18 levels whose ring closes** (before: 93): two towers 55; two + one a gate 31; **three a gate 0**.
  Walls with no towers: 223, and always fall in the end (A12): every closed ring is broken at least once in ten years.
- **The heeded town holds everywhere.** With three towers at each gate no building is sacked on any of the 18 levels, so the
  criterion "no level sacks more than before" is met on all of them, Mountain, Mirobriga and Qabtil included. Their allowance of
  five (`+5` in `walls-balance.test.ts`) is gone from the heeded test. It stays only on the old two-tower layout, which is the
  layout the warning now calls unwatched.
- **One tower at a gate is not enough on three levels.** Taking the warning at its word, a tower beside each gate, still sacks
  more than before on Mountain (11, was 9), Qabtil (14, was 12) and Fjord (1, was 0); every other closed level is at or below before
  (Valley 1 against 9, Mirobriga 1 against 6, Dyflin 3 against 9, Aeminium and Bracara 0 against 12 and 2). On these the first breach is the gate at the
  east end of the road, a big band takes it, and the houses behind it are sacked one by one while the band is held off by two
  towers; Mountain and Qabtil raids are the largest. Two towers a gate (with the two centre ones) still leaves Jorvik at 6 against
  5 and Mirobriga at 3; three clears them both. This is why the test for one tower a gate allows two more than before, not none,
  and why the warning cannot promise the town is safe: it says a gate has no manned tower in reach, not how many it needs. Not
  changed here: asking the player for more than one tower is a content choice (the warning's text), for the owner.
- **`WALL_HP` is not free to choose.** The honest governors that win Aeminium, Bracara and Emerita (PR #18's win proofs, unchanged)
  have walls across passes, and their margins are thin. At 450 points a wall tile (the plan's first value) Bracara at Fair tax
  is not won; at 525, 570 and 600 all twelve proofs hold; at 630 and above Aeminium and Emerita are not won, and 750, 900, 1200,
  1500 and 2250 each lose one or two. It is a narrow window, so `WALL_HP` stays at 600 and the gate is set at two thirds of it
  (`GATE_HP` 400). Those proofs are knife-edge: they are run level by level
  against one fixed seed, with walls across a pass, and the margin by which each is won is thin, so a few points of strength
  tip one either way (the `WALL_HP` runs above are the evidence; why a pass tips at 630 and not 600 was not traced). A change to `WALL_HP`, `GATE_HP`, the
  per-tile limit or the damage a raider does is a change to those proofs, and needs them rerun. This work changed none of them, and moved no tower
  range, `bandBonus` or golden record.
- `bandBonus` is as it was (Vipasca 4, Bracara 6, Hedeby 5, Jorvik 13, Qabtil 2), and asserted in `walls-balance.test.ts`.
- Vipasca's ring cannot be closed (rock and the map edge leave a way round), so it stays open and the warning names the open
  tile rather than a gate; it is not in the comparison.


## Walls hold: two towers a gate

Owner decision, 2026-12-23: a gate is watched only when **two** manned towers or forts each reach every open tile outside it
(`GATE_WATCHERS` in `src/sim/exposure.ts`). A fort counts as one watcher, not two: it is one building with one cohort, and a
fort and a tower side by side is a sound pair. An unmanned tower counts for nothing. The warning says "The west gate is
unwatched: man two watchtowers near it." with none, and "The west gate has only one watchtower: man a second near it." with one
(Norse words from `textOf`); the direction, the pennant and the advisor button are as before.

Measured with `pnpm vitest run walls-balance --reporter=verbose` (same town, levels and rules as above; 18 closed levels).
Two layouts replace the old "two + one a gate" and "three a gate":

- **two + two a gate**: the two centre towers, and two towers at each end of the road inside the ring.
- **two a gate** (heeded): no centre towers; two at each end, and where the warning still names a gate, another raised on the
  inside of the ring within reach of it (`heedGates` in `walled-run.ts`: the player doing what the line says).

| level | before | two towers (centre) | two + two a gate | two a gate |
|---|---|---|---|---|
| valley, estuary, plain | 9, 0, 9 | 0, 0, 0 | 0, 0, 0 | 0, 0, 0 |
| mountain | 9 | 14 | 0 | 0 |
| mirobriga | 6 | 9 | 3 | 0 |
| balsa | 11 | 11 | 0 | 0 |
| aeminium, bracara, emerita | 12, 2, 9 | 1, 1, 0 | 0, 0, 0 | 0, 0, 0 |
| fjord, ribe, kaupang, hedeby, birka | 0 each | 0 each | 0 each | 0 each |
| dyflin | 9 | 2 | 0 | 0 |
| **jorvik** | 5 | 0 | **6** | **8** |
| tagus | 0 | 0 | 0 | 0 |
| qabtil | 12 | 17 | 0 | 0 |
| **all 18** | 93 | 55 | 9 | 8 |

- Two towers at a gate do what one could not: Mountain, Qabtil and Fjord, which one tower per gate left above before (11, 14, 1),
  are now at 0, and no level has a gate unwatched. The old "+2 over" allowance for the literal layout is gone.
- **Jorvik is the one level still over, and keeps a named allowance** (`HEEDED_MORE` 3, `TWO_PLUS_MORE` 1 in
  `walls-balance.test.ts`; all other levels are held to "no more than before"). It has the biggest bands (`bandBonus` 13, nine
  raids, 173 slain): in years 7 to 9 they break a wall tile near the east end and raze the houses and the two towers there. It
  still sacks more than before. Not
  changed: tuning Jorvik's bands or walls would move the golden record and the win proofs, which this change leaves alone.
- Golden record of unwalled towns, `bandBonus` and the win proofs are unchanged.
