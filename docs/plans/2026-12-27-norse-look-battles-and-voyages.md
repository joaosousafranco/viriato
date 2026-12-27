# Norse look, battle orders, western voyages, hillforts and race days

Date: 2026-12-27. Status: decided by the tech lead; the owner asked for no questions and will judge it in production.
Baseline: `b61fc6b`, 189 test files, 2,635 tests, all green.

## Why

The owner sent seven reels as inspiration and reported that Viking people and rooms look Roman.

| Reel | What it is about | What the game takes from it |
|---|---|---|
| DhUoS1tNWP9 | The battle of Cannae from above: the centre holds, the wings close, cavalry sweeps behind | Slice 2: the Horns order, which pays when the foe is struck from two sides |
| DhUalg0hg1q | Rome's formation for each threat: arrows, cavalry, encirclement | Slice 2: orders for a cohort, and bands with archers and riders |
| DhDc6l-I4ZV | How far the Vikings went, 793 to 1021: Iceland, Greenland, North America | Slice 3: voyages of discovery and a Greenland level |
| Dfzpz8UInRx | The Lusitanians and their fortified hilltop villages | Slice 4: hillforts to win by pact or by storm |
| Dg71u7OIX_T | Diocles, the Lusitanian charioteer | Slice 5: race days and a champion with a career |
| DhDj68KIJNi | Olisipo: port, sea trade, fish salting | Not now: fish sauce is a new good, building and model, and moves every trade balance. Best next idea |
| DhQZJSqod2D | Conimbriga, whose late wall left fine houses outside | Nothing new: raiders already take what stands outside, and the raid warning counts it |

Captions, first frames and one mid-video frame were seen; the videos were not watched in full.

## Rules for every slice

- One slice = one branch, one PR, merged to `main` when its checks are green, then the Pages run watched. Order 1 to 5.
  Every slice is playable alone; if one stalls, the ones before it are already live.
- `src/sim/` is test first, pure, and uses `hash`, never `Math.random`. All text goes in `strings.ts` / `italiaText.ts`.
- **A town that ignores the new feature must play exactly as today**: `raid-golden`, `gods-golden` and every `win-*` and
  ladder test pass without editing their numbers. The exceptions are named in slices 2 and 3.2.
- Every new state field gets a default in `createLevel` and `save.ts`, with a test that loads a save lacking it.
- Every card is checked at 390x844, 844x390 and desktop, in `?sandbox` on a spare port.
- Gate: `pnpm test` and `pnpm build`.

---

## Slice 1. Vikings look like Vikings (the reported bug; first)

### Causes, confirmed in the running game

1. `src/render/interiors.ts:175` calls `loadModel('walker_' + role)` with no folder, so everyone indoors is Roman.
2. `buildRoom` (`interior/rooms.ts`) is never told the civilization. A Viking home shows a sky-lit pool, painted plaster and amphorae.
3. Outdoors `walkersView.ts` does load `models/norse`, but `art/norse/people.py` only recolours Rome's figures and adds
   beards: bare legs, knee tunics, straw hats and robes remain. Only `raider` and `soldier` have their own outfit.

### 1.1 Right people indoors (small)

- `interiors.ts`: move the figure loading out of the constructor into `load(art: string): void` on `Interiors`. Call it in
  `main.ts` right after `const art = civById(state.civ).art`. Only one civilization's figures are downloaded.
- Test (`tests/render/interiors-art.test.ts`): export a pure `figureUrls(art)`; for `models/norse` every entry is in that
  folder and the file exists; for `models` likewise.

### 1.2 Norse rooms (large; can run beside 1.3)

- `Visit` (`interior/props.ts`) gains `civ: CivId`, set from `s.civ` in `interiors.enter`.
- `buildRoom` sends `civ === 'norse'` to `buildNorseRoom(k, style, v)` in the new `interior/norse.ts` (split houses and
  workshops into `norseWorks.ts` if it passes about 600 lines). Rome and Italia take the present path, untouched.
- Shared shell: earth or plank floor, stave or wattle walls, two rows of posts, open rafters with turf or thatch, a long
  hearth with a smoke hole, raised side benches. Light comes from fire, not from an open roof. Use `Kit`, `M`, `walls`,
  `pitchedRoof`, `bench`, `tool`, `heap`.
- What each style shows (names in `civs.ts:35`):

