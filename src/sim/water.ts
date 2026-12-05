import { distanceTo, neighbours } from './paths';
import { Building, GameState, KINDS, T, idx, inMap } from './types';

export const WELL_RADIUS = 4;
export const FOUNTAIN_RADIUS = 6;
/** How far a full reservoir feeds fountains and baths through pipes under the streets. */
export const RESERVOIR_RADIUS = 8;
export const WATER_TICKS = 30;

/** Tiles just outside a building's footprint, edge to edge. */
function around(b: Building): number[] {
  const size = KINDS[b.kind].size;
  const out: number[] = [];
  for (let k = 0; k < size; k++)
    for (const [x, y] of [
      [b.x + k, b.y - 1],
      [b.x + k, b.y + size],
      [b.x - 1, b.y + k],
      [b.x + size, b.y + k],
    ])
      if (inMap(x, y)) out.push(idx(x, y));
  return out;
}

/** Reservoirs with water in them: those standing by water, and those an aqueduct joins to one that is full. */
export function fullReservoirs(s: GameState): Set<Building> {
  const all = s.buildings.filter((b) => b.kind === 'reservoir');
  const full = new Set<Building>();
  if (!all.length) return full;
  const pipes = new Set(s.pipes);
  const wet = new Set<number>();
  const flood = (r: Building): void => {
    full.add(r);
    const queue = around(r).filter((i) => pipes.has(i) && !wet.has(i));
    for (const i of queue) wet.add(i);
    while (queue.length) {
      for (const n of neighbours(queue.pop()!)) {
        if (!pipes.has(n) || wet.has(n)) continue;
        wet.add(n);
        queue.push(n);
      }
    }
  };
  for (const r of all) if (around(r).some((i) => s.tiles[i] === T.water)) flood(r);
  for (let changed = true; changed; ) {
    changed = false;
    for (const r of all) {
      if (full.has(r) || !around(r).some((i) => wet.has(i))) continue;
      flood(r);
      changed = true;
    }
  }
  return full;
}

/** Fill reservoirs, run the fountains and baths in their reach, and water the houses round wells and fountains. */
export function stepWater(s: GameState): void {
  const full = fullReservoirs(s);
  for (const b of s.buildings) {
    if (b.kind === 'reservoir') b.water = full.has(b) ? WATER_TICKS : 0;
    else if (b.kind === 'fountain' || b.kind === 'baths') {
      b.water = 0;
      for (const r of full) if (distanceTo(r, b.x, b.y) <= RESERVOIR_RADIUS) b.water = WATER_TICKS;
    }
  }
  for (const w of s.buildings) {
    if (w.kind !== 'well' && !(w.kind === 'fountain' && w.water > 0)) continue;
    const reach = w.kind === 'well' ? WELL_RADIUS : FOUNTAIN_RADIUS;
    for (const h of s.buildings) if (h.kind === 'house' && distanceTo(w, h.x, h.y) <= reach) h.water = WATER_TICKS;
  }
}
