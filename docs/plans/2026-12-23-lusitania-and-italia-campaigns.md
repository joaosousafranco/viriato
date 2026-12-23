# Lusitania campaign and a new Italia campaign: plan

Owner's request (2026-12-23): rename the Rome campaign to "Lusitania" and keep it about Lusitania, make it richer,
and add a second Roman campaign set in Italy that follows Rome's own wars. The owner said to make our own
decisions and push to main. They will play the result and file follow-up tasks.

The three Instagram reels the owner linked are behind a login wall and could not be read. The history below comes
from general knowledge of the period (CLAUDE.md principle 1: design from history, copy nothing).

## What is there now (read from the code)

- A campaign is "the levels of one civilization": `Level.civ` + `Level.step`. `unlocked`, `rankOf`, `nextLevels`
  and `topRank` (`src/sim/levels.ts`) all key on `civ`. `Civ.first` names the only level a new game may start on.
- Rome's campaign (`civ: 'rome'`) is already set in Lusitania: 10 levels on 7 rungs, from Valley to Emerita, with
  Lusitanian gods (Ataegina, Nabia, Bandua, Endovelicus) and patron Viriato. Only its label says "Rome"
  (`S.civs.rome` in `src/ui/strings.ts`).
- Every word the player sees for a civilization comes from `textOf(civ)`: level names, ranks, patron, currency,
  gods, map label (`CivText`, strings.ts ~1070–1510). There are about 166 call sites keyed on `s.civ`.
- The front page (`src/ui/home.ts`) shows one banner card for each playable civilization. Picking a card lists that
  civilization's levels.
- The world map (`src/ui/worldmap.ts`) has two regions, `lusitania` and `north`. `at(lon, lat)` works out which map a
  point is on from its latitude alone, and Italy's latitudes overlap Lusitania's.
- `relation(a, b)` (`src/sim/civs.ts`) treats two civilizations with different ids and overlapping years as
  foreigners: they trade, raid each other, and each route moves favour.

## Decision: Italia is a new playable civilization that is kin to Rome

**Options**

1. **New `civ: 'italia'` that shares Rome's buildings, goods and art, marked `kin: 'rome'`.** Every per-civilization
   table already exists, so this campaign gets its own text, gods, patron, ranks, front-page card and ladder with
   almost no new plumbing: about 6 tables gain an `italia` entry, built by spreading Rome's.
   Cost: a campaign is stored as a "civilization", so every future per-civ table needs an `italia` row too.
   `civById` falls back to Rome, which softens that.
2. **A new `CampaignId` on `Level`, with ladder, home and text keyed on the campaign.** This is the cleaner model, but
   it changes `textOf(civ)` at about 166 call sites and the save's derived `civ`. It is a large refactor for the same
   result on screen.

**Choice: option 1.** It is reversible: if a third Roman campaign ever arrives, we can bring in a `CampaignId` then.
Record it as `docs/decisions/0001-campaigns-as-kin-civilizations.md` (context, the two options, the choice, and the
consequence "add an italia row to each per-civ table").

**Other decisions made for the owner** (they can change them in a follow-up):
- Ids stay the same. `'rome'` remains the id of the Lusitania campaign, because it is stored in saves and win
  records. Only the words change: the card reads "Lusitania".
- The Italia campaign opens once the Valley is won. Its card shows, locked, with the reason. This keeps principle 7
  ("a new game starts only in the Valley") literally true and links the two campaigns. Its first level is
  `palatium`, which opens buildings in steps the way the Valley does (principle 6).
- Italia has 10 levels on 7 rungs, the same shape as Lusitania, so `TOP_RANK` and `topRank` need no change.
- Italia's gods take the same four slots under Roman names: Ceres (harvest, the `ataegina` slot), Neptunus (rivers
  and sea, `nabia`), Mars (protection, `bandua`), Aesculapius (healing, `endovelicus`). The god ids are save keys and
  do not change.
