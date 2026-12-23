# Vikings: the second civilization — requirements

Product Owner: Leslie Lamport · 2026-12-22 · Mock-ups: front page `be567d60` (option B chosen),
Norse town `b6ec336b`; deck `14860d13`.

## Goal
A player can start a new town as the **Vikings** (adjective **Norse**, AD 793 – 1066) and play a whole
campaign whose buildings, goods, places, art, patron, gods and one new mechanic — the **longship
voyage** (trade or raid) — all feel Norse. The **slave trade** is part of both the Norse and the Roman
societies, shown plainly as history, with its costs. Rome keeps playing as it does today.

For: players who finished Rome or want another age, on phone and desktop alike.

## Owner's decisions (2026-12-22)
1. Front page: **banner cards** (mock-up option B) — one card per civilization with emblem, years,
   a line and three tags; picking a card filters the campaign list below it.
2. Name: "Vikings" on the card, "Norse" as the adjective ("A Norse town.").
3. Setting: **both** — a homeland / North Sea ladder **and** levels on the Lusitanian coast (the
   raids of 844 on Lisbon and the south).
4. Raids: **both** — the player can send raids on other towns, and other Norse raid the player.
5. Scope: **implement everything** in the deck (all eight slices).
6. **Slavery is in**, for the Vikings and also for Rome: it was part of both societies.

## Constraints (from CLAUDE.md, all hold)
- Original, not a copy: names and lists from history; this game's own numbers.
- What happens is visible on the map (ships leaving and returning, empty berths, winter haul-out,
  enslaved workers seen at work, revolt shown).
- Nothing lost without warning and remedy: voyage risk shown before sailing; slave unrest builds,
  shows on the card (red from 70%), and names the fix.
- Level ids are save keys; old saves load (defaults in `save.ts` and `createLevel`).
- Test first in `src/sim/`; no `Math.random`; art from `art/` Blender scripts only; text in
  `strings.ts`; the one `.switch`; no new top-bar button; phone and desktop.
- A building that is the remedy for a risk (fire, collapse, revolt, raids back...) is on offer
  before that risk can turn red on any card, and the risk line names it even while it is locked.
  This holds on every Norse level and for slavery on Roman levels.
- Rome's playthrough, sandbox and balance tests stay as they are, except where the Roman slave
  mechanic is deliberately added (that change gets its own balance run).

## Scope, in slices (each slice is playable and shippable on its own)
1. **Text through `textOf`** — every read of building/good/level/place/rank names goes through
   `textOf(civ)`; Rome looks identical.
   Done in f3e9675. Left for slice 2: the advisor tab label "Viriato" is built at module load
   (`S.council.tabs.viriato`), and much of the prose in `strings.ts` (favour and request notes,
   prices, costs, end sheet, level and rank text) still says "Viriato", "denarii" or "Roman". It must
   become functions of `CivText`, and the build menu must not show the first civ's names
   before the first `update(s)`.
