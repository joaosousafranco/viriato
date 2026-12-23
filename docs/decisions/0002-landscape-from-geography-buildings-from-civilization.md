# 0002: The landscape follows the geography, the buildings follow the civilization

Date: 2026-12-23. Status: accepted (tech lead), for the owner to validate in production.

## Context

The owner finds the graphics plain, and wants buildings and surroundings to change with the geography and the
civilization. What the code does today:

- **Buildings already follow the civilization.** Rome and Italia share `public/models/`. The Norse have their own
  folder, `public/models/norse/`, and their own wall, gate and bridge pieces (`src/render/norsePieces.ts`).
  Al-Andalus has only its walkers and ship.
- **The landscape follows nothing but four numbers.** `Land` (`src/sim/levels.ts`) gives `hills`, `dryness`,
  `crags` and `coast`. Everything else is fixed in `src/render/scene.ts`: the meadow colours (`LUSH`, `DRY`,
  `PARCHED`…), one sky, one haze, one sun, and one mix of trees (`TREE_KINDS = [0, 0, 1, 1, 2]`: stone pine,
  broadleaf, cypress). So a Norse fjord grows Italian cypresses and stone pines under a Mediterranean sun.
- **Roads look the same everywhere.** One grey paving material (`roadMat` in `src/render/models.ts`), even in a
  Viking town.
- Two Norse levels, `tagus` and `qabtil`, sit in Lusitania (`region: 'lusitania'`). A Norse town on the Iberian
  coast must have Norse buildings on Iberian land, so the landscape cannot be keyed by the civilization.

## Options

1. **Key the whole look by civilization.** Simple, but it puts Iberian land under Norse buildings wrong at
   Tagus and Qabtil, and makes Italia look like Lusitania.
2. **Key the landscape by geography and the buildings by civilization (chosen).** A *biome*, worked out from
   the level's region and land, decides ground, trees, rocks, sky, light and water. The civilization keeps
   deciding the models and now also the road surface.
3. **Let each level set every colour.** The most control, but 29 sets of numbers to tune, and drift between
   levels of the same land.

## Decision

Option 2. A pure module, `src/render/biome.ts`, gives `biomeOf(level)` → one of five biomes:

| Biome | Where | What it looks like |
|---|---|---|
| `iberian` | Lusitania (default for `rome`, and for `tagus`, `qabtil`) | ochre soil, golden dry grass, holm oaks, stone pines, olive trees, warm low haze |
| `atlantic` | Bracara (green, wet north of Lusitania) | deep green, chestnut and oak, granite boulders, soft grey-blue haze |
| `italic` | Italia (default for `italia`) | brighter green, cypresses and stone pines, warm light, clear sky |
| `nordic` | Norse levels with crags: fjord, kaupang, and birka | dark moss green, spruce, pine and birch, heather, grey granite, cool low sun, blue-grey water |
| `northsea` | Norse levels on flat coast or river: ribe, hedeby, dyflin, jorvik | grey-green grass, ash, oak and birch, overcast sky, pale haze |

A level may name its biome (`Level.biome?`), and the region's default covers the rest. `fever > 1` adds reeds and wet
ground to any biome: a marsh. `dryness`, `hills`, `crags` and `coast` keep working inside every biome.

Roads follow the civilization: paved stone for Rome and Italia, beaten earth with plank edging for the Norse.
Italia keeps Rome's buildings (decision 0001: kin share art). It looks different through its biome.

## Consequences

- No new field in `GameState` or the save: the biome is worked out from the level id every time it loads. `Level.biome` is
  optional and read only by the renderer.
- A new level gets a sensible look with no extra work. A new region needs one row in the biome table.
- The biome table is plain data and can be unit tested. Whether it looks good is checked by eye in the sandbox,
  with `?sandbox&look=<levelId>`.
- The Valley's look changes, on purpose. The owner checks it in production and can tell us to tune it.
