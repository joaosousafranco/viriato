# Viriato

An original 3D city-builder for the browser, set in Roman-era Lusitania. Plays on phone, tablet
and PC; saves to local storage. TypeScript, Vite, Three.js, Vitest; models are built by headless
Blender scripts.

```bash
pnpm dev      # http://localhost:5183
pnpm test     # all simulation, save, camera and input tests
pnpm build    # type-check, then static site in dist/
```

Pushing `main` to GitHub publishes the game to GitHub Pages (`.github/workflows/pages.yml`).

## Principles

These came out of building the game with its owner. Hold to them unless told otherwise.

1. **Original, not a copy.** The game is in the genre of the classic Roman city-builders, and
   borrows their general mechanics (walkers serving houses, road blockers, risk of fire and
   collapse). It never copies a specific game's names, art, levels, exact lists or numbers, and
   never decodes another game's files. Design from history and from this game's own roster.
2. **What happens must be visible on the map.** The player should not have to open a card to
   learn the state of a building. Crops show their stage, staffed buildings show people at work,
   idle ones are dimmed and marked, fires burn with smoke, repairs put up scaffolding, water runs
   in a wet aqueduct, ruins remember what they were. A new mechanic is not done until it can be
   seen in the town.
3. **Nothing is lost without warning or without a remedy.** Risks build up, show on the card
   ("Fire risk", "Collapse risk", red from 70%), give time to answer, and name the fix. Every
   building wears and can collapse; engineers and prefects must be dependable within their reach.
4. **Things that look joined are joined.** Pieces drawn tile by tile (aqueducts, walls, bridges,
   gates) connect to their neighbours and to the buildings they serve. No decorative stubs that
   suggest a connection the simulation does not have.
5. **Controls are plain and tidy.** On/off choices are switches; cards are styled, never raw
   lists. There is one switch style (`.switch` in `hud.css`, holding a `.what` label, an optional
   `.state` and a `.track`): use it, never restyle it for one screen. Buttons side by side share a
   size and lettering. A card never grows past the screen: it scrolls. Everything works by touch as well as mouse. Text is plain English sentences in
   `src/ui/strings.ts`, never inline in code.
6. **The Valley stays an empty valley whose build menu lists every building.** Some open in steps
   as the town grows, each step with its reason shown, and every building can be opened within the level.
7. **A new game starts only in the Valley.** Winning a level opens the next. The campaign and
   trade play the way the genre's classics do, with this game's own places, goods and numbers.
8. **Phone and desktop are both a priority.** Every screen and mechanic must play well with a
   finger on a narrow phone, upright and on its side, and with mouse and keyboard on a computer.
   On a phone: finger-sized controls, nothing off the edge or under another panel, no new button in
   the top bar. On a computer: use the room, and keys keep working. Check both before calling it done.

## Layout

| Path | What lives there |
|---|---|
| `src/sim/` | The whole game as pure, deterministic TypeScript. No DOM, no Three.js, no `Math.random` (use `hash`). |
| `src/sim/types.ts` | `KINDS` (size, cost, workers, wage), goods, `GameState`, constants. Start here. |
| `src/sim/step.ts` | One tick: staffing, immigration, services, walkers, ships, defence, houses, fire and wear, ratings, favour, purse, market, money. |
| `src/sim/levels.ts` | The campaigns: each level's land, goals, funds, raids, missing buildings and trade partners; difficulty. Lusitania (`civ: 'rome'`, its id kept for saves) and Italia (`civ: 'italia'`, kin of Rome: same buildings and goods, own text, opens after the Valley; see `docs/decisions/0001-campaigns-as-kin-civilizations.md`) and the Vikings. |
| `src/sim/ratings.ts`, `trade.ts`, `partners.ts` | Culture, prosperity and peace; routes, yearly limits and what caravans and ships buy and sell; the towns to trade with. |
| `src/sim/sea.ts`, `ships.ts` | Where water leads off the map and where a dock can stand; the ships that sail to it. |
| `src/sim/favour.ts`, `purse.ts`, `market.ts` | Viriato's requests and anger; salary, savings and gifts; changes in prices and demand. |
| `src/sim/battle.ts`, `input/battle.ts`, `ui/battlebar.ts`, `render/battleMarks.ts` | Orders to single soldiers while raiders are on the map: the rules, picking and tapping, the bar, and the marks on the ground. |
| `src/save/grow.ts` | Moves a town saved on a smaller map onto today's. |
| `src/sim/sandbox.ts` | The throwaway test town at `?sandbox` with one of everything. |
| `src/render/` | Three.js. Reads the state, never changes it. `models.ts` buildings and tile pieces, `walkersView.ts` people, `shipsView.ts` ships, `activity.ts` fires/water/scaffolding/idle signs, `fieldwork.ts` who is seen working. |
| `src/ui/` | HUD, cards, menus (`hud.ts`, `hud.css`), front page (`home.ts`), world map (`worldmap.ts`), all text (`strings.ts`), the build menu (`categories.ts`). |
| `src/save/save.ts` | Local-storage save, with defaults for every field added since. |
| `art/` | Blender Python that writes `public/models/*.glb`. |
| `tests/` | Vitest. `tests/sim/helpers.ts` has `town()`, `beside()`, `settled()`, `run()`. |

## Rules for changes

- **Maps are 90 by 90; a level's own land is a 60 by 60 core inside it.** Level code and tests give places in core
  coordinates and shift them (`coreOf` in `levels.ts`). See `docs/decisions/0003-larger-maps-around-the-old-land.md`.

- **Test first for anything in `src/sim/` or other pure logic.** Write the failing test, watch it
  fail, then implement. Run the whole suite before committing. See the `sim-change` skill.
- **Old saves must keep loading.** Any new field on `GameState`, a building or a walker gets a
  default in `src/save/save.ts` and in `createLevel` (`src/sim/levels.ts`).
- **Never test in the owner's game.** Their town autosaves at `http://localhost:5183`. Check your
  work at `http://localhost:5183/?sandbox`, in a separate tab. See the `check-in-sandbox` skill.
- **Balance against a long run, not a hunch.** For anything about risk, supply or coverage, run
  the sandbox town for ten or more simulated years in a throwaway test and count what was lost
  and why, before and after.
- **Level ids are save keys.** Each level has its own save slot and win record, keyed by its id: never rename or remove one (adding is safe). The same comment sits on `Level` in `levels.ts`.
- **Tile-built things are not buildings.** Road, road blocker, aqueduct, bridge, wall and gate
  live in their own lists (`blocks`, `pipes`, `gates`, `occ` markers), listed in `TILE_KINDS`.
- **Art is generated, not hand-edited.** Change the Python in `art/` and re-export; do not edit
  `.glb` files. See the `game-art` skill.
- **Say what was and was not checked** when reporting: seen in the sandbox, covered by tests
  only, or not tried.
- Commits are small, on `main`, with a sentence saying what the player gets. Push after committing
  (the owner has said always to): that publishes the game, so only commit what passes the tests and
  the build and is playable.

## Skills

- `new-building`: every place a new building kind has to be added.
- `sim-change`: how to change a rule safely, and how to measure balance.
- `game-art`: building and exporting models and figures with Blender.
- `check-in-sandbox`: looking at the game in the browser without touching the owner's save.
