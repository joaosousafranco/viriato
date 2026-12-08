import { Stock } from './types';

/** The towns of the world a trade route can be opened to. */
export type PartnerId = 'scallabis' | 'conimbriga' | 'ebora' | 'myrtilis' | 'corduba';

export interface Partner {
  id: PartnerId;
  /** Denarii, once, to open the route. */
  fee: number;
  /** Units of each good a year the town can buy from them, and that they will take from it. */
  sells: Stock;
  buys: Stock;
}

export const PARTNERS: Partner[] = [
  { id: 'scallabis', fee: 150, sells: { olives: 64, grapes: 64 }, buys: { pots: 64, timber: 48 } },
  { id: 'conimbriga', fee: 200, sells: { timber: 80, furniture: 32 }, buys: { pots: 48, oil: 48 } },
  { id: 'ebora', fee: 150, sells: { pots: 32, clay: 64 }, buys: { olives: 48, grapes: 48, furniture: 32 } },
  { id: 'myrtilis', fee: 250, sells: { ore: 64, arms: 24 }, buys: { pots: 48, wine: 48, clay: 48 } },
  { id: 'corduba', fee: 400, sells: { oil: 48, wine: 48 }, buys: { ore: 64, arms: 48, furniture: 48 } },
];

export const partnerById = (id: PartnerId): Partner => PARTNERS.find((p) => p.id === id)!;
