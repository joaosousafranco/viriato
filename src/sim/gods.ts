import { CivId, civById, makesIn } from './civs';
import { population, tell } from './economy';
import { shiftFavour } from './favour';
import { book } from './ledger';
import { townStock } from './trade';
import { CROP_KINDS, cropStage } from './crops';
import { turnRound } from './ships';
import { CART_LOAD, GOODS_LOAD, SHRINE_TICKS } from './walkers';
import { SICK_FROM_LEVEL } from './sickness';
import { Building, GODS, Good, God, GameState, GodState, PRESSURE_MIN_POP, TICKS_PER_MONTH, hash } from './types';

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
/** How long Njord's ward waits for a ship: a year from the blessing, as a wrath lasts a year. */
export const WARD_TICKS = YEAR;

/** Is Njord's ward on and not yet run out? (Nabia's `until` is the ward's end: the Norse never feel her wrath as a curse.) */
export const wardActive = (s: GameState): boolean => s.gods.nabia.ward && s.tick < s.gods.nabia.until;
/** A god this displeased is named in the news, once for each time the mood goes down to it. */
export const ANGRY_AT = 30;
/** At this mood or less for `WRATH_MONTHS` in a row the god's wrath falls. */
export const WRATH_AT = 15;
export const WRATH_MONTHS = 3;
/** After a wrath, this many months more of it must be earned before the next. */
export const WRATH_COOLDOWN = 3;
/** At this mood or more a god may bless the town, once a year at most. */
export const BLESS_AT = 80;
export const BLESSING_GAP = YEAR;
/** How long a farm or fishery lies idle under a god's curse, and how long Bandua's gates stay weak. */
export const BLIGHT_TICKS = TICKS_PER_MONTH * 3;
export const GATE_CURSE_TICKS = YEAR;
/** How much faster raiders break a gate while Bandua is angry. */
export const GATE_CURSE_SPEED = 2;

export const freshGod = (): GodState => ({ mood: GOD_START, lastFestival: 0, since: 0, low: 0, lastBlessing: 0, until: 0, glow: 0, warned: false, ward: false });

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

/** Whole years since the last festival to this god, or since the founding (or, for an old save, the day it was loaded) if there never was one. */
export const yearsWithout = (s: GameState, g: God): number => Math.floor((s.tick - Math.max(s.gods[g].lastFestival, s.gods[g].since)) / YEAR);

/** Where the god's mood is heading: how well the town worships, what the last festival still adds, less a little for each year of neglect. */
export function targetMood(s: GameState, g: God): number {
  const t = coverage(s, g) * 100 + s.gods[g].glow - NO_FESTIVAL_PER_YEAR * yearsWithout(s, g);
  return Math.max(0, Math.min(100, t));
}

export type FestivalSize = 'small' | 'medium' | 'grand';
export const FESTIVAL_SIZES: FestivalSize[] = ['small', 'medium', 'grand'];
/** What a festival costs in denarii and wine, how far it lifts the god's mood at once, and what it earns with Viriato. */
export const FESTIVALS: Record<FestivalSize, { cost: number; wine: number; mood: number; favour: number }> = {
  small: { cost: 60, wine: 0, mood: 15, favour: 1 },
  medium: { cost: 150, wine: 0, mood: 30, favour: 2 },
  grand: { cost: 300, wine: 20, mood: 50, favour: 3 },
};
/** How long the streets stay hung with garlands after a festival, and how long its procession walks. */
export const GARLAND_TICKS = TICKS_PER_MONTH;
export const PROCESSION_TICKS = TICKS_PER_MONTH / 2;

/** The drink a grand festival asks for: wine in Rome, mead among the Norse. A civilization with neither is asked for nothing. */
const DRINKS: Partial<Record<CivId, Good>> = { rome: 'wine', norse: 'mead' };
export const festivalDrink = (civ: CivId): Good | undefined => DRINKS[civ];

