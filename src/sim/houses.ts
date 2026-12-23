import { distanceTo, roadNear, roadPath } from './paths';
import { EAGER_INTERVAL, settlerBandOf } from './mood';
import { evict, spawn } from './walkers';
import { APPEAL, Building, GameState, HOUSE_CAPACITY, HOUSE_SLOTS, HouseSlot, MAX_HOUSE_LEVEL, TICKS_PER_MONTH, hash, idx } from './types';
import { CivId, houseGoodOf, houseGoodsOf } from './civs';
import { sickNow } from './sickness';
import { FOUNTAIN_RADIUS, WATER_TICKS, WELL_RADIUS, stepWater } from './water';

export { FOUNTAIN_RADIUS, WATER_TICKS, WELL_RADIUS };

export const EVOLVE_TICKS = 60;
export const DEVOLVE_TICKS = 160;
export const FOOD_PER_PERSON_MONTH = 1;
export const LARDER_MONTHS = 3;
export const SETTLER_INTERVAL = 20;
export const SETTLER_GROUP = 4;
export const MAX_SETTLERS = 8;
/** Past this many people, a town where under half are fed counts as short of food. */
export const HUNGER_LIMIT = 60;

/** Is the town fed well enough? Small camps always are. Settlers come regardless, while a house has room. */
export function wellFed(s: GameState): boolean {
  let pop = 0;
  let fed = 0;
  for (const b of s.buildings) {
    pop += b.pop + b.incoming;
    if (b.kind === 'house' && b.food > 0) fed += b.pop;
  }
  return pop < HUNGER_LIMIT || fed >= pop * 0.5;
}

export const houseCapacity = (b: Building): number => HOUSE_CAPACITY[Math.max(1, b.level)];
export const larderCap = (b: Building): number => b.pop * FOOD_PER_PERSON_MONTH * LARDER_MONTHS + 4;
/** The house level that cannot do without each good. Sellers start leaving it one level earlier. */
export const SLOT_LEVEL: Record<HouseSlot, number> = { goods5: 5, goods6: 6, goods7: 7, goods8: 8 };
/** People one unit of a good serves for a month. */
export const PEOPLE_PER_GOOD = 30;
export const goodsCap = (b: Building): number => 1 + b.pop / 10;

export interface Needs {
  road: boolean;
  water: boolean;
  food: boolean;
  shrine: boolean;
  baths: boolean;
  health: boolean;
  school: boolean;
  fun: boolean;
  groom: boolean;
  books: boolean;
  games: boolean;
  races: boolean;
  goods5: boolean;
  goods6: boolean;
  goods7: boolean;
  goods8: boolean;
  /** How pleasant the surroundings are. Only worked out for houses grand enough to care. */
  appeal: number;
}
export type Service = Exclude<keyof Needs, 'appeal'>;

/** What a house must have to hold each level, cumulatively. */
export const LEVEL_NEEDS: Service[][] = [[], ['road'], ['water'], ['food'], ['shrine'], ['baths', 'health', 'goods5'], ['school', 'fun', 'goods6'], ['groom', 'books', 'goods7'], ['games', 'races', 'goods8']];
/** What a house of this civilization must have to hold a level: the same, less the house goods its people cannot get. */
export function levelNeeds(civ: CivId, level: number): Service[] {
  return LEVEL_NEEDS[level].filter((k) => !(HOUSE_SLOTS as readonly string[]).includes(k) || houseGoodOf(civ, k as HouseSlot) !== undefined);
}
/** How pleasant the surroundings must be to hold each level. */
export const LEVEL_APPEAL = [0, 0, 0, 0, 0, 0, 2, 5, 9];
/** The first level that looks at surroundings at all: from here a spot with a negative appeal fails. A house is scanned from the level below, so it never rises into surroundings it cannot keep. */
export const APPEAL_FROM_LEVEL = 5;
/** Needs kept up by a visiting walker, counted down tick by tick. */
const VISITED = ['baths', 'health', 'school', 'fun', 'groom', 'books', 'games', 'races'] as const;

/** Sum of what nearby buildings add to or take from a spot's surroundings, by scanning every building. */
export function appealScan(s: GameState, b: Building): number {
  let a = 0;
  for (const g of s.buildings) {
    const v = APPEAL[g.kind];
    if (v && !g.build && distanceTo(g, b.x, b.y) <= v.radius) a += v.value;
  }
  return a;
}

/** What the buildings that change appeal look like, worked out once for a whole house step. Only set while `stepHouses` runs, when nothing is built or lost. */
let stepLayout: { s: GameState; sig: number } | null = null;
const cached = new WeakMap<Building, { sig: number; value: number }>();

function layout(s: GameState): number {
  let sig = s.buildings.length;
  for (const g of s.buildings) if (APPEAL[g.kind]) sig = (Math.imul(sig, 31) + g.id * 7 + g.x * 3 + g.y + (g.build ? 1000003 : 0)) | 0;
  return sig;
}

