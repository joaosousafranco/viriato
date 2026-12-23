import { population, tell, workerShare } from './economy';
import { evict } from './walkers';
import { wellFed } from './houses';
import { roadNear } from './paths';
import { GameState, PRESSURE_MIN_POP, TICKS_PER_MONTH, hash } from './types';

/** What each step of tax and of wages adds to the town's mood, from Light to Crushing and from Low to Generous. */
export const TAX_MOOD = [15, 0, -20, -50];
export const WAGE_MOOD = [-10, 0, 10];
export const HUNGER_MOOD = -15;
export const IDLE_MOOD = -10;
/** The share of the workforce that may stand idle before it weighs on the mood. */
export const IDLE_LIMIT = 0.1;
/** The mood of a town with nothing to complain of. */
export const MOOD_BASE = 50;
/** Ticks between settler groups when the mood is high. */
export const EAGER_INTERVAL = 16;

export interface MoodParts {
  tax: number;
  wages: number;
  hunger: number;
  idle: number;
}

export type SettlerBand = 'eager' | 'normal' | 'few' | 'none';

/** Is more than a tenth of those who could work without a post? */
function jobless(s: GameState): boolean {
  const hands = Math.floor(population(s) * workerShare(s));
  if (hands <= 0) return false;
  const employed = s.buildings.reduce((n, b) => n + (b.workers ?? 0) - (b.enslaved ?? 0), 0);
  return (hands - employed) / hands > IDLE_LIMIT;
}

/** Why the town feels as it does: each part is 0 in a fed, employed town on the old rates. */
export function moodParts(s: GameState): MoodParts {
  return {
    tax: TAX_MOOD[s.tax],
    wages: WAGE_MOOD[s.wages],
    hunger: wellFed(s) ? 0 : HUNGER_MOOD,
    idle: jobless(s) ? IDLE_MOOD : 0,
  };
}

const clamp = (n: number): number => Math.max(0, Math.min(100, n));

/** How the people feel, 0 to 100. */
export function townMood(s: GameState): number {
  const p = moodParts(s);
  return clamp(MOOD_BASE + p.tax + p.wages + p.hunger + p.idle);
}

export function settlerBand(mood: number): SettlerBand {
  return mood >= 65 ? 'eager' : mood >= 35 ? 'normal' : mood >= 15 ? 'few' : 'none';
}

/**
 * How many settlers the town draws. Tax and wages set it: settlers have always come to a hungry town while
 * there is room, so hunger and idleness alone never turn them back. Only when the whole mood is so low that
 * people are being driven out (a town past `PRESSURE_MIN_POP`) does no one come.
 */
export function settlerBandOf(s: GameState): SettlerBand {
  // a young town cannot be driven out (stepLeaving does nothing below the floor), so it is not turned away either
  if (population(s) >= PRESSURE_MIN_POP && settlerBand(townMood(s)) === 'none') return 'none';
  return settlerBand(clamp(MOOD_BASE + TAX_MOOD[s.tax] + WAGE_MOOD[s.wages]));
}

/** The houses that lose people each month, out of every twenty. */
export const LEAVING_HOUSES = 20;

/** Each month, in a town the people have turned against, a few houses send a quarter of their people over the map's edge. */
export function stepLeaving(s: GameState): void {
  if (s.tick % TICKS_PER_MONTH !== 0 || s.tick < s.grace) return;
  if (population(s) <= PRESSURE_MIN_POP || settlerBand(townMood(s)) !== 'none') return;
  const full = s.buildings.filter((b) => b.kind === 'house' && b.level >= 1 && b.pop > 0);
  const start = Math.floor(hash(s.tick, 41) * full.length);
  let sent = 0;
  for (let k = 0; k < full.length && sent < Math.ceil(full.length / LEAVING_HOUSES); k++) {
    const h = full[(start + k) % full.length];
    const road = roadNear(s, h);
    if (road === null) continue;
    // the floor is exact: never send so many that the town falls below it
    const going = Math.min(Math.max(1, Math.floor(h.pop / 4)), population(s) - PRESSURE_MIN_POP);
    if (going <= 0) break;
    h.pop -= going;
    evict(s, h, going, road, true);
    sent++;
  }
  if (sent) tell(s, 'leaving');
}
