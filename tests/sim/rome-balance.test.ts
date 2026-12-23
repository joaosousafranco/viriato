import { describe, expect, it } from 'vitest';
import { offers } from '../../src/sim/levels';
import { Kind, LevelId } from '../../src/sim/types';
import { romeRun } from './rome-compare';

// Ten-year runs of a Roman town (24 level-5 houses, every house good's makers, three warehouses, no raids) on four Roman
// levels, built by `romeRun`. MAIN below is what these runs give now, with houses checked for surroundings before they rise to
// level 5. BEFORE is what the same runs gave before that rule (a3400f5), measured with the harness's building steps open.
// Where the rule made a row WORSE (estuary and mountain: level-5 houses 19→4 and 14→4, population 600→556 and 604→560, low
// months 24→119 and 61→119; valley level 5 17→11, population 636→616, low months 18→50), the cause is traced, not a lost good:
// the harness stands warehouses and mines among the houses, and 15 (estuary) and 16 (mountain) of the 24 houses have a negative
// appeal there. Before, such a house rose to 5, was dropped to 4 at once and rose again (1241 and 886 downgrades in ten years),
// so a snapshot found it at 5 by luck. Now it stays at 4, which is what its surroundings allow (60 and 75 downgrades). The mean
// level cannot pass (9×5 + 15×4)/24 = 4.375, under the 4.5 bar of "low months", so those months are fixed by the layout.
// Valley (4 of 24 houses with negative appeal, none of them at level 5; 151 downgrades against 378) is only partly traced: those 4
// would cap it at 20, yet it holds 11; the rest of its drop (17→11, low months 18→50) was not traced, and the 84aceb8 change below moved it again (11→13).
// Only the plain level got better (level 5 3→6, population 302→334).
// Re-pinned (owner approved) after "Markets send a goods buyer for every house good" (84aceb8): every house good now has its own buyer, so the
// three warehouses empty into the markets faster and the carts' timing shifts. Valley level 5 11→13, population 616→584, low months 50→49,
// downgrades 151→143, pots/oil empty 9.32→9.28 and 14.78→14.34; plain level 5 6→0 (the six that rose are now held at 4), population 334→286,
// downgrades 83→85, pots/oil empty 12.38→12.27 and 16.18→15.8. Mountain moved too and passes without a re-pin (level 5 4→7, downgrades 75→66,
// pots 9.67→8.62); estuary did not move. Plain level 5 at 0 is a snapshot, not a loss (traced below).
// Traced: plain's 6→0 is the snapshot, not a loss. Of its 13 surviving houses, 6 have negative appeal and stay at 4; the other 7 lack only pots for level 5,
// while the warehouses sit at their 120 pot cap and markets hold 10–30. Each house empties its ~4 months of pots, drops to 4 and rises again when a seller
// refills it, so the level-5 count swings between 0 and 11 month by month in both versions. Averaged over the run, 84aceb8 raised it (7.02→7.29 over all months,
// 5.33→6.22 over years 7–10) and population too (488→491, 444→454). Month 120 happens to fall in a trough: 6→0, population 334→286. The olive peak 24→0 and
// oil 120→96 are the chain flowing better: buyers keep oil under the warehouse cap, so the press no longer backs up and spills olives into storage (buyers never fetch olives).
// So the snapshot pins below stay (plain by its level-4 houses, which can fail), and LATE5 pins what can catch a real loss: the mean level-5 count over years 7–10.
// The later change that lets buyers fetch from trading posts does not touch these runs (the harness has no post): the figures are 84aceb8's alone.
const BEFORE: Record<string, { level5: number; pop: number; lowMonths: number; downgrades: number }> = {
  valley: { level5: 17, pop: 636, lowMonths: 18, downgrades: 378 },
  estuary: { level5: 19, pop: 600, lowMonths: 24, downgrades: 1241 },
  plain: { level5: 3, pop: 302, lowMonths: 105, downgrades: 267 },
  mountain: { level5: 14, pop: 604, lowMonths: 61, downgrades: 886 },
};
// Absolute ceilings, about twice what the rule gives now (valley 151, estuary 60, plain 83, mountain 75), so a partial return of the flicker fails
// even where it stays under half of BEFORE.
const MAX_DOWNGRADES: Record<string, number> = { valley: 300, estuary: 120, plain: 170, mountain: 150 };
const MAIN: Record<string, { houses: number; level5: number; level4: number; pop: number; lowMonths: number; empty: Record<string, number> }> = {
  valley: { houses: 24, level5: 13, level4: 11, pop: 584, lowMonths: 49, empty: { pots: 9.28, oil: 14.34, furniture: 21.92, wine: 21.92 } },
  estuary: { houses: 24, level5: 4, level4: 20, pop: 556, lowMonths: 119, empty: { pots: 5.76, oil: 21.91, furniture: 21.91, wine: 21.91 } },
  plain: { houses: 13, level5: 0, level4: 13, pop: 286, lowMonths: 108, empty: { pots: 12.27, oil: 15.8, furniture: 19.35, wine: 19.35 } },
  mountain: { houses: 24, level5: 4, level4: 17, pop: 560, lowMonths: 119, empty: { pots: 9.67, oil: 21.96, furniture: 21.96, wine: 21.96 } },
};
// Mean number of level-5 houses over the months of years 7–10, measured on 84aceb8's chain (valley 12.11, estuary 4.51, plain 6.19, mountain 5.96), floors a little below.
const LATE5: Record<string, number> = { valley: 11.5, estuary: 4, plain: 5.7, mountain: 5.4 };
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
      // plain sits at level 5 = 0, where "minus one" is vacuous (>= -1): pin what can fail instead, the level-4 houses, below
      if (was.level5 > 0) expect(r.byLevel[5] ?? 0).toBeGreaterThanOrEqual(was.level5 - 1);
      else expect(r.byLevel[4] ?? 0, `${id} level-4 houses`).toBeGreaterThanOrEqual(was.level4 - 1);
      expect(r.level5Late, `${id} mean level-5 houses, years 7-10`).toBeGreaterThanOrEqual(LATE5[id]);
      expect(r.pop).toBeGreaterThanOrEqual(was.pop);
      expect(r.lowMonths).toBeLessThanOrEqual(was.lowMonths);
      // house-slots with none of a good, on average over the run: a whole slot of slack for the different cart timing
      for (const [g, n] of Object.entries(was.empty)) expect(r.emptyMean[g], `${id} ${g}`).toBeLessThanOrEqual(n + 1);
      expect(r.lostHouses).toBeLessThanOrEqual(11);
      // the flicker is gone: a house below the appeal it needs stays where it is instead of rising and falling again
      expect(r.downgrades, `${id} downgrades`).toBeLessThan(BEFORE[id].downgrades / 2);
      expect(r.downgrades, `${id} downgrades, absolute`).toBeLessThanOrEqual(MAX_DOWNGRADES[id]);
      // the Valley's MAIN row was taken while the harness left its workshops shut (0 houses at level 5); with the steps open it reaches 17
      if (id === 'valley') expect(r.byLevel[5] ?? 0).toBeGreaterThanOrEqual(10);
    }, 120_000);
  }
});
