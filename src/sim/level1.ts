import { FIRST_RAID, GameState, MAP_SIZE, ROAD, START_FUNDS, T, hash, idx } from './types';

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

/** River centre line (x) for a given row. */
export function riverX(y: number): number {
  return 41 + 5 * Math.sin(y / 7.5) + 2.5 * Math.sin(y / 3.1 + 1.3);
}

/** Level 1, "The Valley": deterministic 60x60 map. */
export function createLevel1(): GameState {
  const n = MAP_SIZE * MAP_SIZE;
  const tiles = new Array<number>(n).fill(T.grass);
  const occ = new Array<number>(n).fill(0);
  const entry = { x: 0, y: 30 };

  for (let y = 0; y < MAP_SIZE; y++) {
    const rx = riverX(y);
    for (let x = 0; x < MAP_SIZE; x++) {
      const d = x - rx;
      let t: number = T.grass;
      if (Math.abs(d) < 2.3) t = T.water;
      else if (d < -2.3 && d > -11 && noise(x, y, 5, 11) > 0.22) t = T.fertile;
      else if (d > 2.3 && d < 6 && noise(x, y, 4, 12) > 0.55) t = T.fertile;
      else {
        const forest = noise(x, y, 7, 3) * 0.7 + noise(x, y, 3, 4) * 0.3;
        const rock = noise(x, y, 6, 7) * 0.6 + noise(x, y, 2.5, 8) * 0.4;
        const west = x < 26;
        if (west && (y < 20 || y > 42) && forest > 0.5) t = T.forest;
        else if (x > 48 && rock > 0.56) t = T.rock;
        else if (x < 22 && rock > 0.72) t = T.rock;
        else if (x > 46 && forest > 0.62) t = T.forest;
      }
      tiles[idx(x, y)] = t;
    }
  }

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

  for (let x = 0; x < 6; x++) occ[idx(x, entry.y)] = ROAD;

  return {
    version: 1,
    tick: 0,
    funds: START_FUNDS,
    speed: 1,
    tiles,
    occ,
    buildings: [],
    walkers: [],
    rubble: [],
    ruins: [],
    blocks: [],
    passes: {},
    pipes: [],
    gates: [],
    raiders: [],
    nextRaid: FIRST_RAID,
    raids: 0,
    raidersSlain: 0,
    trade: {},
    tradeIncome: 0,
    tradeSpent: 0,
    news: [],
    nextId: 1,
    entry,
    status: 'playing',
    taxCollected: 0,
    wonOnce: false,
  };
}
