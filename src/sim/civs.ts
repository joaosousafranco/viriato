import { CONSUMES, Good, NORSE_GOODS, HOUSE_SLOTS, HouseSlot, KINDS, Kind, LevelId, PRODUCES, ROMAN_GOODS } from './types';
import type { GameState } from './types';

/** The civilizations of the game. Rome and the Norse can be played; al-Andalus only trades and raids. */
export type CivId = 'rome' | 'norse' | 'andalus' | 'italia';

/** Years as integers, negative before Christ; there is no year 0. */
export interface Span {
  from: number;
  to: number;
}

export interface Civ extends Span {
  id: CivId;
  /** What it can build. A shared kind, such as a road, may be listed by several civilizations. */
  kinds: readonly Kind[];
  /** The goods it makes, trades and asks for; `goodsOf` and `houseGoodsOf` read it. What it can build is decided by `kinds`, via `offers`. */
  goods: readonly Good[];
  /** What each role kind makes: food for the granaries, or a good. Rome's is the `PRODUCES` table. */
  makes: Partial<Record<Kind, Good | 'food'>>;
  /** The material each workshop turns into its product, one for one. Rome's is the `CONSUMES` table. */
  uses: Partial<Record<Kind, Good>>;
  /** The goods that fill the house slots for levels 5 to 8, in order. Empty when the civilization has none. */
  houseGoods: readonly Good[];
  /** The folder under public/ that holds its models. */
  art: string;
  /** Whether a new game can be started as this civilization (al-Andalus only trades and raids). */
  playable: boolean;
  /** The only level a new game of this civilization may start on; null when it cannot be played. */
  first: LevelId | null;
  /** Whether baths need water piped from a reservoir (Rome) or heat their own stones (the Norse). */
  pipedBaths: boolean;
  /** 0xRRGGBB multiplied into Rome's models while this civilization has no art of its own. Rome is white: unchanged. */
  tint: number;
  /** The civilization whose people these are kin of: they share its buildings and goods, trade freely and never raid each other. */
  kin?: CivId;
  /** A new game of this civilization may start on `first` only once this level has been won. */
  opensAfter?: LevelId;
}

/**
 * The Norse reuse Rome's kinds as roles (docs/scope/adr-vikings-kinds.md). Their names live in `textOf('norse')`:
 * house 0-8 pit house to hall farmstead, farm barley field, fishery fishing hut, granary storehouse, warehouse store barn,
 * pigfarm byre, mine bog-iron pit, lumberyard timber camp, smithy smithy, shrine holy grove, temple hof, curia Thing stead,
 * forum steward's hall, prefecture watchman, engineer wright, clinic healer, baths bathhouse, barber comb-maker,
 * school rune master, library saga teller, theatre skald's hall, amphitheatre games field, circus horse-fight ground,
 * garden herb garden, statue rune stone, arch picture stone, plaza paved yard, dock jetty, tradepost trading post,
 * wall palisade, gate gatehouse, tower watchtower, fort ring fort.
 * claypit soapstone quarry, pottery stone carver, olivegrove sheepfold, oilpress loom house, vineyard bee yard, winery mead brewery,
 * carpenter silversmith, fishrack fish-drying rack (a raw maker of stockfish beside water, like the quarry): their goods and recipes are in `makes` and `uses` below.
 */
const NORSE_KINDS: Kind[] = [
  'road', 'roadblock', 'bridge', 'house', 'well', 'farm', 'granary', 'market', 'prefecture', 'shrine', 'forum', 'baths', 'clinic', 'school', 'theatre', 'garden',
  'amphitheatre', 'library', 'barber', 'temple', 'statue', 'plaza', 'pigfarm', 'fishery', 'lumberyard', 'mine', 'smithy', 'warehouse', 'tradepost', 'dock',
  'circus', 'curia', 'engineer', 'arch', 'wall', 'gate', 'tower', 'fort',
  'olivegrove', 'vineyard', 'claypit', 'pottery', 'oilpress', 'winery', 'carpenter', 'fishrack', 'boatshed', 'jarlshall',
];

/** Wool from the sheepfold, cloth from the loom; honey from the bee yard, mead from honey alone; soapstone to ware; bog iron straight to iron. */
const NORSE_MAKES: Civ['makes'] = {
  farm: 'food', pigfarm: 'food', fishery: 'food',
  olivegrove: 'wool', oilpress: 'cloth', vineyard: 'honey', winery: 'mead', claypit: 'soapstone', fishrack: 'stockfish', pottery: 'ware', carpenter: 'brooches',
  lumberyard: 'timber', mine: 'ore', smithy: 'arms',
};
const NORSE_USES: Civ['uses'] = { oilpress: 'wool', winery: 'honey', pottery: 'soapstone', carpenter: 'silver', smithy: 'ore' };
/** What al-Andalus deals in with the Norse. It never makes anything in a town of the player's. */
const ANDALUS_GOODS: Good[] = ['cloth', 'silver', 'beads', 'ivory', 'furs', 'amber', 'ore', 'timber', 'arms'];

