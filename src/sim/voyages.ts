import { book } from './ledger';
import { levelOf } from './levels';
import { byId } from './build';
import { goodsOf } from './civs';
import { crew, population, tell, warehouseTakes, workerShare } from './economy';
import { shiftFavour } from './favour';
import { wardActive } from './gods';
import { priceOf } from './market';
import { PartnerId, WestPartnerId, partnerById } from './partners';
import { hasSlavery, takeCaptives } from './slavery';
import { berthOf } from './sea';
import { nextSpring, sailing } from './seasons';
import { SHIP_SPEED } from './ships';
import { left, costOf, partnersOf } from './trade';
import { stored, WAREHOUSE_CAP } from './walkers';
import { BERTHS, FEUD_SOONER, MIN_RAID_GAP, SHIP_COST, SHIP_MONTHS, crewAway, routeClosed, shipNeeds, shipToFetch, wantsShip } from './fleet';
import { Building, GameState, Good, MAP_SIZE, Stock, TICKS_PER_MONTH, Voyage, hash } from './types';

export { BERTHS, FEUD_SOONER, MIN_RAID_GAP, SHIP_COST, SHIP_MONTHS, crewAway, routeClosed, shipNeeds, shipToFetch, wantsShip };

/** Hands a voyage takes from the work of the town: a trading ship needs fewer than a raiding one. */
export const CREW = { trade: 12, raid: 24, explore: 18 } as const;
/** Favour a new land earns, and the risk of seeking one over that of the months at sea. */
export const FOUND_FAVOUR = 6;
const EXPLORE_RISK = 0.08;
/** Ticks the crew take to walk from the shed to the ship before she sails, and from her to the shed once she has docked. Landing is only drawn: the ship is home, and her crew counted as home, on the day she docks. */
export const BOARD_TICKS = 24;
export const LAND_TICKS = 24;
/** The most of one good a longship sells on a voyage, and buys. */
export const VOYAGE_LOAD = 48;
/** Silver a raider brings home, each, on average. */
export const RAID_SILVER = 7;
/** The most of one of the partner's goods a raid carries home. */
export const RAID_GOODS = 12;
/** Captives a raid brings home, for each hand of its crew, on average. */
export const RAID_CAPTIVES = 0.25;
/** Favour a raid earns with the Jarl. */
export const RAID_FAVOUR = 4;
/** Months the town raided shuts its route. */
export const RAID_CLOSE_MONTHS = 24;
/** Arms a ship takes, in fours, each four taking this much off its risk. */
export const ARMS_MAX = 12;
export const ARMS_STEP = 4;
export const ARMS_RELIEF = 0.05;
export const RISK_MIN = 0.05;
/** What Njord's blessing takes off the risk of the next voyage of a Norse town. */
export const NJORD_WARD = 0.05;
export const RISK_MAX = 0.6;

const months = (n: number): number => TICKS_PER_MONTH * n;

/** Months at sea, out and back, to each town reached by water. */
// The place of a town in this table feeds the roll that says which voyages are lost: new towns go at the end.
export const MONTHS_AWAY: Partial<Record<PartnerId, number>> = { ribe_p: 3, hedeby_p: 4, birka_p: 5, dyflin_p: 6, aldeigja_p: 7, ushbuna: 7, ishbiliya: 8, qadis: 8, foroyar: 3, island: 5, graenland: 7, helluland: 3, markland: 4, vinland: 6 };
/** How well a town is defended against raiders, added to the risk of raiding it. */
const GUARD: Partial<Record<PartnerId, number>> = { ribe_p: 0.05, hedeby_p: 0.08, birka_p: 0.1, dyflin_p: 0.12, aldeigja_p: 0.12, ushbuna: 0.15, ishbiliya: 0.15, qadis: 0.15 };
const RISK_PER_MONTH = 0.03;
const RAID_RISK = 0.1;

export const voyageMonths = (id: PartnerId): number => MONTHS_AWAY[id] ?? 4;

