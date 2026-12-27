import { describe, expect, it } from 'vitest';
import { coreOf, createLevel, levelById } from '../../src/sim/levels';
import { place } from '../../src/sim/build';
import { step } from '../../src/sim/step';
import { APPROACH_SPEED, WALK_SPEED } from '../../src/sim/walkers';

/** Balsa's road comes in from the north, across 30 tiles of new land before it reaches the level's own. */
describe('newcomers on the long road in', () => {
  it('cover the new land at the approach speed and walk as usual on the level itself', () => {
    const s = createLevel('balsa', 'normal');
    const core = coreOf(levelById('balsa'));
    s.funds = 1e5;
    expect(place(s, 'house', s.entry.x + 1, core.y + 3)).toBe(true);
    const steps = { out: new Set<number>(), in: new Set<number>() };
    let id = -1;
    let was = 0;
    for (let t = 0; t < 600; t++) {
      step(s);
      const w = s.walkers.find((x) => (id < 0 ? x.role === 'settler' : x.id === id));
      if (!w) {
        if (id >= 0) break;
        continue;
      }
      if (id >= 0 && w.path.length) (was < core.y - 1 ? steps.out : w.y > core.y ? steps.in : new Set<number>()).add(Math.round((w.y - was) * 1000) / 1000);
      id = w.id;
      was = w.y;
    }
    expect(Math.max(...steps.out)).toBe(APPROACH_SPEED);
    expect(Math.max(...steps.in)).toBe(WALK_SPEED);
    expect(APPROACH_SPEED).toBeGreaterThan(WALK_SPEED);
  });
});
