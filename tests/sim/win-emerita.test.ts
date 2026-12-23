import { expect, it } from 'vitest';
import { governor } from './rome-governor';
import { goalLines } from '../../src/sim/levels';

// The honest governor (rome-governor.ts, normal difficulty, nothing but what is on offer) wins emerita with its late-level plan (`plan`): walls across the
// passes with towers behind them (peace 100, nothing sacked), the great work finished early, stores beside the markets, extra reservoirs for the baths,
// and for the house goods: oil grown on ground kept for olive groves, or bought as oil where no olives are sold; heaps of timber and clay pulled down;
// house goods never sold while a house lacks them; temples and a theatre set down early; ground cleared for services that have nowhere to stand.
// Pinned deterministic proof with a thin margin (needs shopUsers 150 and early 600): it will need re-tuning after balance changes in src/sim.
// The town is held to 30 houses: since houses are checked for surroundings before they rise, bigger towns starve on Emerita's food and sag below 70 (see the todo below).
// Re-measured on e58ffa3: 30 houses win at tick 21600 and hold prosperity 70 or more for 9 of the 12 months after; the uncapped governor wins at 36 houses (tick 20160) but holds it for 3.
// Salary stays 0 here: paying Viriato his level salary (7/month) loses emerita (funds -551 at year 19.4).
it('emerita is won by the honest governor', () => {
  const g = governor('emerita', { maxHouses: 30, passes: true, spread: true, towerBase: 1, towerCap: 9, per: { theatre: 230 }, plan: true, shopUsers: 150, early: 600 });
  const r = g.run(25, () => false);
  expect(g.s.status).toBe('won');
  expect(r.lowest).toBeGreaterThan(-500);
  for (const l of goalLines(g.s)) expect(l.have, l.id).toBeGreaterThanOrEqual(l.need);
  expect([...g.queue]).toEqual([]);
}, 120_000);

// Still open: a 44-48 house town that holds prosperity 70 for 6 of the 12 months after the win. Measured on e58ffa3 (uncapped governor, maxHouses 48): the block
// only grows to 36 houses and wins at tick 20160, but prosperity then sags to 61-66 (3 of 12 months at 70); the 30-house town above holds 70 for 9 of 12.
// The land is why: inside the walls there is room for about 11 groves or farms (3x3 of fertile ground), farms and fisheries take them first and a third olive grove
// never finds a site (the governor logs ~150 failed grove placements). Three land changes did not help: more fertile ground beside the first streets (x 20-22) lost the
// level outright (bankrupt in year 9), an olive terrace south-east of the core (x 20-26, y 39-47) kept 48 houses but stalled at prosperity 55-58 for 25 years, and
// fertile ground in the south pocket was never used (claypits, roads and forest fill it). The fix needs a wider walled pocket (the min-cut walls follow the rock ridges), not more fertile tiles.
it.todo('emerita is won by an uncapped town (44-48 houses) with prosperity 70 for 6 of the 12 months after the win');
