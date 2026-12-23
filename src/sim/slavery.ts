import { CivId } from './civs';
import { book } from './ledger';
import { BURN_TICKS, population, tell } from './economy';
import { SETTLER_GROUP, houseCapacity } from './houses';
import { distanceTo, roadNear, roadNextTo, roadPath } from './paths';
import { PartnerId, partnerById } from './partners';
import { partnersOf } from './trade';
import { spawn } from './walkers';
import { Building, GameState, Kind, TICKS_PER_MONTH, idx } from './types';

/**
 * Where enslaved people may be set to work, by civilization. A civilization with an empty list has no
 * slavery in its game yet: nobody is bought, taken or counted there.
 */
export const ENSLAVED_WORK: Record<CivId, readonly Kind[]> = {
  rome: ['farm', 'olivegrove', 'vineyard', 'pigfarm', 'claypit', 'lumberyard', 'mine'],
  // thralls of the steading: the barley fields, the fish racks, the timber camp, the soapstone quarry and the bog-iron pit
  norse: ['farm', 'fishrack', 'lumberyard', 'claypit', 'mine'],
  andalus: [],
  italia: ['farm', 'olivegrove', 'vineyard', 'pigfarm', 'claypit', 'lumberyard', 'mine'],
};

/** Kinds of work that weigh harder on the people doing it: the unrest they cause counts one and a half times. */
export const HARSH_WORK: readonly Kind[] = ['mine', 'claypit'];
export const HARSH_WEIGHT = 1.5;
/** What the unrest rises or falls by each month on the way to its target. */
export const UNREST_STEP = 5;
/** The unrest at which the town is told, and at which a card turns red. */
export const UNREST_WARN = 70;
/** Months at full unrest before people flee or rise. */
export const REVOLT_MONTHS = 2;
/** How far, in tiles, a prefecture, tower or fort keeps watch over a workplace. */
export const GUARD_REACH = 12;
/** Months freeing people eases the unrest. */
export const FREED_MONTHS = 6;
/** What the unrest target is made of: points for each whole share of the enslaved to the people of the town. */
export const SHARE_WEIGHT = 300;
/** Past this share of the pool to the town the risk climbs faster: a large pool needs guards and food. */
export const LARGE_SHARE = 0.22;
export const LARGE_WEIGHT = 600;
/** Each person of the pool eats this much from the granaries each month: working people eat more than a house does. */
export const FOOD_PER_ENSLAVED_MONTH = 2;
/** What a granary holding food for six months of the pool takes off the risk. */
export const FED_RELIEF = 15;
export const FED_MONTHS = 6;
/** A camp with fewer free people than this has no unrest yet: the pool is not weighed against a handful of settlers. */
export const CAMP_POP = 60;
/** Fewer people than this are counted as this many, so a young town is not judged on a handful. */
export const FREE_FLOOR = 100;
export const HUNGER_UNREST = 30;
export const GUARD_RELIEF = 30;
export const FREED_RELIEF = 20;
/** A third of the survivors of a band beaten by a cohort are taken. */
export const CAPTIVE_SHARE = 3;
/** The part of a person's price a town pays when it sells. */
export const SELL_SHARE = 0.6;
/** The share of the pool that flees when it will not be held, and that goes with a revolt. */
export const FLIGHT_SHARE = 4;
export const REVOLT_SHARE = 3;
/** At most this many walkers are drawn for people leaving or arriving at once. */
const SHOWN = 4;

/** Is there slavery in this town's game at all? */
export const hasSlavery = (s: GameState): boolean => ENSLAVED_WORK[s.civ].length > 0;

/** May enslaved people be set to work in this kind of building here: allowed by the game, and chosen by the player? */
export const worksHere = (s: GameState, kind: Kind): boolean => s.enslaved.kinds.includes(kind) && ENSLAVED_WORK[s.civ].includes(kind);

/** Choose whether enslaved people work in one kind of building. Kinds the game does not allow are ignored. */
export function setAllowed(s: GameState, kind: Kind, on: boolean): void {
  if (!ENSLAVED_WORK[s.civ].includes(kind)) return;
  const have = s.enslaved.kinds.includes(kind);
  if (on && !have) s.enslaved.kinds.push(kind);
  else if (!on && have) s.enslaved.kinds = s.enslaved.kinds.filter((k) => k !== kind);
}

/** How many of the pool are at work. */
export const atWork = (s: GameState): number => s.buildings.reduce((n, b) => n + (b.enslaved ?? 0), 0);
/** How many of the pool have no work set. */
export const idleCount = (s: GameState): number => Math.max(0, s.enslaved.people - atWork(s));

