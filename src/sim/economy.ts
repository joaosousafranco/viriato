import { civById, goodsOf, houseGoodsOf, makesIn, usesIn } from './civs';
import { book } from './ledger';
import { removeBuilding } from './build';
import { isBlighted } from './gods';
import { wellFed } from './houses';
import { levelOf, goalsMet } from './levels';
import { roadNear, roadNextTo, roadPath } from './paths';
import { PARTNERS } from './partners';
import { worksHere } from './slavery';
import { stageNeeds, stillToFetch } from './works';
import { callToWall } from './walls';
import { crewAway, routeClosed, shipNeeds, shipToFetch, wantsShip } from './fleet';
import { POST_CAP, TRADE_YEAR, exportable } from './trade';
import { BUYER_LOAD, CART_LOAD, GOODS_LOAD, GRANARY_CAP, MARKET_CAP, MARKET_GOODS_CAP, ROAM_STEPS, DOUSE_TICKS, WALK_SPEED, HOUSE_GOOD_ROOM, WAREHOUSE_CAP, WAREHOUSE_GOOD_CAP, WORKSHOP_CAP, hasWalker, spawn, stored } from './walkers';
import { Building, GameState, Good, KINDS, Kind, LOSE_FUNDS, MAP_SIZE, PASSIVE, TAX_STEPS, TICKS_PER_MONTH, WAGE_STEPS, WORKER_SHARES, WalkerRole, News, Ruin, hash, idx, isWorkKind } from './types';

export const FARM_GROW_TICKS = 200;
export const TAX_PER_PERSON_MONTH = 0.9;
export const TAX_CAP_MONTHS = 4;
export const FIRE_PER_TICK = 0.012;
/** Each tick a building at full risk may catch fire, or fall down: about a year and a half of warning on average. */
export const FIRE_CHANCE = 0.0004;
/** Risk at which a post sends its man straight to the building, and how far by road he will go. */
export const CALL_AT = 60;
/** How far by road an engineer's or prefect's post will send a man to a building at high risk (wear or fire). What the cards promise for fire is the shorter FIRE_SAVE_RANGE. */
export const CALL_RANGE = 45;
export const WALKER_COOLDOWN = 60;
/** Large buildings wear out over about thirteen years unless an engineer looks in. */
export const WEAR_PER_TICK = 0.004;
/** How long a building burns before it falls: time for a prefect to get there. */
export const BURN_TICKS = 320;
/** Slack: ticks left unused on purpose, beyond the walk and the dousing, so a prefect who has to wait for the road or for his post to send him still arrives in time. */
export const FIRE_MARGIN_TICKS = 60;
/**
 * How far by road a prefecture promises to save a burning building: the tiles a prefect can walk in what a
 * burning building has left once the dousing and the slack are taken off (27 tiles). Prefects still go further
 * than this to buildings at high fire risk (CALL_RANGE), but nothing is promised there.
 */
export const FIRE_SAVE_RANGE = Math.floor((BURN_TICKS - DOUSE_TICKS - FIRE_MARGIN_TICKS) * WALK_SPEED);
export const CURIA_TAX_BONUS = 1.25;
export const FORT_ARMS_CAP = 24;
export const CARAVAN_INTERVAL = TICKS_PER_MONTH * 2;
/** Ticks between one town's caravan setting out and the next town's, so they do not arrive in a huddle. */
export const CARAVAN_STAGGER = 40;
/** How many staggered start times fit in one interval; partners further down the list share them. */
export const CARAVAN_SLOTS = CARAVAN_INTERVAL / CARAVAN_STAGGER;
/** Ticks for a full crew to make one cart load. Anything not listed takes 200. */
export const GROW_TICKS: Partial<Record<Kind, number>> = { orchard: 240, pigfarm: 240, fishery: 260 };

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
  circus: 'charioteer',
  engineer: 'engineer',
  fort: 'soldier',
};

