import { book } from './ledger';
import { onOffer, placeLimit, Lock } from './availability';
import { roadNear } from './paths';
import { berthOf } from './sea';
import { evict } from './walkers';
import { forget } from './walls';
import { Building, God, GameState, KINDS, Kind, MAP_SIZE, PIPE, PassGroup, ROAD, Ruin, SITE, T, WALL, idx, inMap, isWorkKind } from './types';

export type PlaceError = Lock | 'locked' | 'bounds' | 'terrain' | 'occupied' | 'funds' | 'needsFertile' | 'needsRoad' | 'needsWater' | 'needsForest' | 'needsRock' | 'needsSea' | 'standard' | 'once';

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
  if (site === 'sea' && !berthOf(s, { x, y }, size)) return 'needsSea';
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
  const lock = onOffer(s, kind);
  if (lock) return lock;
  const err = siteError(s, kind, x, y);
  if (err) return err;
  if (!WALKABLE_OVER.includes(kind) && coversStandard(s, kind, x, y)) return 'standard';
  const limit = placeLimit(s, kind);
  if (limit) return limit;
  if (s.funds < KINDS[kind].cost) return 'funds';
  return null;
}

/** What may be put on a tile with a standard, because the soldiers can still walk there. */
const WALKABLE_OVER: Kind[] = ['road', 'roadblock', 'gate', 'aqueduct', 'bridge'];

/** Would the footprint of this kind cover the tile where a cohort's standard stands? */
function coversStandard(s: GameState, kind: Kind, x: number, y: number): boolean {
  const size = KINDS[kind].size;
  return s.troops.some((t) => {
    if (t.standard === null) return false;
    const sx = t.standard % MAP_SIZE;
    const sy = Math.floor(t.standard / MAP_SIZE);
    return sx >= x && sx < x + size && sy >= y && sy < y + size;
  });
}

/** Which god a shrine or temple is dedicated to when it goes up. */
export interface PlaceOptions {
  god?: God;
}

export function place(s: GameState, kind: Kind, x: number, y: number, opts: PlaceOptions = {}): boolean {
  if (canPlace(s, kind, x, y)) return false;
  const def = KINDS[kind];
  s.funds -= def.cost;
  book(s, 'building', def.cost);
  const here = idx(x, y);
  if (kind === 'roadblock' || kind === 'gate') {
    if (kind === 'gate') forget(s, here);
    (kind === 'gate' ? s.gates : s.blocks).push(here);
    return true;
  }
  if (kind === 'aqueduct') {
    s.pipes.push(here);
    if (s.occ[here] !== ROAD) s.occ[here] = PIPE;
    return true;
  }
  if (kind === 'bridge' || kind === 'wall') {
    const open = kind === 'bridge' ? s.buildings.filter((b) => b.kind === 'dock' && berthOf(s, b)) : [];
    s.occ[here] = kind === 'wall' ? WALL : ROAD;
    if (kind === 'wall') forget(s, here);
    // a dock the ships can no longer reach is told of at once, while the bridge is fresh in mind
    if (open.some((b) => !berthOf(s, b))) s.news.length < 12 && s.news.push('shipsBlocked');
    const r = s.rubble.indexOf(here);
    if (r >= 0) s.rubble.splice(r, 1);
    forgetRuins(s);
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
  forgetRuins(s);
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
      burn: 0,
      goods: {},
      fire: 0,
      cooldown: 20 + (id % 7) * 5,
      staffed: false,
      workers: 0,
      progress: 0,
      incoming: 0,
      tax: 0,
      ...(isWorkKind(kind) ? { build: { stage: 0, got: {}, worked: 0, started: false } } : {}),
    });
    if (kind === 'shrine' || kind === 'temple') {
      // the god asked for, or the one chosen last; either way the next one starts from this choice
      s.lastGod = opts.god ?? s.lastGod;
      s.buildings[s.buildings.length - 1].temple = { god: s.lastGod };
    }
  }
  return true;
}

const footprint = (r: Pick<Ruin, 'kind' | 'x' | 'y'>): number[] => {
  const out: number[] = [];
  const size = KINDS[r.kind].size;
  for (let dy = 0; dy < size; dy++) for (let dx = 0; dx < size; dx++) out.push(idx(r.x + dx, r.y + dy));
  return out;
};

