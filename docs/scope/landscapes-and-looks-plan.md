# Plan: better graphics, and a look for each land and civilization

Owner's request (2026-12-23): "The graphics are not really awesome, and also buildings graphics and environment
should change according to the geography and the civilization used. Make your own decisions; I will validate in
production."

Decision: `docs/decisions/0002-landscape-from-geography-buildings-from-civilization.md`. Read it first.

## What I saw (sandbox, desktop, 2026-12-23)

- The ground is one flat, saturated green. Grass tufts read as dark scribbles. Buildings stand on bare lawn with
  no worn earth around them, so they look pasted on.
- The Norse sandbox (`?sandbox&civ=norse`) shows Viking halls on a Mediterranean meadow, with stone pines and
  cypresses and grey Roman paving.
- The lighting is good underneath (shadows, ACES tone mapping, a sky) but it is the same everywhere. There is no
  contact shading where walls meet the ground.

## What changes, and what stays

| Changes | Stays |
|---|---|
| Ground, grass, trees, rocks, sky, haze, sun and water colour come from a biome (5 biomes) | The terrain shape: `farHeight`, rivers, coasts and crags |
| New tree shapes: holm oak, olive, spruce, birch, reed clump (and the current stone pine, broadleaf and cypress) | Tree placement rules and density (scene.ts) |
| Worn earth around buildings and beside roads, from the occupancy texture | The occupancy texture itself |
| Roads: paved for Rome and Italia, earth with plank edges for the Norse | Road geometry and the edge mask |
| Ambient occlusion pass on desktop (fine pointer) only | Phone rendering cost: no post-processing on coarse pointer |
| `?sandbox&look=<levelId>` shows the sandbox town on any level's look | The sandbox town itself; `?civ=norse` |
| | All of `src/sim/`, the saves, the Blender models (no new `.glb` in this task) |

No new `GameState` field, no save default needed. `Level.biome?` is optional and only the renderer reads it.

## Tasks, in order

Tasks 1–2 come first. After them, 3, 4, 5 and 6 can run in parallel. Task 7 comes last.

### 1. The biome table (pure, test first) — small

- **Create** `src/render/biome.ts`. It holds no Three.js objects, only plain numbers and hex strings, so Vitest can load it without a GPU.
- **Change** `src/sim/levels.ts`: add the optional `biome?: BiomeId` to `Level`, with a doc comment. Set
  `biome: 'atlantic'` on `bracara`, `'nordic'` on `fjord`, `kaupang` and `birka`, and `'northsea'` on `ribe`, `hedeby`, `dyflin` and `jorvik`.
  To avoid an import cycle, put `BiomeId` in `levels.ts` (or a tiny `src/sim/biomeId.ts`).
- **Interface**:
  ```ts
  export type BiomeId = 'iberian' | 'atlantic' | 'italic' | 'nordic' | 'northsea';
  export type TreeKind = 'stonepine' | 'broadleaf' | 'cypress' | 'holmoak' | 'olive' | 'spruce' | 'birch';
  export interface Biome {
    id: BiomeId;
    ground: { lush: string; dry: string; dark: string; parched: string; fertile: string; forest: string; rock: string; sand: string; mud: string; worn: string };
    trees: Partial<Record<TreeKind, number>>;   // weights, sum > 0
    tuft: string;                                // grass tint
    rock: string;                                // rock material colour
    sky: { turbidity: number; rayleigh: number; haze: string; fogNear: number; fogFar: number };
    sun: { color: string; intensity: number; elevation: number };  // elevation 0..1 scales sunDir.y
    hemi: { sky: string; ground: string; intensity: number };
    water: { zenith: string; horizon: string };
    exposure: number;
  }
  export const BIOMES: Record<BiomeId, Biome>;
  export function biomeOf(level: Pick<Level, 'civ' | 'region' | 'biome'>): Biome;  // level.biome ?? region default ?? civ default
  export function marsh(level: Pick<Level, 'fever'>): boolean;                    // fever > 1
  export type RoadStyle = 'paved' | 'earth';
  export function roadStyleOf(civ: CivId): RoadStyle;                              // norse → earth, else paved
  export function meadow(x: number, z: number, dryness: number, g: Biome['ground'], out: {r,g,b}): …  // moved from scene.ts, colours from the biome
  ```
