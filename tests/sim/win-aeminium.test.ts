import { expect, it } from 'vitest';
import { governor } from './rome-governor';
import { goalLines } from '../../src/sim/levels';

// The honest governor (rome-governor.ts, normal difficulty, nothing but what is on offer) wins aeminium with its late-level plan (`plan`): walls across the
// passes with towers behind them (peace 100, nothing sacked), the great work finished early, stores beside the markets, extra reservoirs for the baths,
// and for the house goods: oil grown on ground kept for olive groves, or bought as oil where no olives are sold; heaps of timber and clay pulled down;
// house goods never sold while a house lacks them; temples and a theatre set down early; ground cleared for services that have nowhere to stand.
// Pinned deterministic proof with a thin margin (lowest funds -469): it will need re-tuning after balance changes in src/sim.
// Re-tuned when market buyers began to fetch imported house goods straight from the trading post (and the post to cart its fullest good first): the old plan
// then stopped at prosperity 64 (oil short for ~500 people; the one olive grove and 64 bought olives a year cannot feed three presses). It now buys oil in from
// Olisipo as soon as the first house wants it (`buyEarly: ['oil']`) and sizes the workshops leaner (`shopUsers`).
// Re-tuned again on the 90 by 90 maps: the raiders walk further and the run plays out differently, so the plan now also gives gifts, stops eager builds
// 60 posts ahead of the hands and sizes the workshops at `shopUsers: 90`. Won at tick 27040 (about year 14, was 24480), lowest funds -469 as before.
// Won at tick 24480 (was 23680 before the buyers change), prosperity 65, lowest funds -469 as before.
// Salary stays 0 here: paying Viriato his level salary (6/month) leaves aeminium unwon at year 16 (lowest funds -370).
it('aeminium is won by the honest governor', () => {
  const g = governor('aeminium', { maxHouses: 48, passes: true, spread: true, towerBase: 1, towerCap: 9, per: { theatre: 230 }, plan: true, shopUsers: 90, buyEarly: ['oil'], gifts: true, eagerSlack: 60 });
  const r = g.run(16, () => false);
  expect(g.s.status).toBe('won');
  expect(r.lowest).toBeGreaterThan(-500);
  // Options-off play is unchanged by the governor's late-start / waterRoom / gifts / eagerSlack options: the exact deterministic proof (won at tick 27040, about year 14).
  expect(r.lowest).toBe(-469);
  expect(g.s.tick).toBe(27040);
  for (const l of goalLines(g.s)) expect(l.have, l.id).toBeGreaterThanOrEqual(l.need);
  expect([...g.queue]).toEqual([]);
}, 120_000);

// A player who starts a month late finds the civic band already built over, so the baths never get their reservoir and houses stop at level 4
// (prosperity 49 with 40,000 in funds). With the governor's `waterRoom` (reservoir among the houses or outside the core when the band is full),
// `gifts` (savings given to Viriato when a gift is worth favour) and `eagerSlack` (eager builds stop 60 posts ahead of the hands) it is won.
it('aeminium is won when the governor starts a month late', () => {
  const g = governor('aeminium', { maxHouses: 48, passes: true, spread: true, towerBase: 1, towerCap: 9, per: { theatre: 230 }, plan: true, shopUsers: 90, buyEarly: ['oil'], lateMonths: 1, waterRoom: true, gifts: true, eagerSlack: 60 });
  g.run(16, () => false);
  expect(g.s.status).toBe('won');
  for (const l of goalLines(g.s)) expect(l.have, l.id).toBeGreaterThanOrEqual(l.need);
}, 120_000);

// Without the three options the same late start is not won: this pins why they exist.
it('aeminium is not won by the plain governor starting a month late', () => {
  const g = governor('aeminium', { maxHouses: 48, passes: true, spread: true, towerBase: 1, towerCap: 9, per: { theatre: 230 }, plan: true, lateMonths: 1 });
  g.run(16, () => false);
  expect(g.s.status).not.toBe('won');
}, 120_000);