/** What a festival takes besides money: the same amount of the civilization's own drink. */
export function festivalNeed(s: GameState, size: FestivalSize): { good: Good | undefined; n: number } {
  const good = festivalDrink(s.civ);
  return { good, n: good && civById(s.civ).goods.includes(good) ? FESTIVALS[size].wine : 0 };
}

export type FestivalWhy = 'temple' | 'year' | 'money' | 'drink';

/** May a festival of this size be held to this god now, and if not, the first thing in the way. */
export function canHoldFestival(s: GameState, g: God, size: FestivalSize): { ok: true } | { ok: false; why: FestivalWhy } {
  const f = FESTIVALS[size];
  if (!s.buildings.some((b) => isHolyPlace(b) && godOf(b) === g)) return { ok: false, why: 'temple' };
  const last = s.gods[g].lastFestival;
  if (last > 0 && s.tick - last < YEAR) return { ok: false, why: 'year' };
  if (s.funds < f.cost) return { ok: false, why: 'money' };
  const need = festivalNeed(s, size);
  if (need.good && townStock(s, need.good) < need.n) return { ok: false, why: 'drink' };
  return { ok: true };
}

/** Hold the festival: pay for it, lift the god, and please Viriato a little. False, and nothing paid, if it may not be held. */
export function holdFestival(s: GameState, g: God, size: FestivalSize): boolean {
  if (s.status !== 'playing' || !canHoldFestival(s, g, size).ok) return false;
  const f = FESTIVALS[size];
  s.funds -= f.cost;
  book(s, 'festivals', f.cost);
  const need = festivalNeed(s, size);
  let wine = need.n;
  for (const b of s.buildings) {
    if (wine <= 0) break;
    if (b.kind !== 'warehouse' && b.kind !== 'tradepost' && b.kind !== 'dock') continue;
    const take = Math.min(wine, b.goods[need.good!] ?? 0);
    if (take <= 0) continue;
    b.goods[need.good!] = (b.goods[need.good!] ?? 0) - take;
    wine -= take;
  }
  const god = s.gods[g];
  god.mood = Math.min(100, god.mood + f.mood);
  god.glow = f.mood;
  god.lastFestival = s.tick;
  shiftFavour(s, f.favour);
  tell(s, `festival:${g}`);
  return true;
}

/** Is the god's festival still fresh: the procession walking, or the garlands up? Returns the ticks since it began, or null. */
export function festivalAge(s: GameState, g: God): number | null {
  const last = s.gods[g].lastFestival;
  return last > 0 && s.tick >= last ? s.tick - last : null;
}

/** The share a month's glow keeps in the next. */
const GLOW_KEEP = 0.75;
const STAGE_AT = [0.12, 0.45, 0.8];

const pick = <T>(list: T[], s: GameState, salt: number): T | undefined => list[Math.floor(hash(s.tick, salt) * list.length)];

export const isBlighted = (s: GameState, b: Building): boolean => (b.blight ?? 0) > s.tick;

/** Bring a crop on to the next stage. */
function advance(s: GameState, b: Building): void {
  const stage = cropStage(b, s.civ);
  if (stage === null || stage >= 3) return;
  const load = makesIn(s.civ, b.kind) === 'food' ? CART_LOAD : GOODS_LOAD;
  b.food = Math.max(b.food, Math.ceil(STAGE_AT[stage] * load - 1e-9));
}

const lived = (s: GameState): Building[] => s.buildings.filter((b) => b.kind === 'house' && b.level >= 1);

/** What each god gives a town it is pleased with. */
const BLESS: Record<God, (s: GameState) => void> = {
  ataegina: (s) => void s.buildings.filter((b) => CROP_KINDS.includes(b.kind) && !isBlighted(s, b)).forEach((b) => advance(s, b)),
  nabia: (s) => {
    s.buildings.filter((b) => b.kind === 'fishery' && !isBlighted(s, b)).forEach((b) => (b.food = CART_LOAD));
    // the Norse sail: Njord's blessing also lowers the risk of the next voyage (see `voyageRisk`)
    if (s.civ === 'norse') {
      s.gods.nabia.ward = true;
      s.gods.nabia.until = s.tick + WARD_TICKS;
    }
  },
  bandua: (s) => void (s.gods.bandua.ward = true),
  endovelicus: (s) => void lived(s).forEach((b) => (b.health = SHRINE_TICKS)),
};

