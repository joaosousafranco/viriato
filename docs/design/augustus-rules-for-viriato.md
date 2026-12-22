# Viriato game rules, modelled on Augustus

*Katherine Johnson, Tech lead. 2026-12-22. A study of Augustus (github.com/keriew/augustus, read at the
latest commit, cloned to `/tmp/augustus`) set against Viriato at `3ef9c4e`. No code changed.*

## 0. What this document is, and the one rule it keeps

The owner asked for Viriato to play the way Augustus plays: the same systems, the same causes and
effects, the same feel, with 3D graphics. This document is the rulebook for that. For every system it
says:

- **Augustus:** how the system works there, as rules in our own words, with the source file it was read
  from so that anyone can check it.
- **Viriato target:** the rule Viriato should follow.
- **Viriato today:** what the code does now, with file references.
- **Gap:** what has to change, and how big it is (S = a day, M = a few days, L = a week or more).

**The fidelity rule.** Viriato copies Augustus's *mechanics*: which systems exist, what drives what, the
order things happen in, the ratios and time scales that make the game feel the way it does (for example
"one raw-material yard keeps two workshops busy", "a walker's visit lasts about half a year", "fire risk
builds five times faster in a shack than in a villa"). It does **not** copy Augustus's or the original
game's names, art, maps, scenario content or data tables. Viriato keeps its own Lusitanian buildings,
places, goods, gods and tuned values. This is CLAUDE.md principle 1, the owner's earlier decision on the
campaign, and also a licence matter: Augustus is AGPL-3.0, so no code or data is carried over, only the
behaviour as described here. Where this document gives an Augustus figure, it is there to show the
*shape* or *scale* to calibrate against, never as a value to paste in.

Where Augustus and Viriato's principles disagree, the principle wins and the difference is written down.
Three examples recur:

- **Visible on the map** (principle 2): every state Augustus shows in a panel must also show in the town.
- **Nothing lost without warning or remedy** (principle 3): Augustus sometimes destroys without warning
  (a plague house below 40 city health is wiped out; a tutorial fire before prefects exist). Viriato
  always warns first and always offers a fix.
- **Phone first as much as desktop** (principle 8): Augustus's many small panels become cards that scroll.

---

## 1. Time

**Augustus** (`game/tick.c`). 50 ticks make a day, 16 days a month, 12 months a year. Work is spread
over the ticks of a day so that each system runs once a day at a fixed slot: house room, migration,
eviction, labour, desirability, evolution, fire and collapse, crime, walkers spawning, coverage decay.
Monthly: food eaten, taxes, wages, interest, ratings of culture and favour, gods, festivals, random
events. Yearly: births and deaths, prosperity and peace ratings, favour review, tribute, trade quotas
reset.

**Viriato target.** Keep Viriato's own clock but keep Augustus's *cadence*: daily systems, monthly money
and moods, yearly reviews. The order inside a day matters in the same places it does in Augustus: staff
before services, walkers before houses, money last.

**Viriato today.** `src/sim/step.ts`: 10 ticks to a staffing pass, 20 to a services pass, a month is
`TICKS_PER_MONTH`. Monthly ratings, favour, purse, market, money. Already the same cadence.

**Gap.** None structural. Yearly prosperity and peace (section 25) need a yearly hook. S.

---

## 2. Land and placement

**Augustus** (`building/construction.c:building_construction_can_place_on_terrain`).

- Farms need at least one meadow tile in or touching the footprint. How much meadow does not change output.
- Mines and quarries need rock within one tile; a timber yard needs trees within one tile; a clay pit
  needs water or shore within three; a sand pit water within nine.
- Docks and wharves stand on the shore facing open water. Towers and gatehouses stand on walls.
- No military building on the map's outskirts.
- Rubble and marsh lower desirability; buildings cannot go on water, rock or trees except as noted.

**Viriato target.** Same rules with Viriato's terrain: farm kinds need fertile ground touching the
footprint (not under every tile); quarry-type yards beside rock; lumber yard beside forest; clay pit near
water; dock on the coast or river reaching the sea.

**Viriato today.** `src/sim/build.ts:terrainError` and `SITE` rules. Farms need every footprint tile
fertile; forest and rock are looked for two tiles out; the clay pit has no ground rule.

**Gap.** Loosen farms to "fertile ground touching", tighten yards to one tile, add the clay pit's water
rule. S. (Changing this can make old saves contain buildings that would not be allowed now: they stay.)

---

## 3. Housing ladder

**Augustus** (`building/house_evolution.c`, `building/model.c` data).

- Twenty house levels in four bands: tents, shacks and hovels, casas and insulae (plebs), villas and
  palaces (patricians).
- Each level names what it needs: desirability band, water tier (well, latrine, fountain), entertainment
  points, education level (1 school or library, 2 both, 3 both plus academy), number of gods served,
  barber, bathhouse, health level (1 clinic, 2 clinic plus hospital), number of food types, and the goods
  pottery, oil, furniture, wine (the top palaces want two kinds of wine).
- **Hysteresis.** Each level has a lower desirability to fall back and a higher one to climb. A house
  that fails its *current* level's needs falls; one that meets the *next* level's needs climbs; one in
  between holds. Climbing happens on the first daily check that passes; falling needs several failed
  checks in a row.
- **Merging and size.** Four small houses of one level in a square merge into one 2×2 house. Upper
  insulae grow to 2×2, larger villas to 3×3, the top palaces to 4×4, swallowing lower houses, open land
  or gardens; without room the card says "no room to grow". Falling back splits them again, sharing out
  people and stock.
- Capacity rises with level, slowly in the low bands and in large steps when a house grows a size.
- Houses give off desirability too: tents lower their neighbours, palaces raise them.
- Each level has a tax multiplier (tents pay little, palaces many times more) and a prosperity value.

**Viriato target.**

- Grow from today's 9 rungs to a ladder of about 16 to 20, in the same four bands, with Lusitanian and
  Roman names of Viriato's own (round huts of the castro, thatched houses, tiled houses, insulae,
  villas, domus). Exact names and numbers are Viriato's.
