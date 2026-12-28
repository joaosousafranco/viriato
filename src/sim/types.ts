import type { Books } from './ledger';
import type { CivId } from './civs';
import type { RaceDays } from './races';
import type { Campaign, HillfortId, Stance } from './hillforts';
import type { PartnerId, WestPartnerId } from './partners';

/** Every map is this many tiles each way. */
export const MAP_SIZE = 90;
/** Each level's own land, 60 by 60, lies somewhere inside it: its generator speaks in those coordinates. */
export const CORE_SIZE = 60;
export const TICKS_PER_DAY = 10; // 1x speed = 10 ticks per second
export const DAYS_PER_MONTH = 16;
export const TICKS_PER_MONTH = TICKS_PER_DAY * DAYS_PER_MONTH;
export const LOSE_FUNDS = -500;
/** Viriato's favour in a new town, 0..100. */
export const FAVOUR_START = 50;
/** What each tax step multiplies the tax due by: Light, Fair (the default), Heavy, Crushing. */
export const TAX_STEPS = [0.5, 1, 1.5, 2];
/** What each wage step multiplies every crew's pay by: Low, Standard (the default), Generous. */
export const WAGE_STEPS = [0.8, 1, 1.25];
/** The share of the people who work, by wage step: better pay brings more hands. */
export const WORKER_SHARES = [0.4, 0.45, 0.5];
/** Below this many people no pressure is felt: no one leaves (later: no god is angry, no sickness spreads). */
export const PRESSURE_MIN_POP = 150;
/** The four gods of the Lusitanians, each with a domain. A shrine or temple is dedicated to one. */
export const GODS = ['ataegina', 'nabia', 'bandua', 'endovelicus'] as const;
export type God = (typeof GODS)[number];
export const DEFAULT_TAX = 1;
export const DEFAULT_WAGES = 1;
/** No raiders trouble a town in its first two years. */
/** The most forts a town may keep. */
export const MAX_FORTS = 4;
export const FIRST_RAID = TICKS_PER_MONTH * 24;
export const HOUSE_CAPACITY = [0, 5, 9, 15, 22, 30, 40, 50, 60];
export const MAX_HOUSE_LEVEL = 8;

/** The places a town can be founded. Their maps and rules are in `levels.ts`. */
export type LevelId = 'valley' | 'estuary' | 'plain' | 'mountain' | 'mirobriga' | 'balsa' | 'vipasca' | 'aeminium' | 'bracara' | 'emerita' | 'fjord' | 'ribe' | 'kaupang' | 'hedeby' | 'birka' | 'dyflin' | 'jorvik' | 'tagus' | 'qabtil' | 'brattahlid' | ItaliaLevelId;
/** The ten levels of the Italia campaign. */
export type ItaliaLevelId = 'palatium' | 'tusculum' | 'veii' | 'capua' | 'bovianum' | 'tarentum' | 'syracusae' | 'canusium' | 'aquileia' | 'roma';
/** How hard the game is overall, whatever the level. */
export type Difficulty = 'gentle' | 'normal' | 'hard';

export type Tile = 0 | 1 | 2 | 3 | 4;
export const T = { grass: 0, fertile: 1, water: 2, forest: 3, rock: 4 } as const;

export type Kind =
  | 'road'
  | 'house'
  | 'well'
  | 'farm'
  | 'granary'
  | 'market'
  | 'prefecture'
  | 'shrine'
  | 'forum'
  | 'baths'
  | 'clinic'
  | 'school'
  | 'theatre'
  | 'garden'
  | 'amphitheatre'
  | 'library'
  | 'barber'
  | 'temple'
  | 'fountain'
  | 'statue'
  | 'plaza'
  | 'roadblock'
  | 'orchard'
  | 'pigfarm'
  | 'fishery'
  | 'olivegrove'
  | 'vineyard'
  | 'claypit'
  | 'fishrack'
  | 'lumberyard'
  | 'mine'
  | 'pottery'
  | 'oilpress'
  | 'winery'
  | 'carpenter'
  | 'smithy'
  | 'warehouse'
  | 'tradepost'
  | 'dock'
  | 'reservoir'
  | 'aqueduct'
  | 'circus'
  | 'curia'
  | 'engineer'
  | 'arch'
  | 'bridge'
  | 'wall'
  | 'gate'
  | 'tower'
  | 'fort'
  | 'cryptoporticus'
  | 'greattheatre'
  | 'jarlshall'
  | 'boatshed';

