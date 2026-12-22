import { buildingAt, canPlace, clearLand, paint, place } from '../../src/sim/build';
import { createLevel } from '../../src/sim/levels';
import { berthOf } from '../../src/sim/sea';
import { Building, GameState, Kind, MAP_SIZE, ROAD, idx } from '../../src/sim/types';
import { meetAllNeeds } from './helpers';

/** Lay a road, tile by tile, from any road tile to one beside the footprint of `b`. */
export function roadToward(s: GameState, b: Building, size = 3): void {
  const goal = new Set<number>();
  for (let k = 0; k < size; k++) for (const [x, y] of [[b.x + k, b.y - 1], [b.x + k, b.y + size], [b.x - 1, b.y + k], [b.x + size, b.y + k]]) if (x >= 0 && y >= 0 && x < MAP_SIZE && y < MAP_SIZE) goal.add(idx(x, y));
  const starts: number[] = [];
  for (let i = 0; i < s.occ.length; i++) if (s.occ[i] === ROAD) starts.push(i);
  const back = new Map<number, number>(starts.map((i) => [i, -1]));
  const queue = [...starts];
  for (let c = 0; c < queue.length; c++) {
    const i = queue[c];
    if (goal.has(i) && s.occ[i] === 0 && s.tiles[i] <= 1) {
      const path: number[] = [];
      for (let j = i; j >= 0; j = back.get(j)!) path.push(j);
      paint(s, 'road', path.map((t) => ({ x: t % MAP_SIZE, y: Math.floor(t / MAP_SIZE) })));
      return;
    }
    const x = i % MAP_SIZE;
    const y = Math.floor(i / MAP_SIZE);
    for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
      if (nx < 0 || ny < 0 || nx >= MAP_SIZE || ny >= MAP_SIZE) continue;
      const n = idx(nx, ny);
      if (back.has(n) || (s.occ[n] !== ROAD && (s.occ[n] !== 0 || s.tiles[n] > 1))) continue;
      back.set(n, i);
      queue.push(n);
    }
  }
  throw new Error('no road to it');
}

/** Every spot on the map where a dock could stand and a ship reach it. */
export function dockSpots(s: GameState): { x: number; y: number }[] {
  const out: { x: number; y: number }[] = [];
  for (let y = 0; y < MAP_SIZE; y++) for (let x = 0; x < MAP_SIZE; x++) if (canPlace(s, 'dock', x, y) === null && berthOf(s, { x, y })) out.push({ x, y });
  return out;
}

/** A level's town with a road east along y = 30, `n` lived-in houses by it, a warehouse, and a dock joined to the road. */
export function withDock(id: 'birka', n = 14): { s: GameState; dock: Building; store: Building; spots: { kind: Kind; x: number; y: number }[] } {
  const s = createLevel(id);
  s.funds = 1e7;
  for (let x = 6; x < 51; x++) clearLand(s, x, 30);
  paint(s, 'road', Array.from({ length: 45 }, (_, i) => ({ x: 6 + i, y: 30 })).filter(({ x, y }) => s.tiles[y * MAP_SIZE + x] !== 2));
  const put = (kind: Kind, from = 7): Building | null => {
    for (let x = from; x <= 50; x++) for (const y of [27, 31]) if (canPlace(s, kind, x, y) === null) { place(s, kind, x, y); return buildingAt(s, x, y)!; }
    return null;
  };
  for (let i = 0; i < n; i++) {
    const h = put('house')!;
    [h.level, h.pop, h.food] = [3, 15, 1e5];
    h.water = 1e6;
    h.shrine = 1e6;
    meetAllNeeds(h, s.civ);
  }
  for (const k of ['market', 'warehouse', 'engineer', 'prefecture', 'tower', 'tower'] as Kind[]) if (k !== 'warehouse') put(k);
  const store = put('warehouse', 7)!;
  const spots = dockSpots(s);
  if (!spots.length) throw new Error('no dock spot');
  // the spot nearest the river, on the north shore of the lake
  spots.sort((a, b) => Math.abs(a.y - 12) + Math.abs(a.x - 39) - (Math.abs(b.y - 12) + Math.abs(b.x - 39)));
  place(s, 'dock', spots[0].x, spots[0].y);
  const dock = buildingAt(s, spots[0].x, spots[0].y)!;
  roadToward(s, dock);
  const kept = s.buildings.filter((b) => b.kind !== 'house').map((b) => ({ kind: b.kind, x: b.x, y: b.y }));
  return { s, dock, store, spots: kept };
}

/** Keep the houses lived in, and put back what the raiders took, as a governor would. */
export function tend(s: GameState, spots: { kind: Kind; x: number; y: number }[]): void {
  for (const b of s.buildings) if (b.kind === 'house') {
    b.food = 1e5;
    meetAllNeeds(b, s.civ);
  }
  for (const p of spots) if (!s.buildings.some((b) => b.kind === p.kind && b.x === p.x && b.y === p.y)) {
    if (canPlace(s, p.kind, p.x, p.y) === 'occupied') continue;
    place(s, p.kind, p.x, p.y);
  }
}
