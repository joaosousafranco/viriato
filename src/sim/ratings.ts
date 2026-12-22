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

/** What a finished, staffed Cryptoporticus adds to the town's culture. */
export const CRYPTO_CULTURE = 15;

export function cultureNow(s: GameState): number {
  const { total, pop } = residents(s, (b) => Object.entries(CULTURE).reduce((n, [k, worth]) => (b[k as keyof typeof CULTURE] > 0 ? n + worth : n), 0));
  const vaults = s.buildings.some((b) => b.kind === 'cryptoporticus' && !b.build && b.staffed) ? CRYPTO_CULTURE : 0;
  return pop ? Math.min(100, Math.round(total / pop) + vaults) : 0;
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

/** What holds a rating back: the thing that falls short, and the share of the people it falls short for (0..1). */
export interface Gap {
  key: string;
  share: number;
}
export type CultureGap = keyof typeof CULTURE;

/** For each rating the town's largest shortfall, or null where nothing holds it back. */
export function ratingGaps(s: GameState): { culture: (Gap & { key: CultureGap }) | null; prosperity: Gap | null; peace: Gap | null } {
  const pop = residents(s, () => 0).pop;
  let culture: (Gap & { key: CultureGap }) | null = null;
  let weight = 0;
  let unfinished = 0;
  if (pop) {
    for (const [key, worth] of Object.entries(CULTURE) as [CultureGap, number][]) {
      const lacking = residents(s, (b) => (b[key] > 0 ? 0 : 1)).total / pop;
      if (lacking > 0 && lacking * worth > weight) [culture, weight] = [{ key, share: lacking }, lacking * worth];
    }
    unfinished = residents(s, (b) => (b.level < MAX_HOUSE_LEVEL ? 1 : 0)).total / pop;
  }
  return {
    culture,
    prosperity: unfinished > 0 ? { key: 'houses', share: unfinished } : null,
    peace: pop && s.lastLoss > 0 && s.tick - s.lastLoss < TICKS_PER_MONTH ? { key: 'damage', share: 1 } : null,
  };
}
