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
