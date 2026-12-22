# ADR: the Vikings reuse Rome's building kinds as roles; goods get their own ids

- **Status:** accepted 2026-12-22 by Leslie Lamport (Product Owner) for the owner, with the plan's defaults (Thing stead as the curia role, honey-only mead, bog iron straight to iron, Jarl's Hall as Dyflin's goal, Rome's captives from driven-off raid bands).
- **Date:** 2026-12-22
- **Deciders:** Katherine Johnson (Tech lead), Leslie Lamport (Product Owner)
- **Builds on:** `docs/superpowers/plans/2026-12-22-civilizations-foundation.md`, which put kinds and goods
  in a roster (`Civ.kinds`, `Civ.goods`) and gave one owner to levels, partners and towns.
- **Governs:** `docs/scope/vikings-implementation-plan.md`. Requirements: `docs/scope/vikings-requirements.md`.
  Mock-ups: front page `be567d60` (option B), Norse town `b6ec336b`. Deck: `14860d13`.

## Context

The owner wants the Vikings (adjective "Norse", AD 793 – 1066) as a second playable civilization, with
all eight slices of the deck and slavery for both civilizations. Before anyone builds, one question
decides the size of every slice: **is a longhouse a `house`, or a new `longhouse` kind?**

Facts from the code (at `3ef9c4e` and `main` `ecd67c3`):

- `Kind` is a union of 50 ids. `src/` holds **214** comparisons of the form `kind === 'farm'` or
  `includes(b.kind)`, plus about ten `Record<Kind, …>` tables: `KINDS`, `APPEAL`, `PRODUCES`, `CONSUMES`,
  `SITE`, `PASSIVE`, `STAFF_ORDER`, the walker each kind sends, the build menu (`categories.ts`) and
  `BUILDING_MODELS`. A kind's id is its role in the simulation: what it sends, who staffs it, what it
  needs and what it burns.
- The house ladder (`LEVEL_NEEDS` in `houses.ts`) is fixed. Level 5 needs baths, health and pots. Level 8
  needs games, races and wine. Any civilization that lacks a kind serving one of those needs caps its
  houses below that level.
- `Good` is a union of 10 ids, with **100** literal uses in `src/sim`. The four house goods are hard-wired
  as both goods and need names (`HOUSE_GOODS`, `GOOD_LEVEL`, the `Needs` keys `pots|oil|furniture|wine`).
  `PRODUCES` and `CONSUMES` are global, and so is `YARD` on `main`.
- Goods are saved by id (`trade`, `tradeLimit`, `traded`, `idled`, `stockpiled`, every `Stock`). Kinds are
  saved by id on every building.
- The four gods are slots with mechanics (`ataegina` harvest, `nabia` fishing, `bandua` gates and raids,
  `endovelicus` health) and are keys of `GameState.gods`.
- Money is a plain number (`funds`). "Denarii" and "Viriato" exist only in `strings.ts`: 38 sentences,
  plus `CivText.currency` and `CivText.patron`, which `f3e9675` already added on this branch.
- `relation(rome, norse)` is `null` because the spans never overlap, so the two never trade, raid or
  touch favour, and no new code is needed for that.

If nothing is decided, the slices cannot be sized, and engineers working in parallel will each make the
choice their own way.

## Options

### 1. Kinds as roles (recommended in the requirements)
A Norse town builds the same `Kind` ids. A `house` *is* a pit house → longhouse → hall farmstead, under
Norse text (`textOf('norse').tools`) and Norse art (`public/models/norse/house3.glb`). `Civ.kinds`
lists the subset the Norse build. A new kind is added only where there is a new mechanic.
- **For:** the 214 comparisons, every table, staffing, walkers, fire, wear, sickness, the house ladder,
  the tests and the proven balance all carry over unchanged. Rome is byte-identical by construction.
  The foundation's shape (shared kinds listed by several civilizations) already points this way.
- **Against:** in code and in art file names, `olivegrove` stands for the Norse sheepfold and `curia`
  for the Thing stead. A reader has to know the role table. Any Roman assumption buried in a role
  (baths need piped water, a curia needs a forum) also applies to the Norse unless it is made per
  civilization.
- **Cost:** one roster entry, one text table, about 45 models, plus small per-civilization seams where a
  role's rule differs (listed under Consequences).

### 2. New kinds for every Norse building
`longhouse`, `hof`, `byre` and so on, each with its own `KINDS` row and its own number.
- **For:** the code reads plainly, and every number can be tuned on its own.
- **Against:** about 40 new ids in every table. Each of the 214 comparisons must learn its Norse twin, or
  be turned into a role lookup (option 3 by the back door). The house ladder needs a Norse copy. Balance
  starts from nothing. Every later rule change must be made twice.
- **Cost:** about three times option 1, and it never stops costing.

