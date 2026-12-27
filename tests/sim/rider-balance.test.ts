import { describe, expect, it } from 'vitest';
import { levelById } from '../../src/sim/levels';
import { hash } from '../../src/sim/types';
import { tenYears } from './ladder-run';

/**
 * A looked-after town with towers and no soldiers, ten years. Riders reach a house before the towers have done with them, so
 * too many of them wreck a town that stood against bands all on foot.
 */
describe('riders in the hardest bands do not wreck a town that has no soldiers', () => {
  it('jorvik: loses about what it lost to bands all on foot', () => {
    const level = levelById('jorvik');
    const mixed = level.mixed;
    const run = tenYears('jorvik');
    let foot: ReturnType<typeof tenYears>;
    try {
      level.mixed = undefined;
      foot = tenYears('jorvik');
    } finally {
      level.mixed = mixed;
    }
    expect(run.housesLost).toBeLessThanOrEqual(foot.housesLost + 1);
    expect(run.pop).toBeGreaterThanOrEqual(foot.pop - 30); // one house
  }, 120_000);

  it.each(['jorvik', 'canusium'] as const)('%s: still sends a few riders', (id) => {
    const { bow, horse } = levelById(id).mixed!;
    expect(horse).toBe(0.05);
    // over the bands of ten years, the scouts do see some
    const riders = Array.from({ length: 11 }, (_, i) => i + 3).flatMap((raids) => Array.from({ length: 14 }, (_, k) => hash(raids, 43, k))).filter((h) => h >= bow && h < bow + horse);
    expect(riders.length).toBeGreaterThan(0);
  });
});