/** Things made, stored and traded. Food is counted apart, in the granaries. */
export type Good = 'clay' | 'pots' | 'olives' | 'oil' | 'grapes' | 'wine' | 'timber' | 'furniture' | 'ore' | 'arms' | NorseGood;
/** The goods only the Norse make or trade. Rome's are never among them. */
export type NorseGood = 'soapstone' | 'ware' | 'wool' | 'cloth' | 'honey' | 'mead' | 'silver' | 'brooches' | 'stockfish' | 'furs' | 'amber' | 'ivory' | 'beads';
export const NORSE_GOODS: NorseGood[] = ['soapstone', 'ware', 'wool', 'cloth', 'honey', 'mead', 'silver', 'brooches', 'stockfish', 'furs', 'amber', 'ivory', 'beads'];
/** Rome's goods, in the order its warehouses list them. */
export const ROMAN_GOODS: Good[] = ['clay', 'pots', 'olives', 'oil', 'grapes', 'wine', 'timber', 'furniture', 'ore', 'arms'];
/** Every good of every civilization. */
export const GOODS: Good[] = [...ROMAN_GOODS, ...NORSE_GOODS];
/** The four goods a house asks for from level 5 up. Each civilization fills the slots with its own goods (see `Civ.houseGoods`). */
export const HOUSE_SLOTS = ['goods5', 'goods6', 'goods7', 'goods8'] as const;
export type HouseSlot = (typeof HOUSE_SLOTS)[number];
/** What a caravan pays for one unit. Imports cost half as much again. */
export const PRICES: Record<Good, number> = { clay: 2, pots: 5, olives: 2, oil: 6, grapes: 2, wine: 7, timber: 2, furniture: 6, ore: 4, arms: 9, soapstone: 2, ware: 5, wool: 2, cloth: 6, honey: 2, mead: 7, silver: 5, brooches: 9, stockfish: 4, furs: 7, amber: 8, ivory: 9, beads: 5 };
export type Stock = Partial<Record<Good, number>>;

export interface KindDef {
  size: number;
  cost: number;
  workers: number;
  wage: number; // denarii per month with a full crew
}

