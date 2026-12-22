import { MAP_SIZE, T, hash, idx } from '../types';

/** Smooth value noise built on the integer hash. */
export function noise(x: number, y: number, scale: number, seed: number): number {
  const fx = x / scale;
  const fy = y / scale;
  const x0 = Math.floor(fx);
  const y0 = Math.floor(fy);
  const tx = fx - x0;
  const ty = fy - y0;
  const sx = tx * tx * (3 - 2 * tx);
  const sy = ty * ty * (3 - 2 * ty);
  const a = hash(x0, y0, seed);
  const b = hash(x0 + 1, y0, seed);
  const c = hash(x0, y0 + 1, seed);
  const d = hash(x0 + 1, y0 + 1, seed);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

/** A river on one row of the map: its centre line and how far the water reaches either side. */
export type River = (y: number) => { x: number; half: number };

/** Fill the 60x60 map tile by tile. */
export function paintMap(at: (x: number, y: number) => number): number[] {
  const tiles = new Array<number>(MAP_SIZE * MAP_SIZE);
  for (let y = 0; y < MAP_SIZE; y++) for (let x = 0; x < MAP_SIZE; x++) tiles[idx(x, y)] = at(x, y);
  return tiles;
}

export const smooth = (a: number, b: number, v: number): number => {
  const t = Math.min(Math.max((v - a) / (b - a), 0), 1);
  return t * t * (3 - 2 * t);
};

/** Inside a blob of radius `r`; `ragged` is how far its edge wanders. */
export const patch = (x: number, y: number, cx: number, cy: number, r: number, seed: number, ragged = 3): boolean =>
  Math.hypot(x - cx, y - cy) < r + (noise(x, y, 4, seed) - 0.5) * ragged + (noise(x, y, 2, seed + 50) - 0.5) * ragged * 0.4;

/** Open ground where the first streets go. */
export function meadow(tiles: number[], x1: number, y0: number, y1: number): number[] {
  for (let y = y0; y <= y1; y++) for (let x = 0; x <= x1; x++) if (tiles[idx(x, y)] !== T.water) tiles[idx(x, y)] = T.grass;
  return tiles;
}