/** Drop the memory of ruins whose rubble is all gone. */
function forgetRuins(s: GameState): void {
  if (s.ruins.length) s.ruins = s.ruins.filter((r) => footprint(r).some((i) => s.rubble.includes(i)));
}

/** What the rubble on this tile used to be, if anyone remembers. The latest loss wins. */
export function ruinAt(s: GameState, tile: number): Ruin | null {
  if (!s.rubble.includes(tile)) return null;
  for (let k = s.ruins.length - 1; k >= 0; k--) if (footprint(s.ruins[k]).includes(tile)) return s.ruins[k];
  return null;
}

/** What it costs to put a ruin back as it was: carting off what rubble is left, then building anew. */
export function rebuildCost(s: GameState, r: Ruin): number {
  return footprint(r).filter((i) => s.rubble.includes(i)).length * CLEAR_COST + KINDS[r.kind].cost;
}

/** Clear a ruin and build the same thing again on the spot. All or nothing. */
export function rebuild(s: GameState, r: Ruin): boolean {
  const why = canPlace(s, r.kind, r.x, r.y);
  if ((why !== null && why !== 'funds') || s.funds < rebuildCost(s, r)) return false;
  for (const i of footprint(r)) clearLand(s, i % MAP_SIZE, Math.floor(i / MAP_SIZE));
  return place(s, r.kind, r.x, r.y);
}

export function clearLand(s: GameState, x: number, y: number): boolean {
  if (!inMap(x, y)) return false;
  const i = idx(x, y);
  const r = s.rubble.indexOf(i);
  if (s.tiles[i] !== T.forest && r < 0) return false;
  if (s.funds < CLEAR_COST) return false;
  s.funds -= CLEAR_COST;
  book(s, 'building', CLEAR_COST);
  if (r >= 0) s.rubble.splice(r, 1);
  if (s.tiles[i] === T.forest) s.tiles[i] = T.grass;
  forgetRuins(s);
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

/** Tell the road blocker on `tile` to let a kind of patrol through, or to stop it again. */
export function setPass(s: GameState, tile: number, group: PassGroup, allowed: boolean): void {
  if (!s.blocks.includes(tile)) return;
  const rest = (s.passes[tile] ?? []).filter((g) => g !== group);
  s.passes[tile] = allowed ? [...rest, group] : rest;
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
      if (list === s.blocks) delete s.passes[i];
      if (list === s.gates) forget(s, i);
      return true;
    }
    s.occ[i] = 0;
    return true;
  }
  if (s.occ[i] === PIPE || s.occ[i] === WALL) {
    const k = s.pipes.indexOf(i);
    if (k >= 0) s.pipes.splice(k, 1);
    if (s.occ[i] === WALL) forget(s, i);
    s.occ[i] = 0;
    return true;
  }
  const b = byId(s, s.occ[i]);
  // nothing built here: fell the trees or cart off the rubble instead
  if (!b) return clearLand(s, x, y);
  // a great work pulled down is remembered as a ruin: nothing is given back
  if (isWorkKind(b.kind)) {
    s.ruins.push({ kind: b.kind, x: b.x, y: b.y, cause: 'demolished', tick: s.tick });
    for (const t of footprint({ kind: b.kind, x: b.x, y: b.y })) s.rubble.push(t);
  }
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
  let cleared = 0;
  for (const t of tiles) {
    if (!inMap(t.x, t.y)) continue;
    const i = idx(t.x, t.y);
    const clearable = s.tiles[i] === T.forest || s.rubble.includes(i);
    if (tool === 'clear') count += clearable ? 1 : 0;
    else if (tool === 'demolish') {
      count += s.occ[i] !== 0 || clearable ? 1 : 0;
      if (s.occ[i] === 0 && clearable) cleared++;
    }
    else count += siteError(s, tool, t.x, t.y) === null ? 1 : 0;
  }
  if (tool === 'demolish') return { count, cost: cleared * CLEAR_COST };
  const each = tool === 'clear' ? CLEAR_COST : KINDS[tool].cost;
  return { count, cost: count * each };
}