| Style | Room |
|---|---|
| house | Levels 1-2 sunken pit house; 3-5 longhouse; 6-8 hall with carved posts, hangings, high seat, shields |
| store | Barrels, chests, sacks, hanging stockfish; `jarlshall` is a feasting hall with long tables and a high seat |
| temple / shrine | Hof with carved god-posts and an offering bowl / open grove with a stone ring and a sacred tree |
| baths | Bath-house: hot stones, buckets, steam, plank benches. No pool |
| theatre / library | Skald or saga teller by the hearth, listeners on benches |
| school | Rune master with carved staves and a rune stone |
| clinic / barber | Herb bundles, cots by the fire / comb-maker's bench with antler |
| amphitheatre | Roped games field, wrestlers, crowd on grass banks |
| office | Thing or steward's hall: benches in a square, tally sticks, weighing scales |
| market | Tented stalls: furs, cloth, beads, ware |
| workshop | By kind: loom (`oilpress`), mead vats (`winery`), soapstone (`pottery`), silversmith (`carpenter`), forge (`smithy`) |
| barn | By kind: byre, sheepfold, bee yard, boat on the stocks (`boatshed`), drying racks, guard room (`tower`, `fort`), horse ring (`circus`) |

- Never in a Norse room: `column`, `mosaic`, `amphora`, `pediment`, `cypress`, marble or roof tile.
- Tests (`tests/render/norse-rooms.test.ts`):
  - every `interiorOf(kind)` for every enterable Norse kind, and house levels 1 to 8, builds;
  - a spy on `Kit` finds no call from the forbidden list and no marble, tile or painted plaster surface;
  - the entry point is walkable and a flood fill of `floorAt` reaches at least 40% of the room;
  - a Roman house still has a column at level 7 and a mosaic at level 5.

### 1.3 Norse people (medium; can run beside 1.2)

- `art/norse/people.py`: every role gets its own dress, not a recolour. Give `NorseFigure` its own `accessories` branch per role.
  - Everyone: trousers and wrapped shins (no bare legs except `enslaved`, `homeless`, `leaver`), long sleeves, leather shoes, hip-length tunic with belt.
  - Women (`buyer`, and make `seller` or `attendant` a woman too): long strap dress with two brooches, headscarf or braid.
  - Cloak pinned on one shoulder: `taxman`, `prefect`, `teacher`, `caravan`. Hood: `peasant`, `porter`, `cart`. Fur cap: `settler`, `engineer`.
  - `priest`: long pale coat, staff, neck ring. No straw hats, togas, laurels or Roman robes anywhere.
  - `prefect`: spear and round shield. `gladiator`: bare-armed wrestler. `charioteer`: horse handler with a halter. `actor`: skald with a lyre.
- Keep the walk contract in `art/people.py`: untextured materials swing as legs and arms by height. **Trousers must swing
  with the legs**, so give them an untextured material, check the METRICS lines, and watch a figure walk.
- Budget: each `.glb` at most 140 KB. Re-export with `blender -b -P art/norse/people.py` (Blender 5.3 and MPFB are installed here). Never edit a `.glb` by hand.
- Tests (extend `tests/art-norse.test.ts`): each Norse walker file differs from Rome's, is under the budget, and each
  civilian figure has the trouser colour in its vertex colours except the three barefoot roles.
- See it: street camera beside a `seller`, `teacher`, `buyer`, `priest`, `prefect`, and one screenshot in each room style.

**Done when** no Roman figure, pool, column, mosaic or amphora can be found in a Norse town, on the map or indoors.

---

## Slice 2. Battle orders, archers and riders

### Rules (`src/sim/troops.ts`, `defence.ts`, `types.ts`, `levels.ts`)

- `Raider.arm?: 'bow' | 'horse'`; missing means on foot, exactly as now.
- `Level.mixed?: { from: number; bow: number; horse: number }`: from raid number `from`, shares of the band by
  `hash(s.raids, 43, k)`. Bands Viriato sends stay on foot. First values `{ from: 2, bow: 0.25, horse: 0.25 }` on the levels marked `war: true`.
- Archer: shoots the nearest soldier in the field within 4 tiles, 2 points each volley; otherwise acts as a foot raider.
- Rider: speed 0.16 (foot 0.1); his blow is 3 (foot 2). Same 12 points of strength.
- `Troop.order?: 'line' | 'shields' | 'spears' | 'horns'`; missing means `line`. `setOrder(s, fort, order): void`. It may change at any time and takes effect at the next volley.

| Order (Roman / Norse name) | Good against | Damage dealt | Damage taken |
|---|---|---|---|
| Line / Line | nothing special | x1 | x1 |
| Shields / Shield wall | archers | x0.5 | arrows x0.25, foot x0.5, riders x1 |
| Spears / Spear hedge | riders | riders x2, others x1 | riders x0.5, arrows x1.5, foot x1 |
| Horns / Horns | foot | x2 on a foe with soldiers on two opposite sides, else x1 | riders x1.5, arrows x1.25, foot x1 |

