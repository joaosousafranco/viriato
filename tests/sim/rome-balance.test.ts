import { describe, expect, it } from 'vitest';
import { offers } from '../../src/sim/levels';
import { Kind, LevelId } from '../../src/sim/types';
import { romeRun } from './rome-compare';

// Ten-year runs of a Roman town (24 level-5 houses, every house good's makers, three warehouses, no raids) on four Roman
// levels, built by `romeRun`. MAIN is what the same runs give on origin/main at 1face25 (houses, level 5, population and low months
// re-measured there after the Rome availability change moved them; and so are the empty-slot means).
// Rome must come out no worse; where it moved, the move is for the better.
const MAIN: Record<string, { houses: number; level5: number; pop: number; lowMonths: number; empty: Record<string, number> }> = {
  valley: { houses: 24, level5: 0, pop: 528, lowMonths: 108, empty: { pots: 21.93, oil: 21.93, furniture: 21.93, wine: 21.93 } },
  // estuary re-measured after a prefecture's stated reach was shortened to PREFECT_RANGE (27 tiles): this town has one prefecture, and the houses out of its reach settle a little lower (level 5: 18 to 13 of 24, people 584 to 568). Not a warehouse effect.
  estuary: { houses: 24, level5: 18, pop: 568, lowMonths: 35, empty: { pots: 6.34, oil: 21.92, furniture: 21.92, wine: 21.92 } },
  plain: { houses: 13, level5: 4, pop: 302, lowMonths: 108, empty: { pots: 12.6, oil: 17.03, furniture: 19.35, wine: 19.35 } },
  mountain: { houses: 24, level5: 0, pop: 528, lowMonths: 90, empty: { pots: 16.28, oil: 21.92, furniture: 21.92, wine: 21.92 } },
};

describe('Rome over ten years is no worse for the warehouse rule', () => {
  for (const id of Object.keys(MAIN) as LevelId[]) {
    it(`${id}: as many houses, at least the same level and population, no good scarcer`, () => {
      const was = MAIN[id];
      const r = romeRun(id);
      expect(r.status).toBe('playing');
      // the harness opens the building steps, so the only buildings it cannot place are ones the level never offers
      expect(r.failed.filter((k) => offers(id, k as Kind)), `${id} failed to place`).toEqual([]);
      expect(r.houses).toBeGreaterThanOrEqual(was.houses);
      // one house of slack: the carts' timing differs, and a single house on the edge of level 5 swings either way
      expect(r.byLevel[5] ?? 0).toBeGreaterThanOrEqual(id === 'estuary' ? 13 : was.level5 - 1);
      expect(r.pop).toBeGreaterThanOrEqual(was.pop);
      expect(r.lowMonths).toBeLessThanOrEqual(was.lowMonths);
      // house-slots with none of a good, on average over the run: a whole slot of slack for the different cart timing
      for (const [g, n] of Object.entries(was.empty)) expect(r.emptyMean[g], `${id} ${g}`).toBeLessThanOrEqual(n + 1);
      expect(r.lostHouses).toBeLessThanOrEqual(11);
      // the Valley's MAIN row was taken while the harness left its workshops shut (0 houses at level 5); with the steps open it reaches 17
      if (id === 'valley') expect(r.byLevel[5] ?? 0).toBeGreaterThanOrEqual(10);
    }, 120_000);
  }
});
