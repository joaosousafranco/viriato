import { byId } from './build';
import { houseCapacity, larderCap } from './houses';
import { distanceTo, neighbours, roadNear, roadNextTo, roadPath } from './paths';
import { Building, GameState, MAP_SIZE, ROAD, Walker, WalkerRole, hash, idx } from './types';

export const WALK_SPEED = 0.125; // tiles per tick
export const ROAM_STEPS = 26;
export const SERVICE_RADIUS = 2;
export const SHRINE_TICKS = 1400;
export const CART_LOAD = 100;
export const BUYER_LOAD = 200;
export const GRANARY_CAP = 2400;
export const MARKET_CAP = 400;

const ROAMERS: WalkerRole[] = ['seller', 'prefect', 'priest', 'taxman', 'attendant', 'doctor', 'teacher', 'actor', 'gladiator', 'librarian', 'barber'];
/** The house need each visiting walker tops up. */
export const VISIT: Partial<Record<WalkerRole, 'shrine' | 'baths' | 'health' | 'school' | 'fun' | 'games' | 'books' | 'groom'>> = {
  priest: 'shrine',
  attendant: 'baths',
  doctor: 'health',
  teacher: 'school',
  actor: 'fun',
  gladiator: 'games',
  librarian: 'books',
  barber: 'groom',
};

export function spawn(s: GameState, role: WalkerRole, home: Building, at: number, init: Partial<Walker> = {}): Walker {
  const w: Walker = {
    id: s.nextId++,
    role,
    home: home.id,
    target: 0,
    x: at % MAP_SIZE,
    y: Math.floor(at / MAP_SIZE),
    path: [],
    cargo: 0,
    steps: 0,
    prev: -1,
    returning: false,
    ...init,
  };
  s.walkers.push(w);
  return w;
}

export function hasWalker(s: GameState, home: number, role: WalkerRole): boolean {
  return s.walkers.some((w) => w.home === home && w.role === role);
}

/** The nearest house with room that can be walked to from `cur`, and the way there. */
function freeHouse(s: GameState, cur: number): { house: Building; path: number[] } | null {
  let best: { house: Building; path: number[] } | null = null;
  for (const b of s.buildings) {
    if (b.kind !== 'house' || houseCapacity(b) - b.pop - b.incoming <= 0) continue;
    const road = roadNear(s, b);
    const path = road === null ? null : roadPath(s, cur, road);
    if (path && (!best || path.length < best.path.length)) best = { house: b, path };
  }
  return best;
}

/** Point a homeless group at a house with room, or failing that at the road out of the province. */
function rehome(s: GameState, w: Walker, cur: number): boolean {
  const found = freeHouse(s, cur);
  if (found) {
    w.target = found.house.id;
    w.returning = false;
    w.path = found.path;
    found.house.incoming += w.cargo;
    return true;
  }
  w.target = 0;
  w.returning = true;
  const out = roadPath(s, cur, idx(s.entry.x, s.entry.y));
  if (!out) return false;
  w.path = out;
  return true;
}

/** Put `count` people who lost their home onto the road at `road` to look for another. */
export function evict(s: GameState, from: Building, count: number, road: number | null): void {
  if (count <= 0 || road === null) return;
  const w = spawn(s, 'homeless', from, road, { home: 0, cargo: count });
  if (!rehome(s, w, road)) s.walkers.splice(s.walkers.indexOf(w), 1);
}

function serve(s: GameState, w: Walker, x: number, y: number): void {
  const home = byId(s, w.home);
  for (const b of s.buildings) {
    if (distanceTo(b, x, y) > SERVICE_RADIUS) continue;
    if (w.role === 'prefect') b.fire = 0;
    else if (b.kind !== 'house' || b.level < 1) continue;
    else if (VISIT[w.role]) b[VISIT[w.role]!] = SHRINE_TICKS;
    else if (w.role === 'taxman') {
      s.funds += Math.floor(b.tax);
      s.taxCollected += Math.floor(b.tax);
      b.tax -= Math.floor(b.tax);
    } else if (w.role === 'seller' && home) {
      const give = Math.min(larderCap(b) - b.food, home.food);
      if (give > 0) {
        b.food += give;
        home.food -= give;
      }
    }
  }
}

/** Where a walker with a destination should be heading right now. */
function goal(s: GameState, w: Walker): number | null {
  if (w.role === 'homeless' && w.returning) return idx(s.entry.x, s.entry.y);
  const b = byId(s, w.returning ? w.home : w.target);
  if (!b) return null;
  return w.role === 'settler' || w.role === 'homeless' ? roadNear(s, b) : roadNextTo(s, b);
}

