import { expect, it } from 'vitest';
import { governor } from './rome-governor';
import { goalLines } from '../../src/sim/levels';

// The honest governor (rome-governor.ts) plays mirobriga on normal difficulty: no cheats, only what is on offer.
it('mirobriga is won by the honest governor', () => {
  const g = governor('mirobriga');
  const r = g.run(14, () => false);
  expect(g.s.status).toBe('won');
  
  expect(r.lowest).toBeGreaterThan(-500);
  for (const l of goalLines(g.s)) expect(l.have, l.id).toBeGreaterThanOrEqual(l.need);
  expect([...g.queue]).toEqual([]);
}, 120_000);
