import { describe, expect, it } from 'vitest';
import { closedRoutes, reopensIn } from '../../src/sim/fleet';
import { createLevel } from '../../src/sim/levels';
import { TICKS_PER_MONTH } from '../../src/sim/types';

describe('when a shut route reopens', () => {
  it('counts whole months, rounding up, and is 0 for a route that is open', () => {
    const s = createLevel('fjord');
    expect(reopensIn(s, 'hedeby_p')).toBe(0);
    s.closed.hedeby_p = s.tick + TICKS_PER_MONTH * 5 - 1;
    expect(reopensIn(s, 'hedeby_p')).toBe(5);
    s.closed.hedeby_p = s.tick + TICKS_PER_MONTH * 5;
    expect(reopensIn(s, 'hedeby_p')).toBe(5);
    s.closed.hedeby_p = s.tick + 1;
    expect(reopensIn(s, 'hedeby_p')).toBe(1);
    s.closed.hedeby_p = s.tick;
    expect(reopensIn(s, 'hedeby_p')).toBe(0);
  });
  it('lists the shut routes, soonest first, and leaves out those that have reopened', () => {
    const s = createLevel('fjord');
    s.tick = 1000;
    s.closed = { hedeby_p: 1000 + TICKS_PER_MONTH * 20, birka_p: 1000 + TICKS_PER_MONTH * 3, ribe_p: 900 };
    expect(closedRoutes(s)).toEqual([{ id: 'birka_p', months: 3 }, { id: 'hedeby_p', months: 20 }]);
  });
});