function arrive(s: GameState, w: Walker, cur: number): boolean {
  const x = cur % MAP_SIZE;
  const y = Math.floor(cur / MAP_SIZE);
  if (ROAMERS.includes(w.role)) {
    if (w.returning) return false;
    serve(s, w, x, y);
    if (w.steps > 0) {
      const options = neighbours(cur).filter((n) => s.occ[n] === ROAD && !s.blocks.includes(n));
      const fresh = options.filter((n) => n !== w.prev);
      const pool = fresh.length ? fresh : options;
      if (!pool.length) return false;
      const next = pool[Math.floor(hash(s.tick, w.id, 5) * pool.length)];
      w.steps--;
      w.prev = cur;
      w.path = [next];
      return true;
    }
    w.returning = true;
    const g = goal(s, w);
    const path = g === null ? null : roadPath(s, cur, g);
    if (!path || !path.length) return false;
    w.path = path;
    return true;
  }
  const target = byId(s, w.target);
  if (w.role === 'homeless') {
    if (w.returning) return false; // reached the edge of the map: gone for good
    if (target) {
      const moved = Math.max(0, Math.min(houseCapacity(target) - target.pop, w.cargo));
      target.pop += moved;
      target.incoming = Math.max(0, target.incoming - w.cargo);
      if (moved > 0 && target.level < 1) target.level = 1;
      w.cargo -= moved;
    }
    return w.cargo > 0 && rehome(s, w, cur);
  }
  if (w.role === 'settler') {
    if (target) {
      const room = houseCapacity(target) - target.pop;
      target.pop += Math.max(0, Math.min(room, w.cargo));
      target.incoming = Math.max(0, target.incoming - w.cargo);
      if (target.level < 1) target.level = 1;
    }
    return false;
  }
  if (w.role === 'cart') {
    if (target) target.food = Math.min(GRANARY_CAP, target.food + w.cargo);
    return false;
  }
  // buyer
  const home = byId(s, w.home);
  if (!home) return false;
  if (w.returning) {
    home.food += w.cargo;
    return false;
  }
  if (target) {
    w.cargo = Math.min(target.food, BUYER_LOAD);
    target.food -= w.cargo;
  }
  w.returning = true;
  const g = goal(s, w);
  const path = g === null ? null : roadPath(s, cur, g);
  if (!path) return false;
  if (!path.length) {
    home.food += w.cargo;
    return false;
  }
  w.path = path;
  return true;
}

/** Move every walker one tick. Walkers that lose their road or their purpose are removed. */
export function stepWalkers(s: GameState): void {
  const keep: Walker[] = [];
  for (const w of s.walkers.slice()) {
    if (!s.walkers.includes(w)) continue;
    const cur = idx(Math.round(w.x), Math.round(w.y));
    if (s.occ[cur] !== ROAD) continue;
    const roamer = ROAMERS.includes(w.role);
    if (w.role === 'homeless') {
      // Lost the house they were heading for, or still looking: try again from each tile they reach.
      const lost = !w.returning && !byId(s, w.target);
      const looking = w.returning && Number.isInteger(w.x) && Number.isInteger(w.y) && freeHouse(s, cur) !== null;
      if (lost || looking) {
        w.x = cur % MAP_SIZE;
        w.y = Math.floor(cur / MAP_SIZE);
        if (!rehome(s, w, cur)) continue;
      }
    } else {
      if (!roamer && !w.returning && !byId(s, w.target)) continue;
      if (!byId(s, w.home) && w.role !== 'settler') continue;
    }

    if (w.path.length && s.occ[w.path[0]] !== ROAD) {
      // The road ahead is gone: step back onto the current tile and re-plan.
      w.x = cur % MAP_SIZE;
      w.y = Math.floor(cur / MAP_SIZE);
      if (roamer && !w.returning) w.path = [];
      else {
        const g = goal(s, w);
        const path = g === null ? null : roadPath(s, cur, g);
        if (!path) continue;
        w.path = path;
      }
    }

    if (w.path.length) {
      const tx = w.path[0] % MAP_SIZE;
      const ty = Math.floor(w.path[0] / MAP_SIZE);
      const dx = tx - w.x;
      const dy = ty - w.y;
      const d = Math.abs(dx) + Math.abs(dy);
      if (d <= WALK_SPEED) {
        w.x = tx;
        w.y = ty;
        w.path.shift();
      } else {
        w.x += Math.sign(dx) * Math.min(Math.abs(dx), WALK_SPEED);
        w.y += Math.sign(dy) * Math.min(Math.abs(dy), WALK_SPEED);
      }
    }

    if (!w.path.length) {
      const here = idx(Math.round(w.x), Math.round(w.y));
      w.x = here % MAP_SIZE;
      w.y = Math.floor(here / MAP_SIZE);
      if (!arrive(s, w, here)) continue;
    }
    keep.push(w);
  }
  s.walkers = keep;
}
