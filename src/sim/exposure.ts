import { byId } from './build';
import { TOWER_RANGE, FORT_RANGE } from './defence';
import { passable } from './ground';
import { DEFAULT_RAID_FROM, levelOf } from './levels';
import { distanceTo, neighbours } from './paths';
import { GameState, MAP_SIZE, PASSIVE, WALL, idx } from './types';

export interface Exposure {
  /** Buildings a raider could walk up to from where raiders come onto the map. */
  exposed: number;
  /** The open tile beside the nearest exposed building, on the way raiders would take; null when none is exposed. */
  gap: number | null;
}

/** Where raiders may step onto the map: every open tile along the edges the level lets them come from. */
function entries(s: GameState): number[] {
  const out: number[] = [];
  for (const side of levelOf(s).raidFrom ?? DEFAULT_RAID_FROM)
    for (let c = 0; c < MAP_SIZE; c++) {
      const i = side === 'north' ? idx(c, 0) : side === 'south' ? idx(c, MAP_SIZE - 1) : side === 'west' ? idx(0, c) : idx(MAP_SIZE - 1, c);
      if (passable(s, i)) out.push(i);
    }
  return out;
}

/** The flood raiders make: 1 on every tile they can walk to from an entry, 0 elsewhere. Walls, gates, water, rock and buildings stop them. */
export function outside(s: GameState): Uint8Array {
  const seen = new Uint8Array(MAP_SIZE * MAP_SIZE);
  const queue: number[] = [];
  for (const i of entries(s)) {
    seen[i] = 1;
    queue.push(i);
  }
  for (let head = 0; head < queue.length; head++)
    for (const n of neighbours(queue[head]))
      if (!seen[n] && passable(s, n)) {
        seen[n] = 1;
        queue.push(n);
      }
  return seen;
}

/**
 * Which buildings raiders could reach today: the flood `outside` makes, and every building it touches. Read only, and the
 * same answer for the same town. It changes nothing about how raiders move; it is the question the warning asks.
 */
export function exposure(s: GameState): Exposure {
  const seen = outside(s);
  const ids = new Set<number>();
  let gap: number | null = null;
  for (let cur = 0; cur < seen.length; cur++) {
    if (!seen[cur]) continue;
    for (const n of neighbours(cur)) {
      const b = s.occ[n] > 0 ? byId(s, s.occ[n]) : undefined;
      if (b && !PASSIVE.includes(b.kind)) {
        ids.add(b.id);
        if (gap === null) gap = cur;
      }
    }
  }
  return { exposed: ids.size, gap };
}

/** Does a manned tower or fort have a wall or gate tile in its range? */
export function wallWatched(s: GameState): boolean {
  const barrier: number[] = s.gates.slice();
  for (let i = 0; i < s.occ.length; i++) if (s.occ[i] === WALL) barrier.push(i);
  if (!barrier.length) return false;
  return s.buildings.some(
    (b) =>
      (b.kind === 'tower' || b.kind === 'fort') &&
      b.staffed &&
      barrier.some((i) => distanceTo(b, i % MAP_SIZE, Math.floor(i / MAP_SIZE)) <= (b.kind === 'tower' ? TOWER_RANGE : FORT_RANGE)),
  );
}
