import { Building, GOODS, GameState, PRICES } from './types';

/** How much of one good a trading post keeps in its yard. */
export const POST_CAP = 40;
/** The most of one good a caravan brings on a visit. */
export const IMPORT_LOAD = 16;
export const IMPORT_MARKUP = 1.5;

/** A caravan calls at a trading post: it buys what is marked for export and sells what is marked for import. */
export function callAt(s: GameState, post: Building): void {
  for (const g of GOODS) {
    const have = post.goods[g] ?? 0;
    if (s.trade[g] === 'export') {
      const n = Math.floor(have);
      if (n <= 0) continue;
      post.goods[g] = have - n;
      s.funds += n * PRICES[g];
      s.tradeIncome += n * PRICES[g];
    } else if (s.trade[g] === 'import') {
      const n = Math.min(IMPORT_LOAD, Math.floor(POST_CAP - have));
      const cost = Math.ceil(n * PRICES[g] * IMPORT_MARKUP);
      if (n <= 0 || s.funds < cost) continue;
      post.goods[g] = have + n;
      s.funds -= cost;
      s.tradeSpent += cost;
    }
  }
}
