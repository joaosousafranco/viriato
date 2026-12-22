import { levelNeeds, Service } from './houses';
import { GameState } from './types';

/** The services a house is reached by: a walker visiting, water running, or goods delivered. */
export const COVERED = ['water', 'shrine', 'baths', 'health', 'school', 'fun', 'groom', 'books', 'games', 'races', 'food'] as const satisfies readonly Service[];
export type Covered = (typeof COVERED)[number];

/** Does a house of this level need this service to stay at it? */
const asked = (s: GameState, level: number, k: Service): boolean => Array.from({ length: level }, (_, i) => levelNeeds(s.civ, i + 1)).some((n) => n.includes(k));

/** For every service, how many lived-in houses it reached lately, out of the lived-in houses whose level asks for it. */
export function coverageOf(s: GameState): Record<Covered, { reached: number; houses: number }> {
  const out = {} as Record<Covered, { reached: number; houses: number }>;
  for (const k of COVERED) out[k] = { reached: 0, houses: 0 };
  for (const b of s.buildings) {
    if (b.kind !== 'house' || b.level < 1 || b.pop <= 0) continue;
    for (const k of COVERED) {
      if (!asked(s, b.level, k)) continue;
      out[k].houses++;
      if (b[k] > 0) out[k].reached++;
    }
  }
  return out;
}
