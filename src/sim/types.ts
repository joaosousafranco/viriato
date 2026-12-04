export const MAP_SIZE = 60;
export const TICKS_PER_DAY = 10; // 1x speed = 10 ticks per second
export const DAYS_PER_MONTH = 16;
export const TICKS_PER_MONTH = TICKS_PER_DAY * DAYS_PER_MONTH;
export const START_FUNDS = 3000;
export const WIN_POPULATION = 150;
export const LOSE_FUNDS = -500;
export const HOUSE_CAPACITY = [0, 5, 9, 15, 22, 30, 40];
export const MAX_HOUSE_LEVEL = 6;

export type Tile = 0 | 1 | 2 | 3 | 4;
export const T = { grass: 0, fertile: 1, water: 2, forest: 3, rock: 4 } as const;

export type Kind =
  | 'road'
  | 'house'
  | 'well'
  | 'farm'
  | 'granary'
  | 'market'
  | 'prefecture'
  | 'shrine'
  | 'forum'
  | 'baths'
  | 'clinic'
  | 'school'
  | 'theatre'
  | 'garden';

export interface KindDef {
  size: number;
  cost: number;
  workers: number;
  wage: number; // denarii per month with a full crew
}

export const KINDS: Record<Kind, KindDef> = {
  road: { size: 1, cost: 4, workers: 0, wage: 0 },
  house: { size: 1, cost: 10, workers: 0, wage: 0 },
  well: { size: 1, cost: 30, workers: 0, wage: 0 },
  farm: { size: 3, cost: 80, workers: 8, wage: 10 },
  granary: { size: 3, cost: 120, workers: 6, wage: 8 },
  market: { size: 2, cost: 60, workers: 5, wage: 7 },
  prefecture: { size: 1, cost: 40, workers: 4, wage: 6 },
  shrine: { size: 2, cost: 70, workers: 2, wage: 4 },
  forum: { size: 2, cost: 100, workers: 4, wage: 6 },
  baths: { size: 2, cost: 150, workers: 6, wage: 8 },
  clinic: { size: 1, cost: 60, workers: 3, wage: 5 },
  school: { size: 2, cost: 90, workers: 4, wage: 6 },
  theatre: { size: 3, cost: 200, workers: 6, wage: 8 },
  garden: { size: 1, cost: 12, workers: 0, wage: 0 },
};

/** Value stored in `occ` for a road tile. Building ids are positive. */
export const ROAD = -1;

export interface Building {
  id: number;
  kind: Kind;
  x: number;
  y: number;
  level: number; // houses 0..6 (0 = vacant plot); others 1
  pop: number; // houses only
  food: number; // house larder / farm growth / granary and market stock
  water: number; // house service timers, ticks remaining
  shrine: number;
  baths: number;
  health: number;
  school: number;
  fun: number;
  fire: number; // 0..100 risk
  cooldown: number; // ticks until next walker
  staffed: boolean; // has at least one worker
  workers: number; // people working here now, up to the kind's full crew
  progress: number; // houses: ticks towards evolving (+) or devolving (-)
  incoming: number; // houses: settlers on their way
  tax: number; // houses: uncollected tax
}

export type WalkerRole = 'settler' | 'homeless' | 'cart' | 'buyer' | 'seller' | 'prefect' | 'priest' | 'taxman' | 'attendant' | 'doctor' | 'teacher' | 'actor';

export interface Walker {
  id: number;
  role: WalkerRole;
  home: number; // building id
  target: number; // building id being walked to, 0 if none
  x: number; // tile coords, fractional
  y: number;
  path: number[]; // remaining tile indices (y * MAP_SIZE + x)
  cargo: number;
  steps: number; // roaming steps left
  prev: number; // previous tile index while roaming
  returning: boolean;
}

export interface GameState {
  version: 1;
  tick: number;
  funds: number;
  speed: 0 | 1 | 2 | 3;
  tiles: number[];
  occ: number[]; // 0 empty, ROAD, or building id
  buildings: Building[];
  walkers: Walker[];
  rubble: number[]; // tile indices
  nextId: number;
  entry: { x: number; y: number };
  status: 'playing' | 'won' | 'lost';
  taxCollected: number;
  wonOnce: boolean;
}

export const idx = (x: number, y: number): number => y * MAP_SIZE + x;
export const inMap = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < MAP_SIZE && y < MAP_SIZE;

/** Deterministic integer hash to [0, 1). */
export function hash(a: number, b = 0, c = 0): number {
  let h = (a * 374761393 + b * 668265263 + c * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
