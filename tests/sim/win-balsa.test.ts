import { expect, it } from 'vitest';
import { governor } from './rome-governor';
import { goalLines } from '../../src/sim/levels';

// The honest governor (rome-governor.ts) plays balsa on normal difficulty: no cheats, only what is on offer.
it('balsa is won by the honest governor', () => {
  const g = governor('balsa');
  const r = g.run(18, () => false);
  expect(g.s.status).toBe('won');
  expect(g.s.tick).toBeLessThanOrEqual(18 * 1920);
  expect(r.lowest).toBeGreaterThan(-500);
  for (const l of goalLines(g.s)) expect(l.have, l.id).toBeGreaterThanOrEqual(l.need);
  expect([...g.queue]).toEqual([]);
}, 120_000);

// The proofs above draw no salary for Viriato (a legitimate council action: it saves funds and gains favour). At the level's own salary balsa is still won (year 3.6 with the purse's reserve at 400; it was 9.1 before a prefecture's stated reach was shortened to PREFECT_RANGE).
it('balsa is also won paying Viriato his salary', () => {
  const g = governor('balsa', { paySalary: true, reserve: 400 });
  g.run(18, () => false);
  expect(g.s.status).toBe('won');
  for (const l of goalLines(g.s)) expect(l.have, l.id).toBeGreaterThanOrEqual(l.need);
  expect([...g.queue]).toEqual([]);
}, 120_000);
