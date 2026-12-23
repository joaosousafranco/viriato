import { describe, expect, it } from 'vitest';
import { LevelId } from '../../src/sim/types';
import { romeRun } from './rome-compare';

// Ten-year runs of a Roman town (24 level-5 houses, every house good's makers, three warehouses, no raids) on four Roman
// levels, built by `romeRun`. MAIN is what the same runs gave on main 8ebbf9d, before warehouses kept room for house goods.
// Rome must come out no worse; where it moved, the move is for the better.
const MAIN: Record<string, { houses: number; level5: number; pop: number; lowMonths: number; empty: Record<string, number> }> = {
  valley: { houses: 24, level5: 0, pop: 528, lowMonths: 76, empty: { pots: 17.68, oil: 18.67, furniture: 21.9, wine: 21.9 } },
  estuary: { houses: 24, level5: 9, pop: 600, lowMonths: 39, empty: { pots: 8.8, oil: 21.91, furniture: 21.91, wine: 21.91 } },
  plain: { houses: 13, level5: 4, pop: 302, lowMonths: 108, empty: { pots: 12.6, oil: 17.03, furniture: 19.35, wine: 19.35 } },
  mountain: { houses: 24, level5: 0, pop: 528, lowMonths: 80, empty: { pots: 17.06, oil: 21.93, furniture: 21.93, wine: 21.93 } },
};

describe('Rome over ten years is no worse for the warehouse rule', () => {
  for (const id of Object.keys(MAIN) as LevelId[]) {
    it(`${id}: as many houses, at least the same level and population, no good scarcer`, () => {
      const was = MAIN[id];
      const r = romeRun(id);
      expect(r.status).toBe('playing');
      expect(r.houses).toBeGreaterThanOrEqual(was.houses);
      expect(r.byLevel[5] ?? 0).toBeGreaterThanOrEqual(was.level5);
      expect(r.pop).toBeGreaterThanOrEqual(was.pop);
      expect(r.lowMonths).toBeLessThanOrEqual(was.lowMonths);
      // house-slots with none of a good, on average over the run: a whole slot of slack for the different cart timing
      for (const [g, n] of Object.entries(was.empty)) expect(r.emptyMean[g], `${id} ${g}`).toBeLessThanOrEqual(n + 1);
      expect(r.lostHouses).toBeLessThanOrEqual(11);
    }, 120_000);
  }
});