const GUARDS: readonly Kind[] = ['prefecture', 'tower', 'fort'];

/** Is this building within sight of a staffed post? */
export const guarded = (s: GameState, b: Building): boolean =>
  s.buildings.some((g) => GUARDS.includes(g.kind) && g.staffed && distanceTo(g, b.x, b.y) <= GUARD_REACH);

/** Where the pool lives when it has no work: the middle of the houses, or the entry of a town with none. */
function campOf(s: GameState): { x: number; y: number } {
  const homes = s.buildings.filter((b) => b.kind === 'house');
  if (!homes.length) return { x: s.entry.x, y: s.entry.y };
  return { x: Math.round(homes.reduce((n, b) => n + b.x, 0) / homes.length), y: Math.round(homes.reduce((n, b) => n + b.y, 0) / homes.length) };
}

/**
 * The share, 0..1, of the workplaces holding enslaved people that a guard post reaches. With nobody at work, the pool is
 * judged where it lives: all of it is guarded, or none is.
 */
export function guardShare(s: GameState): number {
  const places = s.buildings.filter((b) => (b.enslaved ?? 0) > 0);
  if (places.length) return places.filter((b) => guarded(s, b)).length / places.length;
  if (s.enslaved.people <= 0) return 0;
  const c = campOf(s);
  return s.buildings.some((g) => GUARDS.includes(g.kind) && g.staffed && distanceTo(g, c.x, c.y) <= GUARD_REACH) ? 1 : 0;
}

const granaryFood = (s: GameState): number => s.buildings.reduce((n, b) => (b.kind === 'granary' ? n + b.food : n), 0);

/** The pool's food for two months is not in the granaries. */
export const hungry = (s: GameState): boolean => s.enslaved.people > 0 && granaryFood(s) < s.enslaved.people * FOOD_PER_ENSLAVED_MONTH * 2;

/** The granaries hold food for the pool for six months or more. */
const fed = (s: GameState): boolean => s.enslaved.people > 0 && granaryFood(s) >= s.enslaved.people * FOOD_PER_ENSLAVED_MONTH * FED_MONTHS;

const freedRecently = (s: GameState): boolean => s.enslaved.freedAt > 0 && s.tick - s.enslaved.freedAt < FREED_MONTHS * TICKS_PER_MONTH;

/**
 * Where the revolt risk is heading, 0..100. It rises with the share of the enslaved to the people of the
 * town (harsh work counts more), and with hunger; it falls with guards in reach, and for some months after people are freed.
 */
export function unrestTarget(s: GameState): number {
  const e = s.enslaved;
  if (e.people <= 0 || population(s) < CAMP_POP) return 0;
  let weighted = idleCount(s);
  for (const b of s.buildings) if (b.enslaved) weighted += b.enslaved * (HARSH_WORK.includes(b.kind) ? HARSH_WEIGHT : 1);
  const share = weighted / (Math.max(population(s), FREE_FLOOR) + e.people);
  const raw =
    SHARE_WEIGHT * share +
    LARGE_WEIGHT * Math.max(0, share - LARGE_SHARE) +
    (hungry(s) ? HUNGER_UNREST : 0) -
    (fed(s) ? FED_RELIEF : 0) -
    GUARD_RELIEF * guardShare(s) -
    (freedRecently(s) ? FREED_RELIEF * e.relief : 0);
  return Math.max(0, Math.min(100, raw));
}

/** What a card says in words: the unrest, whole. */
export const riskOf = (s: GameState): number => Math.round(s.enslaved.unrest);

/** Walkers of `role` leaving or arriving, one per few people, up to a handful. */
function show(s: GameState, role: 'bought' | 'fleeing', n: number, near: Building | null, from: Building | null = null): void {
  const entry = (from ? (roadNextTo(s, from) ?? roadNear(s, from)) : null) ?? idx(s.entry.x, s.entry.y);
  const at = near ? (roadNextTo(s, near) ?? roadNear(s, near)) : entry;
  if (at === null) return;
  const path = roadPath(s, role === 'bought' ? entry : at, role === 'bought' ? (at as number) : entry);
  if (!path) return;
  for (let k = 0; k < Math.min(SHOWN, n); k++)
    spawn(s, role, near ?? s.buildings[0], role === 'bought' ? entry : at, {
      cargo: 1,
      path: path.slice(),
      ...(role === 'bought' ? { target: near ? near.id : 0 } : { returning: true }),
    });
}

/** The workplace holding the most enslaved people, the lowest id first on a tie. */
const largest = (s: GameState): Building | null => {
  let best: Building | null = null;
  for (const b of s.buildings) if ((b.enslaved ?? 0) > (best?.enslaved ?? 0)) best = b;
  return best;
};

