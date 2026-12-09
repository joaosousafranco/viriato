---
name: game-art
description: Use when making or changing a 3D model in Viriato - a building, a crop stage, a walking figure - or when something looks wrong on a model. Covers the Blender scripts in art/ and how the game loads their output.
---

# Models and figures

Every model is written by Python run in headless Blender and exported to
`public/models/<name>.glb`. Never edit a `.glb` by hand: change the script and export again.

```bash
blender -b -P art/batch3_farms.py -- orchard vineyard   # only the named builders
blender -b -P art/crops.py                               # all crop stages
blender -b -P art/people.py -- peasant                   # one figure
blender -b -P art/harbour.py -- ship                     # the dock and the merchant ship
```

`art/build_all.py` has no name filter and rebuilds all of its models. To export one of
its builders alone:

```bash
blender -b --python-expr "import sys; sys.path.insert(0,'art'); import build_all as a; a.farm().export(a.OUT)"
```

## Conventions

- Units: 1 = one map tile. A model is centred on its footprint and sits on z = 0. A 3x3
  building spans about -1.45..1.45.
- The front faces -Y in Blender, which is +Z in the game. The game turns the model so the
  front meets the nearest road.
- Blender (x, y, z-up) becomes game (x, z-up, -y). A point at Blender `(x, y)` on the plan
  is at game-local `(x, -y)`.
- A `Model` collects parts by material name. Colours are in `common.PALETTE`; add new ones
  with `common.PALETTE.setdefault(name, hex)` in the script that needs them.
- The game picks a surface texture from the material name (`BY_MATERIAL` in
  `src/render/textures.ts`): `stone*` is masonry, `terracotta*` roof tile, and so on. A name
  it does not know is drawn as flat colour.
- A person stands about 0.165 tile tall. Keep doors and furniture to that scale.
- The dock's water side is +Y, with its jetty reaching past the footprint to where ships lie.
  The ship's waterline is z = 0 and its bow is -Y.

## What the game draws itself

Do not bake these into a building's model; the game draws them from the state so they can
change:

- **Crops**: `art/crops.py` exports `<kind>_crop0..3` (harvested, sprouting, growing,
  ripe), drawn over the farm by `cropStage()` in `src/sim/crops.ts`. The farm model itself
  has bare ground. Tree and stake positions are shared functions (`orchard_spots`,
  `olive_spots`, `vine_rows`) so the crop lines up with the base.
- **Water** in aqueduct channels and reservoir tanks, and the stub that joins an aqueduct to
  a reservoir (`src/render/models.ts`).
- **Tile pieces**: aqueduct arches, walls, gates, bridges and road blockers are built in
  code in `src/render/models.ts`, each drawn pointing along +x and turned to its neighbours.
- **People at work**, flames, smoke, scaffolding and the idle sign (`fieldwork.ts`,
  `activity.ts`).

## Figures (`art/people.py`)

A role is an entry in `ROLES` (tunic colour, build) plus a branch in `accessories()` for
what it wears and carries. Anything held that should swing with the arm must use an
untextured material (`leather`, `bronze`, `iron`) and sit between hip and shoulder; see
the comment above `FIELD_ROLES`. Add the role name to `ROLES` in
`src/render/walkersView.ts` so the game loads `walker_<role>.glb`.

## After exporting

Add a new building's name to `BUILDING_MODELS` in `models.ts` and to the thumbnail list in
`main.ts`, then look at it in the sandbox from the default camera distance and close up.
Small dark blobs that read well from afar can look like lumps close up; keep fruit, olives
and the like under about 0.02.
