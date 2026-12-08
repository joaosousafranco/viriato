import { MAP_SIZE, T, hash, idx } from './types';

/** Smooth value noise built on the integer hash. */
function noise(x: number, y: number, scale: number, seed: number): number {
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

/** River centre line (x) for a given row of the Valley. */
export function riverX(y: number): number {
  return 41 + 5 * Math.sin(y / 7.5) + 2.5 * Math.sin(y / 3.1 + 1.3);
}

export const valleyRiver: River = (y) => ({ x: riverX(y), half: 2.3 });

/** Fill the 60x60 map tile by tile. */
function paintMap(at: (x: number, y: number) => number): number[] {
  const tiles = new Array<number>(MAP_SIZE * MAP_SIZE);
  for (let y = 0; y < MAP_SIZE; y++) for (let x = 0; x < MAP_SIZE; x++) tiles[idx(x, y)] = at(x, y);
  return tiles;
}

/** Level 1, "The Valley". */
export function valleyTiles(): number[] {
  const tiles = paintMap((x, y) => {
    const d = x - riverX(y);
    if (Math.abs(d) < 2.3) return T.water;
    if (d < -2.3 && d > -11 && noise(x, y, 5, 11) > 0.22) return T.fertile;
    if (d > 2.3 && d < 6 && noise(x, y, 4, 12) > 0.55) return T.fertile;
    const forest = noise(x, y, 7, 3) * 0.7 + noise(x, y, 3, 4) * 0.3;
    const rock = noise(x, y, 6, 7) * 0.6 + noise(x, y, 2.5, 8) * 0.4;
    if (x < 26 && (y < 20 || y > 42) && forest > 0.5) return T.forest;
    if (x > 48 && rock > 0.56) return T.rock;
    if (x < 22 && rock > 0.72) return T.rock;
    if (x > 46 && forest > 0.62) return T.forest;
    return T.grass;
  });

  // A small pond in the western meadow.
  for (let y = 36; y < 41; y++)
    for (let x = 12; x < 18; x++) {
      const dx = x - 14.5;
      const dy = y - 38;
      if (dx * dx + dy * dy * 1.6 < 6) tiles[idx(x, y)] = T.water;
    }

  // Keep a clear meadow around the entry road.
  for (let y = 24; y < 36; y++)
    for (let x = 0; x < 26; x++) if (tiles[idx(x, y)] !== T.water) tiles[idx(x, y)] = T.grass;
  return tiles;
}

const smooth = (a: number, b: number, v: number): number => {
  const t = Math.min(Math.max((v - a) / (b - a), 0), 1);
  return t * t * (3 - 2 * t);
};

/** Inside a blob of radius `r`; `ragged` is how far its edge wanders. */
const patch = (x: number, y: number, cx: number, cy: number, r: number, seed: number, ragged = 3): boolean =>
  Math.hypot(x - cx, y - cy) < r + (noise(x, y, 4, seed) - 0.5) * ragged + (noise(x, y, 2, seed + 50) - 0.5) * ragged * 0.4;

/** Open ground where the first streets go. */
function meadow(tiles: number[], x1: number, y0: number, y1: number): number[] {
  for (let y = y0; y <= y1; y++) for (let x = 0; x <= x1; x++) if (tiles[idx(x, y)] !== T.water) tiles[idx(x, y)] = T.grass;
  return tiles;
}

/** A river that opens out into a wide tidal mouth towards the south, and into the sea beyond. */
export const estuaryRiver: River = (y) => ({
  x: 34 + 2.5 * Math.sin(y / 8),
  half: 3.2 + 11 * smooth(22, 60, y) + Math.max(0, y - 60) * 0.35,
});

/** Level 2, "The Estuary": fish and trade, with little ground for the plough. */
export function estuaryTiles(): number[] {
  const tiles = paintMap((x, y) => {
    const river = estuaryRiver(y);
    const d = x - river.x;
    const shore = Math.abs(d) - river.half;
    if (shore < 0) return T.water;
    if (shore < 4.5 && noise(x, y, 6, 21) > (d < 0 ? 0.52 : 0.58)) return T.fertile;
    const forest = noise(x, y, 7, 22) * 0.7 + noise(x, y, 3, 23) * 0.3;
    const rock = noise(x, y, 6, 24) * 0.6 + noise(x, y, 2.5, 25) * 0.4;
    if (x > 50 && rock > 0.56) return T.rock;
    if (x < 14 && y < 14 && rock > 0.66) return T.rock;
    if (((x < 24 && (y < 18 || y > 44)) || (d > 0 && shore > 6)) && forest > 0.55) return T.forest;
    return T.grass;
  });
  return meadow(tiles, 22, 22, 38);
}

/** Level 3, "The Dry Plain": wide fields, and no water but a few far springs. */
export function plainTiles(): number[] {
  const tiles = paintMap((x, y) => {
    if (patch(x, y, 33, 11, 2.8, 31) || patch(x, y, 46, 49, 3.2, 32) || patch(x, y, 53, 17, 2, 33)) return T.water;
    if (patch(x, y, 16, 14, 8.5, 34, 11) || patch(x, y, 19, 48, 8.5, 35, 11) || patch(x, y, 41, 31, 9, 36, 12)) return T.fertile;
    const rock = noise(x, y, 4, 37) * 0.6 + noise(x, y, 2, 38) * 0.4;
    if (rock > 0.72) return T.rock;
    const forest = noise(x, y, 5, 39) * 0.65 + noise(x, y, 2, 40) * 0.35;
    if ((x > 30 || y < 14 || y > 46) && forest > 0.66) return T.forest;
    return T.grass;
  });
  return meadow(tiles, 24, 23, 37);
}

/** A cold stream under the eastern heights. */
export const mountainRiver: River = (y) => ({ x: 43 + 4 * Math.sin(y / 6) + 1.5 * Math.sin(y / 2.7), half: 1.4 });

/** The two ridges shutting the town in, each with its passes: from and to columns. */
const RIDGES = [
  { row: (x: number) => 13 + 1.6 * Math.sin(x / 5.3), passes: [[9, 12], [27, 30]] },
  { row: (x: number) => 47 + 1.6 * Math.sin(x / 6.1 + 2), passes: [[15, 18], [33, 35]] },
];

/** Level 4, "The Mountain Hold": rock all round, passes to wall, and raiders early. */
export function mountainTiles(): number[] {
  const tiles = paintMap((x, y) => {
    const river = mountainRiver(y);
    const shore = Math.abs(x - river.x) - river.half;
    if (shore < 0) return T.water;
    for (const ridge of RIDGES) {
      const away = Math.abs(y - ridge.row(x));
      const pass = ridge.passes.some(([a, b]) => x >= a && x <= b);
      if (pass && away < 6) return T.grass;
      if (away < 2.6 + noise(x, y, 3, 41) * 1.4) return T.rock;
    }
    if ((shore < 4 && x < river.x && noise(x, y, 4, 42) > 0.55) || patch(x, y, 31, 38, 4.5, 43)) return T.fertile;
    const rock = noise(x, y, 5, 44) * 0.6 + noise(x, y, 2.5, 45) * 0.4;
    if (rock > (x > river.x + 4 ? 0.45 : y < 13 || y > 47 ? 0.73 : 0.77)) return T.rock;
    const forest = noise(x, y, 6, 46) * 0.7 + noise(x, y, 3, 47) * 0.3;
    if (forest > 0.6) return T.forest;
    return T.grass;
  });
  return meadow(tiles, 22, 24, 37);
}
