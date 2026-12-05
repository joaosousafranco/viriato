import { FIRST_RAID, GameState, KINDS, MAP_SIZE } from '../sim/types';

export const SAVE_KEY = 'viriato.save.v1';

export interface Store {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
}

export type LoadResult =
  | { ok: true; state: GameState }
  | { ok: false; reason: 'none' | 'corrupt' | 'version' | 'unavailable' };

const BUILDING_KEYS = ['id', 'x', 'y', 'level', 'pop', 'food', 'water', 'shrine', 'fire', 'cooldown', 'progress', 'incoming', 'tax'];
const WALKER_KEYS = ['id', 'home', 'target', 'x', 'y', 'cargo', 'steps', 'prev'];

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const numbers = (v: unknown, length?: number): boolean =>
  Array.isArray(v) && (length === undefined || v.length === length) && v.every(isNum);
const record = (v: unknown, keys: string[]): boolean =>
  typeof v === 'object' && v !== null && keys.every((k) => isNum((v as Record<string, unknown>)[k]));

function valid(v: unknown): v is GameState {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return false;
  const s = v as Record<string, unknown>;
  const n = MAP_SIZE * MAP_SIZE;
  return (
    isNum(s.tick) &&
    isNum(s.funds) &&
    isNum(s.nextId) &&
    isNum(s.taxCollected) &&
    [0, 1, 2, 3].includes(s.speed as number) &&
    ['playing', 'won', 'lost'].includes(s.status as string) &&
    typeof s.wonOnce === 'boolean' &&
    numbers(s.tiles, n) &&
    numbers(s.occ, n) &&
    numbers(s.rubble) &&
    record(s.entry, ['x', 'y']) &&
    Array.isArray(s.buildings) &&
    s.buildings.every((b) => record(b, BUILDING_KEYS) && typeof b.kind === 'string' && typeof b.staffed === 'boolean') &&
    Array.isArray(s.walkers) &&
    s.walkers.every((w) => record(w, WALKER_KEYS) && typeof w.role === 'string' && numbers(w.path))
  );
}

function storage(): Store {
  return globalThis.localStorage;
}

/** Write the game to storage. Returns false if storage is unavailable or full. */
export function saveGame(s: GameState, store?: Store): boolean {
  try {
    (store ?? storage()).setItem(SAVE_KEY, JSON.stringify(s));
    return true;
  } catch {
    return false;
  }
}

export function loadGame(store?: Store): LoadResult {
  let raw: string | null;
  try {
    raw = (store ?? storage()).getItem(SAVE_KEY);
  } catch {
    return { ok: false, reason: 'unavailable' };
  }
  if (raw === null) return { ok: false, reason: 'none' };
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return { ok: false, reason: 'corrupt' };
  }
  if (typeof data === 'object' && data !== null && !Array.isArray(data)) {
    const version = (data as { version?: unknown }).version;
    if (version !== undefined && version !== 1) return { ok: false, reason: 'version' };
  }
  if (!valid(data) || data.version !== 1) return { ok: false, reason: 'corrupt' };
  // Saves from before buildings tracked their crew: count a staffed building as fully crewed.
  for (const b of data.buildings) if (!isNum(b.workers)) b.workers = b.staffed ? KINDS[b.kind]?.workers ?? 0 : 0;
  if (!numbers(data.blocks)) data.blocks = [];
  if (!Array.isArray(data.ruins)) data.ruins = [];
  if (typeof data.passes !== 'object' || data.passes === null || Array.isArray(data.passes)) data.passes = {};
  // Saves from before the comforts existed.
  for (const b of data.buildings) for (const k of ['baths', 'health', 'school', 'fun', 'games', 'books', 'groom'] as const) if (!isNum(b[k])) b[k] = 0;
  // Saves from before workshops, trade, aqueducts, walls and raiders.
  for (const b of data.buildings) {
    for (const k of ['races', 'wear', 'burn'] as const) if (!isNum(b[k])) b[k] = 0;
    if (typeof b.goods !== 'object' || b.goods === null) b.goods = {};
  }
  for (const k of ['pipes', 'gates'] as const) if (!numbers(data[k])) data[k] = [];
  if (!Array.isArray(data.raiders)) data.raiders = [];
  if (!Array.isArray(data.news)) data.news = [];
  if (typeof data.trade !== 'object' || data.trade === null) data.trade = {};
  for (const k of ['raids', 'raidersSlain', 'tradeIncome', 'tradeSpent'] as const) if (!isNum(data[k])) data[k] = 0;
  if (!isNum(data.nextRaid)) data.nextRaid = data.tick + FIRST_RAID;
  return { ok: true, state: data };
}

export function clearSave(store?: Store): void {
  try {
    (store ?? storage()).removeItem(SAVE_KEY);
  } catch {
    // Nothing to clear if storage is unavailable.
  }
}
