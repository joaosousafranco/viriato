# 0001. A second Roman campaign is a kin civilization

Date: 2026-12-23. Status: accepted.

## Context

The owner asked for the Rome campaign, which is set in Lusitania, to be called Lusitania, and for a new campaign set in
Italy that follows Rome's own wars. In the code a campaign is "the levels of one civilization": `Level.civ` and
`Level.step` give the ladder, `Civ.first` the only level a new game may start on, and `textOf(civ)` all the words the
player sees (about 166 call sites keyed on the civilization).

## Options

1. **A new civilization `italia`, kin of Rome.** It shares Rome's buildings, goods and models (its tables are Rome's own
   objects) and has its own text, gods, patron, ranks, levels and map. `Civ.kin` says whom it is kin to; kin trade freely
   and never raid each other. `Civ.opensAfter` keeps the rule that a new game starts only in the Valley.
2. **A `CampaignId` on `Level`**, with the ladder, front page and text keyed on it. Cleaner in the model, but it changes
   `textOf(civ)` at every call site and the civilization derived in saves, for the same result on screen.

## Decision

Option 1. It is reversible: if a third Roman campaign arrives, a `CampaignId` can be brought in then.

## Consequences

- Every per-civilization table needs an `italia` row (`ENSLAVED_WORK`, `DRINKS`, `TEXT`, ...). `civById` falls back to
  Rome for anything missed.
- Ids stay as they are: `'rome'` is still the id of the Lusitania campaign, because saves and win records hold it. Only
  the words changed.
- Italia's first level, `palatium`, opens once the Valley is won (`opensAfter`).
- Walls-balance tests measure only the levels that had a baseline before walls held raiders; Italia has its own ten-year
  runs in `tests/sim/italia-run.test.ts`.
