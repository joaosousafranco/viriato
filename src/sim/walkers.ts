import { coreOf, levelById } from './levels';
import { book } from './ledger';
import { byId } from './build';
import { houseGoodOf } from './civs';
import { SLOT_LEVEL, goodsCap, houseCapacity, larderCap } from './houses';
import { visit } from './gods';
import { onVisit } from './sickness';
import { callAt } from './trade';
import { warehouseTakes } from './economy';
import { distanceTo, neighbours, roadNear, roadNextTo, roadPath } from './paths';
import { MEND_AT, damageOf, hpOf, mend, mendable } from './walls';
import { Building, GameState, HOUSE_SLOTS, MAP_SIZE, PASS_GROUPS, ROAD, Walker, WalkerRole, hash, idx, CORE_SIZE } from './types';

export const WALK_SPEED = 0.125; // tiles per tick
/** Tiles per tick on the long road in, over the land round a level's own: the bigger maps must not keep newcomers and traders waiting. */
export const APPROACH_SPEED = 1;
/** Who comes from, or goes back to, somewhere off the map. */
const FROM_AFAR: readonly string[] = ['settler', 'homeless', 'caravan', 'envoy'];

/** Tiles a walker covers in the tick that takes him towards (tx, ty). */
export function paceOf(s: GameState, w: Walker, tx: number, ty: number): number {
  if (!FROM_AFAR.includes(w.role)) return WALK_SPEED;
  const c = coreOf(levelById(s.level));
  return tx < c.x || ty < c.y || tx >= c.x + CORE_SIZE || ty >= c.y + CORE_SIZE ? APPROACH_SPEED : WALK_SPEED;
}
export const ROAM_STEPS = 26;
export const SERVICE_RADIUS = 2;
export const SHRINE_TICKS = 1400;
export const CART_LOAD = 100;
export const BUYER_LOAD = 200;
export const GRANARY_CAP = 2400;
export const MARKET_CAP = 400;
/** Goods travel in loads of this many units. */
export const GOODS_LOAD = 8;
export const WAREHOUSE_CAP = 320;
/** The most of any one good that is not a house good a warehouse takes in from a cart, so no one raw material fills it. */
export const WAREHOUSE_GOOD_CAP = 48;
/** What a warehouse keeps room for of each good the houses want, and the most of one it takes in: raw materials may never crowd these out. */
export const HOUSE_GOOD_ROOM = 40;
export const MARKET_GOODS_CAP = 16;
export const WORKSHOP_CAP = 24;
export const SOLDIER_HIT = 4;
/** How long a prefect stands throwing water on a fire, and an engineer mending a building. */
export const DOUSE_TICKS = 40;
export const REPAIR_TICKS = 30;
/** Wear an engineer will stop for; less than this is put right in passing. */
export const REPAIR_AT = 25;

const ROAMERS: WalkerRole[] = ['seller', 'prefect', 'priest', 'taxman', 'attendant', 'doctor', 'teacher', 'actor', 'gladiator', 'librarian', 'barber', 'charioteer', 'engineer', 'soldier'];
/** The house need each visiting walker tops up. */
export const VISIT: Partial<Record<WalkerRole, 'shrine' | 'baths' | 'health' | 'school' | 'fun' | 'games' | 'books' | 'groom' | 'races'>> = {
  priest: 'shrine',
  attendant: 'baths',
  doctor: 'health',
  teacher: 'school',
  actor: 'fun',
  gladiator: 'games',
  librarian: 'books',
  barber: 'groom',
  charioteer: 'races',
};

/** Everything a warehouse holds, in units. */
export function stored(b: Building): number {
  let n = 0;
  for (const v of Object.values(b.goods)) n += v ?? 0;
  return n;
}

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
  const found = w.leaving ? null : freeHouse(s, cur);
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
export function evict(s: GameState, from: Building, count: number, road: number | null, leaving = false): void {
  if (count <= 0 || road === null) return;
  const w = spawn(s, 'homeless', from, road, { home: 0, cargo: count, ...(leaving ? { leaving } : {}) });
  if (!rehome(s, w, road)) s.walkers.splice(s.walkers.indexOf(w), 1);
}

/** An engineer sees to the walls and gates in reach: a little damage at once, a lot by stopping to work (never a tile under attack). */
function seeToWalls(s: GameState, w: Walker, x: number, y: number, stop: boolean): void {
  for (const i of mendable(s, x, y)) {
    if (damageOf(s, i) / hpOf(s, i) < MEND_AT) mend(s, i);
    else if (stop && !w.work) [w.work, w.mend] = [REPAIR_TICKS, i];
  }
}