export const KINDS: Record<Kind, KindDef> = {
  road: { size: 1, cost: 4, workers: 0, wage: 0 },
  house: { size: 1, cost: 10, workers: 0, wage: 0 },
  well: { size: 1, cost: 30, workers: 0, wage: 0 },
  farm: { size: 3, cost: 80, workers: 8, wage: 10 },
  granary: { size: 3, cost: 120, workers: 6, wage: 8 },
  market: { size: 2, cost: 60, workers: 5, wage: 7 },
  prefecture: { size: 1, cost: 40, workers: 4, wage: 6 },
  shrine: { size: 2, cost: 70, workers: 2, wage: 4 },
  forum: { size: 2, cost: 100, workers: 4, wage: 6 },
  baths: { size: 2, cost: 150, workers: 6, wage: 8 },
  clinic: { size: 1, cost: 60, workers: 3, wage: 5 },
  school: { size: 2, cost: 90, workers: 4, wage: 6 },
  theatre: { size: 3, cost: 200, workers: 6, wage: 8 },
  garden: { size: 1, cost: 12, workers: 0, wage: 0 },
  amphitheatre: { size: 3, cost: 300, workers: 8, wage: 10 },
  library: { size: 2, cost: 140, workers: 4, wage: 6 },
  barber: { size: 1, cost: 50, workers: 2, wage: 4 },
  temple: { size: 3, cost: 260, workers: 6, wage: 8 },
  fountain: { size: 1, cost: 50, workers: 0, wage: 0 },
  statue: { size: 1, cost: 40, workers: 0, wage: 0 },
  plaza: { size: 1, cost: 8, workers: 0, wage: 0 },
  // Not a building: a marker on a road tile that patrolling walkers will not pass.
  roadblock: { size: 1, cost: 10, workers: 0, wage: 0 },
  orchard: { size: 3, cost: 70, workers: 6, wage: 8 },
  pigfarm: { size: 3, cost: 90, workers: 6, wage: 8 },
  fishery: { size: 2, cost: 80, workers: 5, wage: 7 },
  olivegrove: { size: 3, cost: 80, workers: 6, wage: 8 },
  vineyard: { size: 3, cost: 80, workers: 6, wage: 8 },
  claypit: { size: 2, cost: 60, workers: 5, wage: 7 },
  // The Norse fish-drying rack. Rome has none: it is left out of Rome's kinds.
  fishrack: { size: 2, cost: 60, workers: 4, wage: 6 },
  lumberyard: { size: 2, cost: 60, workers: 5, wage: 7 },
  mine: { size: 2, cost: 120, workers: 8, wage: 10 },
  pottery: { size: 2, cost: 80, workers: 5, wage: 7 },
  oilpress: { size: 2, cost: 90, workers: 5, wage: 7 },
  winery: { size: 2, cost: 90, workers: 5, wage: 7 },
  carpenter: { size: 2, cost: 80, workers: 5, wage: 7 },
  smithy: { size: 2, cost: 100, workers: 5, wage: 7 },
  warehouse: { size: 3, cost: 110, workers: 6, wage: 8 },
  tradepost: { size: 3, cost: 180, workers: 6, wage: 8 },
  dock: { size: 3, cost: 280, workers: 8, wage: 8 },
  reservoir: { size: 3, cost: 120, workers: 0, wage: 0 },
  // Laid tile by tile like a road; it may cross one.
  aqueduct: { size: 1, cost: 8, workers: 0, wage: 0 },
  circus: { size: 5, cost: 600, workers: 12, wage: 14 },
  curia: { size: 3, cost: 350, workers: 8, wage: 10 },
  engineer: { size: 1, cost: 40, workers: 3, wage: 5 },
  arch: { size: 2, cost: 300, workers: 0, wage: 0 },
  // A stretch of road over water.
  bridge: { size: 1, cost: 30, workers: 0, wage: 0 },
  wall: { size: 1, cost: 12, workers: 0, wage: 0 },
  // A wall across a road that lets the townsfolk through.
  gate: { size: 1, cost: 60, workers: 0, wage: 0 },
  tower: { size: 2, cost: 120, workers: 4, wage: 6 },
  fort: { size: 3, cost: 300, workers: 10, wage: 12 },
  // Great works: the price here is only the site; each stage is paid for in `WORKS`.
  cryptoporticus: { size: 3, cost: 150, workers: 8, wage: 8 },
  greattheatre: { size: 5, cost: 300, workers: 14, wage: 12 },
  // The Norse great work: a long hall for the jarl's feasts, one to a town.
  jarlshall: { size: 5, cost: 280, workers: 12, wage: 10 },
  // The Norse build longships here: it stands on the shore with a berth for each ship.
  boatshed: { size: 3, cost: 260, workers: 8, wage: 8 },
};

/** The monuments built in stages, one of each to a town: two Roman and one Norse. */
export type WorkKind = 'cryptoporticus' | 'greattheatre' | 'jarlshall';

/** One stage of a great work: paid for when it starts, then goods carried from the warehouses and time with a crew. */
export interface Stage {
  money: number;
  goods: Stock;
  /** Months of work by a full crew. */
  months: number;
  /** Workers for full speed; fewer slow it down. */
  crew: number;
}

