import { expect, it } from 'vitest';
import { governor } from './rome-governor';
import { goalLines } from '../../src/sim/levels';

// The honest governor (rome-governor.ts) plays bracara on normal difficulty: no cheats, only what is on offer. As at Vipasca the town stays
// plain (shrines, a school and a theatre for the culture goal) and the hands go to the walls across the passes with towers behind them.
// Deviations from the plain governor, besides the walls: Heavy tax and Generous wages from 300 people (as every governed town). Heavy is
// the governor's route because it fills the purse that pays the wall crews; it is not needed to win: the second test wins at Fair tax
// throughout (about year 12.9). Neither run ever brings the mood down to 'no settlers', so the low-mood settler gate is not exercised here.
it('bracara is won by the honest governor', () => {
  const g = governor('bracara', { maxHouses: 48, passes: true, keep: ['shrine', 'school', 'theatre', 'library'], perFarm: 55, fireWatch: true });
  const r = g.run(16, () => false);
  expect(g.s.status).toBe('won');
  expect(g.s.tick).toBeLessThanOrEqual(16 * 1920);
  expect(r.lowest).toBeGreaterThan(-500);
  for (const l of goalLines(g.s)) expect(l.have, l.id).toBeGreaterThanOrEqual(l.need);
  expect([...g.queue]).toEqual([]);
}, 120_000);

it('bracara can also be won at Fair tax throughout', () => {
  const g = governor('bracara', { ...{ maxHouses: 48, passes: true, keep: ['shrine', 'school', 'theatre', 'library'], perFarm: 55, fireWatch: true }, tax: 1 });
  g.run(16, () => false);
  expect(g.s.status).toBe('won');
  expect(g.s.tax).toBe(1);
  for (const l of goalLines(g.s)) expect(l.have, l.id).toBeGreaterThanOrEqual(l.need);
  expect([...g.queue]).toEqual([]);
}, 120_000);

// At the level's own salary bracara is still won (year 12.7, lowest funds 131).
it('bracara is also won paying Viriato his salary', () => {
  const g = governor('bracara', { maxHouses: 48, passes: true, keep: ['shrine', 'school', 'theatre', 'library'], perFarm: 55, fireWatch: true, paySalary: true });
  g.run(16, () => false);
  expect(g.s.status).toBe('won');
  for (const l of goalLines(g.s)) expect(l.have, l.id).toBeGreaterThanOrEqual(l.need);
  expect([...g.queue]).toEqual([]);
}, 120_000);
