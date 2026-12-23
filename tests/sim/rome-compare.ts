import { Chain, runDyflin } from './dyflin-run';
import { GameState, Kind, LevelId } from '../../src/sim/types';

/** A Rome town's makers: all four house goods, plus a lumberyard and mines for the raw goods that the warehouses cap. */
export const ROME_CHAIN: Chain = {
  makers: ['claypit', 'claypit', 'claypit', 'pottery', 'pottery', 'pottery', 'olivegrove', 'olivegrove', 'olivegrove', 'oilpress', 'oilpress', 'oilpress', 'vineyard', 'vineyard', 'vineyard', 'winery', 'winery', 'winery', 'lumberyard', 'lumberyard', 'lumberyard', 'carpenter', 'carpenter', 'carpenter', 'mine', 'mine'] as Kind[],
  imports: [],
  routes: [],
};

export interface RomeTally {
  level: LevelId;
  houses: number;
  byLevel: Record<number, number>;
  pop: number;
  funds: number;
  /** Mean over the run of house-slots holding none of a house good, per good. */
  emptyMean: Record<string, number>;
  downgrades: number;
  lostHouses: number;
  /** Most of each good lying in all warehouses together in any month. */
  warehousePeak: Record<string, number>;
  /** Months in which the mean house level fell under 4.5. */
  lowMonths: number;
  /** Mean number of level-5 houses over the months of years 7 to 10. */
  level5Late: number;
  status: string;
  placed: Record<string, number>;
  failed: string[];
}

export function romeRun(level: LevelId, years = 10): RomeTally {
  const r = runDyflin(years, { on: level, chain: ROME_CHAIN, houses: 24, level: 5, warehouses: 3, raids: false, funds: 1e7 });
  const s: GameState = r.s;
  const byLevel: Record<number, number> = {};
  for (const b of s.buildings) if (b.kind === 'house') byLevel[b.level] = (byLevel[b.level] ?? 0) + 1;
  const emptyMean: Record<string, number> = {};
  for (const m of r.months) for (const [g, n] of Object.entries(m.empty)) emptyMean[g] = (emptyMean[g] ?? 0) + n / r.months.length;
  for (const g of Object.keys(emptyMean)) emptyMean[g] = Math.round(emptyMean[g] * 100) / 100;
  const warehousePeak: Record<string, number> = {};
  for (const m of r.months) for (const [g, n] of Object.entries(m.store)) warehousePeak[g] = Math.max(warehousePeak[g] ?? 0, n as number);
  const late = r.months.filter((m) => m.month > 72);
  return {
    level,
    houses: s.buildings.filter((b) => b.kind === 'house').length,
    byLevel,
    pop: s.buildings.reduce((n, b) => n + b.pop, 0),
    funds: Math.round(s.funds),
    emptyMean,
    downgrades: r.downgrades,
    lostHouses: r.lostHouses,
    warehousePeak,
    lowMonths: r.months.filter((m) => m.level < 4.5).length,
    level5Late: Math.round((late.reduce((n, m) => n + m.level5, 0) / Math.max(1, late.length)) * 100) / 100,
    status: s.status,
    placed: r.placed,
    failed: r.failed.map(String),
  };
}