- "Opposite sides": two men of the cohort within `MELEE_RANGE` of the foe whose directions from it have a negative dot product.
- Shields march at 0.6 of the usual speed.
- Camp places by order replace `RING`: line keeps `RING`; shields a tight block; spears two ranks; horns a U of radius 2
  opening away from the fort. Fall back to `RING` places when a tile is not passable.

### Seen and said

- `walkersView.ts`: archers and riders have their own figures in each folder (`walker_raider_bow`, `walker_raider_horse`; Rome, Norse, al-Andalus),
  from `art/people.py`, `art/norse/people.py`, `art/andalus/people.py`. Arrows fly as short streaks. Shields up and spears lowered show by lean and spacing.
- Fort card (`hud.ts:732`): four equal buttons with `aria-pressed`, one line on what the chosen order is good and bad against.
- `raidwarn.ts` `raidSoon` and `raidNow` name the mix and the answer: "Riders are among them. Order Spears." This comes before the band arrives.

### Tests

- `line` reproduces today's duel tick for tick; `raid-golden` unchanged.
- For each arm, the matching order loses fewer men than `line`, and the wrong one more, over 20 seeds.
- Horns: one side only gives x1, two opposite sides give x2.
- A save without `order` or `arm` loads; an unknown order loads as `line`.
- Balance: ten-year runs on each `mixed` level, before and after. A governor who never changes orders must still win.
  **The only pins that may move are raid counts on `mixed` levels**; lower the shares before editing a win proof.

---

## Slice 3. Voyages west, and Greenland

### 3.1 Voyages of discovery (large)

- `partners.ts`: a new `WestPartnerId` = `foroyar | island | graenland | helluland | markland | vinland`, `civ: 'norse'`, `sea: true`, and a new `unfound?: true` flag.

| Land | Months away | Fee | Sells | Buys |
|---|---|---|---|---|
| foroyar | 3 | 100 | wool 64 | timber 48 |
| island | 5 | 150 | wool 64, stockfish 48 | timber 64, ware 32 |
| graenland | 7 | 200 | ivory 48, furs 32 | timber 64, ore 48 |
| helluland | 3 | 100 | ivory 48, furs 32 | ware 32 |
| markland | 4 | 100 | timber 96 | ware 32 |
| vinland | 6 | 200 | furs 64, timber 64 | cloth 64 |

- `Level.west?: WestPartnerId[]`, in the order they must be found: `kaupang` `[foroyar, island]`; `dyflin` `[foroyar, island, graenland]`; `brattahlid` `[helluland, markland, vinland]`.
- `GameState.found: WestPartnerId[]`, default `[]`. `partnersOf` returns level partners plus found lands, so trade, slavery and the map work unchanged. The fee opens the route as usual.
- `Voyage.aim` gains `'explore'`; `CREW.explore = 18`. `nextLand(s)` gives the only land that can be sought. Risk = months x 0.03 + 0.08, less arms and Njord's ward as now, shown before sailing.
- Home safe: the land joins `found`, favour +6, news `found:<land>`. Lost: as any lost voyage, and the same land can be tried again.
- Found lands cannot be raided: `canSail` refuses with the new reason `'peaceful'`. Two ships may not seek the same land at once: reason `'sought'`.
- UI: `voyage.ts` gets a third aim, Explore, shown only where `west` exists. The world map (`worldmap.ts`) gets a fourth region `west`
  (lon -70 to -5, lat 46 to 72) for Greenland, and `at()` must tell its points from the North's by longitude below -11. On the
  North's map, found lands use the `OFF_MAP` edge arrow. Unfound lands show as mist, never as a name.

Tests: order of discovery; a land is not a partner until found; refusal reasons; loss leaves `found` alone; `Object.keys(MONTHS_AWAY)`
feeds the loss roll in `sail`, so **new ids go at the end of that table**, with a test pinning the index of each present partner; saves
without `found` load, and unknown ids in it are dropped.

### 3.2 The level Brattahlíð, Greenland, 985 (large)

- Id `brattahlid`, `civ: 'norse'`, step 7, after either step 6 level. `topRank('norse')` becomes 7 and needs a rank name in `textOf('norse').ranks`; `SALARY` already covers it.
  The pins of 6 in `tests/standing.test.ts:38` and `tests/sim/norse-ladder.test.ts:97-102` change to 7 on purpose.
- Land: a green strip between fjord and rock, sea to the south, biome `nordic`. Timber is scarce but never absent: about a dozen `T.forest`
  tiles on the shore (driftwood and dwarf birch) feed one lumberyard, so the first ship can always be built, slowly. No Norse town sells
  timber and a market event cannot add a good to one (`quotaOf`, `tradeCargo`), so plenty comes only with Markland. That is the story of the level.
