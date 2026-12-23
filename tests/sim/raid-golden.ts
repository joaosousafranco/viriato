import { LEVELS } from '../../src/sim/levels';
import { LevelId } from '../../src/sim/types';
import { liveOn, startTown, townYears } from './ladder-run';
import { ringTown } from './ring';

/**
 * An exact record of how raiders treat a town with no walls: the looked-after town of `ladder-run.ts`, ten years, on one level.
 * Pinned from `main` before walls were made to hold raiders, so that nothing about an open town may change by accident.
 */
export function raidGolden(id: LevelId): unknown {
  const { s } = townYears(id);
  return {
    raids: s.raids,
    slain: s.raidersSlain,
    funds: s.funds,
    tick: s.tick,
    status: s.status,
    ruins: s.ruins.filter((r) => r.cause === 'raid').map((r) => [r.kind, r.x, r.y, r.tick]),
  };
}

/** Every level that sends raids. */
export const RAID_LEVELS: LevelId[] = LEVELS.filter((l) => Number.isFinite(l.raidEvery) && l.raidEvery > 0).map((l) => l.id);

/** The ring with one wall tile missing, in the Valley and the Fjord: raiders walk through the gap as they always did. */
export function gapGolden(id: LevelId): unknown {
  const { s, hs } = startTown(id);
  ringTown(s, 20);
  liveOn(s, hs, 4);
  return {
    raids: s.raids,
    slain: s.raidersSlain,
    funds: s.funds,
    tick: s.tick,
    walls: s.ruins.filter((r) => r.cause === 'raid' && r.kind === 'wall').length,
    ruins: s.ruins.filter((r) => r.cause === 'raid').map((r) => [r.kind, r.x, r.y, r.tick]),
  };
}
export const GAP_LEVELS: LevelId[] = ['valley', 'fjord'];
