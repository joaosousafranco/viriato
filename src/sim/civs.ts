import { GOODS, Good, KINDS, Kind, LevelId } from './types';

/** The civilizations of the game. Rome is the only one so far. */
export type CivId = 'rome';

/** Years as integers, negative before Christ; there is no year 0. */
export interface Span {
  from: number;
  to: number;
}

export interface Civ extends Span {
  id: CivId;
  /** What it can build. A shared kind, such as a road, may be listed by several civilizations. */
  kinds: readonly Kind[];
  /** Not enforced anywhere yet: what a civilization can build is decided by `kinds`, via `offers`. */
  goods: readonly Good[];
  /** The folder under public/ that holds its models. */
  art: string;
  /** The only level a new game of this civilization may start on. */
  first: LevelId;
}

export const CIVS: Civ[] = [
  // From the Romans landing in Hispania to the Suebi, Vandals and Alans crossing the Pyrenees.
  { id: 'rome', from: -218, to: 409, kinds: Object.keys(KINDS) as Kind[], goods: GOODS, art: 'models', first: 'valley' },
];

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
  if (!overlaps(a, b)) return null;
  return { trade: true, raids: true, favourPerRoute: FOREIGN_ROUTE_FAVOUR };
}
