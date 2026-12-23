import { expect, it } from 'vitest';
import { governor } from './rome-governor';
import { goalLines } from '../../src/sim/levels';

// The honest governor (rome-governor.ts, normal difficulty, nothing but what is on offer) wins emerita with its late-level plan (`plan`): walls across the
// passes with towers behind them (peace 100, nothing sacked), the great work finished early, stores beside the markets, extra reservoirs for the baths,
// and for the house goods: oil grown on ground kept for olive groves, or bought as oil where no olives are sold; heaps of timber and clay pulled down;
// house goods never sold while a house lacks them; temples and a theatre set down early; ground cleared for services that have nowhere to stand.
// Pinned deterministic proof with a thin margin (needs shopUsers 150 and early 600): it will need re-tuning after balance changes in src/sim.
// The town is held to 30 houses: since houses are checked for surroundings before they rise, 48 houses starve on Emerita's food (about 20% of
// house-months unfed, prosperity stalling at 60-68, level-5 houses falling back as fast as they rise), where 27 to 30 win at tick 19551 with a
// prosperity peak of 71; 32 houses also win, but later (tick 22080, checked): prosperity sits at 68-69 until the winning month, when it steps to 70
// (the 69 earlier noted was the highest reading before that last step, not a miss; 36 was not rechecked); 40 and 48 are lost. Re-open this once the Emerita food fix lands.
// Salary stays 0 here: paying Viriato his level salary (7/month) loses emerita (funds -551 at year 19.4).
it('emerita is won by the honest governor', () => {
  const g = governor('emerita', { maxHouses: 30, passes: true, spread: true, towerBase: 1, towerCap: 9, per: { theatre: 230 }, plan: true, shopUsers: 150, early: 600 });
  const r = g.run(25, () => false);
  expect(g.s.status).toBe('won');
  expect(r.lowest).toBeGreaterThan(-500);
  for (const l of goalLines(g.s)) expect(l.have, l.id).toBeGreaterThanOrEqual(l.need);
  expect([...g.queue]).toEqual([]);
}, 120_000);

// The gap is visible in the run: the uncapped town is not yet won under the appeal rule.
it.todo('emerita is won by an uncapped town (48 houses) under the appeal rule — open until the Emerita food fix (PR #25)');
