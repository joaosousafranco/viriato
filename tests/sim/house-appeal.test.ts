import { describe, expect, it } from 'vitest';
import { appeal } from '../../src/sim/houses';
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