/** What each work takes, stage by stage: foundations, walls, vaults or seating, and the finish. */
export const WORKS: Record<WorkKind, Stage[]> = {
  // Aeminium's vaulted terrace under the forum
  cryptoporticus: [
    { money: 100, goods: { timber: 16, clay: 16 }, months: 3, crew: 6 },
    { money: 150, goods: { clay: 32, timber: 16 }, months: 4, crew: 8 },
    { money: 200, goods: { clay: 32, timber: 24, ore: 8 }, months: 5, crew: 8 },
    { money: 150, goods: { clay: 16, timber: 16, ore: 8 }, months: 3, crew: 8 },
  ],
  // Emerita's theatre, the largest in the province
  greattheatre: [
    { money: 300, goods: { timber: 32, clay: 32 }, months: 5, crew: 10 },
    { money: 450, goods: { clay: 64, timber: 32 }, months: 7, crew: 12 },
    { money: 600, goods: { clay: 64, timber: 48, ore: 16 }, months: 8, crew: 14 },
    { money: 450, goods: { clay: 32, timber: 32, ore: 16 }, months: 5, crew: 14 },
  ],
  // The jarl's hall: foundations, posts and walls, the roof with its hangings, and the feast that opens it
  jarlshall: [
    { money: 260, goods: { timber: 32, ore: 8 }, months: 5, crew: 8 },
    { money: 360, goods: { timber: 64 }, months: 6, crew: 10 },
    { money: 480, goods: { timber: 48, cloth: 16, ore: 16 }, months: 7, crew: 12 },
    { money: 360, goods: { brooches: 12, mead: 24 }, months: 4, crew: 12 },
  ],
};
export const isWorkKind = (k: Kind): k is WorkKind => k in WORKS;

/** Kinds that leave no building behind: tiles of road, pipe or wall, and markers set on a road. */
export const TILE_KINDS: Kind[] = ['road', 'roadblock', 'aqueduct', 'bridge', 'wall', 'gate'];

/** What each working building makes: food for the granaries, or a good. */
export const PRODUCES: Partial<Record<Kind, Good | 'food'>> = {
  farm: 'food',
  orchard: 'food',
  pigfarm: 'food',
  fishery: 'food',
  claypit: 'clay',
  olivegrove: 'olives',
  vineyard: 'grapes',
  lumberyard: 'timber',
  mine: 'ore',
  pottery: 'pots',
  oilpress: 'oil',
  winery: 'wine',
  carpenter: 'furniture',
  smithy: 'arms',
};
/** The material a workshop turns into its product, one for one. */
export const CONSUMES: Partial<Record<Kind, Good>> = { pottery: 'clay', oilpress: 'olives', winery: 'grapes', carpenter: 'timber', smithy: 'ore' };
/** Ground a kind must stand on or beside. */
export const SITE: Partial<Record<Kind, 'fertile' | 'water' | 'forest' | 'rock' | 'sea'>> = {
  farm: 'fertile',
  orchard: 'fertile',
  olivegrove: 'fertile',
  vineyard: 'fertile',
  fishery: 'water',
  fishrack: 'water',
  dock: 'sea',
  boatshed: 'sea',
  lumberyard: 'forest',
  mine: 'rock',
};

/** Things that only stand there: no crew, no fire. */
export const PASSIVE: Kind[] = ['well', 'garden', 'fountain', 'statue', 'plaza', 'reservoir', 'arch'];

/** How much each kind adds to (or takes from) the surroundings of houses within its radius. */
export const APPEAL: Partial<Record<Kind, { value: number; radius: number }>> = {
  garden: { value: 2, radius: 3 },
  statue: { value: 3, radius: 3 },
  plaza: { value: 1, radius: 2 },
  fountain: { value: 1, radius: 3 },
  temple: { value: 3, radius: 4 },
  theatre: { value: 1, radius: 3 },
  library: { value: 1, radius: 3 },
  granary: { value: -2, radius: 2 },
  arch: { value: 5, radius: 5 },
  curia: { value: 2, radius: 4 },
  circus: { value: 1, radius: 3 },
  warehouse: { value: -2, radius: 2 },
  claypit: { value: -2, radius: 2 },
  mine: { value: -3, radius: 3 },
  smithy: { value: -2, radius: 2 },
  pigfarm: { value: -2, radius: 3 },
  lumberyard: { value: -1, radius: 2 },
  fort: { value: -2, radius: 2 },
  // the monuments lift the whole quarter once they are finished. Appeal belongs to the building itself,
  // so it needs no crew (see `appealScan`); their culture and plays do need one (ratings.ts, works.ts)
  cryptoporticus: { value: 4, radius: 6 },
  greattheatre: { value: 5, radius: 8 },
  jarlshall: { value: 5, radius: 8 },
};

