import { openAllSteps } from '../../src/sim/availability';
import { buildingAt, canPlace, paint, place } from '../../src/sim/build';
import { houseGoodsOf } from '../../src/sim/civs';
import { createLevel, coreOf, levelById } from '../../src/sim/levels';
import { step } from '../../src/sim/step';
import { Building, GameState, Kind, KINDS, LevelId, MAP_SIZE, TICKS_PER_MONTH } from '../../src/sim/types';
import { meetAllNeeds } from './helpers';

/** What ten years of a modest, well-run town on one level came to. */
export interface Ten {
  level: LevelId;
  /** Houses that found room along the road (out of 20). */
  houses: number;
  /** People living in the ring of houses at the end. */
  pop: number;
  /** Buildings lost, by cause. */
  lost: { fire: number; collapse: number; raid: number };
  /** Houses lost, of those. */
  housesLost: number;
  raids: number;
  slain: number;
  status: GameState['status'];
}

const CENTRE_ALL: Kind[] = ['market', 'market', 'warehouse', 'warehouse', 'engineer', 'prefecture', 'tower', 'tower'];

const centre = (towers: boolean): Kind[] => (towers ? CENTRE_ALL : CENTRE_ALL.filter((k) => k !== 'tower'));

/** Along the long road, in the first place the kind fits, either side of it. */
function beside(s: GameState, kind: Kind, from = 7): Building | null {
  const size = KINDS[kind].size;
  const c = coreOf(levelById(s.level));
  for (let x = c.x + from; x <= c.x + 55 - size; x++)
    for (const y of [c.y + 30 - size, c.y + 31])
      if (canPlace(s, kind, x, y) === null) {
        place(s, kind, x, y);
        return buildingAt(s, x, y)!;
      }
  return null;
}

/**
 * The same town on any level: a ring of twenty lived-in houses along the entry road, two markets, two warehouses, an engineer, a
 * prefect and two watchtowers (rebuilt when lost), houses whose services and goods are topped up each month, raids as the level sends
 * them. No trade: the question is what the land, the risk and the raiders do to a town that is looked after.
 */
export function startTown(id: LevelId, towers = true): { s: GameState; hs: Building[] } {
  const s = createLevel(id);
  openAllSteps(s); // the Valley's steps are not what this compares: the same town on every level
  s.funds = 1e7;
  s.wonOnce = true;
  const c = coreOf(levelById(id));
  paint(s, 'road', Array.from({ length: 49 }, (_, i) => ({ x: c.x + 6 + i, y: c.y + 30 })).filter(({ x, y }) => x < MAP_SIZE && s.tiles[y * MAP_SIZE + x] !== 2));
  for (const k of centre(towers)) beside(s, k);
  const hs: Building[] = [];
  for (let i = 0; i < 20; i++) {
    const h = beside(s, 'house');
    if (h) hs.push(h);
  }
  const top = (h: Building): void => {
    [h.level, h.pop, h.food] = [5, 15, 1e5];
    meetAllNeeds(h, s.civ);
    for (const g of houseGoodsOf(s.civ)) h.goods[g] = 6;
  };
  hs.forEach(top);
  return { s, hs };
}

/** Let a town of `startTown` live on: each month the centre is rebuilt and the houses are topped up again. */
export function liveOn(s: GameState, hs: Building[], years = 10, towers = true, monthly?: () => void): void {
  const CENTRE = centre(towers);
  const have = (k: Kind): number => s.buildings.filter((b) => b.kind === k).length;
  for (let i = 0; i < TICKS_PER_MONTH * 12 * years; i++) {
    if (i % TICKS_PER_MONTH === 0) {
      monthly?.();
      for (const k of new Set(CENTRE)) for (let n = have(k); n < CENTRE.filter((x) => x === k).length; n++) beside(s, k);
      for (const h of hs) {
        const b = s.buildings.find((x) => x.id === h.id);
        if (b) {
          b.food = 1e5;
          meetAllNeeds(b, s.civ);
          for (const g of houseGoodsOf(s.civ)) b.goods[g] = 6;
        }
      }
    }
    step(s);
  }
}

export function townYears(id: LevelId, years = 10): { s: GameState; hs: Building[] } {
  const { s, hs } = startTown(id);
  liveOn(s, hs, years);
  return { s, hs };
}

/** The same run, counted. */
export function tenYears(id: LevelId, years = 10): Ten {
  const { s, hs } = townYears(id, years);
  const lost = { fire: 0, collapse: 0, raid: 0 };
  let housesLost = 0;
  for (const r of s.ruins) if (r.cause !== 'demolished') {
    lost[r.cause]++;
    if (r.kind === 'house') housesLost++;
  }
  return { level: id, houses: hs.length, pop: hs.reduce((n, h) => n + (s.buildings.find((x) => x.id === h.id)?.pop ?? 0), 0), lost, housesLost, raids: s.raids, slain: s.raidersSlain, status: s.status };
}
