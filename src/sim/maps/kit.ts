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

/**
 * The sea along one edge of the map: true where a tile is under it. `depth` says how many tiles of sea there
 * are at each place along the edge, and the edge itself is always wet.
 */
export function coast(side: 'north' | 'south' | 'east' | 'west', depth: (along: number) => number): (x: number, y: number) => boolean {
  return (x, y) => {
    const along = side === 'west' || side === 'east' ? y : x;
    const out = side === 'west' ? x : side === 'east' ? MAP_SIZE - 1 - x : side === 'north' ? y : MAP_SIZE - 1 - y;
    return out < Math.max(1, depth(along));
  };
}

const INWARD = { west: [1, 0], east: [-1, 0], north: [0, 1], south: [0, -1] } as const;

/** Open ground where the first streets go: a strip `half` tiles either side of the entry road, running `length` tiles in from its edge. */
export function meadowAt(tiles: number[], entry: { x: number; y: number; side: keyof typeof INWARD }, length: number, half: number): number[] {
  const [dx, dy] = INWARD[entry.side];
  for (let i = 0; i < length; i++)
    for (let k = -half; k <= half; k++) {
      const x = entry.x + dx * i - dy * k;
      const y = entry.y + dy * i + dx * k;
      if (x >= 0 && y >= 0 && x < MAP_SIZE && y < MAP_SIZE && tiles[idx(x, y)] !== T.water) tiles[idx(x, y)] = T.grass;
    }
  return tiles;
}

/**
 * A ridge of rock running across the map with gaps in it. `line` gives where its crest lies at each point along it,
 * `across` is the axis the crest is measured on ('x' for a ridge running north to south), and `passes` the stretches
 * along it that are left open as meadow. 'rock' is on the ridge, 'pass' in a gap and about it, null elsewhere.
 */
export function ridge(
  x: number,
  y: number,
  across: 'x' | 'y',
  line: (along: number) => number,
  passes: readonly (readonly [number, number])[],
  halfWidth: number,
  seed: number,
): 'rock' | 'pass' | null {
  const along = across === 'x' ? y : x;
  const away = Math.abs((across === 'x' ? x : y) - line(along));
  if (away > halfWidth + 4) return null;
  if (passes.some(([a, b]) => along >= a && along <= b) && away < halfWidth + 3) return 'pass';
  return away < halfWidth + (noise(x, y, 3, seed) - 0.5) * 1.6 ? 'rock' : null;
}
