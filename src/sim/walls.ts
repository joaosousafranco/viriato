import { seek } from './ground';
import { neighbours } from './paths';
import { GameState, MAP_SIZE, ROAD, WALL, idx, inMap } from './types';

/**
 * How strong a wall or gate tile is. Walls and gates are tiles, not buildings, so a tile's damage lives in
 * `GameState.wallDamage`, by tile index, as the points it has lost. A tile with no entry is whole.
 */

/** Points of strength: a band of three raiders breaks one wall tile in 200 ticks, and a gate in 133 (see "Walls hold" in docs/scope/vikings-balance.md for how these were set). */
export const WALL_HP = 600;
export const GATE_HP = 400;

export const isBarrier = (s: GameState, i: number): boolean => s.occ[i] === WALL || s.gates.includes(i);

/** The points a tile had when it was whole: a gate is weaker than a wall. */
export const hpOf = (s: GameState, i: number): number => (s.gates.includes(i) ? GATE_HP : WALL_HP);

/** The points it has lost. */
export const damageOf = (s: GameState, i: number): number => s.wallDamage[i] ?? 0;

/** Strength left, 1 for a whole tile down to 0. */
export const strengthOf = (s: GameState, i: number): number => Math.max(0, 1 - damageOf(s, i) / hpOf(s, i));

/** What the tile looks like: 0 whole, 1 cracked, 2 broken. */
export function wallStage(s: GameState, i: number): 0 | 1 | 2 {
  const f = strengthOf(s, i);
  return f > 2 / 3 ? 0 : f > 1 / 3 ? 1 : 2;
}

/** The tile is gone or built again: nothing is remembered of the damage. */
export function forget(s: GameState, i: number): void {
  delete s.wallDamage[i];
}

/** Raiders strike a tile: it loses `hit` points. True when that was the last of it. */
export function strike(s: GameState, i: number, hit: number): boolean {
  const lost = damageOf(s, i) + hit;
  s.wallDamage[i] = lost;
  return lost >= hpOf(s, i);
}

/** At most this many raiders work at one wall or gate tile; the next takes a tile beside it. */
export const ASSAULT_PER_TILE = 6;

/** Living raiders who have set out to break this tile (walking up to it or at it). */
const attackers = (s: GameState, i: number): number => s.raiders.filter((r) => r.hp > 0 && r.prey === i).length;

/** Is a living raider standing beside this tile with it as his target? */
export function underAttack(s: GameState, i: number): boolean {
  return s.raiders.some((r) => r.hp > 0 && r.prey === i && neighbours(i).includes(idx(Math.round(r.x), Math.round(r.y))));
}

/** The way, without `from`, to an open tile beside `tile`; null if there is none. */
const standBeside = (s: GameState, from: number, tile: number): number[] | null => seek(s, from, (i) => neighbours(i).includes(tile));

/** The eight tiles around one. */
function around(i: number): number[] {
  const x = i % MAP_SIZE;
  const y = (i - x) / MAP_SIZE;
  const out: number[] = [];
  for (let dy = -1; dy <= 1; dy++)
    for (let dx = -1; dx <= 1; dx++) if ((dx || dy) && inMap(x + dx, y + dy)) out.push(idx(x + dx, y + dy));
  return out;
}

/**
 * Where a raider who can reach no building breaks in, and the way to an open tile beside it (tile -1 and no way: every tile he can reach is full, so he waits). The whole band goes to one
 * point: a tile some raider is already at, or on his way to (the busiest, lowest tile first); if that tile already has
 * ASSAULT_PER_TILE attackers, the wall or gate beside it with the fewest. A band that has not chosen yet goes for the nearest
 * gate it can reach, and for the nearest wall when no gate faces it. Kept to this one function so the choice can be changed
 * on its own (it is the owner's open question whether raiders prefer gates).
 */