/** Appeal of a spot. During a house step it is rescanned only when a building that adds or takes it has come or gone; anywhere else it is always scanned fresh. */
export function appeal(s: GameState, b: Building): number {
  if (!stepLayout || stepLayout.s !== s) return appealScan(s, b);
  const sig = stepLayout.sig;
  const c = cached.get(b);
  if (c && c.sig === sig) return c.value;
  const value = appealScan(s, b);
  cached.set(b, { sig, value });
  return value;
}

/** Does the house hold some of the good that fills this slot in its civilization? */
const held = (s: GameState, b: Building, slot: HouseSlot): boolean => {
  const g = houseGoodOf(s.civ, slot);
  return g !== undefined && (b.goods[g] ?? 0) > 0;
};

/** Which needs a house has met right now. */
export function needs(s: GameState, b: Building): Needs {
  return {
    road: roadNear(s, b) !== null,
    water: b.water > 0,
    food: b.food > 0,
    shrine: b.shrine > 0,
    baths: b.baths > 0,
    health: b.health > 0,
    school: b.school > 0,
    fun: b.fun > 0,
    groom: b.groom > 0,
    books: b.books > 0,
    games: b.games > 0,
    races: b.races > 0,
    goods5: held(s, b, 'goods5'),
    goods6: held(s, b, 'goods6'),
    goods7: held(s, b, 'goods7'),
    goods8: held(s, b, 'goods8'),
    appeal: b.level + 1 >= APPEAL_FROM_LEVEL ? appeal(s, b) : 0,
  };
}

function meets(civ: CivId, n: Needs, level: number): boolean {
  for (let l = 1; l <= level; l++) if ((l >= APPEAL_FROM_LEVEL && n.appeal < LEVEL_APPEAL[l]) || !levelNeeds(civ, l).every((k) => n[k])) return false;
  return true;
}

export function stepHouses(s: GameState): void {
  if (s.tick % 8 === 0) stepWater(s);
  stepLayout = { s, sig: layout(s) };
  try {
    stepHouseList(s);
  } finally {
    stepLayout = null;
  }
}

function stepHouseList(s: GameState): void {
  for (const h of s.buildings) {
    if (h.kind !== 'house') continue;
    if (h.water > 0) h.water--;
    if (h.shrine > 0) h.shrine--;
    for (const k of VISITED) if (h[k] > 0) h[k]--;
    if (h.level < 1) continue;
    h.food = Math.max(0, h.food - (h.pop * FOOD_PER_PERSON_MONTH) / TICKS_PER_MONTH);
    for (const g of houseGoodsOf(s.civ)) if (h.goods[g]) h.goods[g] = Math.max(0, h.goods[g]! - h.pop / PEOPLE_PER_GOOD / TICKS_PER_MONTH);
    const n = needs(s, h);
    if (!meets(s.civ, n, h.level)) {
      h.progress = Math.min(h.progress, 0) - 1;
      if (h.progress <= -DEVOLVE_TICKS && h.level > 1) {
        h.level--;
        h.progress = 0;
        const over = h.pop - houseCapacity(h);
        if (over > 0) {
          // no room left for everyone in the smaller house
          h.pop -= over;
          evict(s, h, over, roadNear(s, h));
        }
      }
    } else if (h.level < MAX_HOUSE_LEVEL && meets(s.civ, n, h.level + 1) && !sickNow(s, h)) {
      h.progress = Math.max(h.progress, 0) + 1;
      if (h.progress >= EVOLVE_TICKS) {
        h.level++;
        h.progress = 0;
      }
    } else h.progress = 0;
  }
}

/** Send settlers from the map entry to houses with room: they keep coming as long as there is any. A sick house is shut to them, as in a quarantine, until it has recovered. */
export function stepImmigration(s: GameState): void {
  const band = settlerBandOf(s);
  if (band === 'none' || s.tick % (band === 'eager' ? EAGER_INTERVAL : SETTLER_INTERVAL) !== 0) return;
  // Recount reservations from the settlers actually on the road, so slots held
  // by settlers who were lost (road demolished) are released.
  const reserved = new Map<number, number>();
  for (const w of s.walkers) if (w.role === 'settler' || w.role === 'homeless') reserved.set(w.target, (reserved.get(w.target) ?? 0) + w.cargo);
  for (const b of s.buildings) if (b.kind === 'house') b.incoming = reserved.get(b.id) ?? 0;
  if (s.walkers.filter((w) => w.role === 'settler').length >= MAX_SETTLERS) return;
  const entry = idx(s.entry.x, s.entry.y);
  const open = s.buildings.filter((b) => b.kind === 'house' && !sickNow(s, b) && houseCapacity(b) - b.pop - b.incoming > 0);
  if (!open.length) return;
  const start = Math.floor(hash(s.tick, 17) * open.length);
  for (let k = 0; k < Math.min(open.length, 4); k++) {
    const h = open[(start + k) % open.length];
    const road = roadNear(s, h);
    if (road === null) continue;
    const path = roadPath(s, entry, road);
    if (!path) continue;
    const group = Math.min(band === 'few' ? Math.ceil(SETTLER_GROUP / 2) : SETTLER_GROUP, houseCapacity(h) - h.pop - h.incoming);
    h.incoming += group;
    spawn(s, 'settler', h, entry, { target: h.id, path, cargo: group });
    return;
  }
}
