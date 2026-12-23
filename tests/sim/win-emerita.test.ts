import { expect, it } from 'vitest';
import { governor } from './rome-governor';
import { goalLines } from '../../src/sim/levels';

// The honest governor (rome-governor.ts, normal difficulty, nothing but what is on offer) wins emerita with its late-level plan (`plan`): walls across the
// passes with towers behind them (peace 100, nothing sacked), the great work finished early, stores beside the markets, extra reservoirs for the baths,
// and for the house goods: oil grown on ground kept for olive groves, or bought as oil where no olives are sold; heaps of timber and clay pulled down;
// house goods never sold while a house lacks them; temples and a theatre set down early; ground cleared for services that have nowhere to stand.
// Pinned deterministic proof with a thin margin (needs shopUsers 150 and early 600): it will need re-tuning after balance changes in src/sim.
// The town is held to 30 houses: since houses are checked for surroundings before they rise, bigger towns starve on Emerita's food and sag below 70 (the uncapped town is pinned below).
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

// An uncapped town wins too: the same governor and options with maxHouses 48 (no cap in practice, since the walled ground holds fewer) reaches 36 houses, wins at
// tick 20160 with the lowest funds at -67, and holds prosperity 70 for 3 of the 12 months after the win (it sags to 61-66), where the 30-house proof above holds it for 9 of 12.
// Measured on e58ffa3. Pinned as won, funds above a floor and every goal line met; the prosperity months are not pinned, only recorded here.
// A town of 44-48 houses would need a wider walled pocket (the min-cut walls follow the rock ridges; more fertile tiles did not help): that level redesign is on the backlog.
it('emerita is won by an uncapped town under the appeal rule', () => {
  const g = governor('emerita', { maxHouses: 48, passes: true, spread: true, towerBase: 1, towerCap: 9, per: { theatre: 230 }, plan: true, shopUsers: 150, early: 600 });
  const r = g.run(25, () => false);
  expect(g.s.status).toBe('won');
  expect(r.lowest).toBeGreaterThan(-500);
  for (const l of goalLines(g.s)) expect(l.have, l.id).toBeGreaterThanOrEqual(l.need);
}, 120_000);