/** What each god takes from a town it is angry with. False if there was nothing of the town's to take. */
const WRATH: Record<God, (s: GameState) => boolean> = {
  ataegina: (s) => {
    const b = pick(s.buildings.filter((o) => CROP_KINDS.includes(o.kind) && o.staffed && !isBlighted(s, o)), s, 3);
    if (!b) return false;
    b.food = 0;
    b.blight = s.tick + BLIGHT_TICKS;
    return true;
  },
  nabia: (s) => {
    // a ship still on its way in is turned back; failing that a fishery stops
    const o = pick(s.ships.filter((o) => !o.returning && o.wait === 0), s, 5);
    if (o && turnRound(s, o)) return true;
    const b = pick(s.buildings.filter((f) => f.kind === 'fishery' && f.staffed && !isBlighted(s, f)), s, 7);
    if (!b) return false;
    b.food = 0;
    b.blight = s.tick + BLIGHT_TICKS;
    return true;
  },
  bandua: (s) => {
    s.gods.bandua.until = s.tick + GATE_CURSE_TICKS;
    return true;
  },
  endovelicus: (s) => {
    const h = pick(lived(s).filter((o) => o.health > 0 && o.level >= SICK_FROM_LEVEL), s, 11);
    if (!h) return false;
    h.health = 0;
    h.sick = { risk: 100, until: h.sick?.until ?? 0 };
    return true;
  },
};

/** Ticks raiders take to break a gate or wall: Bandua's wrath halves it for a year. */
export const breachTicksIn = (s: GameState, base: number): number => (s.tick < s.gods.bandua.until ? Math.round(base / GATE_CURSE_SPEED) : base);

/** Once a month: the moods move towards their targets, angry gods warn and strike, pleased ones bless, and the visits of the last month are written into each house's three-month memory. */
export function stepGods(s: GameState): void {
  if (s.tick % TICKS_PER_MONTH !== 0) return;
  if (s.gods.nabia.ward && !wardActive(s)) s.gods.nabia.ward = false;
  // no god troubles a small town, nor any town in its first year on these rules
  const pressed = population(s) > PRESSURE_MIN_POP && s.tick >= s.grace;
  for (const g of GODS) {
    const god = s.gods[g];
    const target = targetMood(s, g);
    god.mood = god.mood < target ? Math.min(target, god.mood + GOD_STEP) : Math.max(target, god.mood - GOD_STEP);
    god.glow = god.glow * GLOW_KEEP < 1 ? 0 : god.glow * GLOW_KEEP;
    if (god.mood > ANGRY_AT) god.warned = false;
    // months of low mood count only once the god may trouble the town, and only after the town has been told
    if (!pressed) {
      god.low = Math.min(god.low, 0);
      continue;
    }
    const toldBefore = god.warned;
    // the months of warning count: the first is the one after the town was told
    god.low = toldBefore && god.mood <= WRATH_AT ? god.low + 1 : 0;
    if (god.mood <= ANGRY_AT && !god.warned) {
      god.warned = true;
      tell(s, `angry:${g}`);
    }
    if (god.low >= WRATH_MONTHS && WRATH[g](s)) {
      god.low = -WRATH_COOLDOWN;
      tell(s, `smitten:${g}`);
    }
    if (god.mood >= BLESS_AT && (god.lastBlessing === 0 || s.tick - god.lastBlessing >= BLESSING_GAP)) {
      god.lastBlessing = s.tick;
      BLESS[g](s);
      tell(s, `blessed:${g}`);
    }
  }
  for (const b of s.buildings) if (b.faith) b.faith = (b.faith << 8) & KEPT;
}
