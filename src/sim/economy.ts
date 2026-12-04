import { removeBuilding } from './build';
import { wellFed } from './houses';
import { roadNextTo, roadPath } from './paths';
import { BUYER_LOAD, CART_LOAD, GRANARY_CAP, MARKET_CAP, ROAM_STEPS, hasWalker, spawn } from './walkers';
import { Building, GameState, KINDS, LOSE_FUNDS, PASSIVE, TICKS_PER_MONTH, WIN_POPULATION, WalkerRole, hash, idx } from './types';

export const WORKER_SHARE = 0.45;
export const FARM_GROW_TICKS = 200;
export const TAX_PER_PERSON_MONTH = 0.9;
export const TAX_CAP_MONTHS = 4;
export const FIRE_PER_TICK = 0.012;
export const FIRE_CHANCE = 0.004;
export const WALKER_COOLDOWN = 60;

const ROAMER_OF: Partial<Record<Building['kind'], WalkerRole>> = {
  prefecture: 'prefect',
  shrine: 'priest',
  forum: 'taxman',
  baths: 'attendant',
  clinic: 'doctor',
  school: 'teacher',
  theatre: 'actor',
  amphitheatre: 'gladiator',
  library: 'librarian',
  barber: 'barber',
  temple: 'priest',
};

export function population(s: GameState): number {
  let p = 0;
  for (const b of s.buildings) p += b.pop;
  return p;
}

/** Order in which kinds get workers: the food chain first, then taxes, safety, religion and comforts. */
const STAFF_ORDER: Building['kind'][] = ['farm', 'granary', 'market', 'forum', 'prefecture', 'shrine', 'baths', 'clinic', 'school', 'theatre', 'temple', 'barber', 'library', 'amphitheatre'];

/** Share of its full crew a building has, 0..1: it works that much slower when short-handed. */
export function crew(b: Building): number {
  const need = KINDS[b.kind].workers;
  return need ? Math.min(1, (b.workers ?? 0) / need) : 1;
}

/** What a building's crew costs each month. */
export const wageBill = (b: Building): number => Math.round(KINDS[b.kind].wage * crew(b));

/**
 * Hand out workers one building of each kind at a time, so a short-handed town
 * still runs a whole food chain instead of three farms and no granary. The
 * building the town runs out on gets a part crew; the rest stand idle.
 */
export function stepStaffing(s: GameState): void {
  let free = Math.floor(population(s) * WORKER_SHARE);
  const queues = STAFF_ORDER.map((kind) => s.buildings.filter((b) => b.kind === kind));
  for (let round = 0; queues.some((q) => round < q.length); round++) {
    for (const q of queues) {
      const b = q[round];
      if (!b) continue;
      const need = KINDS[b.kind].workers;
      b.workers = Math.min(need, free);
      b.staffed = b.workers > 0;
      free -= b.workers;
    }
  }
}

/** Nearest building of a kind reachable by road, with its path. */
function nearest(s: GameState, from: number, ok: (b: Building) => boolean): { b: Building; path: number[] } | null {
  let best: { b: Building; path: number[] } | null = null;
  for (const b of s.buildings) {
    if (!ok(b)) continue;
    const road = roadNextTo(s, b);
    if (road === null) continue;
    const path = roadPath(s, from, road);
    if (path && (!best || path.length < best.path.length)) best = { b, path };
  }
  return best;
}

export function stepServices(s: GameState): void {
  for (const b of s.buildings.slice()) {
    if (b.kind === 'house') {
      if (b.level >= 1) b.tax = Math.min(b.tax + (b.pop * TAX_PER_PERSON_MONTH) / TICKS_PER_MONTH, b.pop * TAX_PER_PERSON_MONTH * TAX_CAP_MONTHS);
      continue;
    }
    if (!b.staffed) continue;
    if (b.kind === 'farm' && b.food < CART_LOAD) b.food = Math.min(CART_LOAD, b.food + (CART_LOAD / FARM_GROW_TICKS) * crew(b));
    if (b.cooldown > 0) {
      b.cooldown--;
      continue;
    }
    const road = roadNextTo(s, b);
    if (road === null) continue;
    const roamer = ROAMER_OF[b.kind];
    if (roamer) {
      if (hasWalker(s, b.id, roamer)) continue;
      spawn(s, roamer, b, road, { steps: ROAM_STEPS });
      b.cooldown = Math.round(WALKER_COOLDOWN / crew(b));
    } else if (b.kind === 'farm') {
      if (b.food < CART_LOAD || hasWalker(s, b.id, 'cart')) continue;
      const g = nearest(s, road, (o) => o.kind === 'granary' && o.staffed && o.food + CART_LOAD <= GRANARY_CAP);
      b.cooldown = 20;
      if (!g) continue;
      b.food = 0;
      spawn(s, 'cart', b, road, { target: g.b.id, path: g.path, cargo: CART_LOAD });
    } else if (b.kind === 'market') {
      if (b.food > 0 && !hasWalker(s, b.id, 'seller')) {
        spawn(s, 'seller', b, road, { steps: ROAM_STEPS });
        b.cooldown = Math.round(WALKER_COOLDOWN / crew(b));
      }
      if (b.food + BUYER_LOAD <= MARKET_CAP && !hasWalker(s, b.id, 'buyer')) {
        const g = nearest(s, road, (o) => o.kind === 'granary' && o.food > 0);
        if (g) spawn(s, 'buyer', b, road, { target: g.b.id, path: g.path });
        b.cooldown = b.cooldown || 20;
      }
    }
  }
}

export function stepFire(s: GameState): void {
  for (const b of s.buildings.slice()) {
    if (PASSIVE.includes(b.kind) || (b.kind === 'house' && b.level < 1)) continue;
    b.fire = Math.min(100, b.fire + FIRE_PER_TICK);
    if (b.fire >= 100 && hash(s.tick, b.id, 23) < FIRE_CHANCE) {
      const size = KINDS[b.kind].size;
      for (let dy = 0; dy < size; dy++) for (let dx = 0; dx < size; dx++) s.rubble.push(idx(b.x + dx, b.y + dy));
      removeBuilding(s, b);
    }
  }
}

export function stepMoney(s: GameState): void {
  if (s.tick % TICKS_PER_MONTH === 0) {
    for (const b of s.buildings) if (b.staffed) s.funds -= wageBill(b);
  }
  if (s.funds < LOSE_FUNDS) s.status = 'lost';
  else if (!s.wonOnce && s.funds >= 0 && population(s) >= WIN_POPULATION && wellFed(s)) {
    s.status = 'won';
    s.wonOnce = true;
  }
}
