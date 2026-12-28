import { canPlace, place } from './build';
import { neighbours } from './paths';
import { CivId, civById } from './civs';
import { BALSA_ENTRY, DYFLIN_RUBBLE, birkaTiles, dyflinTiles, fjordTiles, hedebyTiles, jorvikRiver, jorvikTiles, kaupangTiles, ribeRiver, ribeTiles, MIROBRIGA_ENTRY, aeminiumTiles, balsaTiles, bracaraTiles, emeritaRiver, emeritaTiles, Core, River, estuaryRiver, estuaryTiles, mirobrigaTiles, vipascaTiles, mountainRiver, mountainTiles, plainTiles, valleyRiver, valleyTiles, qabtilTiles, tagusTiles, brattahlidTiles, aquileiaTiles, bovianumTiles, canusiumTiles, capuaRiver, capuaTiles, palatiumTiles, romaTiles, syracusaeTiles, tarentumTiles, tiberRiver, tusculumTiles, veiiRiver, veiiTiles, aufidusRiver } from './maps';
import { PartnerId, WestPartnerId, partnerById } from './partners';
import type { HillfortId } from './hillforts';
import { noRaces } from './races';
import { freshGods } from './gods';
import { newBooks } from './ledger';
import { DEFAULT_TAX, DEFAULT_WAGES, Difficulty, FAVOUR_START, FIRST_RAID, GODS, GameState, Good, KINDS, Kind, CORE_SIZE, LevelId, MAP_SIZE, ROAD, T, TICKS_PER_MONTH, WorkKind, freshEnslaved, idx } from './types';

/** On a date, a good's price moves by so much, or a town deals in a different amount of it each year. */
export type MarketEvent = { month: number; good: Good; price: number } | { month: number; good: Good; partner: PartnerId; quota: number };

/** What a town has to achieve, all at the same time. The ratings run 0..100. */
export interface Goal {
  people: number;
  culture?: number;
  prosperity?: number;
  peace?: number;
  favour?: number;
  /** Every god's mood at least this high. */
  gods?: number;
  /** Years the town has to hold out. */
  years?: number;
  /** A great work that must be finished. */
  work?: WorkKind;
  /** A western land a voyage has to have found. */
  found?: WestPartnerId;
}

/** What lets a step open: every named condition must hold. */
export interface Trigger {
  people?: number;
  /** Months passed since the town began. */
  month?: number;
  /** A building of this kind stands. */
  built?: Kind;
}

/** Buildings that open together, once, when the trigger holds. They stay open. */
export interface Step {
  when: Trigger;
  kinds: Kind[];
}

/** What the country looks like, for drawing it beyond the edges of the map. */
export interface Land {
  river: River | null;
  /** Height of the far hills, 1 being the Valley's. */
  hills: number;
  /** 0 green meadow, 1 parched. */
  dryness: number;
  /** Rock stands up in crags rather than lying as stones, so that ridges and their passes show. */
  crags?: boolean;
  /** The sea lies along this edge of the map. */
  coast?: Side;
}

/** An edge of the map. */
export type Side = 'north' | 'south' | 'east' | 'west';

/** Where the road comes in, and from which edge. Without one, in from the west at the middle. */
export interface Entry {
  x: number;
  y: number;
  side: Side;
}
/**
 * A guard constant, not a rule: the highest rung the Rome campaign climbs (seven). The game itself reads the rungs from the
 * levels (`step`) and the pay from `SALARY`; the tests hold this to both, so a rung added without pay or a rank name fails.
 */
export const TOP_RANK = 7;
/** The highest rung a civilization's campaign climbs: seven for both, the Norse reaching it in Greenland. */
export const topRank = (_civ: CivId): number => TOP_RANK;
export const DEFAULT_ENTRY: Entry = { x: 0, y: 30, side: 'west' };
/** Raiders arrive from the north and south edges unless a level says otherwise. */
export const DEFAULT_RAID_FROM: readonly Side[] = ['south', 'north']; // order matters: the first half of the hash picks the first edge, as it always has

/**
 * Level ids are save keys (each level has its own save slot and its own win record): never rename or remove
 * one. Adding a level is safe.
 */
/** The look of a land: ground, trees, sky and light. Only the renderer reads it. */
export type BiomeId = 'iberian' | 'atlantic' | 'italic' | 'nordic' | 'northsea';

export interface Level {
  id: LevelId;
  /** The civilization whose land this is. */
  civ: CivId;
  /** Which map the world map draws for it. Defaults from the civilization: Lusitania for Rome, the North for the Norse, Italy for Italia. */
  region?: 'lusitania' | 'north' | 'italia' | 'west';
  /** The look of the land (ground, trees, sky, light). Defaults from the region, then the civilization. Renderer only; never saved. */
  biome?: BiomeId;
  /** Civilizations that may raid here besides its own. */
  raiders?: CivId[];
  /** Rung of the campaign, from 1. */
  step: number;
  /** The warlike one of two levels on the same rung. */
  war?: boolean;
  /** Where the level's own 60 by 60 land lies in the map. Absent: its north-west corner. */
  core?: Core;
  /** Where the entry road is, in the core's coordinates. Defaults to `DEFAULT_ENTRY`. */
  entry?: Entry;
  /** The edges raiders may come from. Defaults to `DEFAULT_RAID_FROM`. */
  raidFrom?: readonly Side[];
  funds: number;
  goal: Goal;
  /** Years in which the goals must be met, or the town is given up. */
  limit?: number;
  /** Tick the first raiders set out, and how long between bands after that. */
  firstRaid: number;
  raidEvery: number;
  /** Raiders added to every band here, on top of the usual size (0 when absent): a land of larger war bands. */
  bandBonus?: number;
  /** From the band after `from` raids, the shares of a band that shoot and that ride. Absent: all on foot. */
  mixed?: { from: number; bow: number; horse: number };
  /** Months before Viriato first asks for something, and between one request and the next. */
  requests: { first: number; every: number };
  /** The buildings this level offers at all. Absent: every kind its civilization has (the Norse levels). */
  builds?: readonly Kind[];
  /** Buildings held back until the town earns them. Without steps everything in `builds` is open at the start. */
  steps?: Step[];
  /** What this land cannot produce: those raw materials have to be bought. */
  lacks?: Kind[];
  /** How much faster sickness builds here than in a dry, healthy land (1 when absent): marsh fevers, a wet climate. */
  fever?: number;
  /** Enslaved people the town begins with, and the work they are set to: the miners of a mining town. */
  enslaved?: { people: number; kinds: Kind[] };
  /** A granary stands by the entry road at the start, holding this much food, paid for by no one. */
  granary?: number;
  /** Rubble the town begins with: an older town under it. Building over it clears it. */
  rubble?: readonly (readonly [number, number])[];
  /** The towns a trade route can be opened to from here. */
  partners: PartnerId[];
  /** The western lands a voyage can find from here, in the order they are found. */
  west?: WestPartnerId[];
  /** The hillforts near this town, to be won by pact or by storm. */
  hillforts?: HillfortId[];
  /** How the markets change as the years pass, in date order. */
  market: MarketEvent[];
  land: Land;
  /** The whole map, the core lying at `core`. */
  tiles(core: Core): number[];
}


