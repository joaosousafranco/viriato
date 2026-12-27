import { describe, expect, it } from 'vitest';
import { chariotsOf } from '../src/render/chariots';
import { RACE_TICKS, holdRace } from '../src/sim/races';
import { beside, town } from './sim/helpers';

describe('the chariots of a race day', () => {
  it('run inside the circus while the race is on, and only then', () => {
    const s = town();
    s.funds = 1000;
    const circus = beside(s, 'circus', 20);
    circus.staffed = true;
    expect(chariotsOf(s, 0)).toEqual([]);
    holdRace(s);
    const start = s.tick;
    for (let t = 0; t < RACE_TICKS; t++) {
      s.tick = start + t;
      const four = chariotsOf(s, 0.5);
      expect(four).toHaveLength(4);
      for (const c of four) {
        expect(Math.abs(c.x - (circus.x + 2.5))).toBeLessThan(2.3);
        expect(Math.abs(c.z - (circus.y + 2.5))).toBeLessThan(2.3);
      }
    }
    s.tick = start + RACE_TICKS;
    expect(chariotsOf(s, 0)).toEqual([]);
  });
});
