---
name: new-building
description: Use when adding a new building kind to Viriato, or a new thing built tile by tile (like walls or aqueducts). Lists every file that has to know about it.
---

# Adding a building

A building is not finished until it can be placed from the menu, does its job in the
simulation, has a model, shows whether it is working, and stands in the sandbox town.
Work through this list in order; write the test for each rule before the rule.

## Simulation (`src/sim/`)

1. `types.ts`: add the kind to `KINDS` (size, cost, workers, wage). Then, as they apply:
   `PRODUCES` / `CONSUMES` (goods chain), `PASSIVE` (no crew, no fire, no wear), `APPEAL`
   (effect on nearby houses), `SITE` (needs fertile soil, water, forest or rock beside it, or a
   side on water that ships can reach).
2. `economy.ts`: add it to `STAFF_ORDER` (who gets workers first). If it sends a patrolling
   walker, add it to `ROAMER_OF`; if the walker serves houses, add the need in `walkers.ts`
   `VISIT` and in `houses.ts` (`Needs`, `LEVEL_NEEDS`).
3. A new walker role also goes in `types.ts` `PASS_GROUPS`, so road blockers can be told
   about it.
4. A new field on a building, walker or the state needs a default in `build.ts` (`place`),
   `levels.ts` (`createLevel`) and `save/save.ts`, so old saves load.
5. `levels.ts`: if a level's land cannot support it, add it to that level's `lacks`. A new
   good also needs buyers or sellers in `partners.ts`.
6. `sandbox.ts`: make sure the test town places one. `tests/sim/sandbox.test.ts` checks that
   every kind is there.

Something built tile by tile (not a 1x1 building) is different: add it to `TILE_KINDS`, give
it its own list or `occ` marker, and handle it in `build.ts` (`siteError`, `place`, `demolish`).

## Art and drawing

6. Model: add a builder to an `art/` script and export `public/models/<kind>.glb`
   (see the `game-art` skill).
7. `src/render/models.ts`: add the name to `BUILDING_MODELS`.
8. `src/main.ts`: add the name to the `renderThumbnails([...])` list for the menu picture.
9. `src/render/fieldwork.ts`: add the kind to `TRADE` so the right figure works outside it
   when staffed. If it has fields or a yard people should walk through, give it a route in
   `ROUNDS`, kept clear of what the model draws.
10. `src/ui/enter.ts`: choose its interior style (`interiorOf`) so it can be stepped into.

## Menu and text

11. `src/ui/categories.ts`: put it in a menu category.
12. `src/ui/strings.ts`: its name in `tools` and a one-sentence help line saying what it
    does and what it needs. New goods, errors and notices get their text here too.
13. `src/ui/hud.ts`: add card rows for anything the player must be able to read off it.

## Before calling it done

- `pnpm test` and `pnpm build` pass.
- Seen in the sandbox: placed, staffed, doing its job, and looking different when idle.
- The principles in `CLAUDE.md` hold: its state is visible on the map, and anything that can
  go wrong with it warns first and names the fix.