/** The towns a voyage can go to from here: the ones by sea that this level reaches. */
export const destinationsOf = (s: GameState): PartnerId[] => partnersOf(s).filter((p) => p.sea).map((p) => p.id);

/** The one western land a voyage from here can be sent to find, or null when there is none left to find. */
export function nextLand(s: GameState): WestPartnerId | null {
  const level = levelOf(s);
  return level.west?.find((id) => !s.found.includes(id) && !level.partners.includes(id)) ?? null;
}

const sheds = (s: GameState): Building[] => s.buildings.filter((b) => b.kind === 'boatshed');

/** The warehouses' stock of a good. */
export const inStore = (s: GameState, g: Good): number => s.buildings.reduce((n, b) => (b.kind === 'warehouse' ? n + (b.goods[g] ?? 0) : n), 0);

/** Take up to `n` of a good out of the warehouses, nearest-first by id; returns what was taken. */
export function take(s: GameState, g: Good, n: number): number {
  let got = 0;
  for (const b of s.buildings) {
    if (b.kind !== 'warehouse' || got >= n) continue;
    const t = Math.min(b.goods[g] ?? 0, n - got);
    if (t <= 0) continue;
    b.goods[g] = (b.goods[g] ?? 0) - t;
    got += t;
  }
  return got;
}

/** Put up to `n` of a good in the warehouses that have room; returns what was put away. */
export function give(s: GameState, g: Good, n: number): number {
  let put = 0;
  for (const b of s.buildings) {
    if (b.kind !== 'warehouse' || put >= n) continue;
    let t = Math.min(n - put, WAREHOUSE_CAP - stored(b));
    // the room kept for house goods and the cap on each raw good hold for imports as for carts
    while (t > 0 && !warehouseTakes(s, b, g, t)) t = Math.floor(t) - 1;
    if (t <= 0) continue;
    b.goods[g] = (b.goods[g] ?? 0) + t;
    put += t;
  }
  return put;
}

/** Arms a ship would take from the warehouses: fours, up to ARMS_MAX. */
export const armsCarried = (s: GameState): number => Math.min(ARMS_MAX, Math.floor(inStore(s, 'arms') / ARMS_STEP) * ARMS_STEP);

/** The chance a voyage is lost, as the card shows it before the ship sails. */
export const voyageRisk = (s: GameState, aim: Voyage['aim'], to: PartnerId): number => riskWith(s, aim, to, wardActive(s));

/** How many points of risk Njord's ward takes off this voyage: nothing if it is off, run out, or the risk is at its floor already. */
export const wardCut = (s: GameState, aim: Voyage['aim'], to: PartnerId): number =>
  Math.round((riskWith(s, aim, to, false) - riskWith(s, aim, to, wardActive(s))) * 1000) / 1000;

function riskWith(s: GameState, aim: Voyage['aim'], to: PartnerId, ward: boolean): number {
  let r = voyageMonths(to) * RISK_PER_MONTH;
  if (aim === 'raid') r += RAID_RISK + (GUARD[to] ?? 0);
  if (aim === 'explore') r += EXPLORE_RISK;
  r -= (armsCarried(s) / ARMS_STEP) * ARMS_RELIEF;
  if (ward) r -= NJORD_WARD;
  return Math.round(Math.max(RISK_MIN, Math.min(RISK_MAX, r)) * 1000) / 1000;
}

/** Whether the sea takes this voyage: fixed by hash, so the same town sails the same way. */
export const lostRoll = (id: number, tick: number, partner: number, risk: number): boolean => hash(id, tick, partner) < risk;

/** One in how many ships is lost, for the card's words. */
export const oneIn = (risk: number): number => Math.max(2, Math.round(1 / risk));

export type Refusal = 'winter' | 'noship' | 'nosea' | 'closed' | 'noroute' | 'hands' | 'noway' | 'nocrew' | 'peaceful' | 'sought';

