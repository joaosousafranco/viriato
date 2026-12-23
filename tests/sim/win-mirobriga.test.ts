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

// At the level's own salary mirobriga is still won (year 4.0, lowest funds 380).
it('mirobriga is also won paying Viriato his salary', () => {
  const g = governor('mirobriga', { paySalary: true });
  g.run(14, () => false);
  expect(g.s.status).toBe('won');
  for (const l of goalLines(g.s)) expect(l.have, l.id).toBeGreaterThanOrEqual(l.need);
  expect([...g.queue]).toEqual([]);
}, 120_000);