/** The year's allowance with a town, in people. */
const left = (s: GameState, id: PartnerId, which: 'sells' | 'buys'): number => {
  const have = partnerById(id).slaves?.[which] ?? 0;
  return Math.max(0, have - (s.traded[`${id}:${which === 'sells' ? 'slaves' : 'slaves-sold'}`] ?? 0));
};

/** How many people could be bought from a town now: its yearly allowance, the open route and the treasury. */
export function canBuy(s: GameState, id: PartnerId): number {
  const p = partnerById(id);
  if (!hasSlavery(s) || !p.slaves || !s.routes.includes(id) || !partnersOf(s).some((o) => o.id === id)) return 0;
  return Math.max(0, Math.min(left(s, id, 'sells'), Math.floor(s.funds / p.slaves.price)));
}

/** How many people could be sold to a town now. */
export function canSell(s: GameState, id: PartnerId): number {
  const p = partnerById(id);
  if (!hasSlavery(s) || !p.slaves || !s.routes.includes(id) || !partnersOf(s).some((o) => o.id === id)) return 0;
  return Math.min(left(s, id, 'buys'), s.enslaved.people);
}

/** Take people off the workplaces when the pool is smaller than the number at work, the highest ids first. */
function trimCrews(s: GameState): void {
  let over = atWork(s) - s.enslaved.people;
  for (let i = s.buildings.length - 1; i >= 0 && over > 0; i--) {
    const b = s.buildings[i];
    const cut = Math.min(b.enslaved ?? 0, over);
    if (cut <= 0) continue;
    over -= cut;
    b.workers = Math.max(0, (b.workers ?? 0) - cut);
    b.staffed = b.workers > 0;
    if (b.enslaved! - cut > 0) b.enslaved = b.enslaved! - cut;
    else delete b.enslaved;
  }
}

/** A count asked for, as a whole number: anything that is not above zero (NaN, a negative) is none. Infinity is kept, for 'as many as possible', and each caller caps it. */
const wholeCount = (n: number): number => (n > 0 ? Math.floor(n) : 0);

/** Buy people from a town on an open route. Returns how many were bought: limited by the town's yearly allowance and the treasury. */
export function buyEnslaved(s: GameState, id: PartnerId, n: number): number {
  const p = partnerById(id);
  if (!hasSlavery(s) || !p.slaves || !s.routes.includes(id) || !partnersOf(s).some((o) => o.id === id)) return 0;
  const count = Math.min(wholeCount(n), canBuy(s, id));
  if (count <= 0) return 0;
  const cost = count * p.slaves.price;
  s.funds -= cost;
  book(s, 'imports', cost);
  s.tradeSpent += cost;
  s.traded[`${id}:slaves`] = (s.traded[`${id}:slaves`] ?? 0) + count;
  s.enslaved.people += count;
  const work = s.buildings.find((b) => worksHere(s, b.kind) && b.staffed) ?? s.buildings.find((b) => worksHere(s, b.kind)) ?? null;
  if (work) show(s, 'bought', count, work);
  return count;
}

/** People brought home by force, from a raid: they join the pool at the quay and walk to work from there. Returns how many joined. */
export function takeCaptives(s: GameState, n: number, from: Building | null): number {
  const count = Number.isFinite(n) ? wholeCount(n) : 0;
  if (!hasSlavery(s) || count <= 0) return 0;
  s.enslaved.people += count;
  const work = s.buildings.find((b) => worksHere(s, b.kind) && b.staffed) ?? s.buildings.find((b) => worksHere(s, b.kind)) ?? null;
  if (work) show(s, 'bought', count, work, from);
  return count;
}

/** Sell people to a town that buys them, at less than they cost to buy. Returns how many were sold. */
export function sellEnslaved(s: GameState, id: PartnerId, n: number): number {
  const p = partnerById(id);
  if (!hasSlavery(s) || !p.slaves || !s.routes.includes(id) || !partnersOf(s).some((o) => o.id === id)) return 0;
  const count = Math.min(wholeCount(n), canSell(s, id));
  if (count <= 0) return 0;
  const gain = Math.floor(count * p.slaves.price * SELL_SHARE);
  s.funds += gain;
  book(s, 'trade', gain);
  s.tradeIncome += gain;
  s.traded[`${id}:slaves-sold`] = (s.traded[`${id}:slaves-sold`] ?? 0) + count;
  s.enslaved.people -= count;
  trimCrews(s);
  return count;
}