2. **The Fjord, playable** — `'norse'` roster entry, Norse names, silver as money, the Jarl as
   patron, The Fjord as the Norse first level, banner-card front page. Placeholder art allowed
   (Rome's models tinted) until slice 3.
3. **Norse art** — Blender scripts under `art/` writing the Norse folder; every Norse kind and
   Norse figures.
4. **Norse goods and partners** — wool→cloth, barley+honey→mead, soapstone→ware,
   bog iron→iron→arms, silver→brooches; furs, amber, walrus ivory, glass beads by trade; partners
   Kaupang, Ribe, Hedeby, Birka, Dyflin (and the coast levels' partners); a northern world map.
5. **Longship voyages and seasons** — boat shed builds ships; voyages to trade or raid; crew away
   from work; returns with silver, goods and captives; risk shown first; ships sail spring–autumn,
   hauled out in winter; raids please the Jarl, invite raids back, can close a route.
6. **Gods and the Thing** — Odin, Thor, Freyja, Njord (festivals, wrath, blessings like Rome's
   gods); the Thing stead in place of forum/curia.
7. **Campaign ladder** — The Fjord, Ribe, Kaupang (peace) / Hedeby (war), Birka, Dyflin (peace) /
   Jórvík (war), plus the Lusitanian coast levels (e.g. the 844 voyage south). Each with a ten-year
   balance run.
8. **Great work** — the Jarl's Hall (or a ship burial mound) built in stages like the Cryptoporticus.
9. **Slavery, both civilizations** — enslaved people as a population/labour that can be bought
   from partners (Rome and Norse), taken in raids (Norse) or in war (Rome); they work without wage
   in chosen workplaces (fields, mines, quarries, estates — e.g. Vipasca's mines); they are seen at
   work; unrest builds with their number and treatment, can end in flight or revolt, shows on the
   card with its remedy; freeing (manumission) is possible. Partners sell and buy them on routes.
   Presented plainly and historically: no reward animations, no comic tone.

## Acceptance criteria (Given / When / Then)
Front page and civilization
- Given the front page, when I look at New town, then I see two banner cards, Rome (218 BC – AD 409)
  and Vikings (AD 793 – 1066), each with emblem, line and three tags, Rome pressed by default.
- Given I press the Vikings card, then the campaign list shows only Norse levels and only The Fjord
  can be started; Rome's Valley stays Rome's only start.
- Given a 360×740 phone upright and on its side, and a desktop, then the cards fit (stacked on the
  narrow phone) and nothing overlaps.

In a Norse town
- Given a new Fjord town, when I open the build menu, then every item has a Norse name and a cost in
  silver, and no Roman-only kind (aqueduct, baths, amphitheatre, olive grove, vineyard) is offered.
- Given a Norse town, then the top bar reads silver and the Jarl's favour; no new button is added.
- Given a Norse town, when I open the world map, then only Norse (and, on the coast levels, the
  period's) partners are listed, each reads "A Norse town." or its own civilization, and no Roman
  partner or raider appears.
- Given a Norse town saved and reloaded, then it is still Norse with all its ships, voyages and
  enslaved workers; given any old Rome save, then it loads as Rome, unchanged.

Voyages
- Given a boat shed with a ship and crew, when I choose Trade or Raid and a destination, then the card
  shows crew, months away and the risk before I send it.
- Given a ship sent, then it is seen leaving, its berth is empty while away, its crew are missing
  from work, and it returns with the reported cargo (or is lost, as the risk said).
- Given winter, then no ship can be sent and ships stand hauled out at the shed.
- Given a raid on a partner, then the Jarl's favour rises and that route closes for a stated time,
  and the chance of a raid back is raised and shown.

Slavery (both civilizations)
- Given an open route that sells slaves, when I buy them, then they join the town as enslaved
  workers, cost no wage, and can be assigned to the allowed workplaces.
- Given enslaved workers at work, then they are seen in the town distinct from free workers.
- Given growing numbers or harsh conditions, then a "Revolt risk" shows on the card, red from 70%,
  naming the remedy (fewer, better fed, guards in reach, freeing some); if ignored, a revolt or flight
  happens and is seen on the map.
- Given Rome's mining level (Vipasca), then enslaved miners are available as history had them.
- Rome's balance with slavery is checked with a ten-year run, before and after.

Whole game
- Given the whole suite, then it passes; same run twice is identical; every Norse level has a
  ten-year run that loses no more than the same run in the Valley; `pnpm build` is clean.

## Open questions (assumptions taken, change if wrong)
- Coast levels: assumed two Norse levels on the Lusitanian/Andalusian coast (a raid camp at the
  Tagus mouth, 844; a winter camp on the Guadalquivir) as a late branch of the ladder; the towns
  raided there belong to al-Andalus, added as a contemporary civilization for partners/raiders only
  (not playable).
- Reuse Rome's kinds as roles vs new kinds: the tech lead decides in an ADR (recommendation: roles).
- Great work: assumed the Jarl's Hall.

## Delivery status and follow-ups (2026-12-23)

All nine slices are on main and live: PRs #1–#9, with the last one, the ladder and coast, at a88bb64. The floor
director's audit for the owner listed what was not yet finished. Each item below is either fixed, in progress on a
named branch, or deferred with its reason.

**Fixed on main**
- The ladder was red (coast-qa failures and type errors): fixed by merging the coast fixes; 1627 tests green at a88bb64.
- Birka's lake reached the map edge: the lake now stops short, so ships leave by the north river. The forest is gone
  from Birka's entry road.
- A test asserts that Dyflin offers the Jarl's Hall. The war rungs have pinned raid, slain and loss ranges, with
  war > peace measured by year-5 losses and first-loss month. The ladder-run timeout is 30 s.
- The coast tests use the real dyflin, jorvik and birka levels, with no stubs.
- Hedeby's text no longer promises raiders at all three rampart gaps. The spawn scan is unchanged, because changing it
  would move every level.
- The tone of the slavery and thrall text was reviewed by the PO: plain, people-first, no goods or reward words. No
  change was needed.

**In progress**
- Visibility (office/vikings-visible):
  - the feud in the advisor, and the reopening date on the world map;
  - crews walking to the ship, and berth models;
  - a Norse palisade, gatehouse and bridge;
  - buying and selling people also on the trade card;
  - `topRank(civ)` in the UI in place of one TOP_RANK.
- Balance on real chains (office/vikings-balance):
  - the Jarl's Hall without hand-fed warehouses;
  - the Norse and al-Andalus partner numbers;
  - Vipasca's ten-year slavery run;
  - the Norse gods' wrath in a live town.
- Browser pass at phone width and on desktop, for the screens nobody has seen in the browser yet:
  - house cards at level 5 and above, ships moving out, captives, flight and revolt;
  - Jarl's Hall porters, Norse scaffolding and ruins, raiders in motion;
  - world-map pins.

**Decided, recorded here with the reason**
- `Level.war` is not read by the simulation. War rungs are harder through their own raid data and `Level.bandBonus`
  (default 0). Making `war` act would move every Rome war level at once.
- Qabtil on hard defeats a town with only four towers. That is intended: a war level asks the player to scale the
  defence. Eight towers, or four towers and two forts, hold it.
- Ribe stays gentle as the second rung. An early level should forgive mistakes.
- A bought thrall loses money at every pool size, the same as an enslaved worker in Rome. Raids, which are free, and
  selling to Birka are what pay. This avoids rewarding the purchase of people.
- The people trade stays on the Labour tab, and is also shown on the trade card. See "In progress".
- All partner and slavery numbers are first estimates until office/vikings-balance reports.

**Waiting for the owner** (answered on 2026-12-23, see the next section)
- Walls barely matter: raiders walk round any gap and through forest. Making walls count is a change to how raids
  work on every level, Rome included, so it is the owner's call. → **Yes**, item A below.
- Birka has no eastern partner for furs and silver. Adding one means a new town with its own text and map site.
  → **Yes**, item B below.
- Furs, amber, walrus ivory and glass beads are bought or plundered, but nothing in the North uses them. → **Yes, give
  them a use**, item C below.

## Owner decisions 2026-12-23

Business analyst: Kathleen Booth, for Leslie Lamport (PO). Three answers are **Yes** (A, B, C below) and three are **No**.

### The three "No" decisions (record, do not build)
- **A god's wrath never costs more than worshipping that god.** Wrath stays as it is. No change adds a wrath cost
  higher than the festival or temple that prevents it.
- **Dyflin gets no time limit.** Its goal stays open-ended, like the other peace rungs.
- **The Valley does not open every building from day one.** The availability steps from PR #11 stay: every building
  is listed in the Valley's build menu, and some open in later steps with their reason shown.
  - This conflicts with CLAUDE.md principle 6, "The demo level stays an empty valley that offers every building".
    The PO takes the proposed new wording to the owner (CLAUDE.md is not changed here): *"The Valley stays an empty
    valley whose build menu lists every building. Some open in steps as the town grows, each step with its reason
    shown, and every building can be opened within the level."*

### What the code does today (read on main at a3400f5)
These facts set the size of each item. They are not guesses.
- **Walls already block raiders' paths.** In `ground.ts`, `passable()` is false for a wall tile and for a gate. Gates
  let the town's own people through (`passableToFriends`, troops, and walkers on roads), but not raiders.
- **Raiders only attack a wall when no building can be reached at all.** In `defence.ts`, `hunt()` first looks for
  any building it can walk to. Only if there is none does it go for the first wall or gate it meets, and break it after
  `BREACH_TICKS` = 150 ticks (Bandua's wrath shortens this).
- **Breach progress belongs to each raider, not to the wall.** A raider who dies takes his progress with him. Ten
  raiders on one gate break it no sooner than one does, and the wall looks the same until the moment it falls.
- **So a wall with any gap does nothing,** whether the gap is open land or forest (forest can be walked through). The
  only wall that works is a complete ring, and the player cannot see whether their ring is complete.
- **The raid warning in `src/ui/raidwarn.ts` is misleading.** It goes quiet as soon as one wall tile exists and one
  tower is staffed, whether or not the town is closed in. This breaks principle 3.
- **Furs, amber, ivory and beads come in, but nothing in the North takes them.** They arrive from Kaupang, Ribe,
  Hedeby, Birka and Dyflin, and as raid spoils (`voyages.ts` gives `RAID_GOODS` of each good the raided town sells).
  No Norse workshop uses them and no house wants them (the Norse house goods are ware, cloth, mead and brooches). No
  northern partner buys them. Only the coast levels' al-Andalus towns do (Ishbiliya, Ushbuna, Qadis, Qurtuba).
- **The Birka level raises the price of furs** (month 18) and gives Kaupang a furs quota (month 30), yet no partner
  on that level buys furs.
- **One good, one trade mode.** `s.trade[g]` is either import or export for the whole town, and imports cost
  1.5 × the price (`IMPORT_MARKUP`). So a town cannot buy a good at one partner and sell it at another, and if it
  could, it would lose money. This is why reselling only works for goods that come in free: raid spoils.
- **The Jarl's requests** (`favour.ts` `ask()`) can already ask for any good the town holds, so imported furs held in
  a warehouse can already be asked for.

---

### A. Walls keep raiders out

**Goal.** In the owner's words, walls should *really stop raiders*. A player who closes their town with walls and
gates keeps raiders outside until the raiders break through, and can see where the ring is open, where it is under
attack and how damaged it is. This holds for Rome and the Norse alike. A walled town can still be broken into, so
raids stay a threat and every level can still be won.

**For.** Every player on every level with raids: Rome's war levels (Vipasca, Bracara, Qabtil) and the Norse ladder.

**Rules**
- A1. **A closed ring.** A building is *inside* when no raider-passable path leads to it from any edge tile on the
  level's raid sides (`raidFrom`, north and south by default). Walls, gates, water, rock and buildings block such
  paths. Forest and open land do not. A building that can be reached is *exposed*.
- A2. **Raiders go for exposed buildings first,** as they do today (the nearest one they can walk to, however long
  the way round).
- A3. **When nothing can be reached, the whole band attacks one point.** The first raider to choose picks the nearest
  wall or gate tile, and the rest of the band head for that same tile, or the tile next to it if it is full. They stay
  on it until it falls or they die.
- A4. **Damage belongs to the wall, not the raider.** Every wall and gate tile has strength `WALL_HP`. Each raider
  next to the attacked tile takes 1 point off it per tick, so a bigger band breaks through sooner. Damage stays when
  the raiders die or run.
  - A gate is weaker than a wall: `GATE_HP` < `WALL_HP`.
  - The starting values are chosen so that a band of 3 at one wall tile takes about the same time as today's
    `BREACH_TICKS` (150). The balance run (A11) sets the final values.
  - Bandua's wrath keeps its effect by multiplying the damage dealt.
- A5. **A breach.** When a tile's strength reaches 0, it falls as it does today: the gate is removed, or the wall
  becomes rubble with a "wall" ruin. Peace drops by `PEACE_LOSS_BREACH`, the player is told, and the band then looks
  again for buildings it can reach.
- A6. **Repair.** A wright or engineer passing a damaged wall or gate restores its strength over time, the same way
  wear is repaired today. A fallen tile is rebuilt by the player. A damaged tile is never lost through wear alone
  while an engineer covers it, which keeps principle 3.
- A7. **Gates stay one-way in effect.** The town's own people pass a gate: walkers on roads, settlers, caravans,
  envoys, troops, and crews walking to and from the boat shed. Raiders do not. This includes the Jarl's or Viriato's
  own warbands sent against the town (`sent` raiders).
- A8. **Towers and forts are unchanged.** They shoot raiders in range. A tower within range of the attacked tile is
  the remedy that kills a band while it is at the wall.
- A9. **The warning tells the truth (principle 3).** The standing raid warning stays up until two things are true:
  no house or workplace is exposed, and at least one staffed tower or fort has a wall or gate tile in range. While
  it is up, it says how many buildings are exposed and names the remedies in the civilization's own words (wall or
  palisade, gate or gatehouse, watchtower). Once the ring is closed, a second line names the remedy for damage (the
  wright or engineer). As today, the warning shows from the first day, before any danger turns red.
- A10. **Where the ring is open is shown.** While the warning is up, a mark stands on the map at the exposed edge of
  the ring: on the open tile nearest to an exposed building, along the path raiders would take. Tapping or clicking
  the advisor line moves the camera there. No new top-bar button is added.
- A11. **Balance and what must stay true.**
  - `bandBonus` values do not change: Vipasca 4, Bracara 6, Hedeby 5, Jorvik 13, Qabtil 2.
  - Every level's win proof from PR #18 still passes.
  - Every level gets a ten-year run before and after the change, counting buildings sacked, wall tiles lost and
    raiders slain. The change is accepted when:
    - no level loses more buildings to raids than before when its walls are closed;
    - a town with no walls loses the same as before. This is the regression guard, because rules A1 and A2 do not
      change raiders' behaviour against an open town;
    - the war rungs still lose more than the peace rungs (the year-5 and first-loss measures already pinned).
- A12. **Raids can still get in.** No wall tile can hold forever. A band large enough, or left alone long enough with
  no tower in range, breaks through. A town with a closed ring and no towers suffers breaches, so walls buy time but
  do not replace defenders.
- A13. **Old saves load.** A wall or gate tile in an old save starts at full strength. The new state is stored as a
  sparse map from tile to damage, and an old save gets an empty map. The default goes in `save.ts` and `createLevel`.
- A14. **Deterministic.** Choosing the target and the neighbouring tile uses `hash` and the tile order, never
  `Math.random`. The same run twice is identical.

**What the player sees (principle 2)**
- Raiders standing at the wall or gate in an attack pose, striking, with dust or splinters from the tile.
- Each wall and gate tile shows its damage in three stages: whole, cracked or splintered below 2/3, and broken and
  leaning below 1/3. The stages are drawn as Blender model variants in `art/`, for the Roman wall and gate and the
  Norse palisade and gatehouse.
- A fallen tile is rubble with a "wall" ruin, as today. A tile under repair has scaffolding, as other repairs do.
- The marker on the open part of the ring (rule A10).

**Acceptance criteria**
- A-1. Given a town with a closed ring of walls and gates (water and rock count), when a band arrives, then no raider
  stands on a tile inside the ring until a wall or gate tile has fallen.
- A-2. Given the same town with one wall tile missing, when a band arrives, then the raiders go through the gap to
  the nearest exposed building, as today.
- A-3. Given a ring with a gap that is only forest, then the buildings behind it count as exposed, and the warning
  shows them.
- A-4. Given a closed ring and a band of 6, when the band reaches the ring, then all 6 attack the same tile or tiles
  next to it, and the tile they picked is the same in two identical runs.
- A-5. Given a wall tile attacked by 6 raiders and the same tile attacked by 3, then 6 break it in about half the
  ticks that 3 take (within 10%).
- A-6. Given a gate and a wall tile attacked by the same band, then the gate falls first.
- A-7. Given a wall tile taken to half strength and the band then killed, when a new band comes, then the tile starts
  at half strength, not full.
- A-8. Given a damaged wall tile covered by a staffed wright or engineer, then within a stated number of months it
  is back to full strength, and its model goes back to whole.
- A-9. Given a closed ring with a gate on the road, then settlers, caravans, envoys, troops and boat-shed crews pass
  the gate, and no raider ever does unless the gate has fallen.
- A-10. Given a town with one wall tile and one staffed tower but an open ring, then the raid warning is still shown,
  and it gives the number of exposed buildings and names the wall, the gate and the tower.
- A-11. Given a closed ring with a staffed tower in range of a wall or gate tile, then the standing raid warning is
  gone.
- A-12. Given the warning is shown, when I tap or click its line, then the camera moves to the marked gap. This works
  on a 360×740 phone held upright and on its side, and on a desktop.
- A-13. Given a closed ring with no towers and a band of the level's normal size, when the band is left alone, then
  it breaks through within one raid. Walls do not make a town untouchable.
- A-14. Given every Rome and Norse level, then its PR #18 win proof passes, and its ten-year runs meet rule A11. The
  before and after numbers go in this document.
- A-15. Given an old save with walls and gates, when it loads, then every tile is at full strength and the town plays
  on.
- A-16. Given any wall or gate tile at each damage stage, then its model in the town shows that stage.

**Non-functional**
- The inside/exposed scan runs only when the layout changes, cached by layout signature the way appeal is. It never
  runs every tick. A full 64×64 scan must not add a dropped frame on a mid-range phone.
- All text, including the warning lines and the stage names on the wall card, lives in `strings.ts` through `textOf`.

**Out of scope**
- Forest blocking or slowing raiders.
- Siege engines, ladders, or raiders climbing walls.
- Different strengths for a Roman stone wall and a Norse palisade. They share one role. Ask later if wanted.
- Walls for the player's own raids on partner towns (voyages are resolved off the map).
- Changing `Level.war`, the spawn scan or `bandBonus`.

**Open questions**
- A-Q1 (for the owner): a band that cannot reach anything picks the *nearest* wall or gate. Should bands prefer
  **gates**, as the genre often does (*raiders hammering the gate*)? Assumed: nearest tile, gate or wall. Preferring
  gates makes the gate the obvious place to put towers, and makes sense if the owner wants that picture.
- A-Q2: does a fallen gate need rebuilding by the player, or can the engineer restore it? Assumed: the player
  rebuilds it, like a fallen wall, at the build cost.
- A-Q3: should the marker in rule A10 show the whole outline of the ring? Assumed: no, only one marker at the open
  point. That is enough to act on and keeps the map clean.

---

### B. An eastern partner for Birka

**Goal.** In the owner's words, *Birka gets an eastern trading partner*. Birka was the Svear's gate to the east, and
the Birka level should feel like it. The new partner is the eastern outlet for the furs, amber and ivory the North
gathers, and the source of eastern silver.

**Recommended town: Aldeigja (Aldeigjuborg).** This is Staraya Ladoga on the Volkhov, south of Lake Ladoga, a
trading town from the mid-8th century. Norse, Slav and Finnic people lived there. It was the first stop on the river
road east, through which Islamic silver dirhams reached the Baltic, and furs, amber, walrus ivory and Frankish blades
went the other way.
- It uses the Old Norse name, as Dyflin and Jórvík do.
- It belongs to civilization `norse`, so the game needs no new civilization (its card line can say it is a
  Norse-Slav town).
- The alternatives are Holmgard (Novgorod, which is later, from the late 9th century) and Bolghar on the Volga. Bolghar
  would need a new civilization, so it is not recommended.

**Rules**
- B1. **New partner.** Partner id `aldeigja_p` is added (ids are never shown and never renamed). Its civilization is
  `norse`. It is reached by sea (`sea: true`): across the Baltic, up the Neva, over Lake Ladoga and up the Volkhov.
  Its fee is **550**, more than Birka's 450 because it is the furthest northern route.
- B2. **What it sells** a year: silver **64** (eastern silver, more than any other northern partner) and glass beads
  **24**.
- B3. **What it buys** a year: furs **64**, amber **32**, walrus ivory **24** and arms **32**.
- B4. **No trade in people.** Aldeigja buys and sells no thralls (assumption, see B-Q1).
- B5. **Levels.** `aldeigja_p` is added at the **end** of the Birka level's `partners` list. No level id or existing
  partner id changes. It is also added to the sandbox's partner list, if the sandbox lists Norse partners.
- B6. **World map.** Aldeigja lies at about 32.3° E, 60.0° N, outside the northern map, which ends at 20° E. It is
  drawn as an arrow on the east edge, the way Ostia is on Rome's map, with its name and route line.
- B7. **Text.** The name and a one-line description go in `strings.ts`, for example: *"A trading town on the Volkhov,
  where the river road to the east begins. It pays in eastern silver for furs, amber, ivory and blades."* The line
  must not promise anything the numbers do not do.
- B8. **Voyages.** A longship can trade with or raid Aldeigja like any sea partner. A raid brings home its sale goods
  (silver and beads), closes the route for the stated time and raises the feud, all by the existing rules.
- B9. **Old saves.** Partners are read from the level definition, so an old Birka save offers Aldeigja when it
  loads, with no route open. No new field is needed. A test confirms this.
- B10. **Balance.** The Birka ten-year run is done before and after, and the ladder win proof for Birka still
  passes. The fee and the yearly amounts are first estimates. office/vikings-balance owns the partner numbers, so it
  sets the final values and this document records them.

**Acceptance criteria**
- B-1. Given a new Birka town, when I open the world map, then Aldeigja is listed with fee 550, as an arrow on the
  east edge, and its card shows that it sells silver and beads, buys furs, amber, ivory and arms, and trades no people.
- B-2. Given a Birka town with the Aldeigja route open and furs set to export, with furs in the warehouse, when a ship
  from Aldeigja calls at the dock, then it takes up to 24 furs (`SHIP_LOAD`), and the town gains furs × price in
  silver.
- B-3. Given the same route, then no more than 64 furs a year are sold to Aldeigja, and the year's limit resets as
  other routes' limits do.
- B-4. Given a Birka save made before this change, when it loads, then Aldeigja is offered and closed, and nothing
  else in the town has changed.
- B-5. Given the Fjord, Ribe, Kaupang, Hedeby, Dyflin, Jórvík or any coast or Rome level, then Aldeigja is not
  offered.
- B-6. Given the Birka level's month-18 rise in the price of furs, then a Birka town that exports furs to Aldeigja
  earns more per fur after month 18 than before.
- B-7. Given a raid voyage to Aldeigja, then it comes home with silver and beads, and the route shows as closed with
  its reopening date.
- B-8. Given a 360×740 phone held upright and on its side, and a desktop, then the arrow, its label and the partner
  card fit on screen and overlap nothing.

**Out of scope:** a new civilization (Rus or Volga Bulgar), river portage mechanics, Byzantium or Baghdad as
partners, and eastern goods the game does not have (silk, spices).

**Open questions**
- B-Q1 (for the owner): the Rus sold captives eastward, which is history. Should Aldeigja **buy thralls**? Assumed:
  no. Birka already buys 12 a year, the floor's rule is not to reward trade in people, and this keeps the slice to
  data and text. If the owner says yes, it is one `slaves` field and a balance run.
- B-Q2: should any other level also offer Aldeigja (Jórvík, for example, as late Danelaw trade)? Assumed: Birka only.
  The owner asked for Birka.

---

### C. A use for furs, amber, walrus ivory and glass beads

**Goal.** In the owner's words, *the goods nobody uses get a use*. A Norse player who imports or plunders furs,
amber, ivory or beads has something worthwhile to do with them, in the North and not only on the coast levels.

**Options weighed**

| Option | What it is | Cost | Verdict |
|---|---|---|---|
| 1. Resell them (middleman trade) | Northern partners, Aldeigja above all, buy them. Spoils from raids and goods from trade voyages become silver. | Data only, plus item B | **Recommended, first.** This is how Birka and Hedeby actually lived, it is visible because ships already carry the goods, and it makes raid spoils pay. |
| 2. Fine gifts to the Jarl | A "Send fine goods" choice on the Jarl's card. An envoy carries furs, amber, ivory or beads from the warehouse, and favour rises. | Small rule change and existing envoy walker | **Recommended, second.** This gives a reason to *buy* them, which option 1 cannot give because of the 1.5 import markup. |
| 3. A bead-maker workshop | Amber and beads are strung into bead strings for the top houses. | A new kind, new art, and a fifth house good, which means a ninth house level or a shared slot. This touches Rome's house rules. | **Not now.** It is the largest change and risks Rome's balance. Kept as an option for the owner. |
| 4. Offerings to the gods | Amber to Freyja, furs to Odin, at a festival. | Changes the festival rules, and sits close to the owner's "No" on wrath costs | **Not now.** |

**Rules (options 1 and 2)**
- C1. **Resale.** Aldeigja buys furs, amber and ivory (rule B3). Beads keep a buyer on the coast levels and get a home
  use through rule C3. No existing northern partner's numbers change in this slice, because office/vikings-balance
  owns them.
- C2. **No money from buying to resell.** The town still has one trade mode per good, and the import markup stays.
  Resale pays only for goods that came in free: raid spoils, and goods a trade voyage brings home and the town then
  stops importing. This document states it as a rule so nobody "fixes" it into a money pump.
- C3. **Fine goods to the Jarl.** The patron's card (Norse levels only) gets a choice to send fine goods: furs, amber,
  ivory or beads, a set amount each time.
  - An envoy walker carries the goods from a warehouse to the edge of the map, using the existing `convoy`, so the
    gift is seen leaving.
  - Favour rises in proportion to the goods' value at the current price, at a better rate than a gift of the same
    silver.
  - The rate is capped at once a year so it is not a favour pump.
  - The choice is a button on the card, styled like the gift buttons beside it, not a switch, since it is an action
    and not an on/off setting.
  - The choice is shown greyed out, with the reason, when the warehouses hold none of the goods.
- C4. **The Jarl's requests** may ask for a fine good the town holds. They can already do this, and a test pins it.
- C5. **Text** lives in `strings.ts` through `textOf`. The words name goods and gifts, never people.
- C6. **Old saves.** The yearly gift cap needs one field, the tick of the last fine gift. It defaults to "never" in
  `save.ts` and `createLevel`.
- C7. **Balance.** Every Norse level gets a ten-year run with the gift used once a year by the governor. The Jarl's
  favour goal must not be reachable by gifts alone, and is checked with and without them.

**Acceptance criteria**
- C-1. Given a Birka town that raided Kaupang and holds the furs and ivory it brought back, with the Aldeigja route
  open and both goods set to export, when an Aldeigja ship calls, then the goods are sold and the silver is entered in
  the ledger as trade.
- C-2. Given furs set to import, then furs cannot also be set to export at the same time. The trade card offers one
  or the other.
- C-3. Given a Norse town holding 16 amber, when I send fine goods to the Jarl, then an envoy is seen walking out with
  the amber, the warehouse holds 16 fewer, and favour rises by more than a silver gift worth 16 × the price of amber
  would give.
- C-4. Given a fine gift already sent this year, then the choice is greyed out with the date it can be used again.
- C-5. Given no furs, amber, ivory or beads in store, then the choice is greyed out with a reason that names the goods.
- C-6. Given a Rome town, then no fine-goods choice is shown.
- C-7. Given every Norse level's ten-year run, then its favour goal is not met by fine gifts alone, and the run with
  gifts loses no more than the run without.
- C-8. Given an old Norse save, when it loads, then the fine gift is available at once.
- C-9. Given a 360×740 phone held upright and on its side, and a desktop, then the Jarl's card with the new choice
  scrolls rather than growing past the screen, and the new button matches its neighbours in size and lettering.

**Out of scope:** the bead-maker workshop and any new house good (option 3), god offerings (option 4), and changing
the numbers of existing partners.

**Open questions**
- C-Q1 (for the owner): is reselling plus gifts enough, or does the owner want **houses** to use these goods (option
  3)? That needs a ninth house level or a second good accepted in a slot. It changes how houses grow, so it is the
  owner's call. Assumed: not now.
- C-Q2: the size of one fine gift, and its favour rate. Assumed: 16 units, favour worth 1.5 × a silver gift of the same
  value, once a year. The balance run sets the final values.

---

### Security and robustness (applies to A, B, C)
**ASVS level 1.** The game runs entirely in the browser, with no accounts, no server, no personal data and no network
calls added. The only outside input is the local-storage save, which falls under ASVS V5, validation.
- S-1. Given a save whose wall damage map holds a negative number, a number above `WALL_HP`, a key outside the map, or
  something that is not a number, when it loads, then each entry is dropped or clamped into range, and the game
  loads without an error.
- S-2. Given a save whose last-gift tick is missing, in the future, or not a number, when it loads, then it is
  treated as "never", and the gift is available at once.
- Abuse case: a player edits their own save to give walls endless strength or to send gifts at will. They gain only
  in their own game. The risk is accepted, and S-1 and S-2 keep a broken save from crashing the game.

### Suggested slice order (most valuable first, each one shippable on its own)
1. **B: Aldeigja.** Data, text and the map arrow. This also gives option 1 of item C, because raid spoils and Birka's
   furs now sell. It is the smallest slice and closes two owner items at once.
   - Engineer: `partners.ts`, `levels.ts` (Birka's list), `worldmap.ts`, `strings.ts`.
   - Automation QA: B-1 to B-7 and C-1 as sim and UI tests.
   - Done when the Birka ten-year run is recorded.
2. **A1: Honest warning and the gap marker.** Rules A1, A9 and A10. This is the scan of what is inside and what is
   exposed, the new warning text and the marker. It changes no raider behaviour, so no balance risk, and it fixes the
   principle 3 breach on every level now.
3. **A2: Walls hold.** Rules A3–A8 and A11–A14: shared target, damage on the tile, repair, saves. This is test first,
   with the ten-year runs before and after on every Rome and Norse level, and the PR #18 win proofs. It has the
   highest risk, so it gets its own PR and a code review.
4. **A3: Wall damage seen.** The three damage stages in `art/` for the wall, gate, palisade and gatehouse, and the
   attack pose. Until this slice ships, slice 3 is not *done* under principle 2, so plan slices 3 and 4 back to back,
   or ship them together.
5. **C: Fine gifts to the Jarl** (rules C3–C7).
6. **Later, only if the owner asks:** the bead-maker workshop (C-Q1), thralls at Aldeigja (B-Q1), and gate-first
   targeting (A-Q1).