### 3. New kind ids that each name a role (`ROLE_OF: Record<NorseKind, Kind>`)
The code names are clear, and the simulation asks `roleOf(b.kind) === 'farm'`.
- **For:** clear ids, and one set of rules.
- **Against:** it rewrites all 214 comparisons and ten tables in the hottest code before any Norse
  feature exists. Every Rome test is at risk, and every future rule has to remember `roleOf`.
- **Cost:** a large refactor (L) with no player value of its own.

### Goods (a separate question with a different answer)
- **(a) Goods as roles too** (`clay` is soapstone, `oil` is cloth). This fails at once: the Norse have
  more goods than Rome (furs, amber, walrus ivory, glass beads, silver, stockfish, honey). Some ids would
  be new anyway, and saves and trade tables would read `oil` where cloth is meant.
- **(b) Own ids for goods that are different things; shared ids for the same thing.** Timber, ore (bog
  iron) and arms are shared. 13 new ids: `soapstone`, `ware`, `wool`, `cloth`, `honey`, `mead`, `silver`,
  `brooches`, `stockfish`, `furs`, `amber`, `ivory`, `beads`. This needs two seams: **what a role kind
  makes and uses is per civilization**, and **the four house goods are slots**, filled per civilization.

## Decision

**Option 1 for kinds, (b) for goods. Gods, money and patron are roles under the civilization's own words.**

The main reason: kinds are structure (what a building does in the simulation), so sharing them shares
the proven rules and balance. Goods and names are data, so giving them their own ids costs little and
keeps saves and trade honest.

### New kinds, only for new mechanics
| New `Kind` | Why it cannot be a role |
|---|---|
| `boatshed` | Builds longships and sends voyages, a mechanic Rome does not have (slice 5). |
| `fishrack` | Stockfish is a stored, tradeable good, but every Roman food building makes granary `food`. It is a raw producer beside water (the `claypit` pattern), so it is a cheap kind. |
| `jarlshall` | A great work. `WorkKind` and `Goal.work` need their own id, one to a town (slice 8). |

The requirements recommended a new kind for the **Thing stead**. I decided against it. With no new
mechanic, the Thing stead is the `curia` role: the town's governing assembly, with the tax bonus, appeal,
one to a town, and the need for a `forum` role (the "steward's hall") first. If the owner later wants a
Thing mechanic (law-speaking that lowers unrest, for instance), that is the time for a new kind.

### The Norse role table (names are history; numbers are Rome's until balanced)
| Role (`Kind`) | Norse | Role | Norse |
|---|---|---|---|
| `house` 0–8 | pit house → longhouse → hall farmstead | `well` | well |
| `farm` | barley field | `pigfarm` | byre (cattle) |
| `fishery` | fishing hut | `granary` | storehouse |
| `market` | market | `warehouse` | store barn |
| `olivegrove` | sheepfold (makes wool; its "crop" stage is the fleece) | `vineyard` | bee yard (makes honey) |
| `claypit` | soapstone quarry | `pottery` | stone carver (soapstone → ware) |
| `oilpress` | loom house (wool → cloth) | `winery` | mead brewery (honey → mead) |
| `carpenter` | silversmith (silver → brooches) | `lumberyard` | timber camp |
| `mine` | bog-iron pit (makes iron) | `smithy` | smithy (iron → arms) |
| `shrine` | holy grove | `temple` | hof |
| `forum` | steward's hall | `curia` | Thing stead |
| `prefecture` | watchman | `engineer` | wright (repairs) |
| `clinic` | healer | `baths` | bathhouse (heated stones, needs no pipes) |
| `barber` | comb-maker | `school` | rune master |
| `library` | saga teller | `theatre` | skald's hall |
| `amphitheatre` | games field | `circus` | horse-fight ground |
| `garden` | herb garden | `statue` | rune stone |
| `plaza` | paved yard | `arch` | picture stone (earned by driving off a raid, as the arch is) |
| `dock` | jetty | `tradepost` | trading post |
| `wall` / `gate` | palisade / gatehouse | `tower` / `fort` | watchtower / ring fort |
| `road`, `roadblock`, `bridge` | road (plank way on wet ground), road blocker, bridge | | |

**Not Norse:** `aqueduct`, `reservoir`, `fountain`, `orchard`, `cryptoporticus`, `greattheatre`.
I read the acceptance criterion "no Roman-only kind (aqueduct, baths, amphitheatre, olive grove,
vineyard) is offered" as **no Roman building is named or drawn**. The *roles* of baths, games, sheep and
bees stay, because without them Norse houses cap at level 4.

### Goods
- `Civ.goods` becomes enforced: warehouses, the trade tab, the world map and requests list only the
  town's own goods. `GOODS` stays the union of every civilization's goods. `PRICES` covers all of them.