- Needs become *graded*, as in Augustus: water tier, entertainment points, education level, number of
  gods, health level, number of foods, and goods.
- Two thresholds per level for appeal, with the same climb and fall rules.
- Merging of small houses into 2×2 blocks and larger multi-tile villas, with the model growing in the
  3D town (principle 2: a grown house *looks* bigger).
- Tax multiplier and prosperity value per level.

**Viriato today.** `src/sim/houses.ts`: levels 0 to 8 with yes/no needs (`LEVEL_NEEDS`), capacity 5 to
60, one appeal threshold (`LEVEL_APPEAL`), climbs after 60 ticks and falls after 160. Already: devolve on
current, evolve on next, hold between. Goods start arriving one level early (`walkers.ts:serve`), as in
Augustus.

**Gap.** L, art included (new house models per level and per size). Do it after food variety (section
10), since food types are one of the needs.

---

## 4. Desirability (Viriato's "appeal")

**Augustus** (`map/desirability.c`, `building/building.c`).

- Each building, garden, statue and some terrain spreads a value that is strongest next to it and fades
  in steps out to a range (at most eight tiles). Values add up per tile, clamped both ways.
- Good: gardens, plazas, statues, temples, governor's homes, rich houses, water's edge, higher ground.
- Bad: industry, markets, prefectures, granaries, warehouses, forts, rubble, marsh, poor houses,
  aqueducts.
- A house reads the best tile under its footprint.
- It is used three ways: the house ladder's band, a bonus to the house's mood, and the "outskirts" malus.

**Viriato target.** Same: per-tile appeal field with falloff, all buildings contributing (including
houses, markets, prefectures, schools, workshops), terrain contributing, read by every house level, and
used for climb and fall bands and for mood. Show it: an appeal overlay the player can switch on.

**Viriato today.** `APPEAL` in `src/sim/types.ts` with flat value inside a radius, only some kinds,
read from level 5 up (`houses.ts:appealScan`), one threshold.

**Gap.** M. Rework the appeal scan into a cached grid recomputed when buildings change; keep it pure.

---

## 5. Population, migration and the census

**Augustus** (`city/migration.c`, `building/house_population.c`, `city/population.c`).

- City mood sets an immigration percentage in bands: very happy towns draw a full stream, middling ones a
  trickle, unhappy ones none, and below that people leave.
- Newcomers walk in from the map's entry in groups and go first to houses with plenty of room. People who
  find no room are counted ("refused").
- No newcomers while invaders are on the map. Nobody leaves a very small town.
- Emigrants leave only from the poorer houses; patricians never leave.
- People have ages. Each year births by age band and deaths by a table read with city health.
- Houses cut off from the entry road, or overcrowded after falling a level, turn people out as homeless
  walkers who look for room elsewhere.

**Viriato target.** Same: mood bands drive both arrivals and departures; arrivals stop during a raid;
houses not reachable from the entry evict their people as walking homeless (seen on the road); an age
census with yearly births and deaths that health affects.

**Viriato today.** `houses.ts:stepImmigration` (settlers whenever a house has room, banded by tax and
wages through `settlerBandOf`), `stepLeaving` (below mood 15 only), no ages, no homeless walkers, raids
do not stop settlers.

**Gap.** M for mood-banded migration, raid block and homeless walkers; M for the census.

---

## 6. Labour

**Augustus** (`city/labor.c`, `building/figure.c:spawn_labor_seeker`).

- Workers are a share of working-age plebs. Patricians do not work.
- Buildings belong to nine labour categories. The player can rank categories 1 to 9; ranked ones fill
  first, the rest share what is left.
- **Labour access.** A building sends out a labour seeker; it only gets workers if that walker has passed
  houses recently. Water and engineering buildings are exempt.
- Inside a category, workers are shared in proportion to how many houses each building reaches.
- Unemployment is unemployed over available workers.

