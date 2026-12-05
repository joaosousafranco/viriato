import { roadNear } from './paths';
import { evict } from './walkers';
import { Building, GameState, KINDS, Kind, PIPE, ROAD, SITE, T, WALL, idx, inMap } from './types';

export type PlaceError = 'bounds' | 'terrain' | 'occupied' | 'funds' | 'needsFertile' | 'needsRoad' | 'needsWater' | 'needsForest' | 'needsRock';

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

/** Is there a tile of this terrain within `reach` tiles of the footprint? */
function terrainNear(s: GameState, x: number, y: number, size: number, terrain: number, reach: number): boolean {
  for (let ty = y - reach; ty < y + size + reach; ty++)
    for (let tx = x - reach; tx < x + size + reach; tx++) if (inMap(tx, ty) && s.tiles[idx(tx, ty)] === terrain) return true;
  return false;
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
      // a road may be laid under an aqueduct that is already there
      if (s.occ[i] !== 0 && !(kind === 'road' && s.occ[i] === PIPE)) return 'occupied';
      if (t !== T.fertile) fertile = false;
    }
  const site = SITE[kind];
  if (site === 'fertile' && !fertile) return 'needsFertile';
  if (site === 'water' && !terrainNear(s, x, y, size, T.water, 1)) return 'needsWater';
  if (site === 'forest' && !terrainNear(s, x, y, size, T.forest, 2)) return 'needsForest';
  if (site === 'rock' && !terrainNear(s, x, y, size, T.rock, 2)) return 'needsRock';
  return null;
}

/** Markers that sit on an existing road tile: one of each sort per tile. */
function onRoadError(s: GameState, list: number[], x: number, y: number): PlaceError | null {
  if (!inMap(x, y)) return 'bounds';
  if (s.occ[idx(x, y)] !== ROAD) return 'needsRoad';
  return list.includes(idx(x, y)) ? 'occupied' : null;
}

/** Why a kind cannot go here, money aside. */
function siteError(s: GameState, kind: Kind, x: number, y: number): PlaceError | null {
  if (kind === 'roadblock') return onRoadError(s, s.blocks, x, y);
  if (kind === 'gate') return onRoadError(s, s.gates, x, y);
  if (kind === 'bridge') {
    if (!inMap(x, y)) return 'bounds';
    if (s.tiles[idx(x, y)] !== T.water) return 'needsWater';
    return s.occ[idx(x, y)] !== 0 ? 'occupied' : null;
  }
  if (kind === 'aqueduct') {
    if (!inMap(x, y)) return 'bounds';
    if (s.pipes.includes(idx(x, y))) return 'occupied';
    // over a road it rides on arches; anywhere else it needs clear ground
    if (s.occ[idx(x, y)] === ROAD && s.tiles[idx(x, y)] !== T.water) return null;
  }
  return terrainError(s, kind, x, y);
}

export function canPlace(s: GameState, kind: Kind, x: number, y: number): PlaceError | null {
  const err = siteError(s, kind, x, y);
  if (err) return err;
  if (s.funds < KINDS[kind].cost) return 'funds';
  return null;
}

export function place(s: GameState, kind: Kind, x: number, y: number): boolean {
  if (canPlace(s, kind, x, y)) return false;
  const def = KINDS[kind];
  s.funds -= def.cost;
  const here = idx(x, y);
  if (kind === 'roadblock' || kind === 'gate') {
    (kind === 'gate' ? s.gates : s.blocks).push(here);
    return true;
  }
  if (kind === 'aqueduct') {
    s.pipes.push(here);
    if (s.occ[here] !== ROAD) s.occ[here] = PIPE;
    return true;
  }
  if (kind === 'bridge' || kind === 'wall') {
    s.occ[here] = kind === 'wall' ? WALL : ROAD;
    const r = s.rubble.indexOf(here);
    if (r >= 0) s.rubble.splice(r, 1);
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
      races: 0,
      wear: 0,
      goods: {},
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
    // What stands on the road comes off first; the road underneath stays until asked again.
    for (const list of [s.blocks, s.gates, s.pipes]) {
      const k = list.indexOf(i);
      if (k < 0) continue;
      list.splice(k, 1);
      return true;
    }
    s.occ[i] = 0;
    return true;
  }
  if (s.occ[i] === PIPE || s.occ[i] === WALL) {
    const k = s.pipes.indexOf(i);
    if (k >= 0) s.pipes.splice(k, 1);
    s.occ[i] = 0;
    return true;
  }
  const b = byId(s, s.occ[i]);
  if (!b) return false;
  removeBuilding(s, b);
  return true;
}

export function paint(s: GameState, kind: Kind, tiles: { x: number; y: number }[]): number {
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
    else count += siteError(s, tool, t.x, t.y) === null ? 1 : 0;
  }
  const each = tool === 'clear' ? CLEAR_COST : tool === 'demolish' ? 0 : KINDS[tool].cost;
  return { count, cost: count * each };
}
