import { byId } from './build';
import { PARTNERS } from './partners';
import { berthOf, sails, wayFromSea } from './sea';
import { callAt } from './trade';
import { routeClosed } from './fleet';
import { GameState, MAP_SIZE, Ship, TICKS_PER_MONTH, idx } from './types';

/** Tiles a ship covers in a tick, and how long it lies at the quay. */
export const SHIP_SPEED = 0.08;
export const BERTH_TICKS = 160;
/** Ticks between one sea town's ships. */
// not taken from economy.ts, which this file and gods.ts import round a ring: it would be undefined if the step loaded first
export const SHIP_INTERVAL = TICKS_PER_MONTH * 2;

/**
 * Where in the interval each sea town's ship leaves, as a share of it. The first three keep the thirds they
 * always had, so adding a town never moves another's sailings; a new sea town takes a slot of its own here.
 */
/** Where in the cycle each sea town's ship sails (a fraction of SHIP_INTERVAL): no two towns share one, so a level's ships do not all arrive on the same tick. */
export const SLOT: Record<string, number> = {
  olisipo: 0,
  ostia: 1 / 6,
  gades: 1 / 3,
  portuscale: 2 / 3,
  ribe_p: 0,
  hedeby_p: 1 / 12,
  birka_p: 1 / 4,
  dyflin_p: 5 / 12,
  ishbiliya: 1 / 2,
  ushbuna: 7 / 12,
  aldeigja_p: 3 / 4,
  qadis: 5 / 6,
  foroyar: 1 / 24,
  island: 1 / 8,
  graenland: 5 / 24,
  helluland: 7 / 24,
  markland: 3 / 8,
  vinland: 11 / 12,
};
const SEA = PARTNERS.filter((p) => p.sea);
const departure = (id: string): number => Math.floor((SLOT[id] ?? 0) * SHIP_INTERVAL);

/** Every other month each town with an open sea route sends a ship to a working dock it can reach. */
function sendShips(s: GameState): void {
  for (const p of SEA) {
    if (s.tick % SHIP_INTERVAL !== departure(p.id) || !s.routes.includes(p.id) || routeClosed(s, p.id)) continue;
    if (s.ships.some((o) => o.partner === p.id)) continue;
    const docks = s.buildings.filter((b) => b.kind === 'dock' && b.staffed);
    // the quietest quay first
    const busy = (id: number): number => s.ships.filter((o) => o.dock === id).length;
    for (const dock of docks.sort((a, b) => busy(a.id) - busy(b.id) || a.id - b.id)) {
      const berth = berthOf(s, dock);
      if (!berth) continue;
      const [from, ...path] = berth.way;
      s.ships.push({ id: s.nextId++, partner: p.id, dock: dock.id, x: from % MAP_SIZE, y: Math.floor(from / MAP_SIZE), path, wait: 0, returning: false });
      break;
    }
  }
}

const under = (o: Ship): number => idx(Math.round(o.x), Math.round(o.y));

/** Head back to the edge of the map; false if there is no way left. */
export function turnRound(s: GameState, o: Ship): boolean {
  const way = wayFromSea(s, under(o));
  if (!way) return false;
  o.returning = true;
  o.wait = 0;
  o.path = way.reverse().slice(1);
  return true;
}

/** Move one ship on; false once it is gone. */
function sail(s: GameState, o: Ship): boolean {
  const dock = byId(s, o.dock);
  if (!dock && !o.returning) return turnRound(s, o);
  if (o.wait > 0) {
    if (--o.wait > 0) return true;
    callAt(s, dock!, o.partner);
    return turnRound(s, o);
  }
  if (!o.path.length) {
    if (o.returning) return false;
    o.wait = BERTH_TICKS;
    return true;
  }
  // a bridge thrown across the way sends the ship home, if it still can
  if (!sails(s, o.path[0])) return turnRound(s, o) && o.path.every((i) => sails(s, i));
  const dx = (o.path[0] % MAP_SIZE) - o.x;
  const dy = Math.floor(o.path[0] / MAP_SIZE) - o.y;
  const d = Math.hypot(dx, dy);
  if (d <= SHIP_SPEED) {
    o.x += dx;
    o.y += dy;
    o.path.shift();
  } else {
    o.x += (dx / d) * SHIP_SPEED;
    o.y += (dy / d) * SHIP_SPEED;
  }
  return true;
}

export function stepShips(s: GameState): void {
  sendShips(s);
  s.ships = s.ships.filter((o) => sail(s, o));
}
