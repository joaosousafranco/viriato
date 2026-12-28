import { paint, place, canPlace, buildingAt } from '../../src/sim/build';
import { CivId, houseGoodsOf } from '../../src/sim/civs';
import { createValley, levelById, coreOf } from '../../src/sim/levels';
import { step } from '../../src/sim/step';
import { Building, GameState, Kind, KINDS, idx } from '../../src/sim/types';

export const ROAD_Y = 30;

/** Towns made by `town()` stand in the Valley's land even where a test then calls them another level's. */
const valleyTowns = new WeakSet<GameState>();

/** Let a level offer every kind and open its steps, for fixtures that build more than the level would allow. Lasts for the test file. */
export function offerEverything(s: GameState): void {
  levelById(s.level).builds = Object.keys(KINDS) as Kind[];
  s.opened = (levelById(s.level).steps ?? []).flatMap((st) => st.kinds);
  s.archesEarned = 9;
}

/** Level 1 with the entry road extended east along y = 30 to x = 30. */
export function town(): GameState {
  const s = createValley();
  const line = [];
  for (let x = 6; x <= 30; x++) line.push({ x, y: ROAD_Y });
  paint(s, 'road', line);
  valleyTowns.add(s);
  return s;
}

/** Place a building touching the main road, at the first spot from x = from that fits. */
export function beside(s: GameState, kind: Kind, from = 7): Building {
  const size = KINDS[kind].size;
  // the place is in the level's own land, wherever that lies in the map
  const c = valleyTowns.has(s) ? { x: 0, y: 0 } : coreOf(levelById(s.level));
  for (let x = c.x + from; x <= c.x + 31 - size; x++)
    for (const y of [c.y + ROAD_Y - size, c.y + ROAD_Y + 1]) {
      if (canPlace(s, kind, x, y) === null) {
        place(s, kind, x, y);
        return buildingAt(s, x, y)!;
      }
    }
  throw new Error(`no room for ${kind}`);
}

export function houses(s: GameState, n: number, from = 7): Building[] {
  const out: Building[] = [];
  for (let i = 0; i < n; i++) out.push(beside(s, 'house', from));
  return out;
}

export function run(s: GameState, ticks: number, until?: () => boolean): number {
  for (let i = 0; i < ticks; i++) {
    if (until && until()) return i;
    step(s);
  }
  return ticks;
}

/** Fill every service timer and the house goods of the town's civilization, so a need added later never makes it devolve. */
export function meetAllNeeds(h: Building, civ: CivId = 'rome'): void {
  for (const k of ['water', 'shrine', 'baths', 'health', 'school', 'fun', 'groom', 'books', 'games', 'races'] as const) h[k] = 1e6;
  for (const g of houseGoodsOf(civ)) h.goods[g] = 1e6;
}

/** Houses already lived in, so the town has workers from the first tick. */
export function settled(s: GameState, n: number, from = 7, level = 3, opts: { needs?: 'all' } = {}): Building[] {
  const hs = houses(s, n, from);
  for (const h of hs) {
    h.level = level;
    h.pop = 15;
    h.food = 400;
    // enough of the basics that the houses hold their level for the whole test
    h.water = 1e6;
    h.shrine = 1e6;
    if (opts.needs === 'all') meetAllNeeds(h, s.civ);
  }
  s.wonOnce = true; // a town this size would win and stop the clock
  return hs;
}

/** Turn a tile into water and stand a reservoir at (x, y) drawing from it. */
export function reservoir(s: GameState, x: number, y: number): Building {
  s.tiles[idx(x, y - 1)] = 2;
  place(s, 'reservoir', x, y);
  return buildingAt(s, x, y)!;
}
