import { GameState, WALL } from './types';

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