/** Value stored in `occ` for a road tile. Building ids are positive. */
export const ROAD = -1;
/** An aqueduct tile on open ground. Where one crosses a road, `occ` stays ROAD. */
export const PIPE = -2;
export const WALL = -3;

export interface Building {
  id: number;
  kind: Kind;
  x: number;
  y: number;
  level: number; // houses 0..8 (0 = vacant plot); others 1
  pop: number; // houses only
  food: number; // house larder / granary and market stock / what a farm or workshop has ready to cart away
  water: number; // service timers, ticks remaining. Also: a full reservoir, a fountain or baths with piped water
  shrine: number;
  baths: number;
  health: number;
  school: number;
  fun: number;
  games: number;
  books: number;
  groom: number;
  races: number;
  wear: number; // 0..100: an engineer sets it back. Only large buildings fall down for it
  burn: number; // ticks left alight before it falls; 0 when not on fire
  goods: Stock; // workshop materials, warehouse and market stock, a house's belongings, a fort's arms
  fire: number; // 0..100 risk
  cooldown: number; // ticks until next walker
  staffed: boolean; // has at least one worker
  workers: number; // people working here now, up to the kind's full crew
  progress: number; // houses: ticks towards evolving (+) or devolving (-)
  incoming: number; // houses: settlers on their way
  tax: number; // houses: uncollected tax
  /** Shrines and temples: the god they are dedicated to. */
  temple?: { god: God };
  /** Houses: which gods' priests called in the last three months, a byte of bits a month, newest in the low byte. */
  faith?: number;
  /** Farms and fisheries: the tick until which an angry god has stopped the work. */
  blight?: number;
  /** Houses: sickness risk, 0..100, and the tick until which a house that fell sick cannot evolve, and the tick its risk first reached the warning (it cannot fall sick for three months after). Absent while there is nothing to record. */
  sick?: { risk: number; until: number; warnAt?: number };
  /**
   * A great work still being built. `stage` counts the stages finished, `started` says the next one is under way,
   * `got` is what has been delivered for it and `worked` the ticks of work done on it. Absent once finished,
   * and on every ordinary building.
   */
  build?: { stage: number; got: Stock; worked: number; started: boolean };
  /** A farm or workshop holding a full load that no granary, workshop, fort or warehouse on its road will take. Set and cleared each time it tries to ship; not saved as a rule, absent means not stalled. */
  stalled?: boolean;
  /** With `stalled`: no staffed warehouse (granary, for food) is within reach at all, as against stores that are full. Absent means the stores are full. */
  noStore?: boolean;
  /** How many of `workers` are enslaved people from the town's pool. Absent means none. */
  enslaved?: number;
  /** A boat shed: the longships lying at its berths, what has come for the next one and the ticks of work done on it. Absent means none. */
  fleet?: { ships: number; got: Stock; worked: number };
}

export type WalkerRole = 'settler' | 'homeless' | 'cart' | 'buyer' | 'seller' | 'prefect' | 'priest' | 'taxman' | 'attendant' | 'doctor' | 'teacher' | 'actor' | 'gladiator' | 'librarian' | 'barber' | 'charioteer' | 'engineer' | 'soldier' | 'porter' | 'caravan' | 'envoy' | 'bought' | 'fleeing';

