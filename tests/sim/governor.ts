import { canPlace, paint, place } from '../../src/sim/build';
import { civById } from '../../src/sim/civs';
import { createLevel, coreOf, levelById } from '../../src/sim/levels';
import { step } from '../../src/sim/step';
import { Building, GameState, KINDS, Kind, LevelId, MAP_SIZE, ROAD, TICKS_PER_MONTH, idx, inMap } from '../../src/sim/types';
import { meetAllNeeds } from './helpers';

const onRoad = (s: GameState, x: number, y: number, size: number): boolean => {
  for (let k = 0; k < size; k++)
    for (const [rx, ry] of [[x + k, y - 1], [x + k, y + size], [x - 1, y + k], [x + size, y + k]]) if (inMap(rx, ry) && s.occ[idx(rx, ry)] === ROAD) return true;
  return false;
};

/** Set a building down at the first spot, scanning outwards from the entry, that fits against a road. */
export function put(s: GameState, kind: Kind): Building | null {
  const size = KINDS[kind].size;
  const c = coreOf(levelById(s.level));
  for (let x = c.x + 6; x < c.x + 40; x++)
    for (let y = c.y + 14; y < c.y + 46; y++) {
      if (canPlace(s, kind, x, y) !== null || !onRoad(s, x, y, size)) continue;
      place(s, kind, x, y);
      return s.buildings.find((b) => b.x === x && b.y === y && b.kind === kind) ?? null;
    }
  return null;
}

/** A scripted, well-run town: three streets, `houses` lived-in houses with every need met, markets, stores, watch and the services of the civilization. */
export function governed(id: LevelId, houses = 36, extra: Kind[] = []): { s: GameState; homes: Building[] } {
  const s = createLevel(id);
  s.funds = 1e7;
  const c = coreOf(levelById(id));
  const line = (y: number) => Array.from({ length: 21 }, (_, i) => ({ x: c.x + 6 + i, y: c.y + y }));
  paint(s, 'road', line(30));
  paint(s, 'road', line(22));
  paint(s, 'road', line(38));
  paint(s, 'road', Array.from({ length: 17 }, (_, i) => ({ x: c.x + 14, y: c.y + 22 + i })));
  const civ = civById(s.civ);
  for (const k of ['market', 'market', 'warehouse', 'warehouse', 'engineer', 'engineer', 'prefecture', 'prefecture', 'tower', 'tower', 'tower', 'tower', 'wall', ...extra] as Kind[]) if (civ.kinds.includes(k)) put(s, k);
  const homes: Building[] = [];
  for (let i = 0; i < houses; i++) {
    const h = put(s, 'house');
    if (!h) break;
    [h.level, h.pop, h.food] = [3, 15, 1e5];
    h.water = 1e6;
    h.shrine = 1e6;
    meetAllNeeds(h, s.civ);
    homes.push(h);
  }
  return { s, homes };
}

export interface Tally {
  pop: number;
  houses: number;
  ruins: Record<string, number>;
  raids: number;
  slain: number;
  peace: number;
  funds: number;
}

/** Play `years` and say what became of the town. */
export function years(s: GameState, n: number, upkeep?: (s: GameState) => void): Tally {
  const start = s.funds;
  for (let i = 0; i < TICKS_PER_MONTH * 12 * n && s.status === 'playing'; i++) {
    if (i % TICKS_PER_MONTH === 0) {
      for (const b of s.buildings) if (b.kind === 'house') meetAllNeeds(b, s.civ);
      upkeep?.(s);
    }
    step(s);
  }
  const ruins: Record<string, number> = {};
  for (const r of s.ruins) ruins[`${r.cause}`] = (ruins[`${r.cause}`] ?? 0) + 1;
  return { pop: s.buildings.reduce((a, b) => a + b.pop, 0), houses: s.buildings.filter((b) => b.kind === 'house').length, ruins, raids: s.raids, slain: s.raidersSlain, peace: s.ratings.peace, funds: Math.round(s.funds - start) };
}
export const MAP = MAP_SIZE;
