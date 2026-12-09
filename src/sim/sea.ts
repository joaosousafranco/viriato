import { GameState, MAP_SIZE, ROAD, T, idx, inMap } from './types';

/** Can a ship float here? A bridge stands in the way. */
export const sails = (s: GameState, i: number): boolean => s.tiles[i] === T.water && s.occ[i] !== ROAD;

/**
 * The sides of a footprint that lie wholly on water: the tile at the middle of each, where a ship
 * would lie, and the quarter turns that put the back of the model to it.
 */
export function quaysides(s: GameState, x: number, y: number, size: number): { tile: number; turns: number }[] {
  // the tiles outside the north, west, south and east sides
  const sides: ((k: number) => [number, number])[] = [(k) => [x + k, y - 1], (k) => [x - 1, y + k], (k) => [x + k, y + size], (k) => [x + size, y + k]];
  const wet = ([tx, ty]: [number, number]): boolean => inMap(tx, ty) && s.tiles[idx(tx, ty)] === T.water;
  return sides.flatMap((side, turns) => {
    for (let k = 0; k < size; k++) if (!wet(side(k))) return [];
    return [{ tile: idx(...side(size >> 1)), turns }];
  });
}

const around = (i: number): number[] => {
  const x = i % MAP_SIZE;
  const y = (i / MAP_SIZE) | 0;
  const out: number[] = [];
  if (x > 0) out.push(i - 1);
  if (x < MAP_SIZE - 1) out.push(i + 1);
  if (y > 0) out.push(i - MAP_SIZE);
  if (y < MAP_SIZE - 1) out.push(i + MAP_SIZE);
  return out;
};

const onEdge = (i: number): boolean => {
  const x = i % MAP_SIZE;
  const y = (i / MAP_SIZE) | 0;
  return x === 0 || y === 0 || x === MAP_SIZE - 1 || y === MAP_SIZE - 1;
};

/** Open water costs less to cross than the shallows beside land, so ships hold to the middle. */
const draught = (s: GameState, i: number): number => (around(i).every((n) => s.tiles[n] === T.water) ? 1 : 3);

/** The way a ship takes from the edge of the map to this tile, both ends included, or null. */
export function wayFromSea(s: GameState, tile: number): number[] | null {
  if (!sails(s, tile)) return null;
  const cost = new Map<number, number>([[tile, 0]]);
  const back = new Map<number, number>();
  const queue: number[][] = [[tile]];
  for (let c = 0; c < queue.length; c++) {
    for (const i of queue[c] ?? []) {
      if (cost.get(i) !== c) continue;
      if (onEdge(i)) {
        const way = [i];
        while (back.has(way[way.length - 1])) way.push(back.get(way[way.length - 1])!);
        return way;
      }
      for (const n of around(i)) {
        if (!sails(s, n)) continue;
        const to = c + draught(s, n);
        if (to >= (cost.get(n) ?? Infinity)) continue;
        cost.set(n, to);
        back.set(n, i);
        (queue[to] ??= []).push(n);
      }
    }
  }
  return null;
}

/** Where a ship lies at this footprint and how it gets there, or null if none can. */
export function berthOf(s: GameState, at: { x: number; y: number }, size = 3): { turns: number; way: number[] } | null {
  for (const q of quaysides(s, at.x, at.y, size)) {
    const way = wayFromSea(s, q.tile);
    if (way) return { turns: q.turns, way };
  }
  return null;
}
