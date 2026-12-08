import { MarketEvent, levelOf } from './levels';
import { PartnerId, partnerById } from './partners';
import { GameState, Good, PRICES, TICKS_PER_MONTH } from './types';

// Prices and demand follow from the date alone, so there is nothing of them to save.

/** The changes that have come about by now, oldest first. */
const past = (s: GameState): MarketEvent[] => levelOf(s).market.filter((e) => e.month * TICKS_PER_MONTH <= s.tick);

/** What the town is paid for one of a good today. */
export function priceOf(s: GameState, g: Good): number {
  let n = PRICES[g];
  for (const e of past(s)) if ('price' in e && e.good === g) n += e.price;
  return Math.max(1, n);
}

/** How much of a good a town will deal in each year, whichever way it goes. */
export function quotaOf(s: GameState, id: PartnerId, g: Good): number {
  const p = partnerById(id);
  let n = p.buys[g] ?? p.sells[g] ?? 0;
  for (const e of past(s)) if ('partner' in e && e.partner === id && e.good === g) n = e.quota;
  return n;
}

export function stepMarket(s: GameState): void {
  levelOf(s).market.forEach((e, i) => {
    if (s.tick === e.month * TICKS_PER_MONTH) s.news.push(`market:${i}`);
  });
}