**Viriato target.** Same categories (named for Viriato's menu groups), player priorities on the labour
card, labour seekers walking from buildings (a visible figure, principle 2), and the "no one nearby to
work here" state shown on the building as an idle sign.

**Viriato today.** `economy.ts:stepStaffing` hands workers out in a fixed `STAFF_ORDER`, one per kind
round-robin. Workforce is 40 to 50% of all people by wage step (`WORKER_SHARES`). No labour access check.

**Gap.** M. Keep Viriato's wage-to-workforce idea only if the owner wants it; Augustus uses a fixed share.

---

## 7. Mood (Augustus's "sentiment")

**Augustus** (`city/sentiment.c`).

- Each house has its own happiness, moving at most a couple of points per update toward a target made of:
  a base by difficulty; a tax term (low tax pleases, high tax angers, harder above the base rate); for
  plebs, wages against Rome's wage and an unemployment term above about 5%; squalor (living below the
  town's average level); a bonus for high desirability; spare entertainment and spare food types; recent
  festivals and games.
- City mood is the population-weighted average. It drives migration (section 5), strikes in industry and
  crime (section 20).

**Viriato target.** Per-house mood with the same parts, drifting slowly, town mood as the average. Show
it: an unhappy house shows it (a figure arguing at the door, a sign), the town mood sits on the HUD.

**Viriato today.** `src/sim/mood.ts`: one town mood from tax, wages, hunger and idleness, computed at
once, used for settlers and leaving.

**Gap.** M. Needs Rome's wage (section 18) and food types (section 10) to be complete.

---

## 8. Walkers and coverage

**Augustus** (`building/figure.c`, `figure/movement.c`, `figure/service.c`, `building/house_service.c`).

- One walker of a kind out per building at a time. The next waits a delay set by staffing in five bands;
  no staff, no walker.
- **Roaming.** A new walker first heads for a road about eight tiles out, each walker of that building
  taking the next compass direction in turn. Then: one exit, take it; two, go straight or turn the
  remembered way; three or more, choose at random without going back, steering back toward the target now
  and then. When its walk length runs out it goes home by the shortest path.
- **Coverage on every tile,** going out, roaming and coming home: every house within two tiles is marked
  as served. The mark fades over about six months. The tax collector's mark fades faster.
- **Destination walkers** (market buyers, cart pushers, performers going to a venue, prefects to a fire)
  ignore road blockers. **Roamers** obey them, by permission group: maintenance, priests, market traders,
  entertainers, medicine, education, tax, labour seekers, missionaries, watchmen.
- Schools send four children at once, one each way, who run fast and vanish at the end.

**Viriato target.** Same. Two cheap changes give most of the feel: (1) coverage on the way out and home,
not only while roaming; (2) the rotating first direction. Add labour seekers and the missing pass groups
(barkeep, labour seeker).

**Viriato today.** `src/sim/walkers.ts`: one walker per building (`hasWalker`), spawn cooldown divided by
crew, roam 26 tiles, coverage radius 2, roamers obey blockers by `PASS_GROUPS`. Coverage lasts about
nine months (`SHRINE_TICKS`), only while roaming. Roamers prefer unseen tiles at random.

**Gap.** S for the two changes, S for coverage length, M for labour seekers.

---

## 9. Water

**Augustus** (`map/water_supply.c`). Water is by area, recomputed daily, no walker. Wells serve a small
radius and give the lowest tier; latrines (staffed) a little more; fountains the top tier in a larger
radius but only if staffed and inside a reservoir's reach. Reservoirs stand by water or are joined to one
by aqueduct; a reservoir passes water along aqueducts to the next. Bathhouses need water to work.
Contaminated water (an event) cuts health.

**Viriato target.** Same three tiers (well, a latrine of Viriato's own, fountain), staffed fountains and
latrines, wet aqueducts drawn running (already true), baths that stop without water.

**Viriato today.** `src/sim/water.ts`: wells radius 4, fountains 6, reservoirs 8, fountains unstaffed,
one water flag.

**Gap.** S to M (a latrine model; tiers feed the housing needs of section 3).

---

## 10. Food and farming

**Augustus** (`game/resource.c`, `building/industry.c`, `city/resource.c`).

- Five foods (grain, vegetables, fruit, meat, fish). Each farm makes one; a fishing wharf with boats makes
  fish.
- Output grows with staff, linearly; a full crew makes its load in a fixed time; crops show their growth.
- Houses eat about half their people's worth a month, shared over the food types they hold. Each type held
  counts toward the level's "number of foods" need, a mood bonus and prosperity.
- A market buyer fetches food from granaries; the market trader hands one food type per visit, filling
  the house to a few months of stock.
- Climate can halve grain.

**Viriato target.** Food types: grain (farm), fruit (orchard), pork (pig farm), fish (fishery), plus
Viriato's own fifth (for example chestnuts or olives for the table, from Lusitania's real diet). Houses
need one, two, three types as they climb. Granaries store each separately.

**Viriato today.** One `food` pool (`houses.ts:FOOD_PER_PERSON_MONTH`), farm, orchard, pig farm and
fishery all make the same food.

**Gap.** L. The single most important gap for feel: it drives the house ladder, mood and prosperity.

---

## 11. Industry

**Augustus** (`building/industry.c`, `figuretype/cartpusher.c`).

- Raw yards (clay, timber, olives, vines, iron, marble, sand, stone, gold) and workshops (pottery,
  furniture, oil, wine, weapons; Augustus adds bricks from sand and clay, and concrete for monuments).
- One load of raw makes one load of goods. **One raw yard keeps two workshops busy.**
- A workshop takes the whole raw load when it starts a batch, and accepts deliveries only while it holds
  fewer than two loads.
- A finished load waits at the building for a cart pusher.
- Production stops with no labour access, on strike, with no raw material, or under a curse.
- **Strikes:** when town mood is low, a few industries stop for a while and send protesters out.
- Mines and pits can collapse as a random event.

**Viriato target.** Same ratios and rules with Viriato's goods (clay to pots, olives to oil, grapes to
wine, timber to furniture, ore to arms), the two-loads rule, strikes visible as idle workshops with a
protester, and marble and a two-input good when monuments need them.

