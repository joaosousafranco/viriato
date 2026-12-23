import { expect, it } from 'vitest';
import { governor } from './rome-governor';
import { goalLines } from '../../src/sim/levels';

// The honest governor (rome-governor.ts) plays bracara on normal difficulty: no cheats, only what is on offer. As at Vipasca the town stays
// plain (shrines, a school and a theatre for the culture goal) and the hands go to the walls across the passes with towers behind them.
// Deviations from the plain governor, besides the walls: Heavy tax and Generous wages from 300 people (as every governed town).
it('bracara is won by the honest governor', () => {
  const g = governor('bracara', { maxHouses: 48, passes: true, keep: ['shrine', 'school', 'theatre', 'library'], perFarm: 55 });
  const r = g.run(16, () => false);
  expect(g.s.status).toBe('won');
  expect(g.s.tick).toBeLessThanOrEqual(16 * 1920);
  expect(r.lowest).toBeGreaterThan(-500);
  for (const l of goalLines(g.s)) expect(l.have, l.id).toBeGreaterThanOrEqual(l.need);
  expect([...g.queue]).toEqual([]);
}, 120_000);