export interface Walker {
  id: number;
  role: WalkerRole;
  home: number; // building id
  target: number; // building id being walked to, 0 if none
  x: number; // tile coords, fractional
  y: number;
  path: number[]; // remaining tile indices (y * MAP_SIZE + x)
  cargo: number;
  good?: Good; // what the cargo is, when it is not food or people
  steps: number; // roaming steps left
  prev: number; // previous tile index while roaming
  returning: boolean;
  seen?: number[]; // road tiles already walked on this round, so a patrol tries new streets first
  work?: number; // ticks left standing at a job: dousing a fire, mending a building
  site?: number; // the building being worked on, or run to
  mend?: number; // the wall or gate tile an engineer stands to mend
  partner?: PartnerId; // the town a caravan comes from
  leaving?: boolean; // homeless people driven out: they make for the edge of the map, not for another house
}

/** A building that was lost: what it was, where it stood and how it went. */
export interface Ruin {
  kind: Kind;
  x: number;
  y: number;
  cause: 'fire' | 'collapse' | 'raid' | 'demolished';
  tick: number;
}

/** Patrols a road blocker can be told to let through, and the walkers each covers. */
export const PASS_GROUPS = {
  market: ['seller'],
  order: ['prefect', 'engineer', 'soldier'],
  taxes: ['taxman'],
  faith: ['priest'],
  health: ['doctor', 'attendant', 'barber'],
  learning: ['teacher', 'librarian'],
  shows: ['actor', 'gladiator', 'charioteer'],
} as const satisfies Record<string, readonly WalkerRole[]>;
export type PassGroup = keyof typeof PASS_GROUPS;

export type News =
  | 'shipsBlocked' | 'sailed' | 'voyageHome' | 'voyageLost' | 'shipLostAtHome' | 'raidedRoute'
  | `opened:${number}`
  | 'ablaze' | 'doused' | 'fire' | 'collapse' | 'raid' | 'sacked' | 'repelled' | 'breach'
  | 'request' | 'requestSoon' | 'requestLate' | 'requestLost' | 'requestSent' | 'displeased' | 'wrath' | 'calmed' | 'warband'
  | 'threeYears' | 'oneYear' | 'heldOut' | 'leaving' | 'fellSick' | 'standardLost' | 'cohortScattered' | 'cohortUnstaffed' | 'stageDone' | 'workDone' | 'enslavedWarn' | 'captives' | 'revolt' | 'flight'
  | `thralls:${number}` | `found:${WestPartnerId}` | 'hillfortMarch' | 'raceDay' | 'raceWon' | `hillfort:${'won' | 'lost'}:${HillfortId}` | `giftLost:${HillfortId}` // a raid brought this many people home
  | `angry:${God}` | `smitten:${God}` | `blessed:${God}` | `festival:${God}`
  | `market:${number}`; // a price or a demand changed: its place in the level's list

/** What can be asked of a town: a good, food from the granaries, or money. */
export type Want = Good | 'food' | 'money';

export interface Request {
  want: Want;
  amount: number;
  /** Tick it should be sent by. */
  due: number;
  /** The first date has passed. */
  late: boolean;
}

/** A hill warrior come to rob the town. Not bound to roads. */
export interface Raider {
  id: number;
  x: number;
  y: number;
  path: number[];
  hp: number;
  prey: number; // tile of the building or wall being broken into, -1 if none
  work: number; // ticks spent breaking in
  fleeing: boolean;
  sent?: boolean; // one of Viriato's warriors, come because favour ran out
  civ?: CivId; // sent by another civilization; missing means the town's own
  arm?: RaiderArm; // an archer or a rider; missing means a man on foot
}

export type RaiderArm = 'bow' | 'horse';
/** How a cohort stands: see `troops.ts`. */
export type Order = 'line' | 'shields' | 'spears' | 'horns';

/** How the town is judged besides its head count, each 0..100. */
export interface Ratings {
  culture: number;
  prosperity: number;
  peace: number;
}