**Viriato today.** `economy.ts:grow`, `ship`; producers and workshops at one to one, continuous use.

**Gap.** S for the ratio and two-loads rule; M for strikes; M for marble and bricks.

---

## 12. Storage and logistics

**Augustus** (`building/granary.c`, `building/warehouse.c`, `building/storage.c`, `figuretype/depot.c`).

- **Granary:** food only, a fixed number of loads, each food kept apart.
- **Warehouse:** eight bays, one good per bay.
- **Orders per store and per good:** not accepting, accepting, getting, maintaining, with a fill limit in
  quarter steps; "empty all"; which walkers may draw from it (markets, traders, dock, requests).
- A store accepts deliveries only when fully staffed; a getting store needs half staff and sends its own
  cart to pull from other stores.
- Warehouse workers also push raw materials to workshops and food to granaries.
- **Cart pushers** look for a destination in a fixed order: a store that is keeping the good, a granary
  for food, a workshop with room, then any store.
- **Depots** (Augustus): a standing order to carry one good from one store to another under a condition,
  with up to three carts by staffing.

**Viriato target.** Same: per-store, per-good orders on the store's card (switches and a slider, using
the one `.switch` style), bays drawn in the warehouse model, getting carts seen on the road.

**Viriato today.** Granary is one pool; warehouse has no bays; town-wide stockpile and mothball exist
(`s.stockpiled`, `s.idled`). No per-store orders, no getters, no depots.

**Gap.** L (UI-heavy). Per-store orders are the player's main logistics tool in Augustus.

---

## 13. Markets

**Augustus** (`building/market.c`, `figuretype/supplier.c`, `figure/service.c`).

- One buyer at a time, fetching in priority: a good the market has none of, the scarcest good, then food
  below a level.
- The market trader roams and gives each house one food type per visit and goods up to a few months of
  what its level uses.
- Demand fades for goods nobody asks for.

**Viriato target.** Same priority list and one-food-type-per-visit rule, once food types exist.

**Viriato today.** `walkers.ts`: two buyers (food and goods), one food cap, the seller fills the larder at
once.

**Gap.** S after section 10.

---

## 14. Health and sickness

**Augustus** (`city/health.c`, `figuretype/service.c`).

- Each house has a health score from clinic and hospital coverage, baths, barber, water, food types and
  its level. City health drifts toward the weighted average.
- Each house's sickness rises with poor health and crowding, slower with good city health and hospitals,
  faster in marsh. Trade ships, caravans and carts carry sickness between stores and houses.
- At the top, plague: people die; a doctor walks to the house and shortens it.
- With low city health, random epidemics.
- Deaths in the yearly census read city health.

**Viriato target.** Same structure, keeping principle 3: rising sickness shows on the card and on the
house ("Sickness risk", red from 70%), a doctor can always be called, and no house is destroyed outright.
A hospital (Viriato's valetudinarium) joins the clinic.

**Viriato today.** `src/sim/sickness.ts`: risk in unvisited houses level 3 up, crowding and wet ground and
the level's `fever` speed it, a clinic nearby halves it, a visit clears it, at 100 half the people leave.

**Gap.** M (city health, hospital, carried sickness, health score per house).

---

## 15. Religion

**Augustus** (`city/gods.c`, `city/festival.c`).

- Five gods. Each god's target mood is the share of the population its temples can serve (shrines little,
  small temples more, large temples much more, an oracle for all gods), plus: a festival bonus that fades
  month by month, a bonus for the god with most temples, a malus for the one with fewest, and a floor
  for small towns.
- Mood moves a point a day toward the target.
- Low mood builds wrath; enough wrath brings a small curse, a lot a large curse (each god its own: sinks
  ships, burns a building, stops trade, spoils food, sends raiders). High mood can bring a blessing.
- Festivals cost by population (three sizes, the largest also wine), happen a few months after being
  ordered, reset the god's festival clock and lift the town's mood.
- Houses need a number of different gods served to climb.
- God effects switch on only from a middle rank of the campaign.

**Viriato target.** Viriato's four Lusitanian gods (Ataegina, Nabia, Bandua, Endovelicus) stay. Adopt:
temple capacity against population as the main driver, priests still walking and covering houses (for
the "number of gods" housing need), the most/fewest temples rule, wrath built up in steps with two sizes
of curse, festivals priced by population and held after a delay, and god effects only from rung 3.

**Viriato today.** `src/sim/gods.ts`: mood from priest visits weighted for temples, four a month; wrath
after three months low; blessing at high mood, once a year; festivals at fixed prices, at once.