export function pickBreach(s: GameState, from: number): { tile: number; stand: number[] } | null {
  const chosen = new Set<number>();
  for (const r of s.raiders) if (r.hp > 0 && r.prey >= 0 && isBarrier(s, r.prey)) chosen.add(r.prey);
  const busiest = [...chosen].sort((a, b) => attackers(s, b) - attackers(s, a) || a - b);
  for (const tile of busiest) {
    const tries = attackers(s, tile) < ASSAULT_PER_TILE ? [tile] : around(tile).filter((n) => isBarrier(s, n)).sort((a, b) => attackers(s, a) - attackers(s, b) || a - b);
    for (const t of tries) {
      if (attackers(s, t) >= ASSAULT_PER_TILE) continue;
      const stand = standBeside(s, from, t);
      if (stand) return { tile: t, stand };
    }
  }
  // never a full tile: when every tile he can reach is full, he waits (a stand of no tiles and no prey) and looks again
  let full = false;
  for (const kind of ['gate', 'wall'] as const) {
    let tile = -1;
    const stand = seek(s, from, (i) => {
      for (const n of neighbours(i))
        if (kind === 'gate' ? s.gates.includes(n) : s.occ[n] === WALL) {
          if (attackers(s, n) >= ASSAULT_PER_TILE) {
            full = true;
            continue;
          }
          tile = n;
          return true;
        }
      return false;
    });
    if (stand) return { tile, stand };
  }
  if (full) return { tile: -1, stand: [] };
  return null;
}

/** An engineer mends a tile in passing when it has lost less than this share of its strength; more than that and he stops to work. */
export const MEND_AT = 0.25;
/** Tiles from where an engineer stands that he mends: the same reach as for buildings. */
export const MEND_REACH = 2;

/** The damaged wall and gate tiles within an engineer's reach of (x, y), leaving out any a raider is at: a tile under attack is not mended. */
export function mendable(s: GameState, x: number, y: number): number[] {
  const out: number[] = [];
  for (const key of Object.keys(s.wallDamage)) {
    const i = Number(key);
    if (Math.max(Math.abs((i % MAP_SIZE) - x), Math.abs(Math.floor(i / MAP_SIZE) - y)) > MEND_REACH) continue;
    if (isBarrier(s, i) && !underAttack(s, i)) out.push(i);
  }
  return out;
}

/** An engineer puts a tile right. */
export const mend = (s: GameState, i: number): void => forget(s, i);

/**
 * The hurt wall or gate an engineer at `road` can be sent to when no building needs him: the most hurt tile that no raider is at and no
 * other engineer is heading for, with the shortest way (at most `range` tiles) to a road tile from where he can reach it. A wall far from
 * every street waits for one to be built.
 */
export function callToWall(s: GameState, road: number, range: number): { tile: number; path: number[] } | null {
  const taken = new Set(s.walkers.filter((w) => w.role === 'engineer' && w.mend !== undefined).map((w) => w.mend));
  const hurt = Object.keys(s.wallDamage)
    .map(Number)
    .filter((i) => isBarrier(s, i) && !taken.has(i) && !underAttack(s, i))
    .sort((a, b) => damageOf(s, b) / hpOf(s, b) - damageOf(s, a) / hpOf(s, a) || a - b);
  if (!hurt.length || s.occ[road] !== ROAD) return null;
  // One walk over the streets from the engineer's own, no further than `range` tiles.
  const prev = new Map<number, number>([[road, road]]);
  const dist = new Map<number, number>([[road, 0]]);
  const queue = [road];
  for (let h = 0; h < queue.length; h++) {
    const cur = queue[h];
    const d = dist.get(cur) as number;
    if (d >= range) continue;
    for (const n of neighbours(cur)) {
      if (prev.has(n) || s.occ[n] !== ROAD) continue;
      prev.set(n, cur);
      dist.set(n, d + 1);
      queue.push(n);
    }
  }
  for (const tile of hurt) {
    let bestRoad = -1;
    const tx = tile % MAP_SIZE;
    const ty = Math.floor(tile / MAP_SIZE);
    for (let dy = -MEND_REACH; dy <= MEND_REACH; dy++)
      for (let dx = -MEND_REACH; dx <= MEND_REACH; dx++) {
        if (!inMap(tx + dx, ty + dy)) continue;
        const r = idx(tx + dx, ty + dy);
        const d = dist.get(r);
        if (d !== undefined && (bestRoad < 0 || d < (dist.get(bestRoad) as number))) bestRoad = r;
      }
    if (bestRoad < 0) continue;
    const path: number[] = [];
    for (let c = bestRoad; c !== road; c = prev.get(c) as number) path.push(c);
    return { tile, path: path.reverse() };
  }
  return null;
}
