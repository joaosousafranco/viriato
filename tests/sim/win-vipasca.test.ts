import { expect, it } from 'vitest';
import { governor } from './rome-governor';
import { goalLines } from '../../src/sim/levels';

// The honest governor (rome-governor.ts) plays vipasca on normal difficulty: no cheats, only what is on offer. This level asks for peace
// above all, so the town stays plain (shrines, no baths or schools) and its hands go to the walls: the cheapest line of walls across the
// passes that shuts the raiders' edge off, towers behind each stretch, and everything else on the town's side of it.
// Deviations from the plain governor, besides the walls: Heavy tax and Generous wages from 300 people (as every governed town). Heavy is
// the governor's route because it fills the purse that pays the wall crews; it is not needed to win: the second test wins at Fair tax
// throughout (about year 10.4, at 400 people, the bare minimum). Neither run ever brings the mood down to 'no settlers', so the low-mood settler gate is not exercised here.
it('vipasca is won by the honest governor', () => {
  const g = governor('vipasca', { maxHouses: 48, passes: true, keep: ['shrine'], perFarm: 55, fireWatch: true });
  const r = g.run(14, () => false);
  expect(g.s.status).toBe('won');
  expect(g.s.tick).toBeLessThanOrEqual(14 * 1920);
  expect(r.lowest).toBeGreaterThan(-500);
  for (const l of goalLines(g.s)) expect(l.have, l.id).toBeGreaterThanOrEqual(l.need);
  expect([...g.queue]).toEqual([]);
}, 120_000);

it('vipasca can also be won at Fair tax throughout', () => {
  const g = governor('vipasca', { ...{ maxHouses: 48, passes: true, keep: ['shrine'], perFarm: 55, fireWatch: true }, tax: 1 });
  g.run(14, () => false);
  expect(g.s.status).toBe('won');
  expect(g.s.tax).toBe(1);
  for (const l of goalLines(g.s)) expect(l.have, l.id).toBeGreaterThanOrEqual(l.need);
  expect([...g.queue]).toEqual([]);
}, 120_000);

// At the level's own salary vipasca is still won (year 10.0, lowest funds -67).
it('vipasca is also won paying Viriato his salary', () => {
  const g = governor('vipasca', { maxHouses: 48, passes: true, keep: ['shrine'], perFarm: 55, fireWatch: true, paySalary: true });
  g.run(14, () => false);
  expect(g.s.status).toBe('won');
  for (const l of goalLines(g.s)) expect(l.have, l.id).toBeGreaterThanOrEqual(l.need);
  expect([...g.queue]).toEqual([]);
}, 120_000);