/** The war levels' bands from the fourth on: some shoot, some ride. */
const MIXED = { from: 3, bow: 0.15, horse: 0.15 };

/**
 * Fewer riders, who are on a house before the towers have done with them: so that the mining town can still be won, and a town
 * with no soldiers on the hardest bands (Jorvik, Canusium) is not wrecked.
 */
const FEW_RIDERS = { from: 3, bow: 0.15, horse: 0.05 };

const CORE: Kind[] = ['road', 'bridge', 'roadblock', 'house', 'well', 'farm', 'granary', 'market', 'prefecture', 'engineer', 'shrine', 'forum', 'garden', 'plaza', 'wall', 'gate', 'tower'];
const TOWN: Kind[] = ['fountain', 'reservoir', 'aqueduct', 'orchard', 'fishery', 'claypit', 'pottery', 'lumberyard', 'carpenter', 'warehouse', 'tradepost', 'dock', 'clinic', 'barber', 'baths', 'school', 'theatre', 'temple', 'statue'];
const CITY: Kind[] = ['pigfarm', 'olivegrove', 'oilpress', 'vineyard', 'winery', 'library', 'amphitheatre', 'curia'];
const ARMS: Kind[] = ['mine', 'smithy', 'fort'];
const EVERY = Object.keys(KINDS) as Kind[];

/**
 * The Valley teaches the buildings one at a time, each opening when the town first needs it.
 * What answers a risk (prefecture, engineer, and the wall, gate and tower against raiders, which the standing raid warning
 * names from the first day) and what collects the taxes (forum) is never held back:
 * a remedy must be on offer long before its risk turns red, so those open with the town. Sickness begins past 150
 * people: the clinic opens at 40 people and the baths at 80, both well before.
 */
const VALLEY_STEPS: Step[] = [
  { when: { people: 40 }, kinds: ['fountain', 'reservoir', 'aqueduct', 'orchard', 'pigfarm', 'fishery', 'clinic', 'barber'] },
  { when: { people: 80 }, kinds: ['school', 'theatre', 'temple', 'statue', 'baths', 'warehouse', 'tradepost', 'dock', 'claypit', 'pottery', 'lumberyard', 'carpenter', 'olivegrove', 'oilpress', 'vineyard', 'winery'] },
  { when: { people: 120, built: 'forum' }, kinds: ['library', 'amphitheatre', 'curia', 'mine', 'smithy', 'fort', 'circus', 'arch', 'cryptoporticus', 'greattheatre'] },
];

const months = (n: number): number => TICKS_PER_MONTH * n;

