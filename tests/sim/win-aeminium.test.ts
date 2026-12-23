import { expect, it } from 'vitest';
import { governor } from './rome-governor';
import { goalLines } from '../../src/sim/levels';

// NOT YET WON by the honest governor (rome-governor.ts, normal difficulty, nothing but what is on offer). `it.fails` keeps this a tripwire:
// it turns red the day the governor wins aeminium, and then becomes a plain `it`. What the governor does here: walls across the passes with
// towers behind them (peace 100, nothing sacked), the great work finished early, stores beside the markets, extra reservoirs for the baths.
// Where it stops: prosperity peaks at ~59-61 and falls back to ~50, short of the goal, as houses at level 6 lose oil, pots or baths together.
it.fails('aeminium is won by the honest governor', () => {
  const g = governor('aeminium', { maxHouses: 48, passes: true, spread: true, towerBase: 1, towerCap: 9, per: { theatre: 230 } });
  const r = g.run(16, () => false);
  expect(g.s.status).toBe('won');
  expect(r.lowest).toBeGreaterThan(-500);
  for (const l of goalLines(g.s)) expect(l.have, l.id).toBeGreaterThanOrEqual(l.need);
  expect([...g.queue]).toEqual([]);
}, 120_000);