**Gap.** M.

---

## 16. Entertainment

**Augustus** (`figuretype/entertainer.c`, `building/entertainment.c`, `building/house_service.c`).

- Venues (theatre, amphitheatre, colosseum, hippodrome; Augustus adds the tavern and arena) put on shows
  only when a performer arrives from a training building (actors' colony, gladiator school, lion house,
  chariot maker). The performer walks to the venue with the shortest show left (weighted by distance);
  a show then runs for about two months.
- The venue sends out its own walker. Two shows at an amphitheatre count double.
- A house's entertainment is a sum of points from the venues that reached it; levels need more points.
- The tavern needs wine (and food for more points).

**Viriato target.** Training buildings of Viriato's own (a players' hall, a gladiator school, a beast
house, a stable of charioteers), performers seen walking to venues, a show running only after one
arrives, points-based entertainment, and a tavern that uses wine.

**Viriato today.** Theatre, amphitheatre, circus spawn walkers directly (`ROAMER_OF`); entertainment is a
yes/no need.

**Gap.** L (four buildings with art, performers, points).

---

## 17. Education and culture buildings

**Augustus.** School (children walkers), library, academy; education level 1 to 3 for houses. Culture
rating counts schools, academy, library, theatre and religion coverage (section 25).

**Viriato target.** School, library, and an academy of Viriato's own (a rhetor's school), giving
education levels 1 to 3.

**Viriato today.** School and library, yes/no needs.

**Gap.** M (one building with art, graded education).

---

## 18. Government, taxes and money

**Augustus** (`city/finance.c`, `city/emperor.c`, `building/government.c`).

- **Senate** (one per city) and **forums** send tax collectors. Covered houses pay monthly: people × the
  level's tax multiplier × the tax rate. Uncovered houses pay nothing.
- **Tax rate** set by the player in a range; above the difficulty's base rate it angers people.
- **Wages:** one rate for all workers, measured against **Rome's wage**, which moves through events. Pay
  above Rome's wage pleases plebs and helps prosperity; below hurts both.
- **Governor's homes** (house, villa, palace) hold the governor's savings and raise desirability.
- **Salary** chosen by rank, paid monthly into personal savings; paying yourself above your rank costs
  favour each year. Savings carry over between missions and buy gifts for the ruler.
- **Debt:** the treasury can go below zero. Interest is charged monthly. The first time, Rome sends a
  rescue loan and prosperity drops; staying in debt costs favour in steps and finally caps it low; far
  below zero, nothing can be built and no salary is paid.
- **Tribute** once a year: a share of profit or a sum by population. Unpaid tribute costs favour and
  prosperity.
- **Levies:** monthly upkeep on forts, temples, towers and monuments.
- A yearly ledger with these lines in and out.

**Viriato target.** Same: house-level tax multipliers, collection only from covered houses, a tax rate,
Rome's wage (the "wage of the province" set by Viriato's ruler) as the benchmark, staged debt with a
rescue loan and interest instead of losing at once, tribute, levies, and the ledger lines for all of
them. One curia per town.

**Viriato today.** `economy.ts`, `mood.ts`, `purse.ts`, `ledger.ts`: flat tax per person, collected by
the forum's taxman on the spot; wage steps per building kind; salary ladder, savings, gifts as in
Augustus; losing outright below −500 (`LOSE_FUNDS`).

**Gap.** M for tax by level and Rome's wage; M for staged debt (this changes how a level is lost: check
with the owner before building); S for tribute and levies.

---

## 19. Fire, collapse and maintenance

**Augustus** (`building/maintenance.c`, `figuretype/maintenance.c`).

- Every building builds collapse risk daily, faster on unlucky days, and collapses past a fixed line. An
  engineer passing resets it.
- Fire risk builds on unlucky days, by kind: poor houses fastest, middle houses and other buildings at a
  medium pace, villas slowest; desert maps faster, northern maps not at all. A prefect passing resets it.
- Past the line the building burns; a burning ruin lasts about two months, then becomes rubble. Fire can
  spread to a neighbour, downwind first.
- Prefects go to fires within reach and fight invaders.

**Viriato target.** Keep Viriato's principle 3 shape (risk shown on the card, red from 70%, a call-out
remedy) and adopt Augustus's pace and weighting: risk by building kind and house level, a deterministic
line rather than a slow roll after 100, climate by level, and fire spread downwind. Collapse should come
in months, not years, so engineers matter as they do in Augustus.