/** The campaign in order of difficulty. A newcomer starts in the Valley. */
const ROSTER: Level[] = [
  {
    id: 'valley',
    civ: 'rome',
    builds: EVERY,
    steps: VALLEY_STEPS,
    step: 1,
    partners: ['scallabis', 'conimbriga', 'ebora', 'myrtilis', 'corduba', 'olisipo', 'gades'],
    funds: 3000,
    goal: { people: 150 },
    firstRaid: FIRST_RAID,
    raidEvery: months(18),
    requests: { first: 30, every: 24 },
    market: [
      { month: 20, good: 'pots', price: 1 },
      { month: 34, partner: 'scallabis', good: 'timber', quota: 80 },
      { month: 52, good: 'wine', price: -2 },
      { month: 68, partner: 'myrtilis', good: 'pots', quota: 16 },
    ],
    land: { river: valleyRiver, hills: 1, dryness: 0 },
    tiles: valleyTiles,
  },
  {
    id: 'estuary',
    core: { x: 0, y: 30 },
    civ: 'rome',
    builds: [...CORE, ...TOWN],
    step: 2,
    partners: ['scallabis', 'conimbriga', 'ebora', 'myrtilis', 'gades', 'portuscale'],
    funds: 3500,
    goal: { people: 250, culture: 40, prosperity: 45, peace: 20, favour: 40 },
    firstRaid: months(36),
    raidEvery: months(24),
    requests: { first: 18, every: 18 },
    market: [
      { month: 20, partner: 'conimbriga', good: 'pots', quota: 80 },
      { month: 32, good: 'furniture', price: 2 },
      { month: 50, partner: 'scallabis', good: 'pots', quota: 24 },
      { month: 66, good: 'olives', price: 1 },
    ],
    lacks: ['olivegrove', 'vineyard', 'mine'],
    land: { river: estuaryRiver, hills: 0.55, dryness: 0 },
    tiles: estuaryTiles,
  },
  {
    id: 'plain',
    civ: 'rome',
    builds: [...CORE, ...TOWN, ...CITY],
    step: 3,
    partners: ['conimbriga', 'ebora', 'myrtilis', 'corduba'],
    funds: 4500,
    goal: { people: 300, culture: 60, prosperity: 55, peace: 35, favour: 55 },
    limit: 15,
    firstRaid: months(30),
    raidEvery: months(18),
    requests: { first: 10, every: 18 },
    market: [
      { month: 16, good: 'wine', price: 2 },
      { month: 28, partner: 'myrtilis', good: 'wine', quota: 80 },
      { month: 40, good: 'timber', price: 1 },
      { month: 54, partner: 'conimbriga', good: 'oil', quota: 16 },
      { month: 70, good: 'pots', price: -1 },
    ],
    lacks: ['lumberyard', 'mine'],
    land: { river: null, hills: 0.3, dryness: 1 },
    tiles: plainTiles,
  },
  {
    id: 'mountain',
    civ: 'rome',
    builds: [...CORE, ...TOWN, ...ARMS, 'curia', 'pigfarm'],
    step: 3,
    war: true,
    mixed: MIXED,
    hillforts: ['saoRomao', 'tintinolho'],
    partners: ['scallabis', 'conimbriga', 'corduba'],
    funds: 4000,
    goal: { people: 300, culture: 40, prosperity: 45, peace: 60, favour: 45, years: 8 },
    firstRaid: months(12),
    raidEvery: months(12),
    requests: { first: 20, every: 20 },
    market: [
      { month: 14, good: 'arms', price: 3 },
      { month: 26, partner: 'corduba', good: 'ore', quota: 112 },
      { month: 40, good: 'oil', price: 2 },
      { month: 56, partner: 'conimbriga', good: 'pots', quota: 16 },
      { month: 72, good: 'arms', price: -2 },
    ],
    lacks: ['olivegrove', 'vineyard'],
    land: { river: mountainRiver, hills: 1.9, dryness: 0.3, crags: true },
    tiles: mountainTiles,
  },
  {
    id: 'mirobriga',
    core: { x: 0, y: 30 },
    civ: 'rome',
    builds: [...CORE, ...TOWN, ...CITY, ...ARMS],
    step: 4,
    entry: MIROBRIGA_ENTRY,
    raidFrom: ['north', 'east'],
    hillforts: ['chibanes', 'bevipo'],
    partners: ['ebora', 'myrtilis', 'gades', 'olisipo'],
    funds: 5000,
    goal: { people: 400, culture: 55, prosperity: 50, peace: 40, favour: 50, gods: 50 },
    firstRaid: months(30),
    raidEvery: months(18),
    requests: { first: 14, every: 16 },
    market: [
      { month: 18, good: 'wine', price: 2 },
      { month: 30, partner: 'gades', good: 'wine', quota: 96 },
      { month: 44, good: 'furniture', price: 2 },
      { month: 58, partner: 'olisipo', good: 'pots', quota: 120 },
      { month: 76, good: 'oil', price: -1 },
    ],
    lacks: ['mine'],
    land: { river: null, hills: 1.3, dryness: 0.1, coast: 'west' },
    tiles: mirobrigaTiles,
  },
  {
    id: 'balsa',
    core: { x: 15, y: 14 }, // near the north edge, so the road in is short; the sea runs on to the south edge
    civ: 'rome',
    builds: [...CORE, ...TOWN, ...CITY, 'mine', 'smithy', 'circus'],
    step: 5,
    entry: BALSA_ENTRY,
    // the sea is to the south: only the land edges are open to raiders, and lightly
    raidFrom: ['east', 'west'],
    partners: ['gades', 'olisipo', 'myrtilis', 'corduba', 'hispalis'],
    funds: 5500,
    // taxes, wages and the yearly ledger (and marsh fevers) arrive with their systems and join the challenge
    goal: { people: 500, culture: 60, prosperity: 60, peace: 40, favour: 55 },
    limit: 18,
    firstRaid: months(36),
    raidEvery: months(24),
    requests: { first: 16, every: 17 },
    market: [
      { month: 16, good: 'furniture', price: 2 },
      { month: 30, partner: 'hispalis', good: 'pots', quota: 128 },
      { month: 46, good: 'wine', price: 2 },
      { month: 60, partner: 'gades', good: 'oil', quota: 112 },
      { month: 84, good: 'pots', price: -1 },
    ],
    lacks: ['lumberyard', 'mine'],
    fever: 1.5, // marsh fevers off the lagoon
    land: { river: null, hills: 0.5, dryness: 0.6, coast: 'south' },
    tiles: balsaTiles,
  },
  {
    id: 'vipasca',
    civ: 'rome',
    builds: [...CORE, ...TOWN, ...CITY, ...ARMS],
    step: 5,
    war: true,
    mixed: FEW_RIDERS,
    // the ridge shuts the town off to the east: raiders come through its passes
    raidFrom: ['east'],
    // no sea touches these hills, so Gades is left out; Scallabis sells the olives and grapes the land cannot grow
    hillforts: ['cola', 'garvao'],
    partners: ['myrtilis', 'corduba', 'ebora', 'scallabis'],
    funds: 5500,
    // commanding troops arrives with its system; for now the town holds out ten years
    goal: { people: 400, culture: 40, prosperity: 45, peace: 65, favour: 35, years: 10 },
    firstRaid: months(12),
    raidEvery: months(10),
    bandBonus: 4, // an intended, player-facing balance change: a ridge-town under siege sends bands up to fourteen (walls and towers answer them)
    requests: { first: 20, every: 20 },
    market: [
      { month: 10, good: 'arms', price: 2 },
      { month: 24, partner: 'corduba', good: 'ore', quota: 128 },
      { month: 38, good: 'ore', price: -1 },
      { month: 52, partner: 'myrtilis', good: 'arms', quota: 72 },
      { month: 70, good: 'arms', price: 3 },
    ],
    lacks: ['olivegrove', 'vineyard'],
    // the mines of Vipasca were worked by enslaved miners, as history had them
    enslaved: { people: 16, kinds: ['mine'] },
    // and the camp has a store of grain for them, so the first risk the card shows is not hunger
    granary: 600,
    land: { river: null, hills: 1.5, dryness: 0.8, crags: true },
    tiles: vipascaTiles,
  },
  {
    id: 'aeminium',
    core: { x: 0, y: 30 },
    civ: 'rome',
    builds: EVERY,
    step: 6,
    // the Mondego runs along the south: raiders come down the east and north edges, on the town's own side of it
    raidFrom: ['east', 'north'],
    hillforts: ['santaOlaia', 'tavarede'],
    partners: ['conimbriga', 'scallabis', 'olisipo', 'portuscale'],
    funds: 6000,
    goal: { people: 650, culture: 70, prosperity: 65, peace: 45, favour: 60, work: 'cryptoporticus' },
    firstRaid: months(36),
    raidEvery: months(20),
    requests: { first: 18, every: 18 },
    market: [
      { month: 14, good: 'furniture', price: 2 },
      { month: 28, partner: 'portuscale', good: 'pots', quota: 128 },
      { month: 44, good: 'oil', price: 2 },
      { month: 60, partner: 'olisipo', good: 'furniture', quota: 72 },
      { month: 84, good: 'wine', price: -1 },
    ],
    land: { river: null, hills: 1.1, dryness: 0.3 },
    tiles: aeminiumTiles,
  },
  {
    id: 'bracara',
    civ: 'rome',
    biome: 'atlantic',
    builds: EVERY.filter((k) => k !== 'circus' && k !== 'greattheatre'),
    step: 6,
    war: true,
    mixed: MIXED,
    raidFrom: ['north', 'east'],
    hillforts: ['saoLourenco', 'palheiros'],
    partners: ['portuscale', 'conimbriga', 'scallabis'],
    funds: 6000,
    goal: { people: 600, culture: 50, prosperity: 50, peace: 60, favour: 45, years: 12 },
    firstRaid: months(18),
    raidEvery: months(12),
    bandBonus: 6, // an intended, player-facing balance change: the northern war level sends bands up to sixteen (walls and towers answer them)
    requests: { first: 20, every: 20 },
    market: [
      { month: 12, good: 'arms', price: 2 },
      { month: 26, partner: 'portuscale', good: 'wine', quota: 96 },
      { month: 40, good: 'timber', price: -1 },
      { month: 58, partner: 'conimbriga', good: 'oil', quota: 72 },
      { month: 76, good: 'arms', price: 2 },
    ],
    lacks: ['olivegrove'],
    fever: 1.4, // a wet northern climate
    land: { river: null, hills: 1.3, dryness: 0.05, crags: false },
    tiles: bracaraTiles,
  },
  {
    id: 'emerita',
    core: { x: 0, y: 30 }, // against the south edge, one of the two its raiders come from
    civ: 'rome',
    builds: EVERY,
    step: 7,
    hillforts: ['tamusia', 'hornachuelos'],
    partners: ['corduba', 'hispalis', 'ebora', 'myrtilis', 'olisipo', 'gades', 'ostia'],
    funds: 8000,
    goal: { people: 900, culture: 75, prosperity: 70, peace: 60, favour: 60, gods: 60, work: 'greattheatre' },
    limit: 25,
    firstRaid: months(30),
    // the north and south edges are both on the town's west bank, never across the river
    raidFrom: ['north', 'south'],
    raidEvery: months(15),
    requests: { first: 20, every: 18 },
    market: [
      { month: 16, good: 'wine', price: 2 },
      { month: 30, partner: 'hispalis', good: 'furniture', quota: 96 },
      { month: 48, good: 'arms', price: 2 },
      { month: 66, partner: 'ostia', good: 'oil', quota: 96 },
      { month: 90, good: 'pots', price: -1 },
    ],
    land: { river: emeritaRiver, hills: 0.7, dryness: 0.4 },
    tiles: emeritaTiles,
  },
  // Italia: Rome's own wars, on the same ladder as Lusitania's. It opens once the Valley is won; the Palatine opens its buildings in steps like the Valley.
  {
    id: 'palatium',
    civ: 'italia',
    builds: EVERY,
    steps: VALLEY_STEPS,
    step: 1,
    partners: ['praeneste', 'cumae'],
    funds: 3000,
    goal: { people: 150 },
    firstRaid: FIRST_RAID,
    raidEvery: months(18),
    requests: { first: 30, every: 24 },
    market: [
      { month: 20, good: 'pots', price: 1 },
      { month: 34, partner: 'praeneste', good: 'timber', quota: 80 },
      { month: 52, good: 'wine', price: -2 },
      { month: 68, partner: 'cumae', good: 'pots', quota: 16 },
    ],
    land: { river: tiberRiver, hills: 1, dryness: 0 },
    tiles: palatiumTiles,
  },
  {
    id: 'tusculum',
    civ: 'italia',
    builds: [...CORE, ...TOWN],
    step: 2,
    partners: ['praeneste', 'cumae', 'ariminum'],
    funds: 3500,
    goal: { people: 250, culture: 40, prosperity: 45, peace: 20, favour: 40 },
    firstRaid: months(36),
    raidEvery: months(24),
    requests: { first: 18, every: 18 },
    market: [
      { month: 20, partner: 'praeneste', good: 'pots', quota: 40 },
      { month: 32, good: 'furniture', price: 2 },
      { month: 50, partner: 'cumae', good: 'pots', quota: 24 },
      { month: 66, good: 'olives', price: 1 },
    ],
    lacks: ['olivegrove', 'vineyard', 'mine'],
    land: { river: null, hills: 1.1, dryness: 0.1 },
    tiles: tusculumTiles,
  },
  {
    id: 'veii',
    civ: 'italia',
    builds: [...CORE, ...TOWN, ...ARMS, 'pigfarm'],
    step: 2,
    war: true,
    mixed: MIXED,
    raidFrom: ['north'],
    partners: ['praeneste', 'cumae', 'ariminum'],
    funds: 3800,
    goal: { people: 250, culture: 30, prosperity: 40, peace: 50, favour: 40, years: 6 },
    firstRaid: months(14),
    raidEvery: months(14),
    requests: { first: 20, every: 20 },
    market: [
      { month: 14, good: 'arms', price: 2 },
      { month: 26, partner: 'ariminum', good: 'ore', quota: 80 },
      { month: 44, good: 'oil', price: 1 },
      { month: 60, partner: 'cumae', good: 'pots', quota: 16 },
    ],
    lacks: ['olivegrove', 'vineyard'],
    land: { river: veiiRiver, hills: 1.5, dryness: 0.2, crags: true },
    tiles: veiiTiles,
  },
  {
    id: 'capua',
    civ: 'italia',
    builds: [...CORE, ...TOWN, ...CITY],
    step: 3,
    partners: ['praeneste', 'cumae', 'brundisium', 'ariminum'],
    funds: 4500,
    goal: { people: 300, culture: 60, prosperity: 55, peace: 35, favour: 55 },
    limit: 15,
    firstRaid: months(30),
    raidEvery: months(18),
    requests: { first: 12, every: 18 },
    market: [
      { month: 16, good: 'wine', price: 2 },
      { month: 28, partner: 'cumae', good: 'wine', quota: 80 },
      { month: 40, good: 'timber', price: 1 },
      { month: 54, partner: 'brundisium', good: 'oil', quota: 16 },
      { month: 70, good: 'pots', price: -1 },
    ],
    lacks: ['lumberyard', 'mine'],
    land: { river: capuaRiver, hills: 0.3, dryness: 0.4 },
    tiles: capuaTiles,
  },
  {
    id: 'bovianum',
    civ: 'italia',
    builds: [...CORE, ...TOWN, ...ARMS, 'curia', 'pigfarm'],
    step: 3,
    war: true,
    mixed: MIXED,
    partners: ['praeneste', 'cumae', 'ariminum'],
    funds: 4000,
    goal: { people: 300, culture: 40, prosperity: 45, peace: 60, favour: 45, years: 8 },
    firstRaid: months(12),
    raidEvery: months(12),
    bandBonus: 2, // the Samnite hills send larger bands
    requests: { first: 20, every: 20 },
    market: [
      { month: 14, good: 'arms', price: 3 },
      { month: 26, partner: 'ariminum', good: 'ore', quota: 112 },
      { month: 40, good: 'oil', price: 2 },
      { month: 56, partner: 'cumae', good: 'pots', quota: 16 },
      { month: 72, good: 'arms', price: -2 },
    ],
    lacks: ['olivegrove', 'vineyard'],
    land: { river: null, hills: 1.9, dryness: 0.3, crags: true },
    tiles: bovianumTiles,
  },
  {
    id: 'tarentum',
    core: { x: 0, y: 30 },
    civ: 'italia',
    builds: [...CORE, ...TOWN, ...CITY, ...ARMS],
    step: 4,
    raidFrom: ['north', 'east'],
    partners: ['cumae', 'brundisium', 'massilia', 'carthago'],
    funds: 5000,
    goal: { people: 400, culture: 55, prosperity: 50, peace: 40, favour: 50, gods: 50 },
    firstRaid: months(30),
    raidEvery: months(18),
    requests: { first: 14, every: 16 },
    market: [
      { month: 18, good: 'wine', price: 2 },
      { month: 30, partner: 'brundisium', good: 'oil', quota: 96 },
      { month: 44, good: 'furniture', price: 2 },
      { month: 58, partner: 'massilia', good: 'wine', quota: 64 },
      { month: 76, good: 'oil', price: -1 },
    ],
    land: { river: null, hills: 0.8, dryness: 0.5, coast: 'south' },
    tiles: tarentumTiles,
  },
  {
    id: 'syracusae',
    core: { x: 30, y: 0 },
    civ: 'italia',
    builds: [...CORE, ...TOWN, ...CITY, 'circus'],
    step: 5,
    raidFrom: ['north', 'south'],
    partners: ['brundisium', 'massilia', 'carthago', 'cumae', 'praeneste'],
    funds: 5500,
    goal: { people: 500, culture: 60, prosperity: 60, peace: 40, favour: 55 },
    limit: 18,
    firstRaid: months(36),
    raidEvery: months(24),
    requests: { first: 16, every: 17 },
    market: [
      { month: 16, good: 'furniture', price: 2 },
      { month: 30, partner: 'carthago', good: 'olives', quota: 64 },
      { month: 46, good: 'wine', price: 2 },
      { month: 60, partner: 'massilia', good: 'oil', quota: 112 },
      { month: 84, good: 'pots', price: -1 },
    ],
    lacks: ['lumberyard'],
    land: { river: null, hills: 0.6, dryness: 0.5, coast: 'east' },
    tiles: syracusaeTiles,
  },
  {
    id: 'canusium',
    civ: 'italia',
    builds: [...CORE, ...TOWN, ...CITY, ...ARMS],
    step: 5,
    war: true,
    mixed: FEW_RIDERS,
    raidFrom: ['north', 'south'],
    partners: ['cumae', 'ariminum', 'praeneste', 'brundisium'],
    funds: 5000,
    goal: { people: 400, culture: 40, prosperity: 45, peace: 65, favour: 35, years: 10 },
    firstRaid: months(12),
    raidEvery: months(10),
    bandBonus: 4, // Hannibal's army on the plain: bands of up to fourteen
    requests: { first: 20, every: 20 },
    market: [
      { month: 10, good: 'arms', price: 2 },
      { month: 24, partner: 'ariminum', good: 'ore', quota: 128 },
      { month: 38, good: 'ore', price: -1 },
      { month: 52, partner: 'ariminum', good: 'arms', quota: 72 },
      { month: 70, good: 'arms', price: 3 },
    ],
    lacks: ['olivegrove', 'vineyard'],
    granary: 600,
    land: { river: aufidusRiver, hills: 0.4, dryness: 0.9 },
    tiles: canusiumTiles,
  },
  {
    id: 'aquileia',
    core: { x: 0, y: 30 },
    civ: 'italia',
    builds: EVERY.filter((k) => k !== 'greattheatre'),
    step: 6,
    raidFrom: ['north', 'east'],
    partners: ['ariminum', 'brundisium', 'massilia', 'praeneste'],
    funds: 6000,
    goal: { people: 650, culture: 70, prosperity: 65, peace: 55, favour: 60, years: 12 },
    firstRaid: months(24),
    raidEvery: months(14),
    bandBonus: 3, // Gauls over the Alps
    requests: { first: 18, every: 18 },
    market: [
      { month: 14, good: 'furniture', price: 2 },
      { month: 28, partner: 'massilia', good: 'wine', quota: 96 },
      { month: 44, good: 'oil', price: 2 },
      { month: 60, partner: 'ariminum', good: 'ore', quota: 72 },
      { month: 84, good: 'wine', price: -1 },
    ],
    fever: 1.5, // the marshes of the lagoon
    land: { river: null, hills: 0.5, dryness: 0.2, coast: 'south' },
    tiles: aquileiaTiles,
  },
  {
    id: 'roma',
    civ: 'italia',
    builds: EVERY,
    step: 7,
    partners: ['praeneste', 'cumae', 'brundisium', 'ariminum', 'massilia', 'carthago'],
    funds: 8000,
    goal: { people: 900, culture: 75, prosperity: 70, peace: 60, favour: 60, gods: 60, work: 'greattheatre' },
    limit: 25,
    firstRaid: months(30),
    raidFrom: ['north', 'south'],
    raidEvery: months(15),
    requests: { first: 20, every: 18 },
    market: [
      { month: 16, good: 'wine', price: 2 },
      { month: 30, partner: 'carthago', good: 'furniture', quota: 96 },
      { month: 48, good: 'arms', price: 2 },
      { month: 66, partner: 'massilia', good: 'oil', quota: 96 },
      { month: 90, good: 'pots', price: -1 },
    ],
    land: { river: tiberRiver, hills: 0.8, dryness: 0.3 },
    tiles: romaTiles,
  },
  {
    // The first Norse level: it trades with Kaupang by road and with Ribe, Hedeby and Birka by sea; Birka buys thralls.
    id: 'fjord',
    core: { x: 30, y: 0 },
    civ: 'norse',
    biome: 'nordic',
    step: 1,
    partners: ['kaupang_p', 'ribe_p', 'hedeby_p', 'birka_p'],
    funds: 3000,
    goal: { people: 150 },
    firstRaid: FIRST_RAID,
    raidEvery: months(18),
    requests: { first: 30, every: 24 },
    // prices move as years pass, and a town's quota changes with them
    market: [
      { month: 20, good: 'timber', price: 1 },
      { month: 30, good: 'silver', price: -1 },
      { month: 44, good: 'arms', price: 2 },
      { month: 52, partner: 'ribe_p', good: 'mead', quota: 48 },
      { month: 64, good: 'ore', price: -1 },
    ],
    land: { river: null, hills: 1.5, dryness: 0, crags: true, coast: 'east' },
    tiles: fjordTiles,
  },
  {
    // Rung 2 for the Norse: a market on a marsh. Little rock, so iron is bought from Kaupang; fevers rise off the marsh.
    id: 'ribe',
    core: { x: 0, y: 30 },
    civ: 'norse',
    step: 2,
    partners: ['kaupang_p', 'hedeby_p', 'dyflin_p', 'birka_p'],
    funds: 3500,
    goal: { people: 250, culture: 35, prosperity: 45, peace: 20, favour: 40 },
    firstRaid: months(36),
    raidEvery: months(24),
    // the river shuts the east off: raiders come down the west bank, and along the road from the west
    raidFrom: ['north', 'west'],
    requests: { first: 18, every: 18 },
    market: [
      { month: 18, good: 'silver', price: -1 },
      { month: 30, partner: 'kaupang_p', good: 'ore', quota: 80 },
      { month: 44, good: 'mead', price: 2 },
      { month: 58, partner: 'hedeby_p', good: 'cloth', quota: 64 },
      { month: 72, good: 'furs', price: 1 },
    ],
    lacks: ['mine'],
    fever: 1.4, // marsh fevers
    land: { river: ribeRiver, hills: 0.4, dryness: 0, coast: 'south' },
    tiles: ribeTiles,
  },
  {
    // Rung 3, peace: a market on a bay with soapstone in the hills. It lacks nothing, and asks more of culture instead.
    id: 'kaupang',
    core: { x: 20, y: 14 },
    civ: 'norse',
    biome: 'nordic',
    step: 3,
    partners: ['ribe_p', 'hedeby_p', 'dyflin_p', 'birka_p'],
    west: ['foroyar', 'island'],
    funds: 4500,
    goal: { people: 300, culture: 55, prosperity: 55, peace: 35, favour: 55 },
    limit: 15,
    firstRaid: months(30),
    raidEvery: months(18),
    requests: { first: 12, every: 18 },
    market: [
      { month: 16, good: 'ware', price: 1 },
      { month: 28, partner: 'ribe_p', good: 'mead', quota: 64 },
      { month: 40, good: 'timber', price: 1 },
      { month: 54, partner: 'hedeby_p', good: 'brooches', quota: 48 },
      { month: 70, good: 'silver', price: -1 },
    ],
    land: { river: null, hills: 1.3, dryness: 0, crags: true, coast: 'east' },
    tiles: kaupangTiles,
  },
  {
    // Rung 3, war: flat land behind a rampart, with raiders through its gaps from the south and the east.
    id: 'hedeby',
    civ: 'norse',
    step: 3,
    war: true,
    mixed: MIXED,
    raidFrom: ['south', 'east'],
    partners: ['ribe_p', 'kaupang_p', 'dyflin_p', 'birka_p'],
    funds: 4000,
    goal: { people: 300, culture: 40, prosperity: 45, peace: 60, favour: 45, years: 8 },
    firstRaid: months(12),
    raidEvery: months(12),
    bandBonus: 5,
    requests: { first: 20, every: 20 },
    market: [
      { month: 14, good: 'arms', price: 3 },
      { month: 26, partner: 'kaupang_p', good: 'ore', quota: 96 },
      { month: 40, good: 'mead', price: 2 },
      { month: 56, partner: 'dyflin_p', good: 'arms', quota: 48 },
      { month: 72, good: 'arms', price: -2 },
    ],
    lacks: ['mine'],
    land: { river: null, hills: 0.3, dryness: 0, coast: 'north' },
    tiles: hedebyTiles,
  },
  {
    // Rung 4: a trading island in a lake. Ships leave by the river to the north, so the town has a dock but no sea edge.
    id: 'birka',
    civ: 'norse',
    biome: 'nordic',
    step: 4,
    raidFrom: ['north', 'south'],
    partners: ['hedeby_p', 'kaupang_p', 'ribe_p', 'dyflin_p', 'aldeigja_p'],
    funds: 5000,
    goal: { people: 450, culture: 60, prosperity: 55, peace: 40, favour: 55, gods: 50 },
    limit: 18,
    firstRaid: months(30),
    raidEvery: months(18),
    requests: { first: 14, every: 16 },
    market: [
      { month: 18, good: 'furs', price: 2 },
      { month: 30, partner: 'kaupang_p', good: 'furs', quota: 96 },
      { month: 44, good: 'arms', price: 2 },
      { month: 60, partner: 'hedeby_p', good: 'silver', quota: 64 },
      { month: 76, good: 'amber', price: -1 },
    ],
    lacks: ['mine'],
    land: { river: null, hills: 0.5, dryness: 0 },
    tiles: birkaTiles,
  },
  {
    // Rung 5, peace: a longphort over an older town. It raises the Jarl's Hall.
    id: 'dyflin',
    core: { x: 30, y: 30 },
    civ: 'norse',
    step: 5,
    raidFrom: ['north', 'south'],
    partners: ['ribe_p', 'hedeby_p', 'kaupang_p', 'birka_p'],
    west: ['foroyar', 'island', 'graenland'],
    funds: 6000,
    goal: { people: 650, culture: 70, prosperity: 60, peace: 45, favour: 60, work: 'jarlshall' },
    firstRaid: months(36),
    raidEvery: months(20),
    requests: { first: 18, every: 18 },
    market: [
      { month: 14, good: 'cloth', price: 2 },
      { month: 28, partner: 'hedeby_p', good: 'brooches', quota: 64 },
      { month: 44, good: 'mead', price: 2 },
      { month: 60, partner: 'ribe_p', good: 'mead', quota: 64 },
      { month: 84, good: 'timber', price: -1 },
    ],
    rubble: DYFLIN_RUBBLE,
    land: { river: null, hills: 0.7, dryness: 0, coast: 'east' },
    tiles: dyflinTiles,
  },
  {
    // Rung 5, war: a fortified town on the Ouse, with rival bands coming from the north and the south.
    id: 'jorvik',
    civ: 'norse',
    step: 5,
    war: true,
    mixed: FEW_RIDERS,
    raidFrom: ['north', 'south'],
    partners: ['dyflin_p', 'hedeby_p', 'kaupang_p', 'birka_p'],
    funds: 6000,
    goal: { people: 600, culture: 50, prosperity: 50, peace: 60, favour: 45, years: 12 },
    firstRaid: months(18),
    raidEvery: months(12),
    bandBonus: 13,
    requests: { first: 20, every: 20 },
    market: [
      { month: 12, good: 'arms', price: 2 },
      { month: 26, partner: 'dyflin_p', good: 'arms', quota: 64 },
      { month: 40, good: 'ore', price: -1 },
      { month: 58, partner: 'kaupang_p', good: 'ore', quota: 80 },
      { month: 76, good: 'arms', price: 2 },
    ],
    lacks: ['mine'],
    land: { river: jorvikRiver, hills: 0.3, dryness: 0 },
    tiles: jorvikTiles,
  },
  {
    // The 844 camp at the mouth of the Tagus: the Norse trade with al-Andalus and raid it from here. Winning a rung 5 level opens it.
    id: 'tagus',
    core: { x: 10, y: 28 },
    civ: 'norse',
    region: 'lusitania',
    step: 6,
    // the sea is to the south: only the land edges are open to raiders
    raidFrom: ['north', 'east'],
    partners: ['ushbuna', 'ishbiliya', 'qadis', 'qurtuba'],
    funds: 6000,
    goal: { people: 500, culture: 50, prosperity: 50, peace: 40, favour: 50 },
    firstRaid: months(36),
    raidEvery: months(24),
    requests: { first: 18, every: 18 },
    market: [
      { month: 14, good: 'furs', price: 2 },
      { month: 28, partner: 'ushbuna', good: 'timber', quota: 96 },
      { month: 44, good: 'silver', price: -1 },
      { month: 60, partner: 'ishbiliya', good: 'amber', quota: 48 },
      { month: 84, good: 'arms', price: 2 },
    ],
    land: { river: null, hills: 0.6, dryness: 0.3, coast: 'south' },
    tiles: tagusTiles,
  },
  {
    // The winter camp on the Guadalquivir, where the riders of al-Andalus came down on the camp. Raiders come only from al-Andalus.
    id: 'qabtil',
    core: { x: 0, y: 12 }, // the sea runs on to the south edge
    civ: 'norse',
    region: 'lusitania',
    step: 6,
    war: true,
    mixed: MIXED,
    raiders: ['andalus'],
    raidFrom: ['north', 'east'], // two land edges open: the road in comes by the third
    partners: ['qadis', 'ishbiliya', 'ushbuna', 'qurtuba'],
    funds: 6000,
    goal: { people: 400, culture: 35, prosperity: 40, peace: 60, favour: 45, years: 10 },
    firstRaid: months(15),
    raidEvery: months(10),
    bandBonus: 2, // larger bands than the Valley's: the war level of its rung
    requests: { first: 20, every: 20 },
    market: [
      { month: 12, good: 'arms', price: 2 },
      { month: 26, partner: 'qadis', good: 'amber', quota: 48 },
      { month: 40, good: 'timber', price: -1 },
      { month: 58, partner: 'qurtuba', good: 'furs', quota: 72 },
      { month: 76, good: 'arms', price: 2 },
    ],
    fever: 1.3, // the marsh
    land: { river: null, hills: 0.4, dryness: 0.5, coast: 'south' },
    tiles: qabtilTiles,
  },
  {
    // Greenland, 985: a green strip between the fjord and the ice-worn rock. Timber is the thing it lacks.
    id: 'brattahlid',
    core: { x: 0, y: 30 },
    civ: 'norse',
    region: 'west',
    biome: 'nordic',
    step: 7,
    // the rock walls off the north: raiders come up the green strip from either end
    raidFrom: ['east', 'west'],
    partners: ['island', 'dyflin_p', 'kaupang_p', 'birka_p'],
    west: ['helluland', 'markland', 'vinland'],
    funds: 6500,
    goal: { people: 350, culture: 45, prosperity: 45, favour: 50, found: 'vinland' },
    firstRaid: months(48),
    raidEvery: months(36),
    requests: { first: 18, every: 20 },
    market: [
      { month: 18, good: 'ivory', price: 2 },
      { month: 36, good: 'furs', price: 1 },
      { month: 60, good: 'ore', price: 2 },
    ],
    land: { river: null, hills: 1.1, dryness: 0, crags: true, coast: 'south' },
    tiles: brattahlidTiles,
  },
];

