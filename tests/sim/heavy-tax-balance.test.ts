import { describe, expect, it } from 'vitest';
import { houses, meetAllNeeds, run, town } from './helpers';
import { population } from '../../src/sim/economy';
import { settlerBandOf, townMood } from '../../src/sim/mood';
import { PRESSURE_MIN_POP, TICKS_PER_MONTH } from '../../src/sim/types';

const YEAR = TICKS_PER_MONTH * 12;

// A young town with thirty empty houses, no farm and no work: hungry and idle, so the whole mood is below 15 under Heavy tax.
// Before the young-town rule (20f4b9b) such a town froze at 60 people for good; now it fills up to the pressure size and holds there.
function youngTown(tax: number) {
  const s = town();
  s.tax = tax;
  s.grace = 0;
  const hs = houses(s, 30);
  const people: number[] = [];
  for (let y = 0; y < 3; y++) {
    for (let m = 0; m < 12; m++) {
      for (const h of hs) meetAllNeeds(h);
      run(s, TICKS_PER_MONTH);
    }
    people.push(population(s));
  }
  return { s, people };
}

describe('a young town on Heavy tax over three years', () => {
  it('is hungry and idle enough for the whole mood to be "none", and still settlers come below 150', () => {
    const { s, people } = youngTown(2);
    expect(townMood(s)).toBeLessThan(15);
    expect(population(s)).toBeGreaterThanOrEqual(PRESSURE_MIN_POP);
    expect(people[0]).toBeGreaterThanOrEqual(PRESSURE_MIN_POP);
    // once at the pressure size the "none" band applies: nobody more comes and nobody falls below the floor
    expect(settlerBandOf(s)).toBe('none');
    for (const p of people) expect(p).toBeGreaterThanOrEqual(PRESSURE_MIN_POP);
    run(s, YEAR);
    expect(population(s)).toBeGreaterThanOrEqual(PRESSURE_MIN_POP);
  }, 30_000);

  it('Fair tax in the same town fills the houses faster than Heavy', () => {
    expect(youngTown(1).people[0]).toBeGreaterThan(youngTown(2).people[0]);
  }, 30_000);
});
