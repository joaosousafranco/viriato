import { describe, expect, it } from 'vitest';
import { LEVEL_APPEAL, appeal } from '../../src/sim/houses';
import { step } from '../../src/sim/step';
import { TICKS_PER_MONTH } from '../../src/sim/types';
import { beside, meetAllNeeds, settled, town } from './helpers';

/** A house of level 4 with every other need of level 5 met; true if it ever reaches level 5 over a few years. */
function climbs(neighbour: 'granary' | 'garden' | null): { reached: boolean; fell: number; appeal: number } {
  const s = town();
  const [h] = settled(s, 1, 7, 4);
  meetAllNeeds(h, s.civ);
  if (neighbour) beside(s, neighbour, 7);
  let reached = false;
  let fell = 0;
  let level = h.level;
  for (let t = 0; t < TICKS_PER_MONTH * 12 * 3; t++) {
    h.food = 400;
    step(s);
    if (h.level >= 5) reached = true;
    if (h.level < level) fell++;
    level = h.level;
  }
  return { reached, fell, appeal: appeal(s, h) };
}

describe('house appeal is checked before a house rises', () => {
  it('a house just below the first level that asks for appeal does not rise into surroundings that fail it', () => {
    const r = climbs('granary');
    expect(r.appeal).toBeLessThan(0);
    expect(r.reached).toBe(false);
    expect(r.fell).toBe(0);
  });

  it('rises as before when the surroundings pass', () => {
    const r = climbs('garden');
    expect(r.appeal).toBeGreaterThanOrEqual(0);
    expect(r.reached).toBe(true);
  });
});

/** Run one house for a while with a neighbour that fails appeal, keeping every other need of its level met. */
function held(level: number, neighbour: 'granary' | 'garden' | null, months = 12): { level: number; appeal: number } {
  const s = town();
  const [h] = settled(s, 1, 7, level);
  meetAllNeeds(h, s.civ);
  if (neighbour) beside(s, neighbour, 7);
  for (let t = 0; t < TICKS_PER_MONTH * months; t++) {
    h.food = 400;
    step(s);
  }
  return { level: h.level, appeal: appeal(s, h) };
}

describe('appeal is held only from the first level that asks for it (old saves)', () => {
  it('a level-4 house in surroundings with negative appeal does not fall', () => {
    const r = held(4, 'granary');
    expect(r.appeal).toBeLessThan(0);
    expect(r.level).toBe(4);
  });

  it('a level-5 house with appeal of zero or more keeps its level (it may rise)', () => {
    const r = held(5, 'garden');
    expect(r.appeal).toBeGreaterThanOrEqual(0);
    expect(r.level).toBeGreaterThanOrEqual(5);
  });

  it('a level-5 house whose surroundings turn negative falls back to 4', () => {
    const r = held(5, 'granary');
    expect(r.appeal).toBeLessThan(0);
    expect(r.level).toBe(4);
  });
});

describe('the appeal of levels 6 to 8 is unchanged', () => {
  /** A level-5 house with every other need met, beside a plaza (appeal 1) or a plaza and a garden (appeal 3), run for three years. */
  function fromFive(withGarden: boolean): { level: number; appeal: number } {
    const s = town();
    const [h] = settled(s, 1, 7, 5);
    meetAllNeeds(h, s.civ);
    beside(s, 'plaza', 7);
    if (withGarden) beside(s, 'garden', 7);
    const a = appeal(s, h);
    for (let t = 0; t < TICKS_PER_MONTH * 12 * 3; t++) {
      h.food = 400;
      step(s);
    }
    return { level: h.level, appeal: a };
  }

  it('a level-5 house with appeal 1 does not rise to 6, which asks for 2', () => {
    expect(LEVEL_APPEAL[6]).toBe(2);
    const r = fromFive(false);
    expect(r.appeal).toBe(1);
    expect(r.level).toBe(5);
  });

  it('the same house with appeal of 2 or more does rise to 6', () => {
    const r = fromFive(true);
    expect(r.appeal).toBeGreaterThanOrEqual(LEVEL_APPEAL[6]);
    expect(r.level).toBeGreaterThanOrEqual(6);
  });
});
