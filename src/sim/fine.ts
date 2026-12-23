import { canLeave, convoy, leavingStock, shiftFavour } from './favour';
import { priceOf } from './market';
import { townStock } from './trade';
import { GameState, Good, TICKS_PER_MONTH } from './types';

/** The goods that are fine enough to send the Jarl, in the order they are offered. */
export const FINE_GOODS = ['furs', 'amber', 'ivory', 'beads'] as const satisfies readonly Good[];
export type FineGood = (typeof FINE_GOODS)[number];
/** What one gift carries, at the most. */
export const FINE_GIFT = 16;
/** Favour for each denarius of worth: half as much again as the best silver gift earns (a tenth). First estimate. */
export const FINE_RATE = 0.15;
/** The most one gift can raise his favour; a little above the best silver gift (9). */
export const FINE_CAP = 4;
/** A fine gift is sent no oftener than this. */
export const FINE_YEAR = TICKS_PER_MONTH * 12;

/** Favour won by a gift worth so many denarii at today's price. */
export const fineFavour = (worth: number): number => Math.min(FINE_CAP, Math.round(worth * FINE_RATE));

/** The tick from which the next fine gift may go; already past when none has been sent. */
export const fineAgain = (s: GameState): number => (s.lastFine < 0 ? 0 : s.lastFine + FINE_YEAR);

const isFine = (g: unknown): g is FineGood => (FINE_GOODS as readonly unknown[]).includes(g);

/** Only the North sends these: it is the Jarl's favour they buy. */
const sends = (s: GameState): boolean => s.civ === 'norse';

/** What a gift could carry today: each fine good held in a store with a road to the edge of the map, how much of it, and the favour it would win. */
export function fineChoices(s: GameState): { good: FineGood; amount: number; favour: number }[] {
  if (!sends(s)) return [];
  return FINE_GOODS.flatMap((good) => {
    const amount = Math.min(FINE_GIFT, Math.floor(leavingStock(s, good)));
    return amount > 0 ? [{ good, amount, favour: fineFavour(amount * priceOf(s, good)) }] : [];
  });
}

/** Whether a fine gift could go now. Not when his favour is already full: the goods would be spent for nothing. */
export const canSendFine = (s: GameState): boolean => sends(s) && s.favour < 100 && s.tick >= fineAgain(s) && fineChoices(s).length > 0;

/** Fine goods lie in the warehouses, but none of them in a store with a road to the edge of the map. */
export const fineNoRoad = (s: GameState): boolean => sends(s) && fineChoices(s).length === 0 && FINE_GOODS.some((g) => townStock(s, g) >= 1);

/** Send the Jarl a gift of one fine good: taken from the warehouses, carried to the edge of the map by an envoy. */
export function sendFine(s: GameState, good: Good): boolean {
  if (!sends(s) || !isFine(good) || s.favour >= 100 || s.tick < fineAgain(s)) return false;
  const choice = fineChoices(s).find((c) => c.good === good);
  if (!choice) return false;
  let left = choice.amount;
  for (const b of s.buildings) {
    if (left <= 0) break;
    if ((b.kind !== 'warehouse' && b.kind !== 'tradepost' && b.kind !== 'dock') || !canLeave(s, b)) continue;
    const take = Math.min(Math.floor(b.goods[good] ?? 0), left);
    if (take <= 0) continue;
    b.goods[good] = (b.goods[good] ?? 0) - take;
    left -= take;
    convoy(s, b, good, take);
  }
  s.lastFine = s.tick;
  shiftFavour(s, choice.favour);
  return true;
}