/** A merchant ship on the water: on its way to a dock, lying at its quay, or leaving. */
export interface Ship {
  id: number;
  /** The town it sails from. */
  partner: PartnerId;
  dock: number;
  x: number;
  y: number;
  /** The water tiles still to sail over. */
  path: number[];
  /** Ticks left at the quay. */
  wait: number;
  returning: boolean;
}

/** One soldier of a fort's cohort. Not a walker, and not part of the population. */
export interface Soldier {
  x: number;
  y: number;
  hp: number;
  path: number[];
  /** At the fort, out on the march or at camp, or walking home hurt. */
  /** `away`: marched on a hillfort, off the map. */
  state: 'home' | 'out' | 'wounded' | 'away';
  /** Tick before which a man with no way home does not look for one again. Missing means now. */
  retry?: number;
  /** His own place in the camp round the standard, kept when others fall. Given when he first camps. */
  slot?: number;
  /** His own orders while raiders are about, never both: the tile he is to stand on, or the id of the raider he is after. */
  post?: number;
  foe?: number;
}

/** A fort's cohort and where its standard stands (a tile), null while it is at home. */
export interface Troop {
  fort: number; // building id
  men: Soldier[];
  standard: number | null;
  /** Missing means the line. */
  order?: Order;
}

/** A longship's voyage, to trade or to raid. */
export interface Voyage {
  id: number;
  /** The boat shed it sailed from. */
  shed: number;
  aim: 'trade' | 'raid' | 'explore';
  partner: PartnerId;
  crew: number;
  /** The tick it left, and the tick it is due home (held until spring if it would land in winter). */
  sailed: number;
  back: number;
  /** Chance of being lost, 0..1, fixed when it sails and shown before. */
  risk: number;
  /** Whether the sea takes it: decided by hash when it sails, so the same town sails the same way. */
  lost: boolean;
  /** Trade: what it carried out and sells. */
  cargo: Stock;
  /** On the map's water going out or coming home, or off the map. */
  phase: 'boarding' | 'out' | 'away' | 'home' | 'landing';
  /** The tick she docked, while her crew come ashore. */
  landed?: number;
  x: number;
  y: number;
  path: number[];
}

export interface GameState {
  version: 1;
  level: LevelId;
  /** The civilization of the town, from its level. */
  civ: CivId;
  difficulty: Difficulty;
  tick: number;
  funds: number;
  speed: 0 | 1 | 2 | 3;
  tiles: number[];
  occ: number[]; // 0 empty, ROAD, or building id
  buildings: Building[];
  walkers: Walker[];
  ships: Ship[];
  voyages: Voyage[]; // longships away from their sheds
  closed: Partial<Record<PartnerId, number>>; // routes shut until this tick, after a raid on the town
  feud: number; // raids on towns of others that are still remembered: the raids back come sooner and bigger
  raidedAt: number; // tick a raid of ours last came home, 0 if never
  rubble: number[]; // tile indices
  ruins: Ruin[]; // what the rubble used to be, for as long as any of it lies there
  blocks: number[]; // road tiles patrolling walkers turn back at
  passes: Record<number, PassGroup[]>; // by blocker tile: the patrols it lets through all the same
  pipes: number[]; // aqueduct tiles
  gates: number[]; // road tiles closed to raiders
  wallDamage: Record<number, number>; // wall and gate tiles raiders have hurt, by tile: the points lost (none: whole)
  raiders: Raider[];
  troops: Troop[]; // one cohort per fort
  nextRaid: number; // tick the next band sets out
  raids: number;
  raidersSlain: number;
  trade: Partial<Record<Good, 'export' | 'import'>>;
  tradeLimit: Partial<Record<Good, number>>; // goods held back from sale, or the most to hold when buying
  routes: PartnerId[]; // trade routes opened
  found: WestPartnerId[]; // western lands a voyage has found
  hillforts: Partial<Record<HillfortId, { stance: Stance; since: number }>>;
  campaigns: Campaign[]; // cohorts marched on a hillfort
  raceDays: RaceDays; // the circus's race days
  traded: Record<string, number>; // units this year, by "partner:good"
  idled: Good[]; // goods whose workshops are stood down
  stockpiled: Good[]; // goods held in store: not sold, nor taken by workshops, markets or forts
  tradeIncome: number;
  tradeSpent: number;
  news: News[]; // waiting to be shown
  nextId: number;
  entry: { x: number; y: number };
  status: 'playing' | 'won' | 'lost';
  taxCollected: number;
  wonOnce: boolean;
  /** Kinds opened by the level's steps. They stay open. */
  opened: Kind[];
  /** Triumphal arches the town has earned by driving off raiders. */
  archesEarned: number;
  ratings: Ratings;
  lastLoss: number; // tick raiders last did damage, 0 if never
  favour: number; // Viriato's, 0..100
  request: Request | null;
  nextRequest: number; // tick he asks again
  requests: number; // how many he has made
  anger: number; // tick his warriors set out, 0 if they are not coming
  warband: number; // of the band he sent, how many are still to be beaten
  warbands: number; // bands sent so far
  salary: number; // 0 none, else the wage of that rank, counting from 1
  savings: number; // the governor's own money
  gifts: number; // given in the present run
  lastGift: number; // tick of the last one
  lastFine: number; // tick the last fine gift went to the Jarl, -1 if none has
  deadline: number; // tick by which the goals must be met, 0 for no limit
  tax: number; // step of TAX_STEPS
  wages: number; // step of WAGE_STEPS
  ledger: Books; // what came in and went out this year and last
  sickFrom: number; // tick before which no house builds sickness risk or falls sick
  grace: number; // tick before which no one is driven out (later: no wrath or sickness)
  gods: Record<God, GodState>;
  /** The god a shrine or temple is dedicated to unless the player picks another. */
  lastGod: God;
  /** Enslaved people, a pool of the town and not part of its houses. */
  enslaved: Enslaved;
}