/** Where the level's own land lies in the map. */
export const coreOf = (level: Level): Core => level.core ?? { x: 0, y: 0 };

/** The step from each edge into the map. */
export const INWARD: Record<Side, [number, number]> = { west: [1, 0], east: [-1, 0], north: [0, 1], south: [0, -1] };

/** Where the road comes in: on the edge of the map, in line with the entry to the level's own land. */
export function entryAt(level: Level): Entry {
  const core = coreOf(level);
  const at = level.entry ?? DEFAULT_ENTRY;
  const x = at.side === 'west' ? 0 : at.side === 'east' ? MAP_SIZE - 1 : at.x + core.x;
  const y = at.side === 'north' ? 0 : at.side === 'south' ? MAP_SIZE - 1 : at.y + core.y;
  return { x, y, side: at.side };
}

/** How many tiles of new land lie between the map's edge and the core, on the side the road comes in by. */
function wayIn(level: Level): number {
  const core = coreOf(level);
  const side = (level.entry ?? DEFAULT_ENTRY).side;
  return side === 'west' ? core.x : side === 'north' ? core.y : MAP_SIZE - CORE_SIZE - (side === 'east' ? core.x : core.y);
}

/** The road a town starts with: from the map's edge to the sixth tile inside the level's own land. */
export function entryRoad(level: Level): number[] {
  const at = entryAt(level);
  const [dx, dy] = INWARD[at.side];
  return Array.from({ length: wayIn(level) + 6 }, (_, i) => idx(at.x + dx * i, at.y + dy * i));
}

