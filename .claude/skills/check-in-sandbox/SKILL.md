---
name: check-in-sandbox
description: Use when you need to look at Viriato running in the browser - to check a visual change, a card, an animation or a mechanic - without touching the owner's saved game.
---

# Checking the game in the sandbox

The owner plays at `http://localhost:5183`, and that tab autosaves. Never click, build or run
scripts in it. Use the sandbox instead:

```
http://localhost:5183/?sandbox
```

It is a throwaway town (`src/sim/sandbox.ts`) with one of every building, two reservoirs
joined by an aqueduct, a bridge, a wall with a gate and about 90 houses. It is never loaded
from or written to storage. Open it in a separate, new tab and close the tab when done.

## The front page and new games

The sandbox skips the front page and the campaign. To check those, use
`http://127.0.0.1:5183/`: the same server, but the browser keeps its storage apart from the
owner's `localhost` one, so saving, starting and winning there touch nothing of theirs.

## Driving it

`window.viriato` exposes `state`, `rig` (camera), `interiors`, `enter(b)` and `setTool`.

```js
const v = window.viriato, s = v.state;
// a background tab runs slowly: step the simulation yourself
const m = await import('/src/sim/step.ts');
for (let i = 0; i < 60; i++) m.step(s);
// look at something
const b = s.buildings.find((x) => x.kind === 'granary');
v.rig.target.set(b.x + 1.5, 0, b.y + 1.5);
v.rig.zoom(0.3);          // below 1 zooms in
s.speed = 0;              // freeze for a steady screenshot
```

To see a state that takes long to arise, set it directly on the sandbox state and step a
little: `b.burn = 320` for a fire, `b.wear = 90` for a repair call, `b.food = 60` for a crop
stage, `b.staffed = false; b.workers = 0` for an idle building, `s.nextRaid = s.tick + 10`
for raiders.

A click in the middle of the canvas hits the tile the camera is aimed at, which is how to
open a card for a tile (a road blocker, a ruin).

## What to report

Say plainly which things were seen on screen, which are covered only by tests, and which
were not tried (touch controls and phone speed usually are not). A still screenshot does
not prove an animation moves.

`?sandbox&look=<levelId>` draws the sandbox town on that level's land (ground, trees, sky, light), e.g. `?sandbox&look=fjord&civ=norse`. Add `&noao` to turn off desktop ambient occlusion when comparing frame times.
