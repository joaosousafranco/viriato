import { describe, expect, it } from 'vitest';
import { canPlace, demolish, place } from '../../src/sim/build';
import { ROAD, idx } from '../../src/sim/types';
import { ROAD_Y, beside, houses, run, town } from './helpers';

describe('road blockers', () => {
  it('go only on a road, cost ten denarii and leave the road in place', () => {
    const s = town();
    expect(canPlace(s, 'roadblock', 15, ROAD_Y - 3)).toBe('needsRoad');
    const before = s.funds;
    expect(place(s, 'roadblock', 15, ROAD_Y)).toBe(true);
    expect(s.funds).toBe(before - 10);
    expect(s.occ[idx(15, ROAD_Y)]).toBe(ROAD);
    expect(s.blocks).toEqual([idx(15, ROAD_Y)]);
    expect(canPlace(s, 'roadblock', 15, ROAD_Y)).toBe('occupied');
  });

  it('turn patrolling walkers back', () => {
    const s = town();
    const hs = houses(s, 4);
    for (const h of hs) {
      h.level = 3;
      h.pop = 15;
    }
    beside(s, 'prefecture', 11);
    place(s, 'roadblock', 15, ROAD_Y);
    let furthest = 0;
    let seen = false;
    for (let i = 0; i < 3000; i++) {
      run(s, 1);
      for (const w of s.walkers) {
        if (w.role !== 'prefect') continue;
        seen = true;
        furthest = Math.max(furthest, w.x);
      }
    }
    expect(seen).toBe(true);
    expect(furthest).toBeLessThan(15);
  });

  it('let people with somewhere to go walk through', () => {
    const s = town();
    place(s, 'roadblock', 10, ROAD_Y);
    const [h] = houses(s, 1, 20);
    run(s, 600);
    expect(h.pop).toBeGreaterThan(0);
  });

  it('come off before the road does when demolishing', () => {
    const s = town();
    place(s, 'roadblock', 15, ROAD_Y);
    demolish(s, 15, ROAD_Y);
    expect(s.blocks).toEqual([]);
    expect(s.occ[idx(15, ROAD_Y)]).toBe(ROAD);
    demolish(s, 15, ROAD_Y);
    expect(s.occ[idx(15, ROAD_Y)]).toBe(0);
  });
});
