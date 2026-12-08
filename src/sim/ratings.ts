import { Building, GameState, MAX_HOUSE_LEVEL, Ratings, TICKS_PER_MONTH } from './types';

/** How far culture and prosperity move in a month toward what the town now offers. */
export const RATING_STEP = 4;
/** Peace gained by a month without damage, and lost for each building sacked or wall broken. */
export const PEACE_GAIN = 2;
export const PEACE_LOSS_SACKED = 10;
export const PEACE_LOSS_BREACH = 4;

/** What each thing that reaches a house is worth to culture; the weights make 100. */
const CULTURE = { shrine: 40, fun: 20, school: 20, books: 10, games: 5, races: 5 } as const;

const residents = (s: GameState, of: (b: Building) => number): { total: number; pop: number } => {
  let total = 0;
  let pop = 0;
  for (const b of s.buildings) {
    if (!b.pop) continue;
    pop += b.pop;
    total += b.pop * of(b);
  }
  return { total, pop };
};

export function cultureNow(s: GameState): number {
  const { total, pop } = residents(s, (b) => Object.entries(CULTURE).reduce((n, [k, worth]) => (b[k as keyof typeof CULTURE] > 0 ? n + worth : n), 0));
  return pop ? Math.round(total / pop) : 0;
}

export function prosperityNow(s: GameState): number {
  const { total, pop } = residents(s, (b) => b.level);
  return pop ? Math.round((total / pop / MAX_HOUSE_LEVEL) * 100) : 0;
}

const toward = (have: number, want: number): number => have + Math.max(-RATING_STEP, Math.min(RATING_STEP, want - have));

/** Once a month the ratings move. Peace only grows where people live and nothing was lost to raiders. */
export function stepRatings(s: GameState): void {
  if (s.tick % TICKS_PER_MONTH !== 0) return;
  const r: Ratings = s.ratings;
  r.culture = toward(r.culture, cultureNow(s));
  r.prosperity = toward(r.prosperity, prosperityNow(s));
  if (s.tick - s.lastLoss >= TICKS_PER_MONTH && s.buildings.some((b) => b.pop > 0)) r.peace = Math.min(100, r.peace + PEACE_GAIN);
}

export function breakPeace(s: GameState, loss: number): void {
  s.ratings.peace = Math.max(0, s.ratings.peace - loss);
  s.lastLoss = s.tick;
}