/** Clear water, rock and forest from the entry road and a tile either side of it, on the new land only: the core is never touched. */
export function clearWayIn(tiles: number[], level: Level): void {
  const core = coreOf(level);
  const [dx, dy] = INWARD[entryAt(level).side];
  for (const i of entryRoad(level))
    for (const k of [-1, 0, 1]) {
      const x = (i % MAP_SIZE) - dy * k;
      const y = Math.floor(i / MAP_SIZE) + dx * k;
      const inCore = x >= core.x && y >= core.y && x < core.x + CORE_SIZE && y < core.y + CORE_SIZE;
      const t = tiles[idx(x, y)];
      if (!inCore && (t === T.water || t === T.rock || t === T.forest)) tiles[idx(x, y)] = T.grass;
    }
}

/** A cut-off stretch of open ground this small is a pocket among the crags; a larger one is a far bank, and stays land. */
const POCKET = 200;

/**
 * Turn to rock the edge of any small pocket of new ground, on the edges raiders come from, that no one could walk from
 * to the town: a band appearing there would never arrive. The core is not touched.
 */
export function sealPockets(tiles: number[], level: Level): void {
  const core = coreOf(level);
  const open = (i: number): boolean => tiles[i] !== T.water && tiles[i] !== T.rock;
  /** The open ground joined to `from`, added to `seen`. */
  const flood = (from: number, seen: Set<number>): number[] => {
    const queue = [from];
    seen.add(from);
    for (let h = 0; h < queue.length; h++)
      for (const n of neighbours(queue[h])) if (!seen.has(n) && open(n)) (seen.add(n), queue.push(n));
    return queue;
  };
  const inCore = (x: number, y: number): boolean => x >= core.x && y >= core.y && x < core.x + CORE_SIZE && y < core.y + CORE_SIZE;
  const seen = new Set<number>();
  flood(entryRoad(level).at(-1)!, seen);
  for (const side of level.raidFrom ?? DEFAULT_RAID_FROM)
    for (let c = 0; c < MAP_SIZE; c++) {
      const x = side === 'west' ? 0 : side === 'east' ? MAP_SIZE - 1 : c;
      const y = side === 'north' ? 0 : side === 'south' ? MAP_SIZE - 1 : c;
      if (inCore(x, y) || !open(idx(x, y)) || seen.has(idx(x, y))) continue;
      const pocket = flood(idx(x, y), seen);
      if (pocket.length >= POCKET) continue;
      for (const i of pocket) {
        const [px, py] = [i % MAP_SIZE, Math.floor(i / MAP_SIZE)];
        const onEdge = side === 'west' || side === 'east' ? px === x : py === y;
        if (onEdge && !inCore(px, py)) tiles[i] = T.rock;
      }
    }
}