/** Why this ship cannot sail now, or null when it can. */
export function canSail(s: GameState, shed: Building, aim: Voyage['aim'], to: PartnerId): Refusal | null {
  if (!sailing(s.tick)) return 'winter';
  if (!(shed.fleet?.ships ?? 0)) return 'noship';
  if (!shed.staffed) return 'nocrew';
  if (aim === 'explore') {
    if (to !== nextLand(s)) return 'nosea';
    if (s.voyages.some((v) => v.aim === 'explore' && v.partner === to && v.phase !== 'landing')) return 'sought';
  } else {
    if (!destinationsOf(s).includes(to)) return 'nosea';
    if (aim === 'raid' && partnerById(to).unfound) return 'peaceful';
    if (routeClosed(s, to)) return 'closed';
    if (aim === 'trade' && !s.routes.includes(to)) return 'noroute';
  }
  if (crewAway(s) + CREW[aim] > Math.floor(population(s) * workerShare(s))) return 'hands';
  if (!berthOf(s, shed)) return 'noway';
  return null;
}

/** What a trade voyage would carry out now: each good marked for sale that the town buys, above any reserve, inside the year's allowance. */
export function tradeCargo(s: GameState, to: PartnerId): Stock {
  const p = partnerById(to);
  const cargo: Stock = {};
  for (const g of goodsOf(s)) {
    if (s.trade[g] !== 'export' || !p.buys[g] || s.stockpiled.includes(g)) continue;
    const n = Math.floor(Math.min(inStore(s, g) - (s.tradeLimit[g] ?? 0), VOYAGE_LOAD, left(s, to, g)));
    if (n > 0) cargo[g] = n;
  }
  return cargo;
}

/** What a voyage to this town is expected to bring: silver from the sale, or from the raid, and the goods a raid can take. */
export function expected(s: GameState, aim: Voyage['aim'], to: PartnerId): { silver: number; goods: Good[] } {
  const p = partnerById(to);
  if (aim === 'explore') return { silver: 0, goods: [] };
  if (aim === 'raid') return { silver: RAID_SILVER * CREW.raid, goods: (Object.keys(p.sells) as Good[]) };
  const cargo = tradeCargo(s, to);
  return { silver: (Object.entries(cargo) as [Good, number][]).reduce((n, [g, k]) => n + k * priceOf(s, g), 0), goods: (Object.keys(p.sells) as Good[]).filter((g) => s.trade[g] === 'import') };
}

/** Send a ship out. Returns the voyage, or null if it may not sail. */
export function sail(s: GameState, shed: Building, aim: Voyage['aim'], to: PartnerId): Voyage | null {
  if (canSail(s, shed, aim, to)) return null;
  const berth = berthOf(s, shed)!;
  const risk = voyageRisk(s, aim, to);
  // the ward is spent only if it changed this voyage's risk
  if (wardCut(s, aim, to) > 0) s.gods.nabia.ward = false;
  const arms = armsCarried(s);
  if (arms) take(s, 'arms', arms);
  const cargo: Stock = aim === 'trade' ? tradeCargo(s, to) : {};
  for (const [g, n] of Object.entries(cargo) as [Good, number][]) {
    take(s, g, n);
    s.traded[`${to}:${g}`] = (s.traded[`${to}:${g}`] ?? 0) + n;
  }
  shed.fleet!.ships--;
  let back = s.tick + months(voyageMonths(to));
  if (!sailing(back)) back = nextSpring(back);
  const id = s.nextId++;
  const out = [...berth.way].reverse();
  const v: Voyage = {
    id,
    shed: shed.id,
    aim,
    partner: to,
    crew: CREW[aim],
    sailed: s.tick,
    back,
    risk,
    lost: lostRoll(id, s.tick, Object.keys(MONTHS_AWAY).indexOf(to), risk),
    cargo,
    phase: 'boarding',
    x: out[0] % MAP_SIZE,
    y: Math.floor(out[0] / MAP_SIZE),
    path: out.slice(1),
  };
  s.voyages.push(v);
  tell(s, 'sailed');
  return v;
}

