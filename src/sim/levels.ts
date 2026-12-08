import { River, estuaryRiver, estuaryTiles, mountainRiver, mountainTiles, plainTiles, valleyRiver, valleyTiles } from './maps';
import { FIRST_RAID, GameState, LevelId, MAP_SIZE, ROAD, TICKS_PER_MONTH, idx } from './types';

/** What a town has to achieve. Every level asks for people; some ask for more. */
export interface Goal {
  people: number;
  /** People living in houses of this level or better. */
  homes?: { level: number; people: number };
  /** Denarii earned from the caravans. */
  trade?: number;
  /** Raiders cut down. */
  raiders?: number;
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
}

export interface Level {
  id: LevelId;
  funds: number;
  goal: Goal;
  /** Tick the first raiders set out, and how long between bands after that. */
  firstRaid: number;
  raidEvery: number;
  land: Land;
  tiles(): number[];
}

const months = (n: number): number => TICKS_PER_MONTH * n;

export const LEVELS: Level[] = [
  {
    id: 'valley',
    funds: 3000,
    goal: { people: 150 },
    firstRaid: FIRST_RAID,
    raidEvery: months(18),
    land: { river: valleyRiver, hills: 1, dryness: 0 },
    tiles: valleyTiles,
  },
  {
    id: 'estuary',
    funds: 3500,
    goal: { people: 300, trade: 1500 },
    firstRaid: months(36),
    raidEvery: months(24),
    land: { river: estuaryRiver, hills: 0.55, dryness: 0 },
    tiles: estuaryTiles,
  },
  {
    id: 'plain',
    funds: 4500,
    goal: { people: 250, homes: { level: 6, people: 100 } },
    firstRaid: months(30),
    raidEvery: months(18),
    land: { river: null, hills: 0.3, dryness: 1 },
    tiles: plainTiles,
  },
  {
    id: 'mountain',
    funds: 4000,
    goal: { people: 250, raiders: 15 },
    firstRaid: months(12),
    raidEvery: months(12),
    land: { river: mountainRiver, hills: 1.9, dryness: 0.3, crags: true },
    tiles: mountainTiles,
  },
];

export function levelById(id: LevelId): Level {
  return LEVELS.find((l) => l.id === id) ?? LEVELS[0];
}

export function levelOf(s: GameState): Level {
  return levelById(s.level);
}

/** A new town on one of the levels: deterministic 60x60 map with a short road in from the west. */
export function createLevel(id: LevelId): GameState {
  const level = levelById(id);
  const occ = new Array<number>(MAP_SIZE * MAP_SIZE).fill(0);
  const entry = { x: 0, y: 30 };
  for (let x = 0; x < 6; x++) occ[idx(x, entry.y)] = ROAD;

  return {
    version: 1,
    level: level.id,
    tick: 0,
    funds: level.funds,
    speed: 1,
    tiles: level.tiles(),
    occ,
    buildings: [],
    walkers: [],
    rubble: [],
    ruins: [],
    blocks: [],
    passes: {},
    pipes: [],
    gates: [],
    raiders: [],
    nextRaid: level.firstRaid,
    raids: 0,
    raidersSlain: 0,
    trade: {},
    tradeIncome: 0,
    tradeSpent: 0,
    news: [],
    nextId: 1,
    entry,
    status: 'playing',
    taxCollected: 0,
    wonOnce: false,
  };
}

/** Level 1, "The Valley". */
export const createLevel1 = (): GameState => createLevel('valley');

export interface GoalLine {
  id: 'people' | 'homes' | 'trade' | 'raiders';
  have: number;
  need: number;
  /** For `homes`: the house level asked for. */
  level?: number;
}

/** The level's goals and how far the town has come with each. */
export function goalLines(s: GameState): GoalLine[] {
  const goal = levelOf(s).goal;
  const people = (atLeast: number): number => s.buildings.reduce((n, b) => (b.level >= atLeast || atLeast === 0 ? n + b.pop : n), 0);
  const lines: GoalLine[] = [{ id: 'people', have: people(0), need: goal.people }];
  if (goal.homes) lines.push({ id: 'homes', have: people(goal.homes.level), need: goal.homes.people, level: goal.homes.level });
  if (goal.trade) lines.push({ id: 'trade', have: s.tradeIncome, need: goal.trade });
  if (goal.raiders) lines.push({ id: 'raiders', have: s.raidersSlain, need: goal.raiders });
  return lines;
}

export const goalsMet = (s: GameState): boolean => goalLines(s).every((g) => g.have >= g.need);