/** Houses with room, nearest the road a person stands on first, and how many each can take. */
function rooms(s: GameState): { house: Building; room: number }[] {
  return s.buildings
    .filter((b) => b.kind === 'house' && houseCapacity(b) - b.pop - b.incoming > 0 && roadNear(s, b) !== null)
    .map((house) => ({ house, room: houseCapacity(house) - house.pop - house.incoming }));
}

/** How many people the houses could take now. */
export const roomToFree = (s: GameState): number => rooms(s).reduce((n, r) => n + r.room, 0);

/**
 * Free people. They walk to houses with room and count as people of the town from then on. Returns how many were freed:
 * no more than the pool, and no more than the houses can hold, so no one is left without a place.
 */
export function free(s: GameState, n: number): number {
  const e = s.enslaved;
  let want = Math.min(wholeCount(n), e.people);
  if (want <= 0) return 0;
  const from = largest(s);
  const start = (from ? (roadNextTo(s, from) ?? roadNear(s, from)) : null) ?? idx(s.entry.x, s.entry.y);
  let freed = 0;
  for (const { house, room } of rooms(s)) {
    let left = room;
    while (want > 0 && left > 0) {
      const to = roadNear(s, house);
      const path = to === null ? null : roadPath(s, start, to);
      if (!path) break;
      const group = Math.min(SETTLER_GROUP, want, left);
      house.incoming += group;
      spawn(s, 'settler', house, start, { target: house.id, path, cargo: group });
      want -= group;
      left -= group;
      freed += group;
    }
    if (want <= 0) break;
  }
  if (freed > 0) {
    const share = freed / e.people;
    e.people -= freed;
    // the relief is judged on the share freed, and a window already running is not stretched by freeing again
    if (!freedRecently(s)) {
      e.freedAt = s.tick;
      e.relief = share;
    } else e.relief = Math.max(e.relief, share);
    trimCrews(s);
  }
  return freed;
}

/** A band is over: if a cohort beat it, a third of those who got away are taken. */
function resolveBand(s: GameState): void {
  const e = s.enslaved;
  if (s.raiders.length) return;
  if (!e.fled && !e.fell) {
    e.cohortKills = 0;
    return;
  }
  const beaten = e.fell > 0 && e.cohortKills > 0;
  const taken = beaten ? Math.floor(e.fled / CAPTIVE_SHARE) : 0;
  e.fled = 0;
  e.fell = 0;
  e.cohortKills = 0;
  if (taken > 0) {
    e.people += taken;
    tell(s, 'captives');
  }
}

/** Some of the people leave: they walk to the edge of the map and are gone. */
function leave(s: GameState, n: number, from: Building | null): void {
  const going = Math.min(n, s.enslaved.people);
  s.enslaved.people -= going;
  show(s, 'fleeing', going, from);
  trimCrews(s);
}

/** Runs every tick: the band's aftermath at once, the rest once a month. */
export function stepSlavery(s: GameState): void {
  if (!hasSlavery(s)) return;
  resolveBand(s);
  if (s.tick % TICKS_PER_MONTH !== 0) return;
  const e = s.enslaved;
  if (e.people <= 0) {
    if (e.unrest > 0) e.unrest = Math.max(0, e.unrest - UNREST_STEP);
    e.high = 0;
    if (e.unrest < UNREST_WARN) e.warned = false;
    return;
  }
  // the pool eats from the granaries; hunger shows in the target
  let eat = e.people * FOOD_PER_ENSLAVED_MONTH;
  for (const b of s.buildings) {
    if (b.kind !== 'granary' || eat <= 0) continue;
    const take = Math.min(b.food, eat);
    b.food -= take;
    eat -= take;
  }
  const target = unrestTarget(s);
  e.unrest = e.unrest < target ? Math.min(target, e.unrest + UNREST_STEP) : Math.max(target, e.unrest - UNREST_STEP);
  if (e.unrest >= UNREST_WARN && !e.warned) {
    e.warned = true;
    tell(s, 'enslavedWarn');
  } else if (e.unrest < UNREST_WARN) e.warned = false;
  e.high = e.unrest >= 100 ? e.high + 1 : 0;
  if (e.high < REVOLT_MONTHS) return;
  const place = largest(s);
  if (place && guardShare(s) < 0.5) {
    // no one watches over them: the workplace with the most is set alight, and a third go
    place.burn = BURN_TICKS;
    tell(s, 'revolt');
    leave(s, Math.ceil(e.people / REVOLT_SHARE), place);
  } else {
    tell(s, 'flight');
    leave(s, Math.ceil(e.people / FLIGHT_SHARE), place);
  }
  e.unrest = Math.floor(e.unrest / 2);
  e.high = 0;
  e.warned = e.unrest >= UNREST_WARN;
}
