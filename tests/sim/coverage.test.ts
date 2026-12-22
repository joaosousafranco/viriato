import { describe, expect, it } from 'vitest';
import { coverageOf, COVERED } from '../../src/sim/coverage';
import { settled, town } from './helpers';

describe('how much of the town each service reaches', () => {
  it('counts lived-in houses and those whose timer for a service is running', () => {
    const s = town();
    const hs = settled(s, 4, 7, 3);
    hs[0].health = 100;
    hs[1].health = 100;
    hs[0].baths = 5;
    const c = coverageOf(s);
    expect(c.health).toEqual({ reached: 2, houses: 4 });
    expect(c.baths).toEqual({ reached: 1, houses: 4 });
    expect(c.school).toEqual({ reached: 0, houses: 4 });
    expect(c.water).toEqual({ reached: 4, houses: 4 });
  });

  it('leaves out empty plots and reports a town with no homes as zero of zero', () => {
    const s = town();
    expect(coverageOf(s).health).toEqual({ reached: 0, houses: 0 });
    const hs = settled(s, 2, 7, 3);
    hs[1].level = 0;
    expect(coverageOf(s).water).toEqual({ reached: 1, houses: 1 });
  });

  it('lists only the services a house can be reached by', () => {
    expect(COVERED).toContain('health');
    expect(COVERED).toContain('baths');
    expect(COVERED).not.toContain('road');
    expect(COVERED).not.toContain('appeal' as never);
  });
});
