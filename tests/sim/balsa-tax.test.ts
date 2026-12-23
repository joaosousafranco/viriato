import { describe, expect, it } from 'vitest';
import { governor } from './rome-governor';
import { goalLines } from '../../src/sim/levels';
import { TICKS_PER_MONTH, PRESSURE_MIN_POP } from '../../src/sim/types';

// Balsa on normal difficulty, the same honest governor and the same build each time, one tax step at a time.
// A tax step set through `tax` is kept for the whole game (the governor only switches to Heavy on its own when none is given).
const YEAR = TICKS_PER_MONTH * 12;

/** Play `years` and read the people and the funds at each year's turn. */
function play(opts: { tax?: number; wages?: number; spread?: boolean; paySalary?: boolean }, years: number) {
  const g = governor('balsa', { tax: opts.tax, spread: opts.spread, paySalary: opts.paySalary });
  const r = g.run(years, () => {
    if (opts.wages !== undefined) g.s.wages = opts.wages;
    return g.s.status === 'won';
  });
  const at = (y: number) => {
    const row = g.rows.find((x) => x.y === y) as { pop: number; funds: number };
    expect(row, `year ${y}`).toBeDefined();
    return row;
  };
  return { g, at, lowest: r.lowest };
}

describe('Balsa under each tax step', () => {
  it('Light tax: more settlers at first, but the purse empties and the town goes into debt', () => {
    const light = play({ tax: 0 }, 2);
    const fair = play({ tax: 1 }, 2);
    expect(light.at(1).pop).toBeGreaterThan(fair.at(1).pop);
    expect(light.at(2).funds).toBeLessThan(fair.at(2).funds);
    expect(light.at(2).funds).toBeLessThan(light.at(1).funds);
    expect(light.lowest).toBeLessThan(0);
    expect(fair.lowest).toBeGreaterThan(0);
  }, 30_000);

  it('Fair tax: the town grows past the 500 people of the goal, but is not won within three years', () => {
    const fair = play({ tax: 1 }, 3);
    expect(fair.at(1).pop).toBeGreaterThanOrEqual(PRESSURE_MIN_POP);
    expect(fair.at(3).pop).toBeGreaterThan(500);
    expect(fair.g.s.status).toBe('playing');
  }, 30_000);

  it('Heavy tax: slower than Fair, yet never frozen below the pressure size, and it keeps growing', () => {
    const heavy = play({ tax: 2 }, 3);
    const fair = play({ tax: 1 }, 3);
    expect(heavy.at(1).pop).toBeLessThan(fair.at(1).pop);
    // below 150 people nobody is driven out, so nobody is turned away either
    expect(heavy.at(1).pop).toBeGreaterThanOrEqual(PRESSURE_MIN_POP);
    expect(heavy.at(2).pop).toBeGreaterThan(heavy.at(1).pop);
    expect(heavy.at(3).pop).toBeGreaterThan(heavy.at(2).pop);
    expect(heavy.lowest).toBeGreaterThan(0);
  }, 30_000);

  it('Crushing tax: no settler comes, the town stays empty and the purse stays whole', () => {
    const crush = play({ tax: 3 }, 3);
    expect(crush.g.pop()).toBe(0);
    for (const y of [1, 2, 3]) expect(crush.at(y).pop).toBe(0);
    expect(crush.g.s.status).toBe('playing');
  }, 30_000);
});

describe('Balsa on Fair tax under each wage step', () => {
  // wages are held at one step for the whole game (the governor otherwise moves between Fair and Generous)
  // A warehouse takes at most 48 of a raw good such as clay (the Vikings warehouse rule), so one store stalls the clay pits of
  // Balsa's pottery chain and the town stays small: the governor with a single store, Generous wages, loses on time. A player
  // who sees the idle pits builds stores beside the markets (`spread`) and still wins: measured won in year 8.5 (before the rule, 8.2).
  it('Generous wages: still won on normal, inside the 18 years, with the purse never below zero, with stores beside the markets', () => {
    const w = play({ tax: 1, wages: 2, spread: true }, 18);
    expect(w.g.s.status).toBe('won');
    expect(w.g.s.tick).toBeLessThanOrEqual(12 * YEAR);
    expect(w.lowest).toBeGreaterThan(0);
  }, 60_000);

  it('Fair and Low wages still grow the town past the 500 people of the goal within four years', () => {
    for (const wages of [0, 1]) expect(play({ tax: 1, wages }, 4).at(4).pop, `wages ${wages}`).toBeGreaterThan(500);
  }, 60_000);
});

describe('Balsa on the new-game settings (Fair tax, Fair wages), held all game', () => {
  // A new player who keeps the starting settings must be able to win. The test sets wages to Fair every tick, apart from a
  // one-tick rise to Generous in some months; tax stays at Fair throughout.
  // Measured on main at 9518b48: default governor won in year 6.3 (lowest funds 264; culture 60, prosperity 60, peace 72, 924 people);
  // with `paySalary` (the real new-game default, Viriato draws his salary) won in year 5.7 (lowest funds 569).
  // Asserted with slack: won inside 10 years, not on the exact tick.
  for (const [name, paySalary] of [['the governor draws no salary', false], ['Viriato draws his salary (paySalary)', true]] as const) {
    it(`Fair tax and Fair wages: won on normal, ${name}, with the purse above zero and every goal met`, () => {
      const w = play({ tax: 1, wages: 1, paySalary }, 18);
      expect(w.g.s.status).toBe('won');
      expect(w.g.s.tick).toBeLessThanOrEqual(10 * YEAR);
      expect(w.lowest).toBeGreaterThan(0);
      for (const l of goalLines(w.g.s)) expect(l.have, l.id).toBeGreaterThanOrEqual(l.need);
    }, 120_000);
  }
});
