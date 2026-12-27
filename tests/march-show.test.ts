import { describe, expect, it } from 'vitest';
import { MARCH_TICKS, SHOWN, marchShow } from '../src/render/marchShow';
import { TICKS_PER_MONTH } from '../src/sim/types';
import { beside, town } from './sim/helpers';

describe('the cohort on the road to a hillfort', () => {
  const marching = () => {
    const s = town();
    const fort = beside(s, 'fort', 20);
    s.campaigns = [{ fort: fort.id, to: 'saoLourenco', men: 10, sailed: 100, back: 100 + TICKS_PER_MONTH * 3, won: true, fell: 2 }];
    return s;
  };

  it('is seen leaving, then gone, then coming home, fewer than went', () => {
    const s = marching();
    const count = (tick: number): number => {
      s.tick = tick;
      return marchShow(s, 0).length;
    };
    expect(count(100 + MARCH_TICKS / 2)).toBeGreaterThan(0);
    expect(count(100 + TICKS_PER_MONTH)).toBe(0);
    expect(count(s.campaigns[0].back - MARCH_TICKS / 2)).toBeGreaterThan(0);
  });

  it('heads for the entry going out and away from it coming home, the standard first', () => {
    const s = marching();
    const far = (tick: number): number => {
      s.tick = tick;
      const head = marchShow(s, 0).find((m) => m.bearer)!;
      return Math.hypot(head.x - s.entry.x, head.y - s.entry.y);
    };
    expect(far(100 + MARCH_TICKS / 2)).toBeLessThan(far(101));
    const back = s.campaigns[0].back;
    expect(far(back - MARCH_TICKS / 3)).toBeGreaterThan(far(back - MARCH_TICKS / 2));
    s.tick = 100 + MARCH_TICKS / 2;
    expect(marchShow(s, 0).length).toBeLessThanOrEqual(SHOWN);
    expect(marchShow(s, 0)).toEqual(marchShow(s, 0));
  });
});