- **Defaults:** region `lusitania` → `iberian`; `italia` → `italic`; `north` → `northsea`. With no region the civ decides:
  `rome` → `iberian`, `italia` → `italic`, `norse` → `northsea`. Tagus and Qabtil have `region: 'lusitania'`, so they get `iberian`.
- **Starting colours.** Tune them by eye in task 7.
  - iberian: lush `#7d8a48`, dry `#b0a065`, parched `#c4a865`, worn `#a88a5c`. Trees: holmoak 3, stonepine 2, olive 2, cypress 0.5. Haze `#d8d2c0`, sun `#ffe2b0`.
  - atlantic: lush `#5f8a3e`, dry `#86904f`, worn `#7d6a4a`. Trees: broadleaf 3, holmoak 1, stonepine 1. Haze `#b9c8cf`.
  - italic: lush `#6f8f42`, dry `#a49c5e`, worn `#b0926a`. Trees: cypress 2, stonepine 3, broadleaf 1, olive 1. Haze `#cdd6da`, sun `#fff0d0`.
  - nordic: lush `#4f6b3a`, dry `#7a7a4e`, dark `#3f5530`, rock `#8a8c88`, worn `#6a5a44`. Trees: spruce 4, birch 2, stonepine 0 (none). Haze `#aebcc6`, sun `#ffe8cc` with lower elevation, water zenith `#2e5470`.
  - northsea: lush `#5d7a45`, dry `#8a8a5a`, worn `#7a6a50`. Trees: broadleaf 2, birch 2, spruce 1. Haze `#bfc7c9`, turbidity higher (overcast).
