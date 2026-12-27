import { shiftFavour } from './favour';
import { tell } from './economy';
import { book } from './ledger';
import { distanceTo } from './paths';
import { Building, GameState, TICKS_PER_DAY, TICKS_PER_MONTH, hash } from './types';

/** The four stables of a Roman circus. */
export const COLOURS = ['red', 'white', 'blue', 'green'] as const;
export type Colour = (typeof COLOURS)[number];
/** How many drivers' names `strings.ts` holds. */
export const DRIVERS = 12;

export const RACE_COST = 150;
export const RACE_TICKS = 5 * TICKS_PER_DAY;
/** Months the houses in reach have their races, and how far from the circus that reaches. */
export const RACE_MONTHS = 6;
export const RACE_REACH = 14;
/** A champion driver leaves the track after this many starts. */
export const CAREER = 8;

export interface Driver {
  name: number;
  colour: Colour;
}
export interface RaceDays {
  last: number; // tick of the last race day; -1 never
  until: number; // tick the race now running ends; 0 none
  favourite: Colour | null; // the colour the town cheers
  champion: (Driver & { wins: number; starts: number }) | null;
  won: Driver | null; // who took the last race
}
export const noRaces = (): RaceDays => ({ last: -1, until: 0, favourite: null, champion: null, won: null });

/** A save's race days made safe: a colour or driver this game does not know is forgotten, with what hung on it. */
export function mendRaces(v: unknown): RaceDays {
  const r = (typeof v === 'object' && v !== null && !Array.isArray(v) ? v : {}) as Record<string, unknown>;
  const num = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);
  const colour = (c: unknown): Colour | null => (COLOURS.includes(c as Colour) ? (c as Colour) : null);
  const driver = (d: unknown): Driver | null => {
    const { name, colour: c } = (typeof d === 'object' && d !== null ? d : {}) as Record<string, unknown>;
    return num(name) && Number.isInteger(name) && name >= 0 && name < DRIVERS && colour(c) ? { name, colour: colour(c)! } : null;
  };
  const champion = driver(r.champion);
  const record = r.champion as { wins?: unknown; starts?: unknown };
  return {
    last: num(r.last) ? r.last : -1,
    until: num(r.until) ? r.until : 0,
    favourite: colour(r.favourite),
    champion: champion && num(record.wins) && num(record.starts) ? { ...champion, wins: record.wins, starts: record.starts } : null,
    won: driver(r.won),
  };
}

export const circusOf = (s: GameState): Building | undefined => s.buildings.find((b) => b.kind === 'circus' && !b.build && b.staffed);
export const racing = (s: GameState): boolean => s.raceDays.until > s.tick;
export const holdsRaces = (s: GameState): boolean => s.civ === 'rome' || s.civ === 'italia';

export type RaceRefusal = 'civ' | 'circus' | 'running' | 'year' | 'money';
export function canHoldRace(s: GameState): RaceRefusal | null {
  if (!holdsRaces(s)) return 'civ';
  if (!circusOf(s)) return 'circus';
  if (racing(s)) return 'running';
  if (s.raceDays.last >= 0 && s.tick - s.raceDays.last < 12 * TICKS_PER_MONTH) return 'year';
  return s.funds < RACE_COST ? 'money' : null;
}

export function holdRace(s: GameState): boolean {
  if (s.status !== 'playing' || canHoldRace(s)) return false;
  s.funds -= RACE_COST;
  book(s, 'festivals', RACE_COST);
  s.raceDays.last = s.tick;
  s.raceDays.until = s.tick + RACE_TICKS;
  tell(s, 'raceDay');
  return true;
}

export function chooseColour(s: GameState, colour: Colour): void {
  s.raceDays.favourite = colour;
}

const pick = <T>(list: readonly T[], roll: number): T => list[Math.floor(roll * list.length)];

/** A number of its own for each town, so that no two share one history of races. */
const townSeed = (level: string): number => [...level].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) | 0, 7);

/** The race is run: the champion takes it half the time, a driver of another stable otherwise. */
function finish(s: GameState): void {
  const r = s.raceDays;
  const year = Math.floor(r.last / (12 * TICKS_PER_MONTH));
  const town = townSeed(s.level);
  const roll = (n: number): number => hash(year, n, town);
  r.champion ??= { name: Math.floor(roll(53) * DRIVERS), colour: pick(COLOURS, roll(59)), wins: 0, starts: 0 };
  const c = r.champion;
  const took = roll(47) < 0.5;
  const rival = pick(COLOURS.filter((x) => x !== c.colour), roll(61));
  r.won = took ? { name: c.name, colour: c.colour } : { name: (c.name + 1 + Math.floor(roll(67) * (DRIVERS - 1))) % DRIVERS, colour: rival };
  c.starts++;
  if (took) c.wins++;
  if (c.starts >= CAREER) r.champion = null;
  r.until = 0;
  for (const circus of s.buildings)
    if (circus.kind === 'circus' && circus.staffed)
      for (const h of s.buildings) if (h.kind === 'house' && h.level >= 1 && distanceTo(circus, h.x, h.y) <= RACE_REACH) h.races = Math.max(h.races, RACE_MONTHS * TICKS_PER_MONTH);
  shiftFavour(s, r.won.colour === r.favourite ? 2 : 1);
  tell(s, 'raceWon');
}

export function stepRaces(s: GameState): void {
  if (s.raceDays.until && s.tick >= s.raceDays.until) finish(s);
}
