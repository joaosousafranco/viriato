import { describe, expect, it } from 'vitest';
import { LEVELS } from '../../src/sim/levels';
import { tenYears as run } from './ladder-run';

/** Ten simulated years of the same looked-after town on each Italia rung, against the Valley's. */
describe('ten years of a looked-after town on each Italia rung', { timeout: 60_000 }, () => {
  const valley = run('valley');
  const rungs = LEVELS.filter((l) => l.civ === 'italia');
  it.each(rungs.map((l) => [l.id] as const))('%s: the ground takes the ring of houses and fire and collapse take none', (id) => {
    const t = run(id);
    console.log(id, JSON.stringify(t));
    expect(t.houses).toBe(20);
    expect(t.lost.fire + t.lost.collapse).toBe(0);
    expect(t.status).toBe('playing');
    const war = !!LEVELS.find((l) => l.id === id)!.war;
    expect(t.housesLost).toBeLessThanOrEqual(valley.housesLost + (war ? 8 : 4));
  });
});
