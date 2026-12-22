import { describe, expect, it } from 'vitest';
import { LEVELS } from '../../src/sim/levels';
import { tenYears } from './ladder-run';

/** Ten simulated years of the same looked-after town on each rung, against the Valley's (docs/scope/vikings-implementation-plan.md, slice 7). */
describe('ten years of a looked-after town on each Norse rung, against the Valley', { timeout: 120_000 }, () => {
  const valley = tenYears('valley');
  const rungs = LEVELS.filter((l) => l.civ === 'norse' && l.step <= 5);
  it('the Valley loses its houses to raiders and to nothing else', () => {
    expect(valley.lost.fire + valley.lost.collapse).toBe(0);
  });
  it.each(rungs.map((l) => [l.id] as const))('%s: the ground takes the whole ring of houses, and fire and collapse take none of them', (id) => {
    const t = tenYears(id);
    expect(t.houses).toBe(20);
    expect(t.lost.fire + t.lost.collapse).toBe(0);
    expect(t.status).toBe('playing');
    // raiders cost a defended peace town no more than the Valley's cost it; a war rung (larger bands, `bandBonus`) may cost a few houses more
    const war = !!LEVELS.find((l) => l.id === id)!.war;
    expect(t.housesLost).toBeLessThanOrEqual(valley.housesLost + (war ? 6 : 0));
  });
  it('is the same every time', () => {
    expect(tenYears('ribe')).toEqual(tenYears('ribe'));
  });
});