/** Take in the goods the porters brought and put the crew's time into the hull. */
function build(s: GameState, b: Building): void {
  const fleet = (b.fleet ??= { ships: 0, got: {}, worked: 0 });
  if (!wantsShip(s, b)) return;
  for (const [g, need] of Object.entries(SHIP_COST) as [Good, number][]) {
    const t = Math.min(b.goods[g] ?? 0, need - (fleet.got[g] ?? 0));
    if (t <= 0) continue;
    fleet.got[g] = (fleet.got[g] ?? 0) + t;
    b.goods[g] = (b.goods[g] ?? 0) - t;
  }
  const allIn = (Object.entries(SHIP_COST) as [Good, number][]).every(([g, need]) => (fleet.got[g] ?? 0) >= need);
  if (!allIn || !b.staffed) return;
  fleet.worked += crew(b);
  if (fleet.worked >= SHIP_MONTHS * TICKS_PER_MONTH) {
    fleet.ships++;
    fleet.got = {};
    fleet.worked = 0;
  }
}

/** Take a lost crew's people from the houses, spread by hash. */
function bereave(s: GameState, v: Voyage): void {
  const homes = s.buildings.filter((b) => b.kind === 'house' && b.pop > 0);
  for (let k = 0; k < v.crew && homes.length; k++) {
    const h = homes[Math.floor(hash(v.id, k, s.tick) * homes.length)];
    h.pop--;
    if (h.pop <= 0) homes.splice(homes.indexOf(h), 1);
  }
}

function move(v: Voyage): boolean {
  const next = v.path[0];
  if (next === undefined) return true;
  const dx = (next % MAP_SIZE) - v.x;
  const dy = Math.floor(next / MAP_SIZE) - v.y;
  const d = Math.hypot(dx, dy);
  if (d <= SHIP_SPEED) {
    v.x += dx;
    v.y += dy;
    v.path.shift();
  } else {
    v.x += (dx / d) * SHIP_SPEED;
    v.y += (dy / d) * SHIP_SPEED;
  }
  return !v.path.length;
}

/** How many people a raid brings home: a few, fixed by hash so the same voyage always brings the same. */
export const captivesOf = (v: Pick<Voyage, 'id' | 'crew' | 'sailed'>): number => Math.max(1, Math.round(RAID_CAPTIVES * v.crew * (0.6 + 0.8 * hash(v.id, 11, v.sailed))));

/** What the ship brings when it docks: the sale of its cargo and the goods it buys, or the spoils of a raid. */
function dock(s: GameState, v: Voyage): void {
  const p = partnerById(v.partner);
  if (v.aim === 'explore') {
    const land = v.partner as WestPartnerId;
    if (s.found.includes(land)) return;
    s.found.push(land);
    shiftFavour(s, FOUND_FAVOUR);
    tell(s, `found:${land}`);
    return;
  }
  if (v.aim === 'trade') {
    let silver = 0;
    for (const [g, n] of Object.entries(v.cargo) as [Good, number][]) silver += n * priceOf(s, g);
    s.funds += silver;
    book(s, 'trade', silver);
    s.tradeIncome += silver;
    for (const g of goodsOf(s)) {
      if (s.trade[g] !== 'import' || !p.sells[g]) continue;
      const limit = s.tradeLimit[g];
      let n = Math.floor(Math.min(VOYAGE_LOAD, left(s, v.partner, g), limit ? limit - inStore(s, g) : Infinity));
      while (n > 0 && s.funds < costOf(s, g, n)) n--;
      if (n <= 0) continue;
      n = give(s, g, n);
      if (n <= 0) continue;
      const cost = costOf(s, g, n);
      s.funds -= cost;
      book(s, 'imports', cost);
      s.tradeSpent += cost;
      s.traded[`${v.partner}:${g}`] = (s.traded[`${v.partner}:${g}`] ?? 0) + n;
    }
    return;
  }
  const silver = Math.floor(RAID_SILVER * v.crew * (0.6 + 0.8 * hash(v.id, 7, v.sailed)));
  s.funds += silver;
  book(s, 'trade', silver);
  s.tradeIncome += silver;
  for (const g of Object.keys(p.sells) as Good[]) if (goodsOf(s).includes(g)) give(s, g, RAID_GOODS);
  shiftFavour(s, RAID_FAVOUR);
  s.closed[v.partner] = s.tick + months(RAID_CLOSE_MONTHS);
  s.feud++;
  s.raidedAt = s.tick;
  // the feud's pull on the next raid on us is made once, where raids are set (defence.ts): a raid never delays one
  tell(s, 'raidedRoute');
  if (hasSlavery(s)) {
    const n = takeCaptives(s, captivesOf(v), byId(s, v.shed) ?? null);
    if (n > 0) tell(s, `thralls:${n}`);
  }
}

