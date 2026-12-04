import { distanceTo, roadNear, roadPath } from './paths';
import { evict, spawn } from './walkers';
import { Building, GameState, HOUSE_CAPACITY, TICKS_PER_MONTH, hash, idx } from './types';

export const WELL_RADIUS = 4;
export const WATER_TICKS = 30;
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

/** Which needs a house has met right now. */
export function needs(s: GameState, b: Building): { road: boolean; water: boolean; food: boolean; shrine: boolean } {
  return { road: roadNear(s, b) !== null, water: b.water > 0, food: b.food > 0, shrine: b.shrine > 0 };
}

function meets(n: ReturnType<typeof needs>, level: number): boolean {
  return n.road && (level < 2 || n.water) && (level < 3 || n.food) && (level < 4 || n.shrine);
}

export function stepHouses(s: GameState): void {
  if (s.tick % 8 === 0) {
    for (const w of s.buildings) {
      if (w.kind !== 'well') continue;
      for (const h of s.buildings) if (h.kind === 'house' && distanceTo(w, h.x, h.y) <= WELL_RADIUS) h.water = WATER_TICKS;
    }
  }
  for (const h of s.buildings) {
    if (h.kind !== 'house') continue;
    if (h.water > 0) h.water--;
    if (h.shrine > 0) h.shrine--;
    if (h.level < 1) continue;
    h.food = Math.max(0, h.food - (h.pop * FOOD_PER_PERSON_MONTH) / TICKS_PER_MONTH);
    const n = needs(s, h);
    if (!meets(n, h.level)) {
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
    } else if (h.level < 4 && meets(n, h.level + 1)) {
      h.progress = Math.max(h.progress, 0) + 1;
      if (h.progress >= EVOLVE_TICKS) {
        h.level++;
        h.progress = 0;
      }
    } else h.progress = 0;
  }
}

/** Send settlers from the map entry to houses with room: they keep coming as long as there is any. */
export function stepImmigration(s: GameState): void {
  if (s.tick % SETTLER_INTERVAL !== 0) return;
  // Recount reservations from the settlers actually on the road, so slots held
  // by settlers who were lost (road demolished) are released.
  const reserved = new Map<number, number>();
  for (const w of s.walkers) if (w.role === 'settler' || w.role === 'homeless') reserved.set(w.target, (reserved.get(w.target) ?? 0) + w.cargo);
  for (const b of s.buildings) if (b.kind === 'house') b.incoming = reserved.get(b.id) ?? 0;
  if (s.walkers.filter((w) => w.role === 'settler').length >= MAX_SETTLERS) return;
  const entry = idx(s.entry.x, s.entry.y);
  const open = s.buildings.filter((b) => b.kind === 'house' && houseCapacity(b) - b.pop - b.incoming > 0);
  if (!open.length) return;
  const start = Math.floor(hash(s.tick, 17) * open.length);
  for (let k = 0; k < Math.min(open.length, 4); k++) {
    const h = open[(start + k) % open.length];
    const road = roadNear(s, h);
    if (road === null) continue;
    const path = roadPath(s, entry, road);
    if (!path) continue;
    const group = Math.min(SETTLER_GROUP, houseCapacity(h) - h.pop - h.incoming);
    h.incoming += group;
    spawn(s, 'settler', h, entry, { target: h.id, path, cargo: group });
    return;
  }
}
