---
name: sim-change
description: Use when changing a game rule, a number, walker behaviour or anything else in src/sim of Viriato, or when the owner reports that something in the town behaves badly (too many fires, markets empty, buildings collapsing).
---

# Changing the simulation

The simulation in `src/sim/` is pure and deterministic. Randomness comes only from
`hash(...)` of the tick and ids, so the same town always plays out the same way and tests
are exact.

## Order of work

1. **Find the cause before changing a number.** For a complaint about how the town behaves,
   reproduce it first: a small test with `town()`, `beside()`, `settled()` and `run()` from
   `tests/sim/helpers.ts`, or a long run of the sandbox town (below).
2. **Write the failing test**, in the words of what the player sees ("a prefect runs to a
   fire, stands dousing it and saves the building"). Run it and read why it fails.
3. Make it pass with the smallest change. Constants are exported and named
   (`BURN_TICKS`, `CALL_RANGE`); tests use the names, not the values.
4. Run the whole suite: `pnpm test`. Other tests that shift usually point at a real side
   effect; fix the code unless the old expectation is truly out of date.
5. If the state gained a field, add its default in `levels.ts` (`createLevel`) and
   `save/save.ts`.
6. Update the help text in `src/ui/strings.ts` if the rule the player relies on changed,
   and make the new behaviour visible on the map (see `CLAUDE.md`, principle 2).

## One tick

`step.ts` runs, in order: staffing (every 10 ticks), immigration, services, walkers, ships,
defence, houses (water every 8 ticks), fire and wear, ratings (monthly), favour, purse, market,
money.
`TICKS_PER_MONTH` is in `types.ts`.

## Things that bit us

- A town that meets its level's goals "wins" and the clock stops (the Valley: 150 people).
  Tests and the sandbox set `wonOnce = true`.
- Test houses with no water or shrine drop a level mid-test; `settled()` gives them both.
- `roadNear(b)` searches round the building's corner tile only. For anything larger than a
  house use `roadNextTo(b) ?? roadNear(b)`.
- A walker that stops to work (`work`, `site`) must not be given a job per building in
  reach, or it never moves on. One stop serves everything within `SERVICE_RADIUS`.
- Anything at 100% risk must fail slowly and at random, not at once, or a whole district
  built in the same month goes in the same month.
- Patrols wander. Whatever must be dependable (fires, buildings about to fall) gets a
  direct call-out by road, within a stated range.

## Measuring balance

Put a throwaway test in `tests/sim/` that builds `createSandbox()`, steps it for
`TICKS_PER_MONTH * 12 * 15` ticks, and collects `s.ruins` (kind, place, cause, year).
Fail the test on purpose with that summary as the message and write the output to a file
to read it. Compare before and after the change. Delete the test afterwards.
Losses far from any prefecture or engineer are the game working; losses within reach of
one are a bug.
