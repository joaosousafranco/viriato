import { CivId } from './civs';
import { Stock } from './types';

/** The towns of the world a trade route can be opened to. */
export type PartnerId = 'scallabis' | 'conimbriga' | 'ebora' | 'myrtilis' | 'corduba' | 'olisipo' | 'gades' | 'portuscale' | 'hispalis' | 'ostia';

export interface Partner {
  id: PartnerId;
  /** The civilization the town belongs to. */
  civ: CivId;
  /** Reached by water: its ships call at docks, where a land town's caravans call at trading posts. */
  sea?: true;
  /** Denarii, once, to open the route. */
  fee: number;
  /** Units of each good a year the town can buy from them, and that they will take from it. */
  sells: Stock;
  buys: Stock;
}

export const PARTNERS: Partner[] = [
  { id: 'scallabis', civ: 'rome', fee: 150, sells: { olives: 64, grapes: 64 }, buys: { pots: 64, timber: 48 } },
  { id: 'conimbriga', civ: 'rome', fee: 200, sells: { timber: 80, furniture: 32 }, buys: { pots: 48, oil: 48 } },
  { id: 'ebora', civ: 'rome', fee: 150, sells: { pots: 32, clay: 64 }, buys: { olives: 48, grapes: 48, furniture: 32 } },
  { id: 'myrtilis', civ: 'rome', fee: 250, sells: { ore: 64, arms: 24 }, buys: { pots: 48, wine: 48, clay: 48 } },
  { id: 'corduba', civ: 'rome', fee: 400, sells: { oil: 48, wine: 48 }, buys: { ore: 64, arms: 48, furniture: 48 } },
  { id: 'olisipo', civ: 'rome', sea: true, fee: 300, sells: { timber: 96, oil: 48 }, buys: { pots: 96, furniture: 48 } },
  { id: 'gades', civ: 'rome', sea: true, fee: 400, sells: { wine: 72, ore: 48 }, buys: { oil: 72, arms: 48, pots: 48 } },
  { id: 'portuscale', civ: 'rome', sea: true, fee: 300, sells: { timber: 96, ore: 64 }, buys: { wine: 72, pots: 72 } },
  { id: 'hispalis', civ: 'rome', fee: 250, sells: { oil: 48, furniture: 48 }, buys: { pots: 64, timber: 48 } },
  // Rome's own harbour, across the sea: it takes the longest voyage and the dearest fee.
  { id: 'ostia', civ: 'rome', sea: true, fee: 600, sells: { furniture: 48, wine: 72 }, buys: { oil: 72, wine: 48, arms: 48 } },
];

export const partnerById = (id: PartnerId): Partner => PARTNERS.find((p) => p.id === id)!;
