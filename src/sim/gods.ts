import { Building, GODS, God, GameState, GodState, TICKS_PER_MONTH } from './types';

/** How far a god's mood may move towards its target in a month. */
export const GOD_STEP = 4;
/** The mood every god starts at. */
export const GOD_START = 50;
/** Taken off a god's target for each year gone by without a festival to them. */
export const NO_FESTIVAL_PER_YEAR = 5;
/** A temple's priest counts three times a shrine's when working out which houses are reached. */
export const SHRINE_WEIGHT = 1;
export const TEMPLE_WEIGHT = 3;

const YEAR = TICKS_PER_MONTH * 12;

export const freshGod = (): GodState => ({ mood: GOD_START, lastFestival: 0, low: 0, lastBlessing: 0, until: 0, glow: 0, warned: false, ward: false });

export const freshGods = (): Record<God, GodState> => ({ ataegina: freshGod(), nabia: freshGod(), bandua: freshGod(), endovelicus: freshGod() });

/** The god a shrine or temple is dedicated to: the one it was given, or for an old building one picked by its id. */
export const godOf = (b: Building): God => b.temple?.god ?? GODS[b.id % GODS.length];

/** Is this a place of worship? */
export const isHolyPlace = (b: Building): boolean => b.kind === 'shrine' || b.kind === 'temple';

/** Bits in a house's `faith`: a byte a month for three months, shrine visits in the low nibble and temple visits in the high one. */
const SHRINE_BIT = (g: God): number => 1 << GODS.indexOf(g);
const TEMPLE_BIT = (g: God): number => 1 << (4 + GODS.indexOf(g));
const MONTHS_KEPT = 3;
const KEPT = (1 << (8 * MONTHS_KEPT)) - 1;

/** A priest of this god's, sent from `from`, has called at this house. */
export function visit(house: Building, from: Building): void {
  const g = godOf(from);
  house.faith = (house.faith ?? 0) | (from.kind === 'temple' ? TEMPLE_BIT(g) : SHRINE_BIT(g));
}

/** What a house made of the god's visits in the last three months: 3 if a temple's priest called, 1 if a shrine's, else 0. */
function reach(house: Building, g: God): number {
  const f = house.faith ?? 0;
  let w = 0;
  for (let m = 0; m < MONTHS_KEPT; m++) {
    const month = (f >> (8 * m)) & 0xff;
    if (month & TEMPLE_BIT(g)) return TEMPLE_WEIGHT;
    if (month & SHRINE_BIT(g)) w = SHRINE_WEIGHT;
  }
  return w;
}

/** The share of the town's lived-in houses this god's priests reach, a temple's call counting three times, 0 to 1. */
export function coverage(s: GameState, g: God): number {
  let homes = 0;
  let weight = 0;
  for (const b of s.buildings) {
    if (b.kind !== 'house' || b.level < 1) continue;
    homes++;
    weight += reach(b, g);
  }
  return homes ? Math.min(1, weight / homes) : 0;
}

/** The number of shrines and temples dedicated to a god. */
export const holyPlaces = (s: GameState, g: God): { shrines: number; temples: number } => {
  let shrines = 0;
  let temples = 0;
  for (const b of s.buildings) if (godOf(b) === g) (b.kind === 'shrine' ? shrines++ : b.kind === 'temple' && temples++);
  return { shrines, temples };
};

/** Whole years since the last festival to this god, or since the founding if there never was one. */
export const yearsWithout = (s: GameState, g: God): number => Math.floor((s.tick - s.gods[g].lastFestival) / YEAR);

/** Where the god's mood is heading: how well the town worships, what the last festival still adds, less a little for each year of neglect. */
export function targetMood(s: GameState, g: God): number {
  const t = coverage(s, g) * 100 + s.gods[g].glow - NO_FESTIVAL_PER_YEAR * yearsWithout(s, g);
  return Math.max(0, Math.min(100, t));
}

/** Once a month: the moods move towards their targets, and the visits of the last month are written into the house's three-month memory. */
export function stepGods(s: GameState): void {
  if (s.tick % TICKS_PER_MONTH !== 0) return;
  for (const g of GODS) {
    const god = s.gods[g];
    const target = targetMood(s, g);
    god.mood = god.mood < target ? Math.min(target, god.mood + GOD_STEP) : Math.max(target, god.mood - GOD_STEP);
  }
  for (const b of s.buildings) if (b.faith) b.faith = (b.faith << 8) & KEPT;
}