/** The ticks a ship needs to sail home from the edge of the map, the way it will go. */
const homeTicks = (way: number[] | null): number => (way ? Math.ceil(way.length / SHIP_SPEED) : 0);

/** The shed's berth way, from the edge of the map to the quay. */
function wayHome(s: GameState, v: Voyage): number[] | null {
  const shed = byId(s, v.shed);
  const berth = shed ? berthOf(s, shed) : null;
  return berth ? berth.way : null;
}

/** Move one voyage on; false once it is over. */
function advance(s: GameState, v: Voyage): boolean {
  // the crew walk to the ship, which lies at her quay until they are aboard
  if (v.phase === 'boarding') {
    if (s.tick - v.sailed >= BOARD_TICKS) v.phase = 'out';
    return true;
  }
  // she is already in her berth and her goods are landed: this is only the crew walking ashore, to be drawn
  if (v.phase === 'landing') return s.tick - (v.landed ?? s.tick) < LAND_TICKS;
  if (v.phase === 'out') {
    if (move(v)) v.phase = 'away';
    return true;
  }
  if (v.phase === 'away') {
    const way = wayHome(s, v);
    if (s.tick < v.back - homeTicks(way)) return true;
    if (v.lost) {
      bereave(s, v);
      tell(s, 'voyageLost');
      return false;
    }
    if (!way) return finish(s, v);
    v.phase = 'home';
    v.x = way[0] % MAP_SIZE;
    v.y = Math.floor(way[0] / MAP_SIZE);
    v.path = way.slice(1);
    return true;
  }
  if (move(v) && s.tick >= v.back) {
    // she docks on the day she is due, as ever: the berth, the silver and the goods do not wait for the crew to walk
    finish(s, v);
    v.phase = 'landing';
    v.landed = s.tick;
  }
  return true;
}

/** Docking: the ship goes back to its berth and brings its goods. Always false: the voyage is over (its crew may still be drawn coming ashore). */
function finish(s: GameState, v: Voyage): boolean {
  const shed = byId(s, v.shed);
  if (shed) {
    const fleet = (shed.fleet ??= { ships: 0, got: {}, worked: 0 });
    fleet.ships++;
  }
  dock(s, v);
  // the shed was lost while she was away: the crew bring their goods to the warehouse, but the ship has no berth
  tell(s, shed ? 'voyageHome' : 'shipLostAtHome');
  return false;
}

/** Every tick: the sheds build, the ships sail, and a quiet year makes the town forget a feud. */
export function stepVoyages(s: GameState): void {
  for (const b of sheds(s)) build(s, b);
  if (s.voyages.length) s.voyages = s.voyages.filter((v) => advance(s, v));
  if (s.feud > 0 && s.tick > 0 && s.tick % months(12) === 0 && s.tick - s.raidedAt >= months(12)) s.feud--;
}

