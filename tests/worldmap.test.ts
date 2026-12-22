import { describe, expect, it } from 'vitest';
import { PARTNERS } from '../src/sim/partners';
import { S } from '../src/ui/strings';
import { OFF_MAP, TOWNS } from '../src/ui/worldmap';

describe('the world map', () => {
  it('places and names every town it can trade with', () => {
    for (const p of PARTNERS) {
      expect(TOWNS[p.id], p.id).toBeDefined();
      expect(S.world.places[p.id].name, p.id).toBeTruthy();
    }
  });
  it('shows Ostia as an arrow at the east edge, and Hispalis in the south of Hispania', () => {
    expect(OFF_MAP.ostia).toBe(true);
    expect(Object.keys(OFF_MAP)).toEqual(['ostia']);
    expect(TOWNS.ostia[0]).toBeGreaterThan(-4.8);
    expect(TOWNS.hispalis).toEqual([-5.99, 37.39]);
  });
});
