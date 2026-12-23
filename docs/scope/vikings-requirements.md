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

**Waiting for the owner**
- Walls barely matter: raiders walk round any gap and through forest. Making walls count is a change to how raids
  work on every level, Rome included, so it is the owner's call.
- Birka has no eastern partner for furs and silver. Adding one means a new town with its own text and map site.