export function population(s: GameState): number {
  let p = 0;
  for (const b of s.buildings) p += b.pop;
  return p;
}

/** A place in the staffing queue: a kind, or the great works at one of their two stages of life. */
type Slot = Building['kind'] | 'workBuilding' | 'workFinished';

/**
 * Order in which kinds get workers: the food chain first, then taxes, safety, religion and comforts.
 * A great work under way comes after the yards that feed it (clay, timber, ore), so it can never
 * starve its own suppliers of crew; a finished one, whose crew only gives plays and culture, comes
 * after the comforts that houses need.
 */
const STAFF_ORDER: Slot[] = ['farm', 'orchard', 'pigfarm', 'fishery', 'granary', 'market', 'forum', 'prefecture', 'engineer', 'shrine', 'baths', 'clinic', 'school', 'workFinished', 'theatre', 'temple', 'barber', 'library', 'amphitheatre', 'claypit', 'fishrack', 'olivegrove', 'vineyard', 'lumberyard', 'mine', 'workBuilding', 'pottery', 'oilpress', 'winery', 'carpenter', 'smithy', 'warehouse', 'tradepost', 'dock', 'boatshed', 'tower', 'fort', 'curia', 'circus'];

export type Sector = 'food' | 'industry' | 'city' | 'trade' | 'defence';
const FOOD: Building['kind'][] = ['farm', 'orchard', 'pigfarm', 'fishery', 'granary', 'market'];
const INDUSTRY: Building['kind'][] = ['claypit', 'fishrack', 'olivegrove', 'vineyard', 'lumberyard', 'mine', 'pottery', 'oilpress', 'winery', 'carpenter', 'smithy'];
const TRADE: Building['kind'][] = ['warehouse', 'tradepost', 'dock', 'boatshed'];
const DEFENCE: Building['kind'][] = ['tower', 'fort'];

/** Which line of work a building belongs to: what feeds the town, what it makes, how it is run and kept, what it sells, how it is defended. */
export const sectorOf = (kind: Building['kind']): Sector =>
  FOOD.includes(kind) ? 'food' : INDUSTRY.includes(kind) ? 'industry' : TRADE.includes(kind) ? 'trade' : DEFENCE.includes(kind) ? 'defence' : 'city';

/** Share of its full crew a building has, 0..1: it works that much slower when short-handed. */
export function crew(b: Building): number {
  const need = KINDS[b.kind].workers;
  return need ? Math.min(1, (b.workers ?? 0) / need) : 1;
}

/** What a building's crew costs each month. Enslaved people draw no wage: only the free workers are paid. */
export const wageBill = (s: GameState, b: Building): number => {
  const need = KINDS[b.kind].workers;
  const paid = need ? Math.min(1, ((b.workers ?? 0) - (b.enslaved ?? 0)) / need) : 1;
  return Math.round(KINDS[b.kind].wage * paid * WAGE_STEPS[s.wages]);
};

/** Set the tax or the wage step, kept inside its table. */
export function setTax(s: GameState, step: number): void {
  s.tax = Math.max(0, Math.min(TAX_STEPS.length - 1, Math.floor(step)));
}
export function setWages(s: GameState, step: number): void {
  s.wages = Math.max(0, Math.min(WAGE_STEPS.length - 1, Math.floor(step)));
}

/** The share of the people who are at work: better pay brings more hands. */
export const workerShare = (s: GameState): number => WORKER_SHARES[s.wages];

/**
 * Hand out workers one building of each kind at a time, so a short-handed town
 * still runs a whole food chain instead of three farms and no granary. The
 * building the town runs out on gets a part crew; the rest stand idle.
 */
