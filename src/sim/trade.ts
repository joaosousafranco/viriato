import { levelOf } from './levels';
import { priceOf, quotaOf } from './market';
import { PARTNERS, Partner, PartnerId, partnerById } from './partners';
import { Building, GOODS, GameState, Good, TICKS_PER_MONTH } from './types';

/** How much of one good a trading post keeps in its yard. */
export const POST_CAP = 40;
/** The most of one good a caravan buys or sells on a visit. */
export const CARAVAN_LOAD = 16;
export const IMPORT_MARKUP = 1.5;
export const TRADE_YEAR = TICKS_PER_MONTH * 12;
/** Steps in which a reserve or a buying limit is set, and the largest one. */
export const LIMIT_STEP = 8;
export const LIMIT_MAX = 160;

/** The towns this level can reach. */
export const partnersOf = (s: GameState): Partner[] => PARTNERS.filter((p) => levelOf(s).partners.includes(p.id));

export function openRoute(s: GameState, id: PartnerId): boolean {
  const p = partnersOf(s).find((o) => o.id === id);
  if (!p || s.routes.includes(id) || s.funds < p.fee) return false;
  s.funds -= p.fee;
  s.routes.push(id);
  return true;
}

/** What is left of this year's allowance of a good with a town, whichever way it goes. */
export function left(s: GameState, id: PartnerId, g: Good): number {
  return Math.max(0, quotaOf(s, id, g) - (s.traded[`${id}:${g}`] ?? 0));
}

/** What the town pays to buy so many of a good. */
export const costOf = (s: GameState, g: Good, n = 1): number => Math.ceil(n * priceOf(s, g) * IMPORT_MARKUP);

/** The good lying in the warehouses and trading posts. */
export function townStock(s: GameState, g: Good): number {
  let n = 0;
  for (const b of s.buildings) if (b.kind === 'warehouse' || b.kind === 'tradepost') n += b.goods[g] ?? 0;
  return n;
}

/** Sell, buy or leave alone. A reserve or limit belongs to the choice it was made under. */
export function setTrade(s: GameState, g: Good, mode: 'export' | 'import' | undefined): void {
  if (s.trade[g] === mode) return;
  delete s.tradeLimit[g];
  if (mode) s.trade[g] = mode;
  else delete s.trade[g];
}

/** Is it worth bringing this good to the post: marked for sale, above the reserve, and wanted this year? */
export function exportable(s: GameState, g: Good): boolean {
  return s.trade[g] === 'export' && !s.stockpiled.includes(g) && townStock(s, g) > (s.tradeLimit[g] ?? 0) && s.routes.some((id) => partnerById(id).buys[g] && left(s, id, g) > 0);
}

/** A caravan calls at a trading post: it buys what its town takes and sells what its town has. */
export function callAt(s: GameState, post: Building, from: PartnerId): void {
  const partner = partnerById(from);
  for (const g of GOODS) {
    const mode = s.trade[g];
    if (!(mode === 'export' ? partner.buys[g] && !s.stockpiled.includes(g) : mode === 'import' && partner.sells[g])) continue;
    const have = post.goods[g] ?? 0;
    const limit = s.tradeLimit[g];
    let n: number;
    if (mode === 'export') {
      n = Math.floor(Math.min(have, CARAVAN_LOAD, left(s, from, g), townStock(s, g) - (limit ?? 0)));
      if (n <= 0) continue;
      post.goods[g] = have - n;
      s.funds += n * priceOf(s, g);
      s.tradeIncome += n * priceOf(s, g);
    } else {
      n = Math.floor(Math.min(CARAVAN_LOAD, POST_CAP - have, left(s, from, g), limit ? limit - townStock(s, g) : Infinity));
      const cost = costOf(s, g, n);
      if (n <= 0 || s.funds < cost) continue;
      post.goods[g] = have + n;
      s.funds -= cost;
      s.tradeSpent += cost;
    }
    s.traded[`${from}:${g}`] = (s.traded[`${from}:${g}`] ?? 0) + n;
  }
}
