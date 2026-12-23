import { byId } from './build';
import { TOWER_RANGE, FORT_RANGE } from './defence';
import { passable } from './ground';
import { DEFAULT_RAID_FROM, levelOf } from './levels';
import { distanceTo, neighbours } from './paths';
import { isBarrier, wallStage } from './walls';
import { GameState, MAP_SIZE, PASSIVE, WALL, idx } from './types';

export interface Exposure {
  /** Buildings a raider could walk up to from where raiders come onto the map. */
  exposed: number;
  /** The open tile, next to an exposed building, that raiders reach first from where they come in; null when none is exposed. */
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

/** Steps from the nearest entry to every tile raiders can walk to; -1 elsewhere. Walls, gates, water, rock and buildings stop them. */
function steps(s: GameState): Int16Array {
  const dist = new Int16Array(MAP_SIZE * MAP_SIZE).fill(-1);
  const queue: number[] = [];
  for (const i of entries(s)) {
    dist[i] = 0;
    queue.push(i);
  }
  for (let head = 0; head < queue.length; head++)
    for (const n of neighbours(queue[head]))
      if (dist[n] < 0 && passable(s, n)) {
        dist[n] = dist[queue[head]] + 1;
        queue.push(n);
      }
  return dist;
}

/** The flood raiders make: 1 on every tile they can walk to from an entry, 0 elsewhere. */
export function outside(s: GameState): Uint8Array {
  return Uint8Array.from(steps(s), (d) => (d >= 0 ? 1 : 0));
}

/**
 * Which buildings raiders could reach today: the flood `outside` makes, and every building it touches. Read only, and the
 * same answer for the same town. It changes nothing about how raiders move; it is the question the warning asks.
 */
export function exposure(s: GameState): Exposure {
  const dist = steps(s);
  const ids = new Set<number>();
  let gap: number | null = null;
  for (let cur = 0; cur < dist.length; cur++) {
    if (dist[cur] < 0) continue;
    for (const n of neighbours(cur)) {
      const b = s.occ[n] > 0 ? byId(s, s.occ[n]) : undefined;
      if (b && !PASSIVE.includes(b.kind)) {
        ids.add(b.id);
        if (gap === null || dist[cur] < dist[gap]) gap = cur; // the open tile nearest the way in; the lowest index on a tie
      }
    }
  }
  return { exposed: ids.size, gap };
}

const reaches = (b: GameState['buildings'][number], i: number): boolean =>
  (b.kind === 'tower' || b.kind === 'fort') && b.staffed && distanceTo(b, i % MAP_SIZE, Math.floor(i / MAP_SIZE)) <= (b.kind === 'tower' ? TOWER_RANGE : FORT_RANGE);

/** Manned towers and forts a gate needs in reach before it counts as watched (owner decision, 2026-12-23). A fort is one of them, not two. */
export const GATE_WATCHERS = 2;

/** The open tiles beside a gate on the outside, where raiders stand to strike it; the gate's own tile when no raider can reach it. */
function stands(s: GameState, g: number, out: Uint8Array): number[] {
  const stand = neighbours(g).filter((n) => out[n]);
  return stand.length ? stand : [g];
}

/** How many manned towers or forts reach every tile raiders stand on to strike this gate (a tower or fort counts once). */
export function gateWatchers(s: GameState, g: number): number {
  const stand = stands(s, g, outside(s));
  return s.buildings.filter((b) => stand.every((i) => reaches(b, i))).length;
}

/**
 * The gates (tile indexes, in the order they were built) that fewer than two manned towers or forts cover. A gate is covered by
 * a building only when the open tiles beside the gate on the outside, where raiders stand to strike it, are all in range: not
 * just the gate tile itself. A gate no raider can reach (nothing open outside it) is judged on its own tile.
 */
export function unwatchedGates(s: GameState): number[] {
  if (!s.gates.length) return [];
  const out = outside(s);
  return s.gates.filter((g) => {
    const stand = stands(s, g, out);
    return s.buildings.filter((b) => stand.every((i) => reaches(b, i))).length < GATE_WATCHERS;
  });
}

/** Is every gate in reach of two manned towers or forts, and a manned one has a wall or gate tile in range? */
export function wallWatched(s: GameState): boolean {
  const barrier: number[] = s.gates.slice();
  for (let i = 0; i < s.occ.length; i++) if (s.occ[i] === WALL) barrier.push(i);
  if (!barrier.length) return false;
  if (unwatchedGates(s).length) return false;
  return s.buildings.some((b) => barrier.some((i) => reaches(b, i)));
}

/**
 * The tile the standing warning points at: the open tile when a building can be walked up to, else (the ring closed and not
 * hurt, which the warning says first) the first gate no manned tower covers. Null when the warning has no place to show.
 */
export function warningTile(s: GameState): number | null {
  const { exposed, gap } = exposure(s);
  if (exposed > 0) return gap;
  for (const k of Object.keys(s.wallDamage)) if (isBarrier(s, Number(k)) && wallStage(s, Number(k)) >= 1) return null;
  return unwatchedGates(s)[0] ?? null;
}