function serve(s: GameState, w: Walker, x: number, y: number): void {
  const home = byId(s, w.home);
  if (w.role === 'soldier') for (const r of s.raiders) if (Math.max(Math.abs(r.x - x), Math.abs(r.y - y)) <= SERVICE_RADIUS) r.hp -= SOLDIER_HIT;
  for (const b of s.buildings) {
    if (distanceTo(b, x, y) > SERVICE_RADIUS) continue;
    if (w.role === 'prefect') {
      // a fire is not put out in passing: stand and fight it
      if (b.burn > 0) {
        if (!w.work) [w.work, w.site] = [DOUSE_TICKS, b.id];
      } else b.fire = 0;
    } else if (w.role === 'engineer') {
      if (b.wear < REPAIR_AT) b.wear = 0;
      else if (!w.work || b.wear > (byId(s, w.site ?? 0)?.wear ?? 0)) {
        // a building at risk comes before a wall: the stop he made for one is given up for the other
        [w.work, w.site, w.mend] = [REPAIR_TICKS, b.id, undefined];
      }
    } else if (b.kind !== 'house' || b.level < 1) continue;
    else if (VISIT[w.role]) {
      b[VISIT[w.role]!] = SHRINE_TICKS;
      onVisit(b, w.role);
      // any god's priest meets the house's need; which god called is remembered for that god's mood
      if (w.role === 'priest' && home) visit(b, home);
    }
    else if (w.role === 'taxman') {
      s.funds += Math.floor(b.tax);
      book(s, 'taxes', Math.floor(b.tax));
      s.taxCollected += Math.floor(b.tax);
      b.tax -= Math.floor(b.tax);
    } else if (w.role === 'seller' && home) {
      const give = Math.min(larderCap(b) - b.food, home.food);
      if (give > 0) {
        b.food += give;
        home.food -= give;
      }
      // goods go only to houses grand enough to want them soon
      for (const slot of HOUSE_SLOTS) {
        const g = houseGoodOf(s.civ, slot);
        if (!g || b.level < SLOT_LEVEL[slot] - 1) continue;
        const some = Math.min(goodsCap(b) - (b.goods[g] ?? 0), home.goods[g] ?? 0);
        if (some <= 0) continue;
        b.goods[g] = (b.goods[g] ?? 0) + some;
        home.goods[g] = (home.goods[g] ?? 0) - some;
      }
    }
  }
  if (w.role === 'engineer') seeToWalls(s, w, x, y, true);
}

/** Whether a road blocker on this tile turns this patrol back. */
export function blocked(s: GameState, tile: number, role: WalkerRole): boolean {
  if (!s.blocks.includes(tile)) return false;
  return !(s.passes[tile] ?? []).some((g) => (PASS_GROUPS[g] as readonly WalkerRole[]).includes(role));
}

/** Ticks a porter or buyer stands with a load when the store and the door are the same tile. */
export const HANDOVER_TICKS = 12;

/** The job a walker stood still for is done. */
function finish(s: GameState, w: Walker): void {
  const b = byId(s, w.site ?? 0);
  w.work = undefined;
  w.site = undefined;
  if (w.role === 'engineer') {
    // one stop puts right everything within reach, not just the worst of it
    for (const o of s.buildings) if (distanceTo(o, Math.round(w.x), Math.round(w.y)) <= SERVICE_RADIUS) o.wear = 0;
    for (const i of mendable(s, Math.round(w.x), Math.round(w.y))) mend(s, i);
    w.mend = undefined;
    return;
  }
  if (!b) return;
  if (w.role === 'prefect' && b.burn > 0) {
    b.burn = 0;
    b.fire = 0;
    s.news.length < 12 && s.news.push('doused');
  }
}

