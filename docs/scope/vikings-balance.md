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
