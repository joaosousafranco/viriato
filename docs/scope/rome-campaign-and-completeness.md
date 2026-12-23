# Scope: the Rome campaign, and the systems that make Viriato feel complete

Author: Kent Beck (Business analyst), for Leslie Lamport (Product Owner). Date: 2026-12-22.
Status: requirements only. No code has been changed.

## Goal

The owner said: *"add a rome campaign based on [Augustus] … follow the same game design and rules to
improve the game. At the moment the game looks like a demo, I want you to make it more complete."*

For the owner and their players: a campaign long enough to feel like a whole game (10 levels instead
of 4), plus the genre systems the game still lacks (gods and festivals, taxes and wages, great works,
commanding troops, sickness). Augustus / Caesar III shows **how the genre plays**. It is never a
source of content: places, goals, numbers, gods, building names and art are this game's own, taken
from Roman-era Lusitania (CLAUDE.md principle 1).

---

## 1. Gap audit

| Genre system | What Viriato has today | What is missing |
|---|---|---|
| **Housing evolution** | 9 levels (0 plot … 8), with capacity `HOUSE_CAPACITY` up to 60 (`types.ts:13`). Needs in order: road, water, food, shrine, baths+health+pots, school+fun+oil, groom+books+furniture, games+races+wine, plus appeal from level 6 (`houses.ts:60-62`). Evolve and devolve timers, eviction when a house shrinks. | Fewer tiers than the genre. Houses never react to taxes, gods or sickness. **Enough for now** (see section 4). |
| **Food** | Farm, orchard, pig farm and fishery, then granary, then market (`economy.ts:121-168`). Hunger stops settlers (`houses.ts:19`). | No food variety need. Not needed. |
| **Water** | Well, fountain, reservoir, aqueduct, piped baths (`water.ts`). | Nothing. |
| **Religion** | `shrine` and `temple` send a generic `priest`. Coverage is one house need (`b.shrine`) and 40% of culture (`ratings.ts:11`). | **No gods, no divine mood, no blessings or wrath, no festivals.** Shrines and temples have no deity. |
| **Entertainment** | Theatre (`fun`), amphitheatre (`games`) and circus (`races`) walkers (`economy.ts:33-48`). | No training buildings (actors' school and the like). Deliberately left out (section 4). Festivals are missing (they belong with religion). |
| **Health** | Baths (need piped water), clinic and barber walkers. Each is a house need. | **No sickness risk or outbreak.** Health is only a "need met" flag, so a town short of doctors risks nothing beyond devolving. |
| **Education** | School and library. | No third tier. Low value, left out. |
| **Safety and upkeep** | Fire and wear risk, prefect and engineer patrols plus call-outs, ruins (`economy.ts:253-308`). | Nothing. This is the strongest system. |
| **Taxes** | A forum's taxman collects at a fixed `TAX_PER_PERSON_MONTH = 0.9`, ×1.25 with a staffed curia (`economy.ts:12,200`). | **The player cannot set the tax rate.** Taxes have no effect on how willing people are to come or stay. |
| **Wages and labour** | Fixed wage per kind (`KINDS`), a fixed `WORKER_SHARE = 0.45`, a fixed staffing order (`economy.ts:57`). | **The player cannot set wages.** No labour priorities (left out, section 4). |
| **Finance overview** | The advisor's "town" tab shows totals: wages per month, taxes collected ever, trade in and out (`hud.ts:427-435`). | **No yearly ledger** (income and spending by cause, this year against last). |
| **Military** | Walls, gates, towers and forts that fire on their own. Forts with arms hit twice as hard. A `soldier` walker roams and hits raiders near the road (`defence.ts`, `walkers.ts:110`). Raids by level and difficulty. Viriato's war-bands. | **The player cannot command troops**: no rally point, no sortie, no recall. |
| **Great works** | `arch` (a passive monument) and `circus` (a big venue). Both are built at once. | **No monument built in stages** with delivered materials, and no goal that asks for one. |
| **Favour, requests, purse** | Complete (`favour.ts`, `purse.ts`, `council.ts`). | Nothing. |
| **Trade** | Caravans and ships, 8 partner towns, yearly quotas, price and demand events (`partners.ts`, `trade.ts`, `market.ts`). | Late levels need one or two more distant partners (see section 2). |
| **Advisors and overview** | One sheet with two tabs, `town` and `viriato` (`hud.ts:398-488`). The tabs show goals, tips and the council. | No treasury tab and no gods tab. Ratings say how to raise them, but not why they are where they are. |
| **Campaign** | 4 levels on 3 rungs, with one peace/war fork already at rung 3: plain against mountain (`levels.ts:63-147`). A new game starts only in the Valley. A win opens the next rung (`unlocked`, `levels.ts:172`). | **Too short.** The ranks (`strings.ts:349`, 4 entries) and salary (`purse.ts:6`, `SALARY` has 5 entries) both stop at rung 4. Every level offers every building, so a level "unlocks" nothing. Goals cannot ask for gods' mood or a great work. |

Engineering facts the builders need:

- **The LevelId save constraint.** The ids are storage keys: `slotKey(level)` (`save.ts:16`) and the
  `viriato.won` list (`save.ts:11,146`). `loadWins` silently drops ids it does not know. Therefore:
  **never rename or remove `valley`, `estuary`, `plain` or `mountain`, and never change their `step`**,
  because `rankOf` and `unlocked` read steps from saved wins. Display names can change freely (they
  live in `strings.ts`). New levels get new ids on rungs 4 and above.
- **What a new level touches.** Adding one means changing all of these:
  - `LevelId` (`types.ts:17`)
  - `LEVELS` (`levels.ts`)
  - a tile generator and a `River` (`maps.ts`)
  - `SITES` on the world map (`worldmap.ts:57`)
  - `S.levels[id]` (`strings.ts:350`)
  - the level tests (`tests/sim/levels.test.ts`, `campaign.test.ts`, `maps.test.ts`)
- **Rungs above 4 break three things today**: `S.ranks[rank]`, `SALARY[s.salary]` (the salary is set
  to `level.step` in `createLevel`) and the council's "+" cap.

---

## 2. The Rome campaign: a ladder of 10 levels on 7 rungs

**Shape.**
- It keeps a genre learning curve: each rung teaches **one** new system and leans its goals on it.
- It has three peace/war forks: at rung 3 (already in the game), rung 5 and rung 6.
- Winning **either** level of a fork opens the next rung. This is how `unlocked` already works.
- Rung 7 is a single finale.
- The four existing levels keep their ids, steps, maps and goals. Two get historical display names.

**Unlocks, given principle 6.** The Valley must keep offering every building. So "what a level
unlocks" means **the system it introduces**: its intro steps teach it, its goals ask for it, and its
threats test it. A system is live on every level from the moment it ships. Its pressure (wrath,
sickness and so on) starts only above a population threshold, as raids do today
(`RAID_MIN_POP = 120`), so the Valley stays gentle. `lacks` keeps meaning only "this land cannot
produce it".

**Partners.** A level is never also a partner, so no level is named after any of the 8 partner towns.
Two partners are new, both reached late:
- `hispalis` (land): sells oil and furniture, buys pots and timber.
- `ostia` (sea, Rome's port): sells furniture and wine, buys oil, wine and arms. Fee 600.

Their quotas are for the engineer to set and balance.

| Rung | id (display name) | Place and land | Goals | Teaches | Threats | Partners | Lacks |
|---|---|---|---|---|---|---|---|
| 1 | `valley` (The Valley) **kept** | Gentle river valley | 150 people | Roads, houses, water, food, shrine, forum | Raids after 2 years, small | as today | none |
| 2 | `estuary` → display **"Salacia"** (Alcácer do Sal, on the Sado) | River widening to the sea | as today: 250, culture 40, prosperity 45, peace 20, favour 40 | Industry, warehouse, trade, culture | Raids from year 3 | as today | as today |
| 3 peace | `plain` → display **"Pax Julia"** (Beja) | Dry plain, no river | as today, 15-year limit | Time limit, buying what the land lacks | Raids every 18 months | as today | as today |
| 3 war | `mountain` → display **"Mons Herminius"** (Serra da Estrela) | Crags and passes | as today, hold 8 years | Walls, towers, forts | Raids every 12 months | as today | as today |
| 4 | `mirobriga` (Mirobriga, Santiago do Cacém) | Hills near the coast, a sanctuary town | 400 people, culture 55, prosperity 50, peace 40, favour 50, **every god's mood ≥ 50** | **Gods and festivals** (Slice 2) | Raids every 18 months from month 30, god wrath | ebora, myrtilis, gades, olisipo | mine |
| 5 peace | `balsa` (Balsa, Ria Formosa lagoon) | Coastal lagoon, fish, salt marsh, little farmland | 500 people, culture 60, prosperity 60, peace 40, favour 55, **18-year limit** | **Taxes, wages and the yearly ledger** (Slice 3), **sickness** (Slice 6: marsh fevers) | Light raids, sickness | gades, olisipo, myrtilis, corduba, hispalis | lumberyard, mine |
| 5 war | `vipasca` (Metallum Vipascense, Aljustrel) | Dry rocky hills full of ore | 400 people, culture 40, prosperity 45, peace 65, favour 35, **hold 10 years** | **Commanding troops** (Slice 5) | Raids every 10 months from month 12, bands up to 14 (`bandBonus` 4) | myrtilis, corduba, ebora, scallabis | olivegrove, vineyard |
| 6 peace | `aeminium` (Aeminium, above the Mondego) | Hill town over a river bend | 650 people, culture 70, prosperity 65, peace 45, favour 60, **finish the Cryptoporticus** | **Great works in stages** (Slice 4) | Raids every 20 months | conimbriga, scallabis, olisipo, portuscale | none |
| 6 war | `bracara` (Bracara Augusta) | Wet green northern hills, forests | 600 people, culture 50, prosperity 50, peace 60, favour 45, **hold 12 years** | Troops against bigger bands, with walls, and sickness in a wet climate | Raids every 12 months from month 18, bands up to 16 (`bandBonus` 6) | portuscale, conimbriga, scallabis | olivegrove |
| 7 | `emerita` (Emerita Augusta, on the Anas) | Broad river plain, the capital of Lusitania | 900 people, culture 75, prosperity 70, peace 60, favour 60, gods ≥ 60, **finish the Great Theatre**, **25-year limit** | Everything together | Raids every 15 months, wrath, sickness | corduba, hispalis, ebora, myrtilis, olisipo, gades, ostia | none |

**Where these numbers come from.** The table matches the level definitions in `src/sim/levels.ts` as
of 2026-12-23, and `levels.ts` wins wherever the two differ. The win proofs (PR #18) were made against
`levels.ts`. Numbers that were tuned in balance work rather than set here:
- Vipasca's favour goal is 35 (lowered from 50 in the "gentler goals" change, with Viriato's requests
  every 20 months), and Scallabis replaces Gades as a partner because no sea reaches its hills.
- Bracara's goals are prosperity 50, peace 60 and favour 45, and its raids come every 12 months from
  month 18. These were set when the level was built.
- Emerita's favour goal is 60. This was set when the level was built.
- The win-proof work (PR #18) made Vipasca's and Bracara's raid bands bigger on purpose: up to 14
  (`bandBonus` 4) and up to 16 (`bandBonus` 6). Walls and towers are the answer to them.

Two open tasks are still changing Rome numbers: "Rebalance Aeminium and Emerita" (their funds and
goals) and "House appeal check, Balsa rebalance". When they land, the Aeminium, Emerita and Balsa
rows and the starting funds below must be updated to match.

**Starting funds.** Rungs 4 to 7 start with 5000, 5500, 5000, 6000, 6000 and 8000 (in table order,
both levels of a fork included). Request cadence tightens with each rung: `requests.first` from 14 to
20 months, `every` from 16 to 20. The engineer balances all of these with the 10-year sandbox run
(CLAUDE.md).

**Ranks and salary for rungs 0 to 7.**
- The 4 existing rank names stay.
- Add 4 more names. Assumption: `Elder of the Council`, `Lord of the Hill Forts`, `Keeper of the Peace`
  and `Heir of Viriato`.
- `SALARY` grows to 8 paid ranks. The existing 4 values stay the same; the engineer chooses the new
  ones.
- After the finale, the end screen shows `S.end.complete`.

### Acceptance criteria: the ladder (Slice 1)

```text
Given a save with wins ["valley","estuary","plain"] and a town in slot "viriato.save.mountain"
When the game loads after the ladder ships
Then all three wins are kept, the mountain town loads, and rung 4 (mirobriga) is open

Given no wins
When the front page lists levels
Then only the Valley can be started, and every rung-4+ level shows "Win level N to open this."

Given balsa has been won but vipasca has not
When the front page lists rung 6
Then aeminium and bracara are both open

Given a new town on any rung-4+ level
When it is created
Then its salary is that rung's salary, its rank name exists, and the council's "+" stops at the top rank

Given the emerita level is won
When the end screen shows
Then it names the top rank and says the campaign is complete

Given any level
When its map is generated twice
Then the tiles are identical (deterministic), the entry road at (0,30) reaches land, and any level with a sea partner has a valid berth (berthOf)

Given each level's partner list
When checked against PARTNERS
Then no level lists a partner of its own name, and every listed partner exists
```

Seen on the map: each new level has its own land (a lagoon, crags, a river bend), drawn beyond the
edges through `Land`, and its own site on the world map. On a phone, the front-page list of 10 levels
scrolls inside its card (principle 5), with locked rungs dimmed and finger-sized rows.

---

## 3. Missing systems, ranked by value to "feels complete"

Each slice can be played on its own and shipped as its own commit, following the `sim-change` and
`new-building` skills. **Every new field gets a default in `save.ts` and in `createLevel`.** Each
slice's goal type goes into `Goal` and `goalLines`, with its text in `strings.ts`.

### Slice 1: the ladder (levels 5 to 10 as data, ranks, salary, partners)
Value: highest. It turns 4 levels into 10, and needs no new mechanic to ship.
- New levels may first ship with only the existing goal types: people, ratings, favour, years and the
  time limit.
- Slices 2 to 6 then add their goal (gods, great work) to the level that teaches them.
- Acceptance criteria: in section 2.

### Slice 2: gods and festivals
Value: very high. This is the genre's most recognisable missing system, and it gives temples a reason
to exist.

**Rules**
- There are **four gods**, from the deities actually worshipped in Roman Lusitania. They are not the
  genre's roster:

  | God | Domain | Blessing (mood ≥ 80, once a year at most) | Wrath (mood ≤ 15) |
  |---|---|---|---|
  | **Ataegina** | Harvest and rebirth | Every farm's crop advances a stage | One farm's crop is lost |
  | **Nabia** | Rivers and the sea | Every working fishery and dock fills a load | A ship is turned back, or a fishery stops for 3 months |
  | **Bandua** | Protection | The next raid band is halved | Raiders break a gate faster for a year |
  | **Endovelicus** | Healing | Every house's health timer refills | A house falls sick (with Slice 6) or loses its health service |

- **Every shrine and temple is dedicated** to one god. The god is chosen when it is placed (the last
  choice is the default) and shown on its card. A temple's priest counts three times a shrine's.
- **Each god's mood is 0 to 100. It moves monthly** toward a target made of:
  - the share of houses visited by that god's priests (`b.shrine`, kept per god);
  - plus the effect of recent festivals;
  - minus a little for each year the god has gone without one.
- The existing `shrine` house need and the culture weight stay. Any god's priest meets the need.
- **Festivals.** Hold one from a temple's card or the Gods tab: pick the god and the size (small,
  medium or grand). Each size costs more denarii, and the grand one also costs wine. A festival raises
  that god's mood at once and gives a small favour bonus. There is at most one festival per god per
  year.
- **Pressure only above 150 people.** Wrath warns first:
  - news "Ataegina is angry";
  - the card's "Divine mood" line turns red at 30 or below;
  - after 3 months below 15, the wrath falls.
  - The remedy is named: build or dedicate a shrine to Ataegina, or hold her festival.
- **Old saves:** existing shrines and temples get a god by `id % 4`, and every mood starts at 50.

**Seen on the map (principle 2)**
- Each god's shrines and temples carry that god's colour: a banner or altar flame from `art/`.
- An angry god's temples go dark, with no flame.
- During a festival, a procession walks from the temple, and the temple and plazas within 4 tiles
  wear garlands for a month.
- Each wrath shows on the building it hits: a blighted farm, a ship sailing away.

**Phone and desktop**
- A new **Gods** tab in the advisor sheet has four rows. Each row has a mood meter, the number of
  shrines and temples, and a "Hold festival" button.
- The tablist must fit at 360 px upright: the tabs scroll sideways, or show an icon plus a short label.
- There is no new top-bar button.
- On a desktop, the tab opens from the advisor as the other tabs do.
- The dedication choice is a segmented control on the placement card, never a raw list.

```text
Given a town of 200 people with two shrines to Nabia and none to the others
When 6 months pass
Then Nabia's mood rises toward her coverage, and Ataegina's, Bandua's and Endovelicus's moods fall

Given Ataegina's mood has been 15 or less for 3 months and the town has 150+ people
When the next month begins
Then one farm loses its crop, news "Ataegina is angry" is queued, and the farm shows as blighted

Given a town of 100 people with every mood at 0
When a year passes
Then no wrath falls (below the threshold)

Given 300 denarii and a temple to Bandua
When the player holds a small festival to Bandua
Then funds fall by the small festival's cost, Bandua's mood rises by its bonus, and a second festival to Bandua is refused until a year has passed

Given a grand festival needs wine and the warehouses hold none
When the player opens the festival choice
Then "Grand" is disabled with the reason shown

Given Endovelicus's mood is 80 or more and no blessing in the last year
When the month begins
Then every house's health timer is refilled, and the next blessing cannot come for a year

Given an old save with 3 shrines (ids 4, 5, 6) and no god fields
When it loads
Then the shrines are dedicated to gods 0, 1, 2 (id % 4), every mood is 50, and the town plays on

Given the mirobriga level
When every god's mood is 50 or more and the other goals are met
Then the level is won; with one god at 49 it is not
```

### Slice 3: taxes, wages and the yearly ledger
Value: high, and cheap. These are the genre's two main levers, and both are missing.

**Rules**
- **Tax rate.** A 4-step choice: *Light, Fair (the default), Heavy, Crushing*. It multiplies
  `TAX_PER_PERSON_MONTH` by 0.5, 1, 1.5 and 2 in turn.
  - Light: settlers come a quarter more often.
  - Heavy: settler groups are halved.
  - Crushing: no settlers come, and each month one house in 20 sends out a homeless walker with a
    quarter of its people.
- **Wages.** A 3-step choice: *Low, Standard (the default), Generous*. It multiplies every `wageBill`
  by 0.8, 1 and 1.25, and sets `WORKER_SHARE` to 0.40, 0.45 and 0.50.
- **Defaults reproduce today's numbers exactly**, so old saves and existing tests do not change.
- **Ledger.** It records this year and last year:
  - income: taxes, trade, gifts given to the town;
  - spending: wages, building, festivals, requests sent in money, trade fees.
  - It rolls over at the new year.

**Seen on the map**
- With taxes above Fair, settlers arrive visibly more sparsely.
- With Crushing taxes, homeless walkers leave carrying bundles.
- With Low wages, the existing idle marks spread to more buildings as the crews shrink.

**Phone and desktop**
- A **Treasury** tab in the advisor sheet holds two steppers styled like the existing council pay
  stepper (same size and lettering), and the ledger as a two-column card that scrolls.
- Each step shows its consequence in one sentence from `strings.ts`.

```text
Given an old save without tax or wage fields
When it loads
Then the tax is Fair, wages are Standard, and a year of play gives exactly the same funds as before the change

Given a town of 200 people with a staffed forum
When the tax goes from Fair to Heavy for a month
Then the taxes due are 1.5x, and settler groups are halved

Given Crushing taxes and 20 houses
When a month passes
Then no settler arrives, and at least one house sends out homeless walkers

Given Low wages
When staffing runs
Then the monthly wage bill is 0.8x, and workers are 40% of the population

Given a year in which 500 denarii were collected in taxes and 300 paid in wages
When the new year begins
Then the ledger's "last year" shows taxes 500 and wages 300, and "this year" starts at 0
```

### Slice 4: great works built in stages
Value: high for the late game. It gives the peace branch and the finale a goal you can watch grow.

**Rules**
- Two new monument kinds, both original and historical:
  - **Cryptoporticus** (3×3; Aeminium's real vaulted forum terrace);
  - **Great Theatre** (5×5; Emerita's).
- **Each is built in 4 stages**: foundations, walls, vaults or seating, finished.
- **Each stage needs:**
  - denarii, paid when the stage starts;
  - goods carried by carts from warehouses: timber, clay and ore (iron cramps), as the existing goods
    stand in for stone and brick;
  - a crew of workers while it is being built.
- A stage completes only when its goods are delivered and its build time has passed with a crew.
- **Placing is allowed once per town.** Building it is a goal type: `work: Kind`.
- The finished work adds large appeal: the Cryptoporticus adds culture, the theatre adds the `fun`
  service in a wide radius.
- **Both kinds are offered in the Valley too** (principle 6). They are only *required* by aeminium
  and emerita.

**Seen on the map**
- Each stage has its own model, built from the `art/` scripts (foundation outline, then rising
  walls, and so on), with scaffolding while it is being built.
- Carts are seen delivering to it.
- An unstaffed site shows the idle sign.
- Its card lists each stage's goods as "have / need".

**Phone and desktop:** the stage list scrolls inside the card, and the "Start next stage" button is
finger-sized.

```text
Given a placed Cryptoporticus at stage 0, enough denarii, and warehouses holding its stage-1 goods
When the player starts stage 1 and its time passes with a crew
Then carts deliver the goods, stage 1 completes, and the stage-2 model shows

Given stage 2 lacks 10 timber
When the build time passes
Then the stage does not complete, and the card shows the missing timber

Given a town that already has a Great Theatre
When the player tries to place a second
Then placement is refused with a reason

Given the aeminium level with every other goal met
When the Cryptoporticus is unfinished
Then the level is not won; when it finishes, the level is won

Given a Great Theatre at stage 2 is demolished or burns
When it is lost
Then a ruin of a great-theatre site remains, and the goods spent are not refunded (warned on the demolish confirm)
```

### Slice 5: commanding troops
Value: medium-high. It gives the war branch control instead of watching.

**Rules**
- **A staffed fort musters a cohort.** Its soldiers number its crew, plus 1 for each 4 arms in store,
  up to 12.
- **Send them out**: the player sets the fort's **standard** on any open tile within 20 tiles. The
  soldiers march off the road (raider pathing rules) and camp there.
- **They fight** raiders within 2 tiles in melee. A soldier has more hit points than a raider and
  wears down. Wounded soldiers heal at the fort.
- **Recall** brings them home.
- With no standard set, the fort behaves as today: its patrol and volleys.
- Soldiers do not leave the map, and do not count toward population.

**Seen on the map**
- The standard is a banner on its tile.
- Soldiers march in step and fight with a clash animation.
- A fort whose cohort is out shows an empty yard.

**Phone and desktop**
- On a phone: tap the fort, tap "Set standard", then tap a tile. A cancel chip stays visible until
  the third tap.
- On a desktop: the same, plus Esc to cancel.
- A fort's card shows soldiers as "here / out / wounded".

```text
Given a staffed fort with 10 workers and 8 arms
When it musters
Then its cohort has 12 soldiers (10 + 2, capped at 12)

Given a cohort and a standard set 15 tiles away on open ground
When enough ticks pass
Then all soldiers stand within 1 tile of the standard

Given a standard 25 tiles away, or on water or rock
When the player tries to set it
Then it is refused with a reason

Given a raider within 2 tiles of camped soldiers
When ticks pass
Then the raider loses hit points to them each volley, and is slain before reaching a building

Given an out-of-range raid and no standard set
When the raid comes
Then the fort behaves exactly as before this change (regression)
```

### Slice 6: sickness
Value: medium. It gives health buildings a risk to answer (principle 3), and gives Balsa and Bracara
their character.

**Rules**
- **Houses at level 3 or higher build "Sickness risk"** while their `health` timer is empty. It builds
  faster when more people live within 3 tiles and near standing water, slower near a clinic.
- **A doctor's visit resets the risk; baths halve it.**
- **At 100, the house falls sick.** Half its people leave as homeless walkers, and the house cannot
  evolve for 6 months.
- **Endovelicus's wrath** can strike a sick house (Slice 2).
- **Pressure only above 150 people.**

**Seen on the map:** a sick house shows a pale cloth over the door and a dimmed roof, and its card
shows "Sickness risk", red from 70%. The advisor tips count the houses at risk.

**Phone and desktop:** a card line only. No new controls.

```text
Given a level-4 house in a town of 200 with no doctor reaching it
When months pass
Then its sickness risk rises, shows on its card, and turns red at 70

Given a doctor walks past that house
When the visit lands
Then its risk is reset to 0

Given a house reaches 100 risk
When the fall happens
Then half its people leave as homeless walkers, and it cannot evolve for 6 months

Given a town of 120 people
When years pass without doctors
Then no house falls sick (below the threshold)
```

### Slice 7: the overview screen (small, can ride along with Slice 3)
- The ratings lines say what holds each rating back. For example, "Culture 42: 38% of people have no
  school". This reuses `cultureNow` parts.
- The labour line splits workers by sector.

```text
Given a town where half the people have no school
When the advisor's goals are shown
Then the culture line names school as the largest gap
```

**Recommended build order:** Slice 1 → 3 → 2 → 6 → 5 → 4, with each level's special goal added as its
slice lands. Slice 3 comes before 2 because it is small and makes the festival costs readable in the
ledger.

**Breakdown, for each slice**
- **software-engineer:** sim test first, then the rules, `save.ts` defaults, strings, the HUD tab,
  then art in `art/`. Check in `?sandbox` on a phone viewport and on desktop.
- **automation-qa:** the Given/When/Then above as Vitest sim tests. One save-compatibility test per
  slice, using a fixture save from before the change. One 10-year sandbox run per balance-affecting
  slice, counting losses before and after.
- **functional-qa:** smoke test only (floor rule).
- **code-reviewer:** check save defaults, determinism (`hash`, never `Math.random`), no inline text,
  and the one `.switch` style.

---

## 4. Out of scope

| Item | Reason |
|---|---|
| Copying Augustus or Caesar III content (mission names, maps, god roster, building lists, numbers, art), or reading its code | Principle 1, and the hard limit in the brief. |
| More house tiers (beyond 8) | Prosperity and goods already give the ladder its curve. A new tier needs new art and goods for little "complete" feel. Reconsider after Slice 2. |
| Training buildings for entertainers (actors' and gladiators' schools) | They add chores, not decisions. Venues already need staff. |
| A third education tier (academy) | Low value. Culture already has school and library. |
| Labour priorities set by the player | Useful, but the fixed `STAFF_ORDER` works. It needs a new screen. Next candidate after Slice 6. |
| New goods (marble, stone, garum) and a quarry | Great works use timber, clay and ore. A new good touches trade, partners, art and save. |
| Enemy armies with siege engines and a separate battle map | Too large. Bigger raid bands plus troop command cover the war branch. |
| Other civilizations' campaigns | The foundation exists (`civs.ts`), but this task is the Rome campaign. |
| Changing the demo Valley's goals or building list | Principle 6. |
| A map editor or custom scenarios | Not asked for. |

---

## 5. Open questions, each with the assumption chosen

1. **Rome, yet Viriato is the patron.** The fiction is Lusitanian (ranks such as "Leader of the
   Lusitani", favour from Viriato), but the owner asks for a "Rome campaign" and Emerita Augusta was
   founded about a century after Viriato died.
   **Assumption:** keep Viriato as the patron throughout, since it is the game's identity. Use the
   Roman-era place names. Show no dates, so the anachronism stays quiet. The civ id stays `rome`.
2. **Rename existing levels?** **Assumption:** keep the ids and steps. Change the display names of
   `estuary`, `plain` and `mountain` to Salacia, Pax Julia and Mons Herminius, and move the world-map
   pin for `estuary` to Salacia (−8.51, 38.37). The Valley stays "The Valley" (principles 6 and 7).
3. **How many levels?** **Assumption:** 10 levels on 7 rungs, with forks at 3, 5 and 6.
4. **Gods: how many, and which?** **Assumption:** four Lusitanian deities (Ataegina, Nabia, Bandua,
   Endovelicus). This is historical and differs from the genre's roster.
5. **Do new systems apply to old towns?** **Assumption:** yes. They are live everywhere with safe
   defaults: moods at 50, Fair taxes, Standard wages. Pressure starts only above 150 people. A town in
   progress must not suffer wrath in its first year after loading. Add a 12-month grace period from
   the first load with the new fields.
6. **The owner says "push directly to main", but floor rules require a PR, and local `main` must
   equal `origin/main`.** **Assumption:** this is for the Product Owner to settle. Each slice is a
   small commit that passes the tests and the build, whichever route it takes.
7. **Great-work materials.** **Assumption:** timber, clay and ore, with no new good.
8. **Names of the ranks above rung 3.** **Assumption:** the four given in section 2. The owner can
   reword them in `strings.ts`.
9. **Numbers** (costs, festival prices, moods, quotas). **Assumption:** the values here are starting
   points. The engineer balances them with the 10-year sandbox run and records the before and after.