/** A level's land speaks of its river in the core's coordinates; everything that reads it speaks of the map's. */
function onTheMap(level: Level): Level {
  const { river } = level.land;
  const core = coreOf(level);
  if (!river || (!core.x && !core.y)) return level;
  return {
    ...level,
    land: {
      ...level.land,
      river: (y) => {
        const r = river(y - core.y);
        return { x: r.x + core.x, half: r.half };
      },
    },
  };
}

export const LEVELS: Level[] = ROSTER.map(onTheMap);

export const DIFFICULTIES: Record<Difficulty, { funds: number; raiders: number; ask: number }> = {
  gentle: { funds: 1.4, raiders: 0.5, ask: 0.75 },
  normal: { funds: 1, raiders: 1, ask: 1 },
  hard: { funds: 0.75, raiders: 1.5, ask: 1.25 },
};

export function levelById(id: LevelId): Level {
  return LEVELS.find((l) => l.id === id) ?? LEVELS[0];
}

export function levelOf(s: GameState): Level {
  return levelById(s.level);
}

export function offers(id: LevelId, kind: Kind): boolean {
  const level = levelById(id);
  if (!civById(level.civ).kinds.includes(kind)) return false;
  // Rome's levels list what they offer; the Norse levels offer all their civilization's kinds
  if (level.builds && !level.builds.includes(kind)) return false;
  // a dock is no use where no town can be reached by water
  if (kind === 'dock') return level.partners.some((p) => partnerById(p).sea);
  const civ = civById(level.civ);
  const material = civ.uses[kind];
  if (material && !Object.values(civ.makes).includes(material) && !level.partners.some((p) => partnerById(p).sells[material])) return false;
  return !level.lacks?.includes(kind);
}

