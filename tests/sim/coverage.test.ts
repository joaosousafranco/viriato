import { describe, expect, it } from 'vitest';
import { coverageOf, COVERED } from '../../src/sim/coverage';
import { settled, town } from './helpers';

describe('how much of the town each service reaches', () => {
  it('counts lived-in houses and those whose timer for a service is running', () => {
    const s = town();
    const hs = settled(s, 4, 7, 8); // level 8 asks for every service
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

  it('counts only lived-in houses, and only for the services their level asks for', () => {
    const s = town();
    const hs = settled(s, 3, 7, 3);
    hs[0].level = 1;
    hs[1].level = 3;
    hs[2].level = 6;
    hs[2].pop = 0;
    const c = coverageOf(s);
    // level 1 asks only for a road; level 3 for water and food; the empty level 6 house counts for nothing
    expect(c.water.houses).toBe(1);
    expect(c.food.houses).toBe(1);
    expect(c.shrine.houses).toBe(0);
    expect(c.baths.houses).toBe(0);
    expect(c.games.houses).toBe(0);
  });

  it('lists only the services a house can be reached by', () => {
    expect(COVERED).toContain('health');
    expect(COVERED).toContain('baths');
    expect(COVERED).not.toContain('road');
    expect(COVERED).not.toContain('appeal' as never);
  });
});
