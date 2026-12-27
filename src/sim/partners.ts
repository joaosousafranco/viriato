import { CivId } from './civs';
import { Stock } from './types';

/** The towns of the world a trade route can be opened to. */
export type PartnerId = 'scallabis' | 'conimbriga' | 'ebora' | 'myrtilis' | 'corduba' | 'olisipo' | 'gades' | 'portuscale' | 'hispalis' | 'ostia' | NorsePartnerId | WestPartnerId | AndalusPartnerId | ItaliaPartnerId;
/** The `_p` keeps a partner's id apart from the id of the level of the same town. It is never shown. */
export type NorsePartnerId = 'kaupang_p' | 'ribe_p' | 'hedeby_p' | 'birka_p' | 'dyflin_p' | 'aldeigja_p';
/** The lands west over the ocean, found by sailing there: see `Level.west`. */
export type WestPartnerId = 'foroyar' | 'island' | 'graenland' | 'helluland' | 'markland' | 'vinland';
/** The towns of Italy and its sea, for the Italia campaign. */
export type ItaliaPartnerId = 'praeneste' | 'cumae' | 'brundisium' | 'ariminum' | 'massilia' | 'carthago';
export type AndalusPartnerId = 'ishbiliya' | 'ushbuna' | 'qadis' | 'qurtuba';

export interface Partner {
  id: PartnerId;
  /** The civilization the town belongs to. */
  civ: CivId;
  /** Reached by water: its ships call at docks, where a land town's caravans call at trading posts. */
  sea?: true;
  /** A land nobody trades with until it is known. It is a neighbour to live beside: it cannot be raided. */
  unfound?: true;
  /** Denarii or silver, once, to open the route. */
  fee: number;
  /** Units of each good a year the town can buy from them, and that they will take from it. */
  sells: Stock;
  buys: Stock;
  /** People they sell to the town and buy from it each year, and the price of one. Only where the civilization has slavery. */
  slaves?: { sells: number; buys: number; price: number };
}