**Viriato today.** `economy.ts:stepFire`: flat `FIRE_PER_TICK` and `WEAR_PER_TICK` for all kinds, then a
small chance each tick past 100; collapse takes about thirteen years; no spread. Prefects and engineers
are also called straight to a building at risk (Viriato's own addition, keep it).

**Gap.** M. Balance against a ten-year sandbox run before and after (CLAUDE.md rule).

---

## 20. Crime and riots

**Augustus** (`figuretype/crime.c`, `city/sentiment.c`).

- When the unhappiest house is below a mood line, a roll against city mood may spawn, by how unhappy it
  is: a protester; robbers who take money from the treasury; looters who take goods from a store; at the
  very bottom, rioters who knock down buildings (governor's homes, venues, health, rich houses first).
- Crime has a cooldown and lifts that house's mood a little.
- Prefects catch criminals. Peace rating counts crime and riots.

**Viriato target.** Same, with figures seen in the street, losses named in the news, and the warning
first (an unhappy house shows it before anyone steals).

**Viriato today.** None.

**Gap.** M (needs per-house mood, section 7).

---

## 21. The army

**Augustus** (`building/barracks.c`, `figure/formation*.c`, `figure/combat.c`, `city/military.c`).

- **Forts** of several types (heavy infantry, javelins, horse, auxiliaries, archers), each up to 16 men,
  a limit on the number of legions.
- **Barracks** (one) trains recruits from the town; heavy infantry need one weapon each. A **military
  academy** trains them better. A **mess hall** feeds soldiers; hungry soldiers lose morale and recruit
  slowly. Without a mess hall forts cannot be placed.
- **Morale** rises at rest in the fort, falls in long campaigns and with losses; broken units flee.
- **Formations** and commands: hold, column, line, tortoise, mop up; flank and rear attacks deal more.
- **Towers** get a sentry from the barracks and then a ballista; walls and gatehouses block.
- **Distant battles:** the ruler asks for legions to be sent; sending enough in time earns favour and a
  triumphal arch; failing costs favour.

**Viriato target.** Viriato's cohorts and standards stay as the base. Add, in order: a barracks that
recruits from the town and takes arms; fort types; a limit on forts; soldiers' food (a mess hall of
Viriato's own) and morale; formations; distant battles that earn arches.

**Viriato today.** `src/sim/troops.ts`, `defence.ts`: a fort raises up to 12 identical men from its crew
and arms, one a month; cohorts sent to a standard; towers and forts shoot volleys.

**Gap.** L, in steps.

---

## 22. Enemies

**Augustus** (`scenario/invasion.c`, `figure/formation_enemy.c`, `map/natives.c`).

- Invasions are scheduled per scenario, warned years ahead on the empire map ("distant", "closing", "at
  the door"), sized by the scenario and difficulty, made of several unit types by enemy people, and split
  into formations.
- Each army has an attack type: food chain, gold (senate, forum), best houses, troops, or random, and
  goes for the nearest building of that kind; it turns on a legion close by unless it outnumbers them.
- The ruler's own army comes when favour is very low; it can turn back if favour recovers.
- Natives grow angry unless a missionary visits, and attack when they claim land.
- Earthquakes, gladiator revolts and the gods' raiders add danger.

**Viriato target.** Raiders of the peoples of Viriato's time (already per civ), with unit types,
attack types, warnings on the world map ahead of time, and the ruler's warband that turns back when
favour recovers.

**Viriato today.** `defence.ts`: raiders of one type, nearest building or a wall breach, flee after one
sack; `favour.ts:stepWrath` warband that is cancelled only before it arrives.

**Gap.** M to L.

---

## 23. Trade and the empire map

**Augustus** (`empire/*.c`, `figuretype/trader.c`, `building/dock.c`, `city/trade.c`).

- Cities on the empire map: ours, trade (route can be opened for a fee), future trade (opens after an
  expansion year), distant (none). Routes are by land or by sea.
- Each route lists goods the city buys and sells, each with its own yearly limit, kept apart for buying
  and selling, reset every year.
- Traders come often (caravans every few days, ships every month), up to three per city at a time, each
  carrying a small load. They score every warehouse by what they can buy or sell there (dear goods count
  more) and by distance, trade one load at a time, choose the good with the least-used quota, then move
  to the next warehouse.
- Ships need a working dock; dockers carry goods between ship and stores; docks can refuse routes or
  goods.
- Per good: import, export or both, with "keep at least" for exports and "stop at" for imports.
- Separate buy and sell prices per good; scheduled price changes move both; scheduled demand changes
  alter a route's limit.
- Random trade troubles stop land or sea trade for a while.

**Viriato target.** Same. Notable fixes: separate buy and sell quotas for a town that does both;
several traders per town visiting several stores; future-trade towns opening in a later year; trade
troubles as events.

**Viriato today.** `src/sim/trade.ts`, `partners.ts`, `ships.ts`, `economy.ts:stepCaravans`: route fees,
land and sea, yearly quotas, import/export with reserves, scheduled price and quota changes. One caravan
or ship per town every two months to one post; one price per good with an import mark-up; `quotaOf` mixes
buy and sell for the same good.

**Gap.** S for split quotas (a bug against the target); M for trader flow; S for future-trade towns.

---

## 24. The ruler: favour and requests

**Augustus** (`city/ratings.c:update_favor_rating`, `scenario/request.c`, `city/emperor.c`).

- Favour falls a little every year until the mission is won; tribute unpaid costs more each year;
  paying yourself above your rank costs, below earns; at a quarter, half and three quarters of the time
  allowed, favour rises if every goal is at that share, falls if not; imperial festivals raise it.
- Requests are scripted per scenario: a good, money or troops, an amount, a deadline, a reminder near the
  end, a grace period with a favour cost, a larger cost if ignored, the reward arriving a few months after
  sending (half if late). Several can be open.
- Gifts in three sizes, worth less when given close together.
- Very low favour brings a warning and then the ruler's army.
- A new ruler resets favour to the middle.

**Viriato target.** Viriato's ruler is Viriato. Keep what already matches, add milestone favour, the
delayed reward, several open requests, scripted requests per level alongside the generated ones, and the
warband turning back.

**Viriato today.** `src/sim/favour.ts`, `purse.ts`: very close already (yearly fall, rank salary, gifts,
deadline, reminder, late window, warband).

**Gap.** S each.

---

## 25. Ratings

**Augustus** (`city/ratings.c`).

- **Culture,** monthly, rebuilt from scratch: points in steps for the share of people the town's theatres,
  temples, schools, academy and library *could* serve (capacity against population), plus points per
  monument, capped.
- **Prosperity,** yearly, a change of a few points from: unemployment, whether the treasury grew, food
  variety, wages against Rome's wage, share of poor and rich houses, tribute, a working hippodrome;
  capped by the average prosperity value of all houses.
- **Peace,** yearly: rises each year without trouble, faster after two quiet years; falls for crime,
  riots and each building destroyed.
- **Favour:** section 24.

**Viriato target.** Same formulas in shape, Viriato's own weights.

**Viriato today.** `src/sim/ratings.ts`: culture from the share actually reached, prosperity as average
house level, both drifting monthly; peace monthly from damage.

**Gap.** M. Change one rating at a time and re-run the campaign test, since win goals depend on them.

---

## 26. A level: goals, winning, losing, events

**Augustus** (`city/victory.c`, `scenario/*.c`).

- Goals: population, culture, prosperity, peace, favour, each optional. Win as soon as all are met.
- A time limit (lose at the end) or survival (win only at the end, never early).
- Lose also when the town is overrun.
- After a win the player may go on governing for a while (salary stops).
- Scheduled events: invasions, requests, price and demand changes, an expansion year, an earthquake, a
  gladiator revolt, the ruler changing.
- Random events by month, each with a cooldown by difficulty: Rome's wage up or down, land or sea trade
  stopped, contaminated water, a mine or pit collapsing.
- **Allowed buildings** per scenario (section 28).

**Viriato target.** Same. Survival levels must not be won early (today a `years` goal is just one more
line). Continue-governing after a win.

**Viriato today.** `levels.ts` goals and limit, `economy.ts:stepMoney` win check (also needs funds ≥ 0
and fed town), `market.ts` scheduled prices and quotas, raids, requests.

**Gap.** S for survival; M for random events; S for continue-governing.

---

## 27. The campaign

**Augustus** (`game/campaign/original.c`, `game/mission.c`).

- Ranks climbed one per win. The first two ranks are single training missions; every rank above offers
  a pair, one peaceful and one military, chosen on the map.
- Rank sets the salary the governor may take. Savings carry over.
- Some systems start only at certain ranks (god effects).
- Each mission has its own allowed buildings, which grow along the ladder: early missions leave out the
  great venues, the academy, the hippodrome, most of the army, and so on.

**Viriato target.** Already a ladder with peace and war pairs, starting only in the Valley (principle
7). Add the rank-gated systems and the per-level building lists of section 28.

**Viriato today.** `levels.ts`: ten levels on seven rungs, pairs on rungs 3, 5 and 6, `unlocked`,
`rankOf`, `nextLevels`.

**Gap.** Section 28.

---

## 28. Which buildings a town may build

This is the part the owner asked to build first. Full design and plan: `docs/design/build-availability.md`.

**Augustus** (`building/menu.c`, `scenario/allowed_building.c`, `empire/city.c`,
`building/construction_building.c`, `city/buildings.c`). Five layers decide whether a building is on
offer and placeable:

1. **The scenario's list.** Each mission enables a set of building groups; the rest never appear.
2. **What the land and the empire can supply.** A raw-material yard appears only if this land produces
   that material. A workshop appears only if its raw material is produced here *or* some trade city on the
   map sells it (whether or not the route is open yet). A tavern needs wine available, a lighthouse timber,
   a shipyard fish. Every monument needs each material of all its phases to be producible, importable or
   already in stock.
3. **Training steps.** In the training missions, buildings open as the town grows: houses, roads, wells
   at the start; prefecture and market after the first fire; engineer and senate after the first
   collapse; temples once the senate stands; later water, then culture at a population mark, then
   industry at another. A message announces each step.
4. **What is already built.**
   - One only: senate, mint, barracks, mess hall, lighthouse, caravanserai, highway station, colosseum,
     hippodrome, each grand temple; at most two grand temples in all.
   - A limit on forts (legions).
   - Needs another first: mint needs a senate, highway station a work camp, forts a mess hall.
   - Earned: a triumphal arch can be placed only for each victory in a distant battle not yet used.
   - Warnings, not refusals: a theatre with no actors' colony, a granary with no market, a fort with no
     barracks, a tower away from walls.
5. **The site.** Terrain rules (section 2) and money.

The build menu hides what layers 1 to 3 rule out (and a menu group with nothing left). Layer 4 refusals
happen when placing, with a message saying why; the arch is hidden until earned.

**Viriato target.** All five layers, with Viriato's own lists per level and its own Valley steps.

**Viriato today.** `levels.ts:offers` checks the civilization's kinds, the level's `lacks` list (raw
yards this land cannot support) and hides the dock where no partner is reached by sea. `build.ts:canPlace`
refuses a second great work (`'once'`). The menu (`ui/hud.ts`) is worked out only when the level changes.
Every level offers nearly everything.

**Gap.** M. Planned in `docs/design/build-availability.md`.

---

## 29. Monuments (great works)

**Augustus** (`building/monument.c`, `figuretype/workcamp.c`).

- Built in phases. Each phase lists goods; work-camp carts deliver them; once a phase's goods are in,
  architects from the architects' guild arrive, and when enough have come the phase is done.
- One of each kind; finished monuments take one upgrade module; construction can be halted.
- Grand temples, one per god, at most two in a town, each with a strong lasting bonus when staffed.
- Small monuments (oracle, mausoleums, nymphaeum) are unlimited.
- Monuments add culture and need upkeep.

**Viriato target.** Viriato's great works (Cryptoporticus, Great Theatre) already go up in stages with
porters. Add: a builders' guild whose master builders finish each stage (seen arriving), halting, a
lasting bonus while staffed, upkeep, and grand temples for Viriato's gods with a limit of two.

**Viriato today.** `src/sim/works.ts`: stages cost money, goods and crew-months; porters carry goods;
one of each.

**Gap.** M.

---

## 30. Building roster: Augustus role to Viriato building

Status: **have** = Viriato has it; **partial** = has it, mechanics differ; **add** = missing.

| Role in Augustus | Viriato building | Status |
|---|---|---|
| Housing plot | house | partial (ladder, merging) |
| Road, road blocker, low bridge, ship bridge | road, roadblock, bridge | have (ship bridge: add if rivers carry ships) |
| Well, latrine, fountain, reservoir, aqueduct | well, —, fountain, reservoir, aqueduct | partial (latrine: add) |
| Grain, vegetable, fruit, pig, olive, vine farms | farm, —, orchard, pigfarm, olivegrove, vineyard | partial (food types, a fifth food) |
| Fishing wharf, shipyard | fishery | partial (boats and shipyard: add) |
| Clay pit, timber yard, iron mine, marble quarry, stone quarry, sand pit, gold mine | claypit, lumberyard, mine | partial (quarry, sand: add with monuments) |
| Pottery, furniture, oil, wine, weapons workshops | pottery, carpenter, oilpress, winery, smithy | have |
| Brickworks, concrete maker | — | add with monuments |
| Granary, warehouse, depot | granary, warehouse | partial (orders; depot: add) |
| Market | market | partial |
| Dock, caravanserai, lighthouse | dock, tradepost | partial |
| Doctor, hospital, barber, bathhouse | clinic, —, barber, baths | partial (hospital: add) |
| School, academy, library | school, —, library | partial (academy: add) |
| Theatre, amphitheatre, colosseum/arena, hippodrome, tavern | theatre, amphitheatre, —, circus, — | partial (arena and tavern: add) |
| Actors' colony, gladiator school, lion house, chariot maker | — | add |
| Shrines, small and large temples, oracle, grand temples | shrine, temple | partial (oracle-like, grand temples: add) |
| Senate, forum, governor's homes, mint | curia, forum | partial (governor's home, mint: add) |
| Prefecture, engineer's post, work camp, architects' guild | prefecture, engineer | partial (camp and guild: add with monuments) |
| Wall, gatehouse, tower, watchtower | wall, gate, tower | have (watchtower: add) |
| Forts by type, barracks, military academy, mess hall, armoury | fort | partial (the rest: add) |
| Mission post | — | add if natives are added |
| Gardens, plaza, statues, triumphal arch, decorations | garden, plaza, statue, arch | partial (arch earned; more decorations) |
| Monuments | cryptoporticus, greattheatre | partial |

---

## 31. Order of work

Each line is a feature that can ship on its own (small commits, playable, principle 2 satisfied).

1. **Build availability** (section 28). Asked for now. M.
2. Walker feel: coverage both ways, rotating first direction, coverage length. S.
3. Split buy and sell quotas; survival goals not won early. S.
4. Food types and granary separation. L.
5. Appeal grid with falloff and two thresholds. M.
6. House ladder to about 16 to 20 levels, graded needs, merging. L.
7. Per-house mood, Rome's wage, tax by level. M.
8. Store orders, getters, depots. L.
9. Fire and collapse pace and spread, health and hospital. M.
10. Crime and riots; strikes. M.
11. Entertainment chain and tavern; academy. L.
12. Ratings in Augustus's shape. M.
13. Gods by temple capacity; festivals with delay. M.
14. Army: barracks, fort types, limit, food, morale, formations, distant battles, arches earned. L.
15. Enemies with types and attack types; world-map warnings; random events. L.
16. Staged debt with rescue loan, tribute, levies (owner to confirm). M.
17. Monument guild, halting, grand temples. M.

Every item that touches `src/sim/` is test first, gets save defaults for new fields, and is balanced
against a ten-year sandbox run (CLAUDE.md).