export function stepStaffing(s: GameState): void {
  // the crews of ships at sea are away from their work
  let free = Math.max(0, Math.floor(population(s) * workerShare(s)) - crewAway(s));
  // the enslaved pool crews the workplaces the player has set it to, before any free worker is called
  let pool = s.enslaved.people;
  const idle = (kind: Slot): boolean => s.idled.includes(makesIn(s.civ, kind as Building['kind']) as Good);
  for (const b of s.buildings) {
    if (b.enslaved !== undefined) delete b.enslaved;
    if (idle(b.kind)) {
      b.workers = 0;
      b.staffed = false;
    }
  }
  // a great work between stages has no builders to pay
  for (const b of s.buildings)
    if (b.build && !b.build.started) {
      b.workers = 0;
      b.staffed = false;
    }
  // a work between stages is left out: it has no builders to pay
  const inSlot = (b: Building, slot: Slot): boolean =>
    slot === 'workBuilding' ? isWorkKind(b.kind) && !!b.build?.started : slot === 'workFinished' ? isWorkKind(b.kind) && !b.build : b.kind === slot;
  const queues = STAFF_ORDER.map((slot) => (idle(slot) ? [] : s.buildings.filter((b) => inSlot(b, slot))));
  for (let round = 0; queues.some((q) => round < q.length); round++) {
    for (const q of queues) {
      const b = q[round];
      if (!b) continue;
      const need = KINDS[b.kind].workers;
      const bonded = pool > 0 && worksHere(s, b.kind) ? Math.min(need, pool) : 0;
      const freeHands = Math.min(need - bonded, free);
      b.workers = bonded + freeHands;
      if (bonded) b.enslaved = bonded;
      b.staffed = b.workers > 0;
      pool -= bonded;
      free -= freeHands;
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

/** Add to what a farm or workshop has ready. A workshop uses up its material one for one. */
function grow(s: GameState, b: Building, made: Good | 'food'): void {
  const load = made === 'food' ? CART_LOAD : GOODS_LOAD;
  if (b.food >= load) return;
  let d = (load / (GROW_TICKS[b.kind] ?? FARM_GROW_TICKS)) * crew(b);
  const input = usesIn(s.civ, b.kind);
  if (input) {
    const have = b.goods[input] ?? 0;
    d = Math.min(d, have);
    b.goods[input] = have - d < 1e-6 ? 0 : have - d;
  }
  b.food = b.food + d > load - 1e-6 ? load : b.food + d;
}

/**
 * Will this warehouse take a cart of this good? It holds 320 units of everything together, so a good the houses want gets
 * a room of its own (40 units each, never more) that raw materials, wool, timber, ore and the like, cannot fill: with one
 * jammed, a pottery's ware could not come in and every house above level 4 went without it.
 */
export function warehouseTakes(s: GameState, w: Building, g: Good, load: number): boolean {
  if (stored(w) + load > WAREHOUSE_CAP) return false;
  // a good the player holds on purpose may fill the warehouse
  if (s.stockpiled.includes(g)) return true;
  const wanted = houseGoodsOf(s.civ);
  if (wanted.includes(g)) return (w.goods[g] ?? 0) + load <= HOUSE_GOOD_ROOM;
  if ((w.goods[g] ?? 0) + load > WAREHOUSE_GOOD_CAP) return false;
  const kept = wanted.reduce((n, h) => n + Math.max(0, HOUSE_GOOD_ROOM - (w.goods[h] ?? 0)), 0);
  return stored(w) + load + kept <= WAREHOUSE_CAP;
}

function clearStall(b: Building): void {
  delete b.stalled;
  delete b.noStore;
}

/** Send a full load on its way: food to a granary; goods to a workshop that uses them, else to a warehouse. */
function ship(s: GameState, b: Building, road: number, made: Good | 'food'): void {
  const load = made === 'food' ? CART_LOAD : GOODS_LOAD;
  // not a full load yet, or a cart already out: nothing is held back
  if (b.food < load || hasWalker(s, b.id, 'cart')) {
    clearStall(b);
    return;
  }
  b.cooldown = 20;
  let dest: { b: Building; path: number[] } | null;
  if (made === 'food') dest = nearest(s, road, (o) => o.kind === 'granary' && o.staffed && o.food + CART_LOAD <= GRANARY_CAP);
  else {
    // a good being held in store goes straight to a warehouse
    const held = s.stockpiled.includes(made);
    dest = held ? null : nearest(s, road, (o) => o.staffed && usesIn(s.civ, o.kind) === made && (o.goods[made] ?? 0) + load <= WORKSHOP_CAP);
    if (!dest && !held && made === 'arms') dest = nearest(s, road, (o) => o.kind === 'fort' && o.staffed && (o.goods.arms ?? 0) + load <= FORT_ARMS_CAP);
    if (!dest) dest = nearest(s, road, (o) => o.kind === 'warehouse' && o.staffed && warehouseTakes(s, o, made, load));
  }
  if (!dest) {
    // a full load and nowhere to put it: the stores are full, or there are none on this road
    b.stalled = true;
    const anyStore = nearest(s, road, (o) => o.staffed && (made === 'food' ? o.kind === 'granary' : o.kind === 'warehouse'));
    if (anyStore) delete b.noStore;
    else b.noStore = true;
    return;
  }
  clearStall(b);
  b.food = 0;
  spawn(s, 'cart', b, road, { target: dest.b.id, path: dest.path, cargo: load, good: made === 'food' ? undefined : made });
}

/** Send a porter to the nearest warehouse holding a good this building is short of. */
function fetch(s: GameState, b: Building, road: number, good: Good, role: 'porter' | 'buyer' = 'porter'): boolean {
  if (s.stockpiled.includes(good)) return false;
  // a market's buyer also goes straight to a working trading post or dock for a good that is being imported
  const at = (o: Building): boolean => o.kind === 'warehouse' || (role === 'buyer' && (o.kind === 'tradepost' || o.kind === 'dock') && o.staffed && s.trade[good] === 'import');
  const from = nearest(s, road, (o) => at(o) && (o.goods[good] ?? 0) > 0);
  if (!from) return false;
  spawn(s, role, b, road, { target: from.b.id, path: from.path, good });
  return true;
}

/** The most porters a work sends at once for its goods. */
const WORK_PORTERS = 3;

/** A boat shed with an empty berth sends porters to the warehouses for the goods its next ship still lacks. */
function sendForShip(s: GameState, b: Building, road: number): void {
  if (!wantsShip(s, b)) return;
  let out = s.walkers.filter((w) => w.home === b.id && w.role === 'porter').length;
  for (const need of shipNeeds(b)) {
    while (out < WORK_PORTERS && shipToFetch(s, b, need.good) > 0 && fetch(s, b, road, need.good)) out++;
  }
}

/** A work under way sends porters to the warehouses for whatever its stage still lacks. */
function sendForGoods(s: GameState, b: Building, road: number): void {
  let out = s.walkers.filter((w) => w.home === b.id && w.role === 'porter').length;
  // a good no warehouse holds is passed over, so it never holds up the rest
  for (const need of stageNeeds(b)) {
    while (out < WORK_PORTERS && stillToFetch(s, b, need.good) > 0 && fetch(s, b, road, need.good)) out++;
  }
}

/** A market will send for food once it has room for this much. */
export const MARKET_TOP_UP = 50;

/**
 * A market keeps a buyer for food and one for each household good it has room for, so a trip for a few pots
 * never leaves the food stall empty. The food buyer goes to the nearest granary that can fill
 * the basket, and only failing that to one with less.
 */
function restockMarket(s: GameState, b: Building, road: number): void {
  const out = s.walkers.filter((w) => w.home === b.id && w.role === 'buyer');
  const room = MARKET_CAP - b.food;
  if (room >= MARKET_TOP_UP && !out.some((w) => !w.good)) {
    const want = Math.min(room, BUYER_LOAD);
    const g = nearest(s, road, (o) => o.kind === 'granary' && o.food >= want) ?? nearest(s, road, (o) => o.kind === 'granary' && o.food > 0);
    if (g) spawn(s, 'buyer', b, road, { target: g.b.id, path: g.path });
  }
  const wants = houseGoodsOf(s.civ).filter((g) => (b.goods[g] ?? 0) + GOODS_LOAD <= MARKET_GOODS_CAP && !out.some((w) => w.good === g)).sort((x, y) => (b.goods[x] ?? 0) - (b.goods[y] ?? 0));
  for (const g of wants) fetch(s, b, road, g, 'buyer');
}

/** A trading post or a dock gathers exports from the warehouses and carts imports out to them. */
function runPost(s: GameState, b: Building, road: number): void {
  b.cooldown = 20;
  if (!hasWalker(s, b.id, 'porter'))
    for (const g of goodsOf(s)) if (exportable(s, g, b.kind === 'dock') && (b.goods[g] ?? 0) + GOODS_LOAD <= POST_CAP && fetch(s, b, road, g)) break;
  if (hasWalker(s, b.id, 'cart')) return;
  // the fullest good goes first, and one no warehouse can take is passed over so it never holds up the rest
  for (const g of goodsOf(s).slice().sort((x, y) => (b.goods[y] ?? 0) - (b.goods[x] ?? 0))) {
    if (s.trade[g] !== 'import' || (b.goods[g] ?? 0) < GOODS_LOAD) continue;
    const dest = nearest(s, road, (o) => o.kind === 'warehouse' && o.staffed && warehouseTakes(s, o, g, GOODS_LOAD));
    if (!dest) continue;
    b.goods[g]! -= GOODS_LOAD;
    spawn(s, 'cart', b, road, { target: dest.b.id, path: dest.path, cargo: GOODS_LOAD, good: g });
    return;
  }
}

/** Every other month each town with an open route sends a caravan from the edge of the map to a working trading post. */
function stepCaravans(s: GameState): void {
  if (s.tick % TRADE_YEAR === 0) s.traded = {};
  for (const [i, p] of PARTNERS.entries()) {
    if (p.sea || s.tick % CARAVAN_INTERVAL !== (i % CARAVAN_SLOTS) * CARAVAN_STAGGER || !s.routes.includes(p.id) || routeClosed(s, p.id)) continue;
    if (s.walkers.some((w) => w.role === 'caravan' && w.partner === p.id)) continue;
    const entry = idx(s.entry.x, s.entry.y);
    const post = nearest(s, entry, (o) => o.kind === 'tradepost' && o.staffed);
    if (post) spawn(s, 'caravan', post.b, entry, { target: post.b.id, path: post.path, partner: p.id });
  }
}

export function stepServices(s: GameState): void {
  stepCaravans(s);
  const taxRate = (TAX_PER_PERSON_MONTH * TAX_STEPS[s.tax] * (s.buildings.some((b) => b.kind === 'curia' && b.staffed) ? CURIA_TAX_BONUS : 1));
  for (const b of s.buildings.slice()) {
    if (b.kind === 'house') {
      if (b.level >= 1) b.tax = Math.min(b.tax + (b.pop * taxRate) / TICKS_PER_MONTH, b.pop * taxRate * TAX_CAP_MONTHS);
      continue;
    }
    const made = makesIn(s.civ, b.kind);
    // a stage under way fetches its goods even while builders are still being found; a stood-down workshop ships nothing,
    // even in the ticks before the next staffing pass sends its crew home
    if ((!b.staffed && !b.build?.started) || (made && s.idled.includes(made as Good))) {
      clearStall(b);
      continue;
    }
    if (made && !isBlighted(s, b)) grow(s, b, made);
    if (b.cooldown > 0) {
      b.cooldown--;
      continue;
    }
    const road = roadNextTo(s, b);
    if (road === null) {
      clearStall(b);
      continue;
    }
    if (b.build?.started) {
      sendForGoods(s, b, road);
      b.cooldown = 20;
      continue;
    }
    if (b.kind === 'boatshed') {
      sendForShip(s, b, road);
      b.cooldown = 20;
      continue;
    }
    // workshops, and a fort that wants arms, send for what the warehouses hold
    const lacks = usesIn(s.civ, b.kind) ?? (b.kind === 'fort' ? 'arms' : undefined);
    if (lacks && (b.goods[lacks] ?? 0) < GOODS_LOAD && !hasWalker(s, b.id, 'porter')) fetch(s, b, road, lacks);
    const roamer = ROAMER_OF[b.kind];
    if (roamer) {
      // baths with no water in the pipes have nothing to offer
      if (hasWalker(s, b.id, roamer) || (b.kind === 'baths' && b.water <= 0 && civById(s.civ).pipedBaths)) continue;
      const call = b.kind === 'engineer' ? callOut(s, road, 'wear') : b.kind === 'prefecture' ? callOut(s, road, 'fire') : null;
      // buildings at risk come first; an engineer with none to see to goes to a hurt wall
      const wall = !call && b.kind === 'engineer' ? callToWall(s, road, CALL_RANGE) : null;
      if (call) spawn(s, roamer, b, road, { steps: ROAM_STEPS >> 1, site: call.b.id, path: call.path });
      else if (wall) spawn(s, roamer, b, road, { steps: ROAM_STEPS >> 1, mend: wall.tile, path: wall.path });
      else spawn(s, roamer, b, road, { steps: ROAM_STEPS });
      b.cooldown = Math.round(WALKER_COOLDOWN / crew(b));
    } else if (made) ship(s, b, road, made);
    else if (b.kind === 'tradepost' || b.kind === 'dock') runPost(s, b, road);
    else if (b.kind === 'market') {
      const stocked = b.food > 0 || houseGoodsOf(s.civ).some((g) => (b.goods[g] ?? 0) > 0);
      if (stocked && !hasWalker(s, b.id, 'seller')) {
        spawn(s, 'seller', b, road, { steps: ROAM_STEPS });
        b.cooldown = Math.round(WALKER_COOLDOWN / crew(b));
      }
      restockMarket(s, b, road);
      b.cooldown = b.cooldown || 20;
    }
  }
}

/** Turn a building to rubble where it stands. */
export function ruin(s: GameState, b: Building, cause: Ruin['cause']): void {
  const size = KINDS[b.kind].size;
  s.ruins.push({ kind: b.kind, x: b.x, y: b.y, cause, tick: s.tick });
  for (let dy = 0; dy < size; dy++) for (let dx = 0; dx < size; dx++) s.rubble.push(idx(b.x + dx, b.y + dy));
  removeBuilding(s, b);
}

/** Something the player should hear about. The screen takes these off the list as it shows them. */
export function tell(s: GameState, what: News): void {
  if (s.news.length < 12) s.news.push(what);
}

/**
 * The building most in need of an engineer (`wear`) or a prefect (`fire`) that this post can
 * reach by road and nobody is already heading for. Patrols wander; this is what makes a post
 * dependable for everything within its range.
 */
function callOut(s: GameState, road: number, risk: 'wear' | 'fire'): { b: Building; path: number[] } | null {
  const role = risk === 'wear' ? 'engineer' : 'prefect';
  const taken = new Set(s.walkers.filter((w) => w.role === role && w.site).map((w) => w.site));
  // a building can only be in reach if it is no further off than CALL_RANGE straight lines of road: those further off are not even tried, so they never shadow a nearer one
  const manhattan = (to: number): number => Math.abs((to % MAP_SIZE) - (road % MAP_SIZE)) + Math.abs(Math.floor(to / MAP_SIZE) - Math.floor(road / MAP_SIZE));
  const worst = s.buildings
    .filter((b) => b[risk] >= CALL_AT && !(b.burn > 0) && !taken.has(b.id))
    .map((b) => ({ b, to: roadNextTo(s, b) ?? roadNear(s, b) }))
    .filter((c): c is { b: Building; to: number } => c.to !== null && manhattan(c.to) <= CALL_RANGE)
    .sort((x, y) => y.b[risk] - x.b[risk]);
  for (const { b, to } of worst.slice(0, 6)) {
    const path = roadPath(s, road, to);
    if (path && path.length <= CALL_RANGE) return { b, path };
  }
  return null;
}

/**
 * Send a prefect running from the nearest working prefecture to a burning building. One already on the way
 * is enough, unless he is further off than the nearest post would be: a prefect sent from afar before the
 * fire broke out must not keep a near post from sending one, so then one more is sent (and no more, for after
 * that the nearest is on the way). One already dousing the fire settles it.
 */
function callPrefect(s: GameState, b: Building): void {
  const coming = s.walkers.filter((w) => w.site === b.id && w.role === 'prefect');
  if (coming.some((w) => w.work)) return;
  const left = coming.length ? Math.min(...coming.map((w) => w.path.length)) : Infinity;
  const to = roadNextTo(s, b) ?? roadNear(s, b);
  if (to === null) return;
  let best: { from: Building; road: number; path: number[] } | null = null;
  for (const p of s.buildings) {
    if (p.kind !== 'prefecture' || !p.staffed) continue;
    const road = roadNextTo(s, p);
    const path = road === null ? null : roadPath(s, road, to);
    if (road !== null && path && (!best || path.length < best.path.length)) best = { from: p, road, path };
  }
  if (best && best.path.length < left) spawn(s, 'prefect', best.from, best.road, { site: b.id, path: best.path });
}

export function stepFire(s: GameState): void {
  for (const b of s.buildings.slice()) {
    // a great work still going up neither burns nor wears
    if (PASSIVE.includes(b.kind) || (b.kind === 'house' && b.level < 1) || b.build) continue;
    if (b.burn > 0) {
      if (--b.burn <= 0) {
        ruin(s, b, 'fire');
        tell(s, 'fire');
      } else if (s.tick % 10 === 0) callPrefect(s, b);
      continue;
    }
    b.fire = Math.min(100, b.fire + FIRE_PER_TICK);
    if (b.fire >= 100 && hash(s.tick, b.id, 23) < FIRE_CHANCE) {
      b.burn = BURN_TICKS;
      tell(s, 'ablaze');
      callPrefect(s, b);
      continue;
    }
    b.wear = Math.min(100, b.wear + WEAR_PER_TICK);
    if (b.wear >= 100 && hash(s.tick, b.id, 29) < FIRE_CHANCE) {
      ruin(s, b, 'collapse');
      tell(s, 'collapse');
    }
  }
}

export function stepMoney(s: GameState): void {
  if (s.tick % TICKS_PER_MONTH === 0) {
    for (const b of s.buildings)
      if (b.staffed) {
        s.funds -= wageBill(s, b);
        book(s, 'wages', wageBill(s, b));
      }
  }
  if (s.funds < LOSE_FUNDS) {
    s.status = 'lost';
    return;
  }
  if (s.wonOnce) return;
  const year = TICKS_PER_MONTH * 12;
  if (s.deadline && s.tick === s.deadline - 3 * year) s.news.push('threeYears');
  if (s.deadline && s.tick === s.deadline - year) s.news.push('oneYear');
  const hold = levelOf(s).goal.years;
  if (hold && s.tick === hold * year) s.news.push('heldOut');
  if (s.funds >= 0 && goalsMet(s) && wellFed(s)) {
    s.status = 'won';
    s.wonOnce = true;
  } else if (s.deadline && s.tick >= s.deadline) s.status = 'lost';
}