/** May this level be started, having won those? */
export function unlocked(level: Level, won: LevelId[], roster: readonly Level[] = LEVELS): boolean {
  const civ = civById(level.civ);
  if (level.step === 1 && level.id === civ.first) return !civ.opensAfter || won.includes(civ.opensAfter);
  return roster.some((l) => l.civ === level.civ && l.step === level.step - 1 && won.includes(l.id));
}

/** The highest rung of a civilization's campaign won so far: 0 before the first. */
export function rankOf(won: LevelId[], civ: CivId, roster: readonly Level[] = LEVELS): number {
  return Math.max(0, ...roster.filter((l) => l.civ === civ && won.includes(l.id)).map((l) => l.step));
}

/** The levels one rung up, in the same civilization. None above the top. */
export function nextLevels(id: LevelId, roster: readonly Level[] = LEVELS): Level[] {
  const from = roster.find((l) => l.id === id) ?? levelById(id);
  return roster.filter((l) => l.civ === from.civ && l.step === from.step + 1);
}

/** A new town on one of the levels: a deterministic map with a road in from its edge. */
export function createLevel(id: LevelId, difficulty: Difficulty = 'normal'): GameState {
  const level = levelById(id);
  const occ = new Array<number>(MAP_SIZE * MAP_SIZE).fill(0);
  const core = coreOf(level);
  const at = entryAt(level);
  const entry = { x: at.x, y: at.y };
  const tiles = level.tiles(core);
  clearWayIn(tiles, level);
  sealPockets(tiles, level);
  for (const i of entryRoad(level)) occ[i] = ROAD;

  const s: GameState = {
    version: 1,
    level: level.id,
    civ: level.civ,
    difficulty,
    tick: 0,
    funds: Math.round(level.funds * DIFFICULTIES[difficulty].funds),
    speed: 1,
    tiles,
    occ,
    buildings: [],
    walkers: [],
    ships: [],
    voyages: [],
    closed: {},
    feud: 0,
    raidedAt: 0,
    rubble: [],
    ruins: [],
    blocks: [],
    passes: {},
    pipes: [],
    gates: [],
    wallDamage: {},
    raiders: [],
    troops: [],
    nextRaid: level.firstRaid,
    raids: 0,
    raidersSlain: 0,
    trade: {},
    tradeLimit: {},
    routes: [],
    found: [],
    hillforts: {},
    campaigns: [],
    raceDays: noRaces(),
    traded: {},
    idled: [],
    stockpiled: [],
    tradeIncome: 0,
    tradeSpent: 0,
    news: [],
    nextId: 1,
    entry,
    status: 'playing',
    taxCollected: 0,
    wonOnce: false,
    opened: [],
    archesEarned: 0,
    ratings: { culture: 0, prosperity: 0, peace: 0 },
    lastLoss: 0,
    favour: FAVOUR_START,
    request: null,
    nextRequest: months(level.requests.first),
    requests: 0,
    anger: 0,
    warband: 0,
    warbands: 0,
    salary: level.step,
    savings: 0,
    gifts: 0,
    lastGift: 0,
    lastFine: -1,
    deadline: months((level.limit ?? 0) * 12),
    tax: DEFAULT_TAX,
    wages: DEFAULT_WAGES,
    ledger: newBooks(0),
    grace: 0,
    sickFrom: 0,
    gods: freshGods(),
    lastGod: 'ataegina',
    enslaved: { ...freshEnslaved(), ...(level.enslaved ? { people: level.enslaved.people, kinds: [...level.enslaved.kinds] } : {}) },
  };
  for (const [x, y] of level.rubble ?? []) s.rubble.push(idx(x + core.x, y + core.y));
  if (level.granary) standGranary(s, level.granary, level);
  return s;
}

