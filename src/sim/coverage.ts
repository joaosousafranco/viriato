import { Service } from './houses';
import { GameState } from './types';

/** The services a house is reached by: a walker visiting, water running, or goods delivered. */
export const COVERED = ['water', 'shrine', 'baths', 'health', 'school', 'fun', 'groom', 'books', 'games', 'races', 'food'] as const satisfies readonly Service[];
export type Covered = (typeof COVERED)[number];

/** For every service, how many lived-in houses it reached lately, out of all lived-in houses. */
export function coverageOf(s: GameState): Record<Covered, { reached: number; houses: number }> {
  const out = {} as Record<Covered, { reached: number; houses: number }>;
  for (const k of COVERED) out[k] = { reached: 0, houses: 0 };
  for (const b of s.buildings) {
    if (b.kind !== 'house' || b.level < 1) continue;
    for (const k of COVERED) {
      out[k].houses++;
      if (b[k] > 0) out[k].reached++;
    }
  }
  return out;
}