export const PARTNERS: Partner[] = [
  { id: 'scallabis', civ: 'rome', fee: 150, sells: { olives: 64, grapes: 64 }, buys: { pots: 64, timber: 48 } },
  { id: 'conimbriga', civ: 'rome', fee: 200, sells: { timber: 80, furniture: 32 }, buys: { pots: 48, oil: 48 } },
  { id: 'ebora', civ: 'rome', fee: 150, sells: { pots: 32, clay: 64 }, buys: { olives: 48, grapes: 48, furniture: 32 } },
  { id: 'myrtilis', civ: 'rome', fee: 250, sells: { ore: 64, arms: 24 }, buys: { pots: 48, wine: 48, clay: 48 }, slaves: { sells: 16, buys: 0, price: 110 } },
  { id: 'corduba', civ: 'rome', fee: 400, sells: { oil: 48, wine: 48 }, buys: { ore: 64, arms: 48, furniture: 48 }, slaves: { sells: 12, buys: 12, price: 120 } },
  { id: 'olisipo', civ: 'rome', sea: true, fee: 300, sells: { timber: 96, oil: 48 }, buys: { pots: 96, furniture: 48 } },
  { id: 'gades', civ: 'rome', sea: true, fee: 400, sells: { wine: 72, ore: 48 }, buys: { oil: 72, arms: 48, pots: 48 } },
  { id: 'portuscale', civ: 'rome', sea: true, fee: 300, sells: { timber: 96, ore: 64 }, buys: { wine: 72, pots: 72 } },
  { id: 'hispalis', civ: 'rome', fee: 250, sells: { oil: 48, furniture: 48 }, buys: { pots: 64, timber: 48 }, slaves: { sells: 12, buys: 8, price: 115 } },
  // Rome's own harbour, across the sea: it takes the longest voyage and the dearest fee.
  { id: 'ostia', civ: 'rome', sea: true, fee: 600, sells: { furniture: 48, wine: 72 }, buys: { oil: 72, wine: 48, arms: 48 } },
  // The towns of Italy and its sea. They trade Rome's goods only. Numbers are first estimates, set by the ten-year runs of the Italia levels.
  { id: 'praeneste', civ: 'italia', fee: 150, sells: { clay: 64, timber: 64 }, buys: { olives: 48, grapes: 48, pots: 32 } },
  { id: 'cumae', civ: 'italia', fee: 250, sells: { wine: 56, oil: 40, olives: 48, grapes: 48 }, buys: { pots: 48, timber: 48, ore: 32 } },
  { id: 'brundisium', civ: 'italia', sea: true, fee: 350, sells: { oil: 64, olives: 48 }, buys: { wine: 56, furniture: 40, arms: 32 } },
  { id: 'ariminum', civ: 'italia', fee: 300, sells: { ore: 64, arms: 32 }, buys: { wine: 48, oil: 48, pots: 48 } },
  // The Greek ally on the Gallic coast, and Rome's great enemy across the sea.
  { id: 'massilia', civ: 'italia', sea: true, fee: 400, sells: { furniture: 40, wine: 64 }, buys: { oil: 64, timber: 64, ore: 32 } },
  { id: 'carthago', civ: 'italia', sea: true, fee: 600, sells: { furniture: 48, olives: 64 }, buys: { wine: 64, oil: 56, arms: 48 } },
  // The Norse trading towns. Silver, glass beads, furs, amber and walrus ivory come only from them (import only on purpose); stockfish goes to Kaupang and Dyflin; numbers are first guesses, set by the ten-year Fjord run.
  { id: 'kaupang_p', civ: 'norse', fee: 250, sells: { ore: 48, furs: 48, ivory: 24 }, buys: { cloth: 32, ware: 32, wool: 32, stockfish: 32 } },
  { id: 'ribe_p', civ: 'norse', sea: true, fee: 300, sells: { silver: 32, beads: 32 }, buys: { mead: 32, wool: 48, ware: 32 } },
  { id: 'hedeby_p', civ: 'norse', sea: true, fee: 400, sells: { silver: 48, beads: 32, amber: 24 }, buys: { cloth: 48, brooches: 32, mead: 32 }, slaves: { sells: 12, buys: 0, price: 115 } },
  { id: 'birka_p', civ: 'norse', sea: true, fee: 450, sells: { furs: 80, silver: 32, amber: 32 }, buys: { arms: 48, cloth: 48 }, slaves: { sells: 0, buys: 12, price: 120 } },
  { id: 'dyflin_p', civ: 'norse', sea: true, fee: 500, sells: { silver: 48, cloth: 32, ivory: 24 }, buys: { arms: 32, brooches: 32, stockfish: 32 }, slaves: { sells: 16, buys: 0, price: 110 } },
  // The furthest northern route: Staraya Ladoga on the Volkhov, where the river road east begins. Eastern silver comes in; furs, amber, ivory and blades go out. It trades no people. First estimates.
  { id: 'aldeigja_p', civ: 'norse', sea: true, fee: 550, sells: { silver: 64, beads: 24 }, buys: { furs: 64, amber: 32, ivory: 24, arms: 32 } },
  // The towns of al-Andalus, which the Norse reach on the coast levels.
  { id: 'ishbiliya', civ: 'andalus', sea: true, fee: 400, sells: { cloth: 48, beads: 32 }, buys: { furs: 48, amber: 32, ore: 48 } },
  { id: 'ushbuna', civ: 'andalus', sea: true, fee: 350, sells: { ivory: 24, silver: 32 }, buys: { timber: 64, furs: 32 } },
  { id: 'qadis', civ: 'andalus', sea: true, fee: 450, sells: { silver: 48, beads: 32 }, buys: { arms: 32, amber: 24 } },
  { id: 'qurtuba', civ: 'andalus', fee: 550, sells: { ivory: 32, cloth: 48, silver: 48 }, buys: { arms: 48, furs: 48, amber: 32 } },
  // The western lands, in the order a voyage can find them. First estimates.
  { id: 'foroyar', civ: 'norse', sea: true, unfound: true, fee: 100, sells: { wool: 64 }, buys: { timber: 48 } },
  { id: 'island', civ: 'norse', sea: true, unfound: true, fee: 150, sells: { wool: 64, stockfish: 48 }, buys: { timber: 64, ware: 32 } },
  { id: 'graenland', civ: 'norse', sea: true, unfound: true, fee: 200, sells: { ivory: 48, furs: 32 }, buys: { timber: 64, ore: 48 } },
  { id: 'helluland', civ: 'norse', sea: true, unfound: true, fee: 100, sells: { ivory: 48, furs: 32 }, buys: { ware: 32 } },
  { id: 'markland', civ: 'norse', sea: true, unfound: true, fee: 100, sells: { timber: 96 }, buys: { ware: 32 } },
  { id: 'vinland', civ: 'norse', sea: true, unfound: true, fee: 200, sells: { furs: 64, timber: 64 }, buys: { cloth: 64 } },
];

export const partnerById = (id: PartnerId): Partner => PARTNERS.find((p) => p.id === id)!;