- Italia's patron is "the Senate". Its ranks are `['Citizen', 'Quaestor', 'Aedile', 'Praetor', 'Consul', 'Censor',
  'Proconsul', 'Father of the Fatherland']`. Its currency is "Denarii". Its map label is "Map of Italy and its
  neighbours".

## The Italia ladder (original content, written from history)

| Rung | Level id | Name | Peace / war | History it leans on | Land |
|---|---|---|---|---|---|
| 1 | `palatium` | The Palatine | – (steps like the Valley) | Huts on the hills above the Tiber ford | river, gentle hills |
| 2 | `tusculum` | Tusculum | peace | A Latin hill town, an early ally | hills, no river |
| 2 | `veii` | Veii | war | The long siege of the Etruscan city across the Tiber | river ravine, raids from the north |
| 3 | `capua` | Capua | peace | Campania's rich soil, the Via Appia (312 BC) | flat, fertile |
| 3 | `bovianum` | Bovianum | war | The Samnite mountains | crags, passes, large bands |
| 4 | `tarentum` | Tarentum | – | The Greek harbour city of the south, Pyrrhus's war | coast south |
| 5 | `syracusae` | Syracusae | peace | Sicily's grain, Greek learning | coast east |
| 5 | `canusium` | Canusium | war | Hannibal in Apulia; the survivors of Cannae gathered here | dry plain, raiders from Carthage's army |
| 6 | `aquileia` | Aquileia | – | The colony on the north-east frontier (181 BC), raided by Gauls | marsh coast, `fever` |
| 7 | `roma` | Roma | – | The City itself | river, great work goal `greattheatre` |

Level goals, funds, raids, requests and markets follow the Lusitania rung of the same number: start from those
numbers and tune each one with a ten-year run (CLAUDE.md "balance against a long run"). The engineer chooses the
exact numbers. Each one must come from a test run, not a guess.

**Partners** (new `PartnerId`s, `civ: 'italia'`, positions in `TOWNS`): `praeneste` (road), `cumae` (road),
`brundisium` (sea), `ariminum` (road), `massilia` (sea, Greek ally), `carthago` (sea, the Punic city: trades
furniture and wine and buys arms and oil). Each level lists 3 to 7 of them, the way Lusitania's do. The goods are
Rome's existing goods only. This plan adds no new goods.

## The Lusitania improvements

1. The card and tagline say **Lusitania**. `S.civs.rome.name` becomes 'Lusitania' and the adjective stays 'Roman'.
   The line says Lusitania under Rome, from the wars of Viriato to Augustus's capital.
2. Every Lusitania level gets a `history` sentence or two (a new optional `LevelText.history`). It is shown on its
   front-page card and in its briefing. Examples: Mirobriga's hippodrome, Vipasca's bronze tablets of mining law,
   Conimbriga, Emerita founded for veterans in 25 BC, Balsa's fish-salting tanks. Italia levels get one too.
   It is plain English in strings.ts.
3. A test makes sure no Lusitania text calls the campaign "Rome", so the name stays consistent.

## Tasks, in order

Each task is test first (sim-change skill), runs the whole suite, and ends in a small commit.

1. **Kin civilization** (small)
   - `src/sim/civs.ts`: `CivId` gains `'italia'`. `Civ` gains `kin?: CivId` and `opensAfter?: LevelId`. Add the
     CIVS entry `{ ...rome, id: 'italia', from: -753, to: 476, first: 'palatium', kin: 'rome', opensAfter: 'valley' }`.
     `relation` treats `a.kin === b.id`, `b.kin === a.id` or a shared kin as the same people: trade, no raids,
     favour 0.
   - `src/sim/slavery.ts` `ENSLAVED_WORK.italia` = Rome's. `src/sim/gods.ts` `DRINKS.italia = 'wine'`.
   - Tests in `tests/sim/civs.test.ts`: `relation(rome, italia)` is `{ trade: true, raids: false, favourPerRoute: 0 }`.
     Italia makes, uses and builds what Rome does. Rome and Norse still come out as before.
2. **Ladder keyed on kin and opening** (small)
   - `unlocked`: a rung-1 level of a civilization with `opensAfter` is open only once that level is won.
   - Tests in `tests/sim/italia-ladder.test.ts`: `unlocked(palatium, [])` is false and
     `unlocked(palatium, ['valley'])` is true. Rung 2 opens after `palatium`. `rankOf(['valley'], 'italia')` is 0.
     `topRank('italia')` is 7. Rome's and Norse's ladders are unchanged (the existing `ladder*.test.ts` still pass).
3. **Italia levels and maps** (large, so split into 3a rungs 1–3 and 3b rungs 4–7; each half is playable on its own)
   - `src/sim/types.ts` `LevelId` gains the ten ids. `src/sim/partners.ts` adds the six partners.
     `src/sim/maps/<id>.ts` gets one tiles function per level, built like the existing ones (a shared parametric
     helper is welcome). `src/sim/levels.ts` gets the entries. `palatium` has steps like `VALLEY_STEPS`, with the
     remedies open from day one (the rule on remedy buildings).
   - Tests: the ladder-guard and availability suites already loop over `LEVELS`. Make sure they include Italia.
     Add winnability tests in the style of `tests/sim/campaign.test.ts` for `palatium`, one rung-2 level and `roma`.
     Add a ten-year sandbox-style run per new level that counts losses (fire, collapse, sickness, raids).
4. **Italia words** (medium)
   - `src/ui/strings.ts`: `S.civs.italia`, then `ITALIA_TEXT = { ...ROME_TEXT, levels, places, ranks, patron,
     gifts, start: 'the Palatine', mapLabel, gods: ITALIA_GODS }`, registered in `TEXT`. Write the blessing, wrath
     and taken lines for the Roman gods.
   - Tests in `tests/civtext.test.ts`: every Italia level and partner has a name, a line and a history. `textOf('italia').gods.names.ataegina`
     is 'Ceres'. The patron is 'the Senate'.
5. **World map of Italy** (medium)
   - `src/ui/worldmap.ts`: `Region` gains `'italia'`, and `regionOf` defaults `italia` to it. Make the projection
     region-aware: a point with lat < 48 and lon > 5 is on the Italy map. Add an Italy coastline (the peninsula,
     Sicily, Sardinia and Corsica as rough outlines), the Tiber and the Po, and the Apennines as hills.
   - Tests in `tests/worldmap.test.ts` and `tests/worldmap-labels.test.ts`: an Italia town draws the Italy map, with
     every partner and level site inside its bounds and labels that do not overlap (reuse the label test). The
     Lusitania and North maps are unchanged.
6. **Front page** (small)
   - `src/ui/home.ts`: add an Italia emblem (a she-wolf or SPQR shield, drawn as SVG). The Italia card is locked
     until the Valley is won, with `S.home.opensAfter(...)` giving the reason. Cards wrap to fit a narrow phone.
   - Tests in `tests/home-ui.test.ts`: there are three cards, reading Lusitania, Italia and Vikings. Italia's levels
     are locked with the reason before the Valley is won and open after it.
7. **Lusitania rename and history** (small)
   - `S.civs.rome` words, `LevelText.history` for all ten Lusitania levels, shown on home cards and in briefings.
   - Tests: every level of every playable civilization has a history. The card name is 'Lusitania'. No string in the
     Lusitania campaign text says "Rome campaign".
8. **Decision record and CLAUDE.md** (small): the ADR above. In CLAUDE.md, note the `italia` kin civilization in
   Layout.

Tasks 4, 5 and 7 can run in parallel once tasks 1 to 3a are in.

## Checks before each push

- `pnpm test` all green, then `pnpm build` clean.
- In the sandbox (`?sandbox`, separate tab, never the owner's save): open the front page on a phone-width window and
  on desktop. Check the three cards, Italia locked, and Lusitania's history lines. Then start `palatium` with
  `viriato.won` containing `valley`, and open its world map.
- Load an old save: an existing Lusitania or Norse save still loads with the same civilization and wins.

## Risks

- Balance of ten new levels is the largest risk. Each must be won in a long test run before it ships. Late rungs
  (Aquileia, Roma) will need retuning after the owner plays them.
- The world map projection change could shift Lusitania's towns. The label tests and a sandbox look at both maps
  guard against that.
- Three cards on a narrow phone may crowd the front page. Check upright and on its side.
- `kin` must not leak into raids: a test asserts that Rome never raids Italia, and the reverse.
