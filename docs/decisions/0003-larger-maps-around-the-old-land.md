# 0003: Maps grow to 90 by 90 around the land they already have

Date: 2026-12-27. Status: proposed (tech lead), for the owner to validate in production.

## Context

The owner wants bigger maps, to build bigger cities. Every level is 60 by 60 (`MAP_SIZE`), and a tile is stored in saves
as `y * MAP_SIZE + x`. A save whose `tiles` are not exactly 3,600 long is refused as damaged.

Raising the constant alone was tried: 132 tests in 40 files fail, every old save is refused, and the sea on south and
east coasts moves away from the towns built beside it.

## Options

1. **Size per town.** Old towns stay at 60, new ones are larger. Nothing to convert, but `idx`, `inMap` and `neighbours`
   take no town, so about 150 places change, and towns already begun never gain land.
2. **Stretch each map to the new size.** Every level's land changes; old towns no longer fit it.
3. **Keep the old land as a core and add land round it (chosen).** One size for all. Each level says where its old 60 by 60
   core lies in the new map, so that its coast stays on the edge. Old saves are moved onto the larger map as they load.

## Decision

Option 3, at 90 by 90 (2.25 times the land).

A prototype showed that the map generators, asked for places outside 0..59, carry rivers, ridges, coasts and woods on
without a seam, and that the core of all ten levels with a pinned map has exactly the hash it had.

## Consequences

- Towns under way gain the new land too. Where the core does not touch the entry's edge (Balsa, the Fjord, Kaupang, Dyflin,
  Syracusae) the entry road is carried out to the new edge, for old and new towns alike.
- Raiders from a far edge walk up to 30 tiles further, so records of ten-year runs change and are written again on purpose.
- A town saved on the larger map cannot be opened by an older build; it shows there as unreadable, and is not erased.
- A flood over the map costs up to 2.25 times as much, and a save is about 2.25 times as large in its tile lists.
- Growing again later is the same step: a new size, new offsets, and one more conversion.

## What the build added (2026-12-28)

Two rules the larger map needed, found by the long runs:

- A band arrives abreast of the level's own land. It used to pick its place from the start of the edge, which on a level
  whose core is offset put it far to one side; on Dyflin and Qabtil raiders then took almost nothing.
- Settlers, the homeless, caravans and envoys cross the new land at one tile a tick (`APPROACH_SPEED`), eight times the
  usual walk. Without it Balsa, 30 tiles from its edge, grew at little more than half its old rate.

Sealed pockets: small patches of open edge ground on a raided side that no one can walk to are turned to rock, so no band
starts there.

### Balance checks: retuned by level (2026-12-28)

The owner chose to retune the levels for the nine checks that were red. No threshold was changed and no scripted player was
made easier. All nine pass. The main lever is **where each level's core lies**: a south or east coast runs on to the map's
edge, so a coastal core need not sit on the far side, and a core moved towards the raided edge shortens the way raiders walk.

| Level | Change | Check, before → after (wanted) |
|---|---|---|
| Balsa | core {15,30} → {15,14} (14 rows of new land north, 16 more rows of sea south) | Light tax people in year 1 against Fair: 228/238 → 297/249 (more); Generous wages: lost → won in year 11.0 (by 12) |
| Vipasca | funds 5000 → 5500 | Fair tax: lost → won in year 10.0 |
| Emerita | core {0,0} → {0,30} (the south edge is the core's edge again) | uncapped town: lost → won in year 10.5; food made/eaten with both farm options: 992/997 → 1134/1052 |
| Qabtil | core {0,30} → {0,12}; raiders from north and east, no longer west (the level's own text already said so) | buildings lost to raids: 1 → 6 (5 to 9, twice Tagus's) |
| Tagus | core {0,30} → {10,28} | lost 5 → 3 (needed so that Qabtil's 6 is twice it) |
| Kaupang | core {30,0} → {20,14} (10 columns more sea to the east) | raiders slain: 19 → 27 (20 to 45) |
| Dyflin | core {30,0} → {30,30} | raiders slain: 10 → 16 (15 to 35) |
| Plain | Viriato's first request in month 10, not 12 | level-4 houses: 8 → 13 (12 or more) |

What to know about it:

- The scripted runs are chaotic: a changed tile number or date changes which dice are rolled. Plain's and Balsa's passes rest
  partly on that, and several margins are thin (Dyflin 16 of 15, Vipasca at Fair tax ends with 8 in the purse at its lowest,
  Qabtil is exactly twice Tagus). A later change to the rules may turn one red again without anything being wrong in play.
- Plain was not really worse before: it had six level-5 houses and eight at level 4, and the check counts level 4 only.
- Qabtil, Balsa and Kaupang have less new land than their neighbours, the price of the longer sea.
- Records that pin a run exactly were written again, for the changed levels only: `raid-golden.json`, the digests in
  `compat`, `slavery-qa` and `troops-qa`, the two layout hashes in `rome-governor-options`, and Vipasca's funds in
  `levels.test.ts`. Emerita's bridge test now gives its row in core coordinates.
- No town saved on the larger map has been published, so moving a core changes only where an old 60 by 60 town is put.
  A town saved by a development build of this branch on one of the moved levels would not match its new core.

Aeminium is still won with a re-tuned plan, in about year 14 where it was 12.6.
