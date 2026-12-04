import { roadNear } from './paths';
import { evict } from './walkers';
import { Building, GameState, KINDS, Kind, ROAD, T, idx, inMap } from './types';

export type PlaceError = 'bounds' | 'terrain' | 'occupied' | 'funds' | 'needsFertile' | 'needsRoad';

export const CLEAR_COST = 2;

const cache = new WeakMap<GameState, { key: string; map: Map<number, Building> }>();

/** Look up a building by id. */
export function byId(s: GameState, id: number): Building | undefined {
  if (id <= 0) return undefined;
  const key = `${s.nextId}:${s.buildings.length}`;
  let c = cache.get(s);
  if (!c || c.key !== key) {
    c = { key, map: new Map(s.buildings.map((b) => [b.id, b])) };
    cache.set(s, c);
  }
  return c.map.get(id);
}

export function buildingAt(s: GameState, x: number, y: number): Building | undefined {
  if (!inMap(x, y)) return undefined;
  return byId(s, s.occ[idx(x, y)]);
}

export function isRoad(s: GameState, x: number, y: number): boolean {
  return inMap(x, y) && s.occ[idx(x, y)] === ROAD;
}

function terrainError(s: GameState, kind: Kind, x: number, y: number): PlaceError | null {
  const size = KINDS[kind].size;
  if (!inMap(x, y) || !inMap(x + size - 1, y + size - 1)) return 'bounds';
  let fertile = true;
  for (let dy = 0; dy < size; dy++)
    for (let dx = 0; dx < size; dx++) {
      const i = idx(x + dx, y + dy);
      const t = s.tiles[i];
      if (t !== T.grass && t !== T.fertile) return 'terrain';
      if (s.occ[i] !== 0) return 'occupied';
      if (t !== T.fertile) fertile = false;
    }
  if (kind === 'farm' && !fertile) return 'needsFertile';
  return null;
}

/** A road blocker sits on an existing road tile that has none yet. */
function blockError(s: GameState, x: number, y: number): PlaceError | null {
  if (!inMap(x, y)) return 'bounds';
  if (s.occ[idx(x, y)] !== ROAD) return 'needsRoad';
  return s.blocks.includes(idx(x, y)) ? 'occupied' : null;
}

export function canPlace(s: GameState, kind: Kind, x: number, y: number): PlaceError | null {
  const err = kind === 'roadblock' ? blockError(s, x, y) : terrainError(s, kind, x, y);
  if (err) return err;
  if (s.funds < KINDS[kind].cost) return 'funds';
  return null;
}

export function place(s: GameState, kind: Kind, x: number, y: number): boolean {
  if (canPlace(s, kind, x, y)) return false;
  const def = KINDS[kind];
  s.funds -= def.cost;
  if (kind === 'roadblock') {
    s.blocks.push(idx(x, y));
    return true;
  }
  const id = kind === 'road' ? ROAD : s.nextId++;
  for (let dy = 0; dy < def.size; dy++)
    for (let dx = 0; dx < def.size; dx++) {
      const i = idx(x + dx, y + dy);
      s.occ[i] = id;
      const r = s.rubble.indexOf(i);
      if (r >= 0) s.rubble.splice(r, 1);
    }
  if (kind !== 'road') {
    s.buildings.push({
      id,
      kind,
      x,
      y,
      level: kind === 'house' ? 0 : 1,
      pop: 0,
      food: 0,
      water: 0,
      shrine: 0,
      baths: 0,
      health: 0,
      school: 0,
      fun: 0,
      games: 0,
      books: 0,
      groom: 0,
      fire: 0,
      cooldown: 20 + (id % 7) * 5,
      staffed: false,
      workers: 0,
      progress: 0,
      incoming: 0,
      tax: 0,
    });
  }
  return true;
}

export function clearLand(s: GameState, x: number, y: number): boolean {
  if (!inMap(x, y)) return false;
  const i = idx(x, y);
  const r = s.rubble.indexOf(i);
  if (s.tiles[i] !== T.forest && r < 0) return false;
  if (s.funds < CLEAR_COST) return false;
  s.funds -= CLEAR_COST;
  if (r >= 0) s.rubble.splice(r, 1);
  if (s.tiles[i] === T.forest) s.tiles[i] = T.grass;
  return true;
}

/** Remove a building from the map without any refund. People living there take to the road. */
export function removeBuilding(s: GameState, b: Building): void {
  const size = KINDS[b.kind].size;
  const road = b.kind === 'house' ? roadNear(s, b) : null;
  for (let dy = 0; dy < size; dy++) for (let dx = 0; dx < size; dx++) s.occ[idx(b.x + dx, b.y + dy)] = 0;
  s.buildings.splice(s.buildings.indexOf(b), 1);
  s.walkers = s.walkers.filter((w) => w.home !== b.id);
  for (const w of s.walkers) if (w.target === b.id) w.target = 0;
  if (b.kind === 'house') evict(s, b, b.pop, road);
}

export function demolish(s: GameState, x: number, y: number): boolean {
  if (!inMap(x, y)) return false;
  const i = idx(x, y);
  if (s.occ[i] === ROAD) {
    // A blocker comes off first; the road underneath stays until asked again.
    const k = s.blocks.indexOf(i);
    if (k >= 0) s.blocks.splice(k, 1);
    else s.occ[i] = 0;
    return true;
  }
  const b = byId(s, s.occ[i]);
  if (!b) return false;
  removeBuilding(s, b);
  return true;
}

export function paint(s: GameState, kind: 'road' | 'house', tiles: { x: number; y: number }[]): number {
  let placed = 0;
  for (const t of tiles) if (place(s, kind, t.x, t.y)) placed++;
  return placed;
}

/** What a tool would do over a set of tiles, and its full price, ignoring current funds. */
export function quote(
  s: GameState,
  tool: Kind | 'clear' | 'demolish',
  tiles: { x: number; y: number }[],
): { count: number; cost: number } {
  let count = 0;
  for (const t of tiles) {
    if (!inMap(t.x, t.y)) continue;
    const i = idx(t.x, t.y);
    if (tool === 'clear') count += s.tiles[i] === T.forest || s.rubble.includes(i) ? 1 : 0;
    else if (tool === 'demolish') count += s.occ[i] !== 0 ? 1 : 0;
    else if (tool === 'roadblock') count += blockError(s, t.x, t.y) === null ? 1 : 0;
    else count += terrainError(s, tool, t.x, t.y) === null ? 1 : 0;
  }
  const each = tool === 'clear' ? CLEAR_COST : tool === 'demolish' ? 0 : KINDS[tool].cost;
  return { count, cost: count * each };
}