// From the Romans landing in Hispania to the Suebi, Vandals and Alans crossing the Pyrenees.
const ROME: Civ = { id: 'rome', from: -218, to: 409, kinds: (Object.keys(KINDS) as Kind[]).filter((k) => k !== 'fishrack' && k !== 'boatshed' && k !== 'jarlshall'), goods: ROMAN_GOODS, makes: PRODUCES, uses: CONSUMES, houseGoods: ['pots', 'oil', 'furniture', 'wine'], art: 'models', playable: true, first: 'valley', pipedBaths: true, tint: 0xffffff };

export const CIVS: Civ[] = [
  ROME,
  // Italy under Rome, from the huts on the Palatine to the fall of the western empire: Rome's own wars. Kin of Rome: its buildings, goods and models are the same.
  { id: 'italia', from: -753, to: 476, kinds: ROME.kinds, goods: ROME.goods, makes: ROME.makes, uses: ROME.uses, houseGoods: ROME.houseGoods, art: ROME.art, playable: true, first: 'palatium', pipedBaths: true, tint: 0xffffff, kin: 'rome', opensAfter: 'valley' },
  // From Lindisfarne to Stamford Bridge. Until their own goods arrive they hold only what Rome's land also gives.
  { id: 'norse', from: 793, to: 1066, kinds: NORSE_KINDS, goods: [...NORSE_GOODS, 'timber', 'ore', 'arms'], makes: NORSE_MAKES, uses: NORSE_USES, houseGoods: ['ware', 'cloth', 'mead', 'brooches'], art: 'models/norse', playable: true, first: 'fjord', pipedBaths: false, tint: 0xc4cfdc },
  // Al-Andalus, from the crossing at Gibraltar to the fall of the caliphate: a neighbour to trade with and be raided by, never played.
  { id: 'andalus', from: 711, to: 1031, kinds: [], goods: ANDALUS_GOODS, makes: {}, uses: {}, houseGoods: [], art: 'models/andalus', playable: false, first: null, pipedBaths: true, tint: 0xffffff },
];

/** The civilizations a new game can start as. */
export const playableCivs = (roster: readonly Civ[] = CIVS): Civ[] => roster.filter((c) => c.playable);

/** What a role kind makes in this civilization. */
export const makesIn = (civ: CivId, k: Kind): Good | 'food' | undefined => civById(civ).makes[k];
/** The material a workshop of this role uses in this civilization. */
export const usesIn = (civ: CivId, k: Kind): Good | undefined => civById(civ).uses[k];
/** The good that fills a house slot in this civilization, or undefined when it has none. */
export const houseGoodOf = (civ: CivId, slot: HouseSlot): Good | undefined => civById(civ).houseGoods[HOUSE_SLOTS.indexOf(slot)];
/** The house goods a civilization has, lowest level first. */
export const houseGoodsOf = (civ: CivId): Good[] => HOUSE_SLOTS.map((s) => houseGoodOf(civ, s)).filter((g): g is Good => g !== undefined);
/** The goods a town may hold, make and trade: its civilization's own. */
export const goodsOf = (s: Pick<GameState, 'civ'>): readonly Good[] => civById(s.civ).goods;

export const civById = (id: CivId): Civ => CIVS.find((c) => c.id === id) ?? CIVS[0];
export const isCivId = (v: unknown): v is CivId => CIVS.some((c) => c.id === v);

export const overlaps = (a: Span, b: Span): boolean => a.from <= b.to && b.from <= a.to;

/** The other civilizations alive at some time in this one's span. */
export const contemporaries = (c: Civ, roster: readonly Civ[] = CIVS): Civ[] => roster.filter((o) => o.id !== c.id && overlaps(c, o));

/** How two civilizations deal with each other. */
export interface Relation {
  trade: boolean;
  /** Whether one may send raiders against the other. */
  raids: boolean;
  /** Favour gained (or lost, if negative) each time a route is opened to the other's town. */
  favourPerRoute: number;
}

/** Favour lost by dealing with a civilization other than your own. */
export const FOREIGN_ROUTE_FAVOUR = -2;

/** Null when they never lived at the same time. */
export function relation(a: Civ, b: Civ): Relation | null {
  if (a.id === b.id) return { trade: true, raids: false, favourPerRoute: 0 };
  if (a.kin === b.id || b.kin === a.id || (a.kin && a.kin === b.kin)) return { trade: true, raids: false, favourPerRoute: 0 };
  if (!overlaps(a, b)) return null;
  return { trade: true, raids: true, favourPerRoute: FOREIGN_ROUTE_FAVOUR };
}