/** The town's enslaved people: how many, how restless, and where they may be set to work. */
export interface Enslaved {
  people: number;
  /** Revolt risk, 0..100. */
  unrest: number;
  /** The kinds of workplace where they are set to work. */
  kinds: Kind[];
  /** The town has been told the risk passed the warning line, and the risk has not fallen back since. */
  warned: boolean;
  /** Months in a row the risk has stood at 100. */
  high: number;
  /** Tick people were last freed, 0 if never. */
  freedAt: number;
  /** The share of the pool the last freeing set free, 0..1: how much of the relief it earns. */
  relief: number;
  /** Of the raid band in the field: how many have fled and how many have fallen, and how many a cohort struck down. */
  fled: number;
  fell: number;
  cohortKills: number;
}

/** How one god stands with the town. */
export interface GodState {
  /** 0..100. */
  mood: number;
  /** Tick of the last festival held to this god, 0 if none. */
  lastFestival: number;
  /** Neglect is counted from this tick when there was no festival: 0 is the founding, an old save sets the day it was loaded. */
  since: number;
  /** Months in a row the mood has been 15 or less. */
  low: number;
  /** Tick of the last blessing, 0 if none. */
  lastBlessing: number;
  /** Until this tick the god's wrath is on the town (Bandua: gates break faster). */
  until: number;
  /** What the last festival still adds to the target mood. */
  glow: number;
  /** The mood has gone to 30 or less and the town has been told. */
  warned: boolean;
  /** A blessing waiting to be used (Bandua: the next raid band is halved). */
  ward: boolean;
}

/** A town with no enslaved people. */
export const freshEnslaved = (): Enslaved => ({ people: 0, unrest: 0, kinds: [], warned: false, high: 0, freedAt: 0, relief: 0, fled: 0, fell: 0, cohortKills: 0 });

export const idx = (x: number, y: number): number => y * MAP_SIZE + x;
export const inMap = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < MAP_SIZE && y < MAP_SIZE;

/** Deterministic integer hash to [0, 1). */
export function hash(a: number, b = 0, c = 0): number {
  let h = (a * 374761393 + b * 668265263 + c * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