- `partners: ['island', 'dyflin_p', 'kaupang_p']`. A west land named in a level's `partners` is known from the start; `found` only adds to that list.
- Goal: 350 people, culture 45, prosperity 45, favour 50, and the new `Goal.found: 'vinland'` with its own goal line. No time limit. Funds 6,500, with raids rare: first at 48 months, then every 36.
- Files: `maps.ts` (`brattahlidTiles`), `levels.ts`, `types.ts`, `strings.ts` (brief, history line, goal), `worldmap.ts`, `home.ts` if it lists levels by hand.
- Tests: `win-brattahlid.test.ts` with the governor helpers proves it can be won; the first ship can be built from the shore timber and starting funds;
  a town that loses its first two ships can still recover.

---

## Slice 4. Hillforts of Lusitania

- `src/sim/hillforts.ts`; levels with civ `rome` list `hillforts?: HillfortId[]`: two each on `mountain`, `mirobriga`, `vipasca`, `aeminium`, `bracara`, `emerita`. Use real sites near each town and check the names before writing them.
- `HILLFORTS`: `{ id, guard: 6..14, months: 2..4, wants: Good, amount, gives: Good, yearly }`.
- `GameState.hillforts: Partial<Record<HillfortId, { stance: 'ally' | 'held'; since: number }>>` and `campaigns: Campaign[]`
  (`{ fort, to, men, sailed, back, won, fell }`), defaults `{}` and `[]`.
- **Pact**: send the goods it wants from the warehouses. It becomes an ally at once: every raid band is one man smaller, and it gives `yearly` of its good each year.
- **Storm**: a fort's cohort, at least 6 men at home, marches out and is away for `months`. Chance to win = `clamp(0.5 + (men - guard) * 0.05, 0.1, 0.9)`, shown first and decided by `hash`. A win costs about a fifth of the men and makes it held: 60 denarii a year, but `feud` +1. A loss costs about half and changes nothing else.
- While away, men are in a new `Soldier.state` `'away'`: not drawn, not fighting, not healed, not replaced by `muster`; the fort keeps the half-rate watch of `defence.ts`. If the fort is lost meanwhile, survivors go to another by `orphan`.
- Bands never fall below 1. The effect of allies is applied where `band` is computed, before Bandua's halving.
- Seen: the cohort marches off by the entry road with its standard and returns the same way; hillforts stand on the world map with a stance flag. The world map opens a hillfort's panel: garrison, chance, months, cost, and both choices.
- Tests: pact and storm by the numbers above; refusals (too few men, goods short, already allied, cohort already away); save round trip mid-campaign;
  no action means `raid-golden` unchanged; ten-year run on `bracara` with two allies loses no more buildings than without.

---

## Slice 5. Race days

- Rome and Italia, from the card of a staffed `circus`: Hold a race day, 150 denarii, once every 12 months per town.
- `src/sim/races.ts`; `GameState.races: { last: number; until: number; favourite: Colour | null; champion: { name: number; colour: Colour; wins: number; starts: number } | null }`.
  Colours red, white, blue, green. `last: -1` means never.
- The race lasts 5 days of game time. The winner is chosen by `hash(year, 47)`. The same champion returns next year unless `hash` retires him after 8 starts, so a career builds up.
- Effect: every house in the circus's reach has its `races` need met for 6 months, and favour +1. If the player's favourite colour wins, favour +1 more. No betting.
- Seen: four chariots in their colours lap the circus while it runs; the crowd cheers indoors. Card and toast name the winner and his record.
- Tests: once a year, cost, effect only in reach, determinism, champion's record, a save without `races`, unstaffed circus refused.

---

## Risks

| Risk | Answer |
|---|---|
| Norse trousers do not swing, or swing with the tunic | Check METRICS and watch one figure walk before exporting all 24 |
| Mixed bands break finely tuned war levels | Opt-in per level, line order must still win, shares go down before proofs change |
| New partner ids change which old voyages are lost | New ids last in `MONTHS_AWAY`, pinned by a test |
| Greenland is a dead end without timber | A shore stand that never runs out, and a recovery test after two lost ships |
| More models on a phone | Only the played civilization loads; per-file budget; check the offline copy still works (`tests/pwa`) |

## Who does what

- 1.2 and 1.3 can run at the same time; they share no file. Slices 2, 3 and 4 all touch `types.ts`, `levels.ts` and `save.ts`, so they go one after the other.
- Each slice: engineer builds test first, then automation QA and code review together, then the smoke test, merge, watch Pages, open the live game.
