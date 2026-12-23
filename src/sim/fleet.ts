import { Building, GameState, Good, Stock, TICKS_PER_MONTH } from './types';
import { PartnerId } from './partners';

/** Ships a boat shed can hold at its berths, at home or building. */
export const BERTHS = 2;
/** What one longship takes: timber for the hull, iron for the rivets, cloth for the sail. */
export const SHIP_COST: Stock = { timber: 24, ore: 6, cloth: 8 };
/** Months of work by a full crew to build one. */
export const SHIP_MONTHS = 4;
/** Months sooner each point of feud brings the next raid on the town, and the fewest months between two raids on it. */
export const FEUD_SOONER = 3;
export const MIN_RAID_GAP = 6;

/** People of the town who are away at sea, and so not at work. */
export const crewAway = (s: GameState): number => s.voyages.reduce((n, v) => (v.phase === 'landing' ? n : n + v.crew), 0);

/** Is the town's route to this partner shut, after a raid on it? */
export const routeClosed = (s: GameState, id: PartnerId): boolean => (s.closed[id] ?? 0) > s.tick;

/** The goods a ship under way is still waiting for: what it needs, what is in, what has come to the shed. */
export function shipNeeds(b: Building): { good: Good; have: number; need: number }[] {
  const got = b.fleet?.got ?? {};
  return (Object.entries(SHIP_COST) as [Good, number][]).map(([good, need]) => ({ good, need, have: Math.min(need, (got[good] ?? 0) + (b.goods[good] ?? 0)) }));
}

/** Does this shed have an empty berth to build for? */
export const wantsShip = (s: GameState, b: Building): boolean => (b.fleet?.ships ?? 0) + s.voyages.filter((x) => x.shed === b.id && x.phase !== 'landing').length < BERTHS;

/** Goods for the next ship still to be carried to the shed: what it needs less what has come, and what a porter is bringing. */
export function shipToFetch(s: GameState, b: Building, good: Good): number {
  const need = shipNeeds(b).find((n) => n.good === good);
  if (!need) return 0;
  const onTheWay = s.walkers.reduce((n, w) => (w.home === b.id && w.role === 'porter' && w.good === good ? n + (w.returning ? w.cargo : 8) : n), 0);
  return need.need - need.have - onTheWay;
}

/** Whole months until a shut route reopens (rounded up), or 0 when it is open. */
export const reopensIn = (s: GameState, id: PartnerId): number => (routeClosed(s, id) ? Math.ceil(((s.closed[id] ?? 0) - s.tick) / TICKS_PER_MONTH) : 0);

/** The routes shut after raids, the soonest to reopen first. */
export const closedRoutes = (s: GameState): { id: PartnerId; months: number }[] =>
  (Object.keys(s.closed) as PartnerId[]).filter((id) => routeClosed(s, id)).map((id) => ({ id, months: reopensIn(s, id) })).sort((a, b) => a.months - b.months);
