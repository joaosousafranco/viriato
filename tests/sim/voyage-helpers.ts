import { buildingAt, canPlace, demolish, paint, place } from '../../src/sim/build';
import { roadNextTo } from '../../src/sim/paths';
import { createLevel } from '../../src/sim/levels';
import { Building, GameState, MAP_SIZE, ROAD, idx } from '../../src/sim/types';
import { ROAD_Y, settled } from './helpers';

/** Lay a road tile by tile (breadth first over open ground) from an existing road tile to one beside `b`. */
export function roadTo(s: GameState, from: number, b: Building): void {
  const size = 3;
  const goal = new Set<number>();
  for (let k = 0; k < size; k++) for (const [x, y] of [[b.x + k, b.y - 1], [b.x + k, b.y + size], [b.x - 1, b.y + k], [b.x + size, b.y + k]]) if (x >= 0 && y >= 0 && x < MAP_SIZE && y < MAP_SIZE) goal.add(idx(x, y));
  const back = new Map<number, number>([[from, -1]]);
  const queue = [from];
  for (let c = 0; c < queue.length; c++) {
    const i = queue[c];
    if (goal.has(i) && s.occ[i] === 0 && s.tiles[i] <= 1) {
      const path: number[] = [];
      for (let j = i; j >= 0; j = back.get(j)!) path.push(j);
      paint(s, 'road', path.reverse().map((t) => ({ x: t % MAP_SIZE, y: Math.floor(t / MAP_SIZE) })));
      return;
    }
    const x = i % MAP_SIZE;
    const y = Math.floor(i / MAP_SIZE);
    for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
      if (nx < 0 || ny < 0 || nx >= MAP_SIZE || ny >= MAP_SIZE) continue;
      const n = idx(nx, ny);
      if (back.has(n) || (s.occ[n] !== ROAD && (s.occ[n] !== 0 || s.tiles[n] > 1))) continue;
      back.set(n, i);
      queue.push(n);
    }
  }
  throw new Error('no road to the shed');
}

/** The first spot on the Fjord's coast where a boat shed can stand. */
export function shedSpot(s: GameState): { x: number; y: number } {
  for (let x = MAP_SIZE - 1; x >= 0; x--) for (let y = 0; y < MAP_SIZE; y++) if (canPlace(s, 'boatshed', x, y) === null) return { x, y };
  throw new Error('no coast');
}

/** A warehouse close to the shed, on the road to it, so the porters do not walk for months. */
function nearShed(s: GameState, shed: Building): Building {
  for (let r = 3; r < 14; r++)
    for (let dy = -r; dy <= r; dy++)
      for (let dx = -r; dx <= r; dx++) {
        const x = shed.x + dx;
        const y = shed.y + dy;
        if (canPlace(s, 'warehouse', x, y) !== null) continue;
        place(s, 'warehouse', x, y);
        const b = buildingAt(s, x, y)!;
        if (roadNextTo(s, b) !== null) return b;
        demolish(s, x, y);
      }
  throw new Error('no room for a warehouse');
}

export interface Harbour {
  s: GameState;
  shed: Building;
  houses: Building[];
  store: Building;
}

/** A Fjord town with a main road, `n` lived-in houses, a warehouse, and a crewed boat shed on the coast, joined by road. */
export function harbour(n = 12): Harbour {
  const s = createLevel('fjord');
  paint(s, 'road', Array.from({ length: 25 }, (_, i) => ({ x: 6 + i, y: ROAD_Y })));
  const houses = settled(s, n);
  const at = shedSpot(s);
  place(s, 'boatshed', at.x, at.y);
  const shed = buildingAt(s, at.x, at.y)!;
  roadTo(s, idx(30, ROAD_Y), shed);
  const store = nearShed(s, shed);
  s.funds = 20000;
  return { s, shed, houses, store };
}

/** Put the whole bill for a ship, and more, in the store. */
export function stock(store: Building, goods: Record<string, number>): void {
  for (const [g, n] of Object.entries(goods)) store.goods[g as keyof typeof store.goods] = n;
}