/** Put a stocked granary beside the entry road, at no cost and out of the books. */
function standGranary(s: GameState, food: number, level: Level): void {
  // beside the road where it reaches the town's own land, not out at the map's edge
  const inward = INWARD[entryAt(level).side];
  const from = entryRoad(level)[wayIn(level)];
  const start = { x: from % MAP_SIZE, y: Math.floor(from / MAP_SIZE) };
  const size = KINDS.granary.size;
  const funds = s.funds;
  for (let i = 1; i < 6; i++)
    for (const side of [1, -1]) {
      const rx = start.x + inward[0] * i;
      const ry = start.y + inward[1] * i;
      // beside the road, on either side of it
      const x = inward[0] ? rx : side > 0 ? rx + 1 : rx - size;
      const y = inward[0] ? (side > 0 ? ry + 1 : ry - size) : ry;
      if (canPlace(s, 'granary', x, y) === null && place(s, 'granary', x, y)) {
        s.buildings[s.buildings.length - 1].food = food;
        s.funds = funds;
        s.ledger = newBooks(0);
        return;
      }
    }
}

/** A town in the Valley with every building open, for tests and the sandbox. A real game starts with `createLevel('valley')`, whose steps open as it grows. */
export const createValley = (difficulty: Difficulty = 'normal'): GameState => {
  const s = createLevel('valley', difficulty);
  s.opened = (levelById('valley').steps ?? []).flatMap((st) => st.kinds); // every step already open: the town the tests and the sandbox start from
  return s;
};

/** Every great work is built in this many stages. */
const WORK_STAGES = 4;

export interface GoalLine {
  id: keyof Goal;
  have: number;
  need: number;
  /** For a great-work line: which work. */
  kind?: WorkKind;
  /** For a discovery line: which land. */
  land?: WestPartnerId;
}

/** The level's goals and how far the town has come with each. */
export function goalLines(s: GameState): GoalLine[] {
  const goal = levelOf(s).goal;
  const lines: GoalLine[] = [{ id: 'people', have: s.buildings.reduce((n, b) => n + b.pop, 0), need: goal.people }];
  for (const id of ['culture', 'prosperity', 'peace'] as const) if (goal[id]) lines.push({ id, have: s.ratings[id], need: goal[id] });
  if (goal.favour) lines.push({ id: 'favour', have: s.favour, need: goal.favour });
  if (goal.gods) lines.push({ id: 'gods', have: Math.floor(Math.min(...GODS.map((g) => s.gods[g].mood))), need: goal.gods });
  if (goal.years) lines.push({ id: 'years', have: Math.min(goal.years, Math.floor(s.tick / months(12))), need: goal.years });
  if (goal.found) lines.push({ id: 'found', have: s.found.includes(goal.found) ? 1 : 0, need: 1, land: goal.found });
  if (goal.work) lines.push({ id: 'work', have: stagesDone(s, goal.work), need: WORK_STAGES, kind: goal.work });
  return lines;
}

/** How many stages of a work are built: all of them once it stands finished, none if there is no site. */
function stagesDone(s: GameState, kind: WorkKind): number {
  const b = s.buildings.find((o) => o.kind === kind);
  return !b ? 0 : b.build ? b.build.stage : WORK_STAGES;
}

export const goalsMet = (s: GameState): boolean => goalLines(s).every((g) => g.have >= g.need);