/** Where a walker with a destination should be heading right now. */
function goal(s: GameState, w: Walker): number | null {
  if ((w.role === 'homeless' || w.role === 'caravan' || w.role === 'envoy' || w.role === 'fleeing') && w.returning) return idx(s.entry.x, s.entry.y);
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
    if (w.work) return true;
    if (w.site) {
      // sent for a fire and not there yet (the road changed), or it is already out
      const fire = byId(s, w.site);
      const to = fire && fire.burn > 0 ? (roadNextTo(s, fire) ?? roadNear(s, fire)) : null;
      const path = to === null ? null : roadPath(s, cur, to);
      w.site = undefined;
      if (fire && path && path.length) {
        w.site = fire.id;
        w.path = path;
        return true;
      }
    }
    if (w.steps > 0) {
      const options = neighbours(cur).filter((n) => s.occ[n] === ROAD && !blocked(s, n, w.role));
      // new streets first; failing that anywhere but straight back; failing that, back
      const seen = (w.seen ??= []);
      seen.push(cur);
      const fresh = options.filter((n) => !seen.includes(n));
      const onward = options.filter((n) => n !== w.prev);
      const pool = fresh.length ? fresh : onward.length ? onward : options;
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
  if (w.role === 'envoy') return false; // over the edge of the map with what was asked
  if (w.role === 'bought' || w.role === 'fleeing') return false; // in at the workplace, or over the edge of the map: the pool was changed when they were bought or went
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
    // a load that found no room comes home: a post keeps its goods, a workshop its output
    const refund = (): void => {
      const home = byId(s, w.home);
      if (home && w.good && (home.kind === 'tradepost' || home.kind === 'dock')) home.goods[w.good] = (home.goods[w.good] ?? 0) + w.cargo;
      else if (home) home.food += w.cargo;
    };
    if (w.returning) {
      refund();
      return false;
    }
    let to = target;
    if (to && w.good && to.kind === 'warehouse' && !warehouseTakes(s, to, w.good, w.cargo)) {
      // other carts got there first: try another warehouse, else take the load back
      const good = w.good;
      let best: { b: Building; path: number[] } | null = null;
      for (const o of s.buildings) {
        if (o.kind !== 'warehouse' || !o.staffed || o.id === to.id || !warehouseTakes(s, o, good, w.cargo)) continue;
        const door = roadNextTo(s, o);
        const path = door === null ? null : roadPath(s, cur, door);
        if (path && (!best || path.length < best.path.length)) best = { b: o, path };
      }
      if (best) {
        w.target = best.b.id;
        to = best.b;
        if (best.path.length) {
          w.path = best.path;
          return true;
        }
      } else {
        const home = byId(s, w.home);
        const door = home ? roadNextTo(s, home) : null;
        const back = door === null ? null : roadPath(s, cur, door);
        if (!back) return false;
        w.returning = true;
        if (!back.length) {
          refund();
          return false;
        }
        w.path = back;
        return true;
      }
    }
    if (to && w.good) to.goods[w.good] = (to.goods[w.good] ?? 0) + w.cargo;
    else if (to) to.food = Math.min(GRANARY_CAP, to.food + w.cargo);
    return false;
  }
  if (w.role === 'caravan') {
    if (w.returning) return false; // back at the edge of the map
    if (target && w.partner) callAt(s, target, w.partner);
    w.returning = true;
    const out = roadPath(s, cur, idx(s.entry.x, s.entry.y));
    if (!out || !out.length) return false;
    w.path = out;
    return true;
  }
  // buyers and porters: fetch a load and bring it home
  const home = byId(s, w.home);
  if (!home) return false;
  const unload = (): void => {
    if (w.good) home.goods[w.good] = (home.goods[w.good] ?? 0) + w.cargo;
    else home.food += w.cargo;
  };
  if (w.returning) {
    unload();
    return false;
  }
  if (target && w.good) {
    w.cargo = Math.min(target.goods[w.good] ?? 0, GOODS_LOAD);
    target.goods[w.good] = (target.goods[w.good] ?? 0) - w.cargo;
  } else if (target) {
    w.cargo = Math.max(0, Math.min(target.food, BUYER_LOAD, home ? MARKET_CAP - home.food : BUYER_LOAD));
    target.food -= w.cargo;
  }
  w.returning = true;
  const g = goal(s, w);
  const path = g === null ? null : roadPath(s, cur, g);
  if (!path) return false;
  if (!path.length) {
    // the store is at the very door: stand a moment with the load so the handover is seen
    w.work = HANDOVER_TICKS;
    return true;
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
    if (w.work) {
      if (--w.work <= 0) finish(s, w);
      keep.push(w);
      continue;
    }
    if (w.role === 'homeless') {
      // Lost the house they were heading for, or still looking: try again from each tile they reach.
      const lost = !w.returning && !byId(s, w.target);
      const looking = !w.leaving && w.returning && Number.isInteger(w.x) && Number.isInteger(w.y) && freeHouse(s, cur) !== null;
      if (lost || looking) {
        w.x = cur % MAP_SIZE;
        w.y = Math.floor(cur / MAP_SIZE);
        if (!rehome(s, w, cur)) continue;
      }
    } else {
      if (!roamer && !w.returning && !byId(s, w.target)) continue;
      if (!byId(s, w.home) && w.role !== 'settler' && w.role !== 'fleeing') continue;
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
      const pace = paceOf(s, w, tx, ty);
      if (d <= pace) {
        w.x = tx;
        w.y = ty;
        w.path.shift();
        // on the way to a call or back home, a prefect or engineer still sees to what he passes
        if (w.path.length && (w.role === 'prefect' || w.role === 'engineer')) {
          for (const b of s.buildings) {
            // the building he was called to gets his full attention on arrival
            if (b.burn > 0 || b.id === w.site || distanceTo(b, tx, ty) > SERVICE_RADIUS) continue;
            if (w.role === 'prefect') b.fire = 0;
            else b.wear = 0;
          }
          if (w.role === 'engineer') seeToWalls(s, w, tx, ty, false);
        }
      } else {
        w.x += Math.sign(dx) * Math.min(Math.abs(dx), pace);
        w.y += Math.sign(dy) * Math.min(Math.abs(dy), pace);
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
