import { expect, it } from 'vitest';
import { governor } from './rome-governor';
import { goalLines } from '../../src/sim/levels';

// The honest governor (rome-governor.ts) plays vipasca on normal difficulty: no cheats, only what is on offer. This level asks for peace
// above all, so the town stays plain (shrines, no baths or schools) and its hands go to the walls: the cheapest line of walls across the
// passes that shuts the raiders' edge off, towers behind each stretch, and everything else on the town's side of it.
// Deviations from the plain governor, besides the walls: Heavy tax and Generous wages from 300 people (as every governed town).
it('vipasca is won by the honest governor', () => {
  const g = governor('vipasca', { maxHouses: 48, passes: true, keep: ['shrine'], perFarm: 55 });
  const r = g.run(14, () => false);
  expect(g.s.status).toBe('won');
  expect(g.s.tick).toBeLessThanOrEqual(14 * 1920);
  expect(r.lowest).toBeGreaterThan(-500);
  for (const l of goalLines(g.s)) expect(l.have, l.id).toBeGreaterThanOrEqual(l.need);
  expect([...g.queue]).toEqual([]);
}, 120_000);
