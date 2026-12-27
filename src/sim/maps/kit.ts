import { CORE_SIZE, MAP_SIZE, T, hash, idx } from '../types';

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

/** Where a level's own 60 by 60 land lies in the map: the map tile of its north-west corner. */
export type Core = { readonly x: number; readonly y: number };

/** Fill the map tile by tile. `at` is asked in the core's coordinates, so it also answers for places outside 0..59. */
export function paintMap(core: Core, at: (x: number, y: number) => number): number[] {
  const tiles = new Array<number>(MAP_SIZE * MAP_SIZE);
  for (let y = 0; y < MAP_SIZE; y++) for (let x = 0; x < MAP_SIZE; x++) tiles[idx(x, y)] = at(x - core.x, y - core.y);
  return tiles;
}

/** Make a tile of the core dry, open ground, unless it is under water. */
function open(tiles: number[], core: Core, x: number, y: number): void {
  const mx = x + core.x;
  const my = y + core.y;
  if (mx >= 0 && my >= 0 && mx < MAP_SIZE && my < MAP_SIZE && tiles[idx(mx, my)] !== T.water) tiles[idx(mx, my)] = T.grass;
}

/**
 * Good soil, and ore where the level has mines, on open ground outside the core, for levels whose land goes on poor.
 * `fertile` and `rock` are noise levels above which the ground is soil or ore, and `clear` one above which crags and woods
 * give way to open ground (lower: more). The core is not touched.
 */
export function rim(tiles: number[], core: Core, seed: number, spec: { fertile: number; rock?: number; clear?: number }): number[] {
  for (let y = 0; y < MAP_SIZE; y++)
    for (let x = 0; x < MAP_SIZE; x++) {
      const cx = x - core.x;
      const cy = y - core.y;
      if (cx >= 0 && cy >= 0 && cx < CORE_SIZE && cy < CORE_SIZE) continue;
      const t = tiles[idx(x, y)];
      if (spec.clear !== undefined && (t === T.rock || t === T.forest) && noise(cx, cy, 7, seed + 3) > spec.clear) tiles[idx(x, y)] = T.grass;
      if (tiles[idx(x, y)] !== T.grass) continue;
      if (noise(cx, cy, 6, seed) * 0.7 + noise(cx, cy, 2.5, seed + 1) * 0.3 > spec.fertile) tiles[idx(x, y)] = T.fertile;
      else if (spec.rock !== undefined && noise(cx, cy, 4, seed + 2) > spec.rock) tiles[idx(x, y)] = T.rock;
    }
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
export function meadow(tiles: number[], core: Core, x1: number, y0: number, y1: number): number[] {
  for (let y = y0; y <= y1; y++) for (let x = 0; x <= x1; x++) open(tiles, core, x, y);
  return tiles;
}

/**
 * The sea along one edge of the map: true where a tile is under it. `depth` says how many tiles of sea there
 * are at each place along the edge, and the edge itself is always wet.
 */
export function coast(side: 'north' | 'south' | 'east' | 'west', depth: (along: number) => number): (x: number, y: number) => boolean {
  return (x, y) => {
    const along = side === 'west' || side === 'east' ? y : x;
    const out = side === 'west' ? x : side === 'east' ? CORE_SIZE - 1 - x : side === 'north' ? y : CORE_SIZE - 1 - y;
    return out < Math.max(1, depth(along));
  };
}

const INWARD = { west: [1, 0], east: [-1, 0], north: [0, 1], south: [0, -1] } as const;

/** Open ground where the first streets go: a strip `half` tiles either side of the entry road, running `length` tiles in from its edge. */
export function meadowAt(tiles: number[], core: Core, entry: { x: number; y: number; side: keyof typeof INWARD }, length: number, half: number): number[] {
  const [dx, dy] = INWARD[entry.side];
  for (let i = 0; i < length; i++)
    for (let k = -half; k <= half; k++) {
      open(tiles, core, entry.x + dx * i - dy * k, entry.y + dy * i + dx * k);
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