- **Recipes per civilization.** `Civ.makes: Partial<Record<Kind, Good | 'food'>>` and
  `Civ.uses: Partial<Record<Kind, Good>>`. Rome's are today's `PRODUCES` and `CONSUMES` objects
  themselves. The simulation reads them through `makesIn(civ, kind)` and `usesIn(civ, kind)`, and
  `YARD` is derived from `makes`.
- **House goods are slots.** `Civ.houseGoods: readonly [Good, Good, Good, Good]` fills levels 5–8.
  Rome: `pots, oil, furniture, wine`. Norse: `ware, cloth, mead, brooches`. The `Needs` keys
  `pots|oil|furniture|wine` become `goods5|goods6|goods7|goods8`. `Needs` is worked out each tick and
  never saved, so no save changes.
- **Chains as built:** wool → cloth, honey → mead, soapstone → ware, bog iron (`ore`, named "iron") →
  arms, silver → brooches. Trade only: furs, amber, walrus ivory, glass beads. Two changes from the deck,
  each a one-input workshop as every workshop is today:
  - Mead is made from **honey** alone, as mead is historically. Ale from barley is not modelled.
  - **Iron → arms is one step:** the bog-iron pit makes the iron.

  A two-input workshop would be a new mechanic. Neither change is needed for the player to feel the
  Norse.
- **Silver.** The money is called *silver* (`textOf('norse').currency`). The good `silver` is shown as
  "silver bars", so a warehouse line and the purse never read alike. A raid's plunder comes in as money
  (silver). Bars are bought or taken as goods, for brooches.

### Money and patron
`funds` stays one number. The words are per civilization (`currency`, `patron`). The 38 Roman sentences
that say "denarii" or "Viriato" become functions of `textOf(civ)`, or get a Norse twin where the
sentence itself is Roman. The **Jarl** is the patron. `favour.ts` (requests, anger, warbands) is shared
as a role. The Norse add only **favour from raids** (slice 5) and Norse text ("the Jarl's housecarls").

### Gods
The four slots are roles. The ids stay as they are: they are save keys and carry mechanics.
**Freyja** = `ataegina` (harvest), **Njord** = `nabia` (sea and fishing), **Thor** = `bandua` (the
ward against raids; wrath weakens gates), **Odin** = `endovelicus` (healing, as in the Merseburg
charm). Slice 6 adds one Norse-only effect: Njord's blessing lowers voyage risk. A `Civ.gods` text
table names them.

### al-Andalus, a contemporary that cannot be played
`CivId` gains `'andalus'` (711 – 1031) with `playable: false`, `kinds: []` and its own goods list for
trade. Because `relation(norse, andalus)` overlaps, it gives trade, raids and `favourPerRoute -2` with no
new code. It brings partners (Ishbiliya, al-Ushbuna, Qadis, Qurtuba: new `PartnerId`s, never Rome's
`hispalis`, `olisipo`, `gades` or `corduba`) and raiders (`Level.raiders: ['andalus']`) on the two Norse
coast levels. The front page and `unlocked()` skip non-playable civilizations. It needs art only for its
caravan, ship and raider figures.

## Consequences

**Easier.** The Fjord is playable within one slice. Every Rome rule change reaches the Norse for free.
The Rome playthrough and sandbox tests are the guard that Rome is untouched. A third civilization costs
a roster entry, a role table, recipes, house-good slots, text and art.

**Harder.**
- Code and art name the role, not the thing. Two mitigations: the role table above is kept as a
  comment on `CIVS` in `civs.ts`, and `art/norse/` scripts open with a dictionary of the same table.
- Every place where a role carries a Roman-only rule needs a per-civilization seam. Known ones:
  baths needing piped water (`Civ.pipedBaths`), crop-stage art for the sheepfold and bee yard (art
  only), `YARD` and the "workshop needs its raw" rule from `main` (derived from `makes`), and
  `GOOD_LEVEL`/`HOUSE_GOODS` (slots). Each seam gets a test that Rome is unchanged and a test that the
  Norse value applies.
- One kind has one size, crew and wage for both civilizations. If balance needs a Norse number, add
  `Civ.tune?: Partial<Record<Kind, Partial<KindDef>>>` read through `defOf(civ, kind)`. Add it only
  when a ten-year run asks for it, not before.

**Risks.**
- A Roman assumption hidden in a role that no test catches. Answer: a ten-year Fjord run, compared with
  the Valley, from slice 2 onwards.
- The `Needs` rename touches the house card and the coverage advisor. It is mechanical, and the house
  tests guard it.
- Level, partner and good ids are permanent once a Norse save exists. The PO confirms the id list
  before slice 2 (`fjord`) and slice 7 (the rest).

**Follow-up work:** everything in `docs/scope/vikings-implementation-plan.md`.
