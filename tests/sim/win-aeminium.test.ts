import { expect, it } from 'vitest';
import { governor } from './rome-governor';
import { goalLines } from '../../src/sim/levels';

// The honest governor (rome-governor.ts, normal difficulty, nothing but what is on offer) wins aeminium with its late-level plan (`plan`): walls across the
// passes with towers behind them (peace 100, nothing sacked), the great work finished early, stores beside the markets, extra reservoirs for the baths,
// and for the house goods: oil grown on ground kept for olive groves, or bought as oil where no olives are sold; heaps of timber and clay pulled down;
// house goods never sold while a house lacks them; temples and a theatre set down early; ground cleared for services that have nowhere to stand.
// Pinned deterministic proof with a thin margin: it will need re-tuning after balance changes in src/sim. Re-tuned when a prefecture's stated reach was shortened to PREFECT_RANGE: the plan now sets temples and a theatre down only once 2500 funds are in hand (won in year 15.3, lowest funds 103).
// Salary stays 0 here: paying Viriato his level salary (6/month) leaves aeminium unwon at year 16 (lowest funds -370).
it('aeminium is won by the honest governor', () => {
  const g = governor('aeminium', { maxHouses: 48, passes: true, spread: true, towerBase: 1, towerCap: 9, per: { theatre: 230 }, plan: true, early: 2500 });
  const r = g.run(16, () => false);
  expect(g.s.status).toBe('won');
  expect(r.lowest).toBeGreaterThan(-500);
  for (const l of goalLines(g.s)) expect(l.have, l.id).toBeGreaterThanOrEqual(l.need);
  expect([...g.queue]).toEqual([]);
}, 120_000);