- **Tests**, in `tests/render/biome.test.ts`:
  1. Every level in `LEVELS` resolves to a biome, and every biome has every field, valid `#rrggbb` hex and tree weights that sum to more than 0.
  2. `biomeOf(valley)`, `biomeOf(plain)`, `biomeOf(emerita)` → `iberian`; `bracara` → `atlantic`; every
     `civ: 'italia'` level → `italic`; `fjord`, `kaupang`, `birka` → `nordic`; `ribe`, `hedeby`, `dyflin`, `jorvik` → `northsea`;
     `tagus`, `qabtil` → `iberian` (Norse on Iberian land).
  3. No Norse level in the north has `cypress`, `olive` or `stonepine` in its trees, and no Iberian or Italic level has `spruce`.
  4. `roadStyleOf('norse') === 'earth'`; `rome` and `italia` → `'paved'`.
  5. `marsh`: true for `ribe`, `balsa`, `bracara` and `aquileia`, false for `valley`.
  6. `meadow`: with dryness 1 the result is closer to `parched` than with dryness 0, at the same point (keeps today's behaviour).
  7. A guard: every `Level.biome` that is set is a key of `BIOMES`.
- **Check:** `pnpm test` passes and `pnpm build` is clean.

### 2. The scene reads the biome — medium

- **Change** `src/render/scene.ts`:
  - Delete the module constants `LUSH … PARCHED` and the local `meadow`. Take the colours from the biome passed into
    `setTerrain` (from `biomeOf(levelById(state.level))`, or the `look` override in task 6).
  - In `setTerrain`, apply the biome to: `haze` and fog colour, the near and far distances, the sky uniforms (`turbidity`, `rayleigh`), the `sun`
    colour and intensity, the elevation of `sunDir`, the `hemi` colours, `rockMat.color`, the water colours (`WATER_ZENITH`, `WATER_HORIZON`), and
    `renderer.toneMappingExposure`.
  - Check `src/render/daylight.ts` (night and lamp): it blends from the day colours. Make its day end take the
    biome's sun and sky, not the constants, so that night still works. If `daylight` has tests, keep them passing.
  - Pick trees from the biome's weights with `hash` (weighted pick, deterministic), in both
    the near forest (around line 421) and the far one (around line 242). The tree tint at line 425 takes its hue from the biome's
    `lush`, not the fixed `0.22`.
  - Tint the grass tufts (`tuftMaterial`) with `biome.tuft`. Make the tufts lighter and less contrasted, so they stop
    reading as dark scribbles: check `tuftTexture` in `nature.ts`.
  - On marsh levels (`marsh(level)`), place reed clumps on tiles beside water and on low wet ground. Use a new `TreeKind`-like
    model `reeds` from task 3, at a density of about 1 in 3 waterside tiles.
- **Check:** the sandbox opens with no console error. `pnpm test` passes and `pnpm build` is clean.

### 3. New tree shapes — medium (parallel after 2)

- **Change** `src/render/nature.ts`: change `treeModel(kind: 0|1|2, seed)` to `treeModel(kind: TreeKind | 'reeds', seed)`. Keep the
  existing three shapes as `stonepine` (old 0), `broadleaf` (old 1) and `cypress` (old 2), so that today's look is reachable.
  Add these, each with the same `limb` + `canopy` helpers:
  - `holmoak`: short thick trunk, dense round dark canopy, low.
  - `olive`: twisted split trunk, sparse grey-green canopy (the tint is set in the scene, the shape here).
  - `spruce`: a straight trunk and three to five stacked cone tiers of `canopy`, `pine: true`, tall and narrow.
  - `birch`: thin trunk with pale bark (a second bark tint, or vertex colour), small loose canopy.
  - `reeds`: a clump of thin upright cards, no wood.
- In `scene.ts`, build one model per kind present in the biome, not all of them, to keep the draw calls down.
- **Tests:** in `tests/render/nature.test.ts` (Three.js geometry builds in Node), `treeModel(k, s)` returns non-empty
  `leaves` geometry for every kind, and `wood` for every kind except `reeds`. The same seed gives the same vertex count (deterministic).

### 4. Worn ground around buildings and roads — medium (parallel after 2)

- **Change** `src/render/scene.ts` and the `applyDetail` land shader in `src/render/textures.ts`:
  - The `occTex` occupancy texture already marks built tiles. Add a blurred copy, `wearTex` (`blur()` already exists in scene.ts,
    radius 1). Feed it to `landMat` through a new `applyDetail` option, `wear?: { mask: Texture; size: number; color: Color }`.
  - In the fragment shader, mix the ground colour toward `biome.ground.worn` by the blurred mask × a noise break-up
    (about 0.55 at most), so each building sits in a soft patch of trodden earth and roads get dusty verges. Darken
    by about 15% at the very edge of a footprint as cheap contact shading. This works on the phone too.
  - Refresh it wherever `occTex` is refreshed today (on build and demolish).
- **Check:** by eye in task 7: a house shows a soft earth apron, and open meadow does not.

### 5. Roads by civilization — small (parallel after 2)

- **Change** `src/render/models.ts` around line 224 (`roadMat`). Read `roadStyleOf(state.civ)` when the layer is created
  (the layer is rebuilt per level, see `main.ts:581`).
  - `paved`: today's material.
  - `earth`: colour `biome.ground.worn` darkened, higher roughness, no stone bump (`bump: 0.05`), plus a plank-edge
    strip: thin dark timber boxes along road edges that face open ground, put with the same neighbour test the road
    edge mask uses. If the plank edges grow beyond a small change, leave them out and ship the earth surface alone.
- **Tests:** `roadStyleOf` is covered in task 1. Check by eye with `?sandbox&civ=norse`.

### 6. Sandbox look switch, and desktop ambient occlusion — small + medium (parallel after 2)

- **6a. `?sandbox&look=<levelId>`** in `src/main.ts` next to the `civ=norse` line (line 550). When `look` is a valid
  `LevelId`, the renderer uses that level's biome and `land` colours for the sandbox town, while the sandbox's own tiles stay.
  Add `setTerrain(state, look?: Level)` (or a separate `setLook`) in `scene.ts`. It is a developer switch: no strings needed.
  Add one line about it to `.claude/skills/check-in-sandbox/SKILL.md`.
- **6b. Ambient occlusion, fine pointer only.** In `scene.ts`, when `!coarse`, render through an `EffectComposer`
  with `RenderPass` → `GTAOPass` (from `three/examples/jsm/postprocessing/`, already in three 0.187, so no new dependency) → `OutputPass`.
  Expose `view.render(camera)`. `main.ts:684` calls it instead of `renderer.render`. The interiors (`interiors.render`) keep
  the plain renderer. Resize the composer in `resize()`. Settings: a radius of about 0.6 world units, gentle strength (about 0.6), half
  resolution. With `coarse`, the composer is never made: the phone pays nothing.
  - **Performance gate:** measure the mean frame time over 300 frames in the sandbox, zoomed out to the whole town, on desktop, before and after.
    It must not get more than 25% worse. Then emulate a coarse pointer (Playwright, `hasTouch`, phone viewport) and confirm the
    composer is off and the frame time has not changed. Report both numbers.

### 7. Tune by eye, and the check — medium (last)

- In the sandbox (dev server on a port other than 5183, or `?sandbox` in a separate tab, never the owner's tab), take
  screenshots of `look=valley`, `plain`, `bracara`, `vipasca`, `palatium`, `syracusae`, `fjord`, `ribe`, `tagus`, each with
  `civ=norse` where the level is Norse. Take them at the default zoom and close up on houses, on a desktop viewport (1280×800) and on a
  phone held upright and on its side (390×844 and 844×390).
- Tune the colours in `BIOMES` until each land reads at a glance: dry gold Iberia, green Minho, bright Italy, dark moss
  and granite fjord, grey-green North Sea. Day and night (the lamp switch) both look right.
- Put the before and after screenshots in the PR description.

## Acceptance (how we know it is done)

1. Every level resolves to a biome, and the table is unit tested (task 1 tests 1–7). The whole suite passes. `pnpm build` is clean.
2. A Norse level in the north shows no cypress, olive or stone pine. An Iberian or Italian level shows no spruce. You can see it in
   screenshots, and tests guard the tree weights.
3. A Norse town has earth roads, and a Roman or Italian town has paved ones.
4. Buildings sit in worn earth, on phone and desktop alike.
5. On desktop there is ambient occlusion within the frame-time budget. On a coarse pointer there is no post-processing.
6. No change to `src/sim/` behaviour and no save change: `tests/save` passes, and the long-run sim tests are untouched.
7. Old saves of every level load, and their town shows the new look.

## Risks

- **Phone performance:** more tree kinds mean more instanced meshes, and the wear texture is one more sample. The mitigation:
  build only the biome's own kinds, keep the wear in the existing land shader, and keep AO off on a coarse pointer.
- **Taste:** the colours are a judgment call. The owner validates in production, and the table is one file to retune.
- **Night colours:** `daylight.ts` blends from constants. If it is left alone, night stays the same everywhere, which is acceptable but can be improved.

## Out of scope, proposed next

- New or more detailed building models: Blender work in `art/`, per kind. Examples: Roman house variety by tinting the plaster per house, and
  Italian (Pompeian red and ochre) house plaster. Biggest visual win after this pass, but it is a large art task.
- Seasons on the land (snow in the north in winter). The sim has `seasons.ts`, so this is a good follow-up for the Norse.
