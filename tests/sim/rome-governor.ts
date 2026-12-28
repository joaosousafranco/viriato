// An honest, deterministic governor for the Roman levels, for tests only. It plays through the same `canPlace`/`place` the player has:
// it never touches a house's timers and never builds what a level does not offer (a 'locked' answer is queued for next month). It keeps
// posts near the hands it has: a post is only added while posts stay within four of the hands (`hasSpare`), and a few things (`eager`:
// the farms and stores that feed the town) skip that check. Besides the build, tax, wage, request and festival calls the player has, it writes
// state directly in two places: `s.salary = 0` unless `paySalary` is set (a council that draws no salary saves funds each month and gains favour
// below the pay rung: a legitimate action, but it does help the purse), and `s.tradeLimit` (the same yearly limits the world map's trade card sets).
// Tests may also set `s.wages` after the fact (balsa-tax). It lays a compact core: a block of houses with markets among them, a civic strip with the
// granary, services and temples, and the farms and workshops outside, with road blockers on every road that leaves the core.
import { CLEAR_COST, canPlace, clearLand, demolish, place, setPass } from '../../src/sim/build';
import { civById } from '../../src/sim/civs';
import { CALL_RANGE, setTax, setWages } from '../../src/sim/economy';
import { sendRequest } from '../../src/sim/favour';
import { canHoldFestival, holdFestival, targetMood } from '../../src/sim/gods';
import { APPEAL_FROM_LEVEL, LEVEL_APPEAL, houseCapacity, levelNeeds, needs } from '../../src/sim/houses';
import { createLevel, goalLines, levelOf, offers, coreOf, entryRoad } from '../../src/sim/levels';
import { quotaOf } from '../../src/sim/market';
import { partnerById } from '../../src/sim/partners';
import { roadNear, roadNextTo, roadPath } from '../../src/sim/paths';
import { giftCost, giftWorth, giveGift } from '../../src/sim/purse';
import { step } from '../../src/sim/step';
import { GOODS_LOAD, WAREHOUSE_GOOD_CAP } from '../../src/sim/walkers';
import { canSetStandard, setStandard, troopOf } from '../../src/sim/troops';
import { openRoute, setTrade, townStock } from '../../src/sim/trade';
import { fullReservoirs } from '../../src/sim/water';
import { canStartStage, startStage } from '../../src/sim/works';
import { Building, Difficulty, GODS, GameState, Good, KINDS, Kind, LevelId, MAP_SIZE, MAX_HOUSE_LEVEL, ROAD, T, TICKS_PER_MONTH, WALL, WORKER_SHARES, idx, inMap, CORE_SIZE } from '../../src/sim/types';

const N = MAP_SIZE;
const YEAR = TICKS_PER_MONTH * 12;
const dist = (ax: number, ay: number, bx: number, by: number): number => Math.abs(ax - bx) + Math.abs(ay - by);
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

export interface GovOpts {
  /** Set a prefecture near every tower and farm no post reaches (off by default: the other levels' proofs were set without it). */
  fireWatch?: boolean;
  /** Houses to a garden set among them as the block grows (none by default). */
  gardens?: number;
  /** Keep the level's own salary for Viriato instead of drawing none (it costs funds each month). */
  paySalary?: boolean;
  /** Tax step: Fair (1) unless a test is about the tax. */
  tax?: number;
  /** Where the core's north-west corner stands, when the search should not choose. */
  origin?: { x: number; y: number };
  /** Houses the governor stops at. */
  maxHouses?: number;
  /** Funds always kept back. */
  reserve?: number;
  /** People one workshop of a house good is built for (190 by default; fewer shops lean, more are generous). */
  shopUsers?: number;
  /** Wall the passes: the cheapest line of walls that shuts the raiders' edges off from the town, towers behind it, everything else inside it. */
  passes?: boolean;
  /** The services and workshops the town keeps, when its goals ask for no more (everything on offer by default). */
  keep?: Kind[];
  /** With the walls: farms, pig farms and fisheries may stand on open land beyond them when none is left inside. */
  fieldsOutside?: boolean;
  /** Food buildings to a granary (7 by default). */
  farmsPerGranary?: number;
  /** People one farm feeds (75 by default). */
  perFarm?: number;
  /** Stores beside the markets and workshops beside the stores, so goods travel short ways. */
  spread?: boolean;
  /** Most markets the town keeps (8 by default), most stores beside them, and stores per market. */
  markets?: number;
  /** Towers to every stretch of wall from the start (2), and most towers in all (16). */
  towerBase?: number;
  towerCap?: number;
  /** Road blockers on the roads that leave the core (on by default). */
  blocks?: boolean;
  /** People one of these services is kept for, instead of the plain governor's own measure. */
  per?: Partial<Record<Kind, number>>;
  stores?: number;
  storeShare?: number;
  /** The governor's plan for the late Roman levels: oil bought or grown early, heaps pulled down, house goods never sold, idle producers cleared for hands, temples and gardens wherever they fit. */
  plan?: boolean;
  /** With the plan: the funds a town needs before it sets temples and a theatre down early, ahead of its wages (1500 by default). */
  early?: number;
  /** Difficulty of the new game (normal by default). */
  difficulty?: Difficulty;
  /** Months the governor sits idle before it starts building: a player who begins late. */
  lateMonths?: number;
  /** With the plan: when the civic band has no room for the town's reservoir (a late start lets other services fill it), set it among the houses or outside the core instead of leaving the baths unbuilt. */
  waterRoom?: boolean;
  /** Spends savings every month: give Viriato a gift from the savings his salary builds whenever one is worth favour, so a council that draws its pay keeps his favour up. */
  gifts?: boolean;
  /** Posts the eager kinds (farms, stores, temples...) may run ahead of the hands; unset leaves them unchecked. */
  eagerSlack?: number;
  /** House goods bought in from the towns as soon as the first house wants them (a level-5 house for pots, 6 for oil, 6 for furniture, 7 for wine), alongside any workshop. Off by default. */
  buyEarly?: Good[];
}

/** A rectangle of the map, inclusive. */
interface Rect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}
const within = (r: Rect, x: number, y: number, size = 1): boolean => x >= r.x0 && y >= r.y0 && x + size - 1 <= r.x1 && y + size - 1 <= r.y1;
const touches = (r: Rect, x: number, y: number, size: number): boolean => !(x + size - 1 < r.x0 || x > r.x1 || y + size - 1 < r.y0 || y > r.y1);

/** The core: houses on top (19 x 10), the civic strip below (19 x 9), streets every three rows and six columns. */
const CORE_W = 19;
const CORE_H = 25;
/** Houses above and below, the civic band between: markets stand at the edge of the houses, next to the granary and the stores. */
const HOUSE_ROWS = [0, 4, 8];
const BOTTOM_ROWS = [16, 20, 24];
const CIVIC_ROWS = [8, 12, 16];
const COLS = [0, 6, 12, 18];

export function governor(id: LevelId, opts: GovOpts = {}) {
  const s = createLevel(id, opts.difficulty ?? 'normal');
  setTax(s, opts.tax ?? 1);
  if (!opts.paySalary) s.salary = 0;
  const civ = civById(s.civ);
  const level = levelOf(s);
  const reserve = opts.reserve ?? 250;
  const entry = idx(s.entry.x, s.entry.y);
  const land = coreOf(level);
  /** Where the entry road reaches the level's own land. */
  const way = entryRoad(level);
  const gateTile = way[way.length - 6];
  const gate = { x: gateTile % N, y: Math.floor(gateTile / N) };
  /** The level's own land: the governor builds there, as it always has; the new land round it is left alone. */
  const inCore = (x: number, y: number): boolean => x >= land.x && y >= land.y && x < land.x + CORE_SIZE && y < land.y + CORE_SIZE;
  const notes: string[] = [];
  /** Kinds the level did not offer yet when asked for: tried again next month, and expected to be empty at the end. */
  const queue = new Set<Kind>();
  const yr = (): number => Math.floor(s.tick / YEAR);

  const can = (k: Kind): boolean => offers(s.level, k) && civ.kinds.includes(k);

  // ---------- the passes ----------
  const passes = opts.passes ?? false;
  /** What the walls leave to the town: the open ground its core can be reached from without crossing them. Unset until the walls are laid out. */
  let safe: Set<number> | null = null;
  /** While set, the town's side of the walls is not asked for: a farm or fishery set down on the open land beyond them. The wall line itself stays closed. */
  let beyondWalls = false;
  /** Is this footprint on the town's side of the walls? (Always, without walls.) A road that already stands is let be. */
  const insideRing = (x: number, y: number, size = 1, roadOk = false): boolean => {
    if (!passes || !safe) return true;
    if (beyondWalls) {
      // beyond the walls is open ground, but never the line the walls are to stand on: a tile taken there would leave a gap `mendPasses` cannot close
      for (let dy = 0; dy < size; dy++) for (let dx = 0; dx < size; dx++) if (cutSet.has(idx(x + dx, y + dy))) return false;
      return true;
    }
    if (roadOk && s.occ[idx(x, y)] === ROAD) return true;
    for (let dy = 0; dy < size; dy++) for (let dx = 0; dx < size; dx++) if (!safe.has(idx(x + dx, y + dy))) return false;
    return true;
  };

  // ---------- the road network ----------
  let net = new Set<number>();
  const refreshNet = (): void => {
    net = new Set<number>();
    if (s.occ[entry] !== ROAD) return;
    const q = [entry];
    net.add(entry);
    for (let h = 0; h < q.length; h++) {
      const x = q[h] % N;
      const y = Math.floor(q[h] / N);
      for (const [dx, dy] of DIRS) {
        if (!inMap(x + dx, y + dy)) continue;
        const j = idx(x + dx, y + dy);
        if (!net.has(j) && s.occ[j] === ROAD) {
          net.add(j);
          q.push(j);
        }
      }
    }
  };
  refreshNet();
  const perimeter = (x: number, y: number, size: number): number[] => {
    const out: number[] = [];
    for (let k = 0; k < size; k++) for (const [rx, ry] of [[x + k, y - 1], [x + k, y + size], [x - 1, y + k], [x + size, y + k]]) if (inMap(rx, ry)) out.push(idx(rx, ry));
    return out;
  };
  const onNet = (x: number, y: number, size: number): boolean => perimeter(x, y, size).some((i) => net.has(i));
  /** While set, a street may be cut through forest (the fire watch does so to reach a tower the plain governor left without one). */
  let clearing = false;
  const roadable = (i: number): boolean => {
    if (s.occ[i] === ROAD) return true;
    if (clearing && s.tiles[i] === T.forest && s.occ[i] === 0) return true;
    if (s.tiles[i] === T.water) return s.occ[i] === 0;
    const e = canPlace(s, 'road', i % N, Math.floor(i / N));
    return e === null || e === 'funds';
  };
  /** Lay a street from the network to one of `goals`; `dry` only asks whether the street can run. */
  const connect = (goals: number[], avoid?: Set<number>, dry = false): boolean => {
    const goal = new Set(goals.filter((g) => roadable(g) && !avoid?.has(g)));
    if (!goal.size) return false;
    if ([...goal].some((g) => net.has(g))) return true;
    const prev = new Map<number, number>();
    const q: number[] = [];
    for (const i of net) {
      prev.set(i, -1);
      q.push(i);
    }
    let hit = -1;
    for (let h = 0; h < q.length && hit < 0; h++) {
      const x = q[h] % N;
      const y = Math.floor(q[h] / N);
      for (const [dx, dy] of DIRS) {
        if (!inCore(x + dx, y + dy)) continue;
        const j = idx(x + dx, y + dy);
        if (prev.has(j) || !roadable(j) || avoid?.has(j) || !insideRing(j % N, Math.floor(j / N), 1, true)) continue;
        prev.set(j, q[h]);
        if (goal.has(j)) {
          hit = j;
          break;
        }
        q.push(j);
      }
    }
    if (hit < 0) return false;
    if (dry) return true;
    const path: number[] = [];
    for (let i = hit; i >= 0 && !net.has(i); i = prev.get(i)!) path.push(i);
    const cost = path.reduce((n, i) => n + (s.tiles[i] === T.water ? KINDS.bridge.cost : KINDS.road.cost) + (s.tiles[i] === T.forest ? CLEAR_COST : 0), 0);
    if (s.funds - cost < 0) return false;
    for (const i of path) if (s.tiles[i] === T.forest) clearLand(s, i % N, Math.floor(i / N));
    for (const i of path) if (s.occ[i] !== ROAD) place(s, s.tiles[i] === T.water ? 'bridge' : 'road', i % N, Math.floor(i / N));
    refreshNet();
    return true;
  };

  // ---------- the site ----------
  const roadTiles = (ox: number, oy: number): number[] => {
    const out: number[] = [];
    for (const r of [...HOUSE_ROWS, ...BOTTOM_ROWS]) for (let x = 0; x < CORE_W; x++) out.push(idx(ox + x, oy + r));
    for (const r of CIVIC_ROWS) for (let x = 0; x < CORE_W; x++) out.push(idx(ox + x, oy + r));
    for (const c of COLS) for (let y = 0; y < CORE_H; y++) out.push(idx(ox + c, oy + y));
    return [...new Set(out)];
  };
  const siteScore = (ox: number, oy: number): number => {
    const roads = new Set(roadTiles(ox, oy));
    let bad = 0;
    let fertile = 0;
    let forest = 0;
    for (let y = 0; y < CORE_H; y++)
      for (let x = 0; x < CORE_W; x++) {
        const i = idx(ox + x, oy + y);
        const tile = s.tiles[i];
        if (tile === T.fertile) fertile++;
        if (tile === T.forest) forest++;
        // rock and water cannot be built on (water takes bridges for roads): the town goes round them
        if (tile === T.rock || tile === T.water) bad += roads.has(i) ? 5 : 1;
      }
    if (bad > 30) return -1e9;
    return -bad * 6 - fertile * 0.3 - forest * 0.1 - dist(ox + 9, oy + 4, gate.x, gate.y) * 0.9;
  };
  let origin = opts.origin ?? { x: 0, y: 0 };
  if (!opts.origin) {
    let best = -1e9;
    // the town stands in the level's own land, as it did before the map grew
    for (let oy = land.y + 1; oy + CORE_H < land.y + CORE_SIZE; oy++)
      for (let ox = land.x + 1; ox + CORE_W < land.x + CORE_SIZE; ox++) {
        const sc = siteScore(ox, oy);
        if (sc > best) [best, origin] = [sc, { x: ox, y: oy }];
      }
    if (best < -1e8) throw new Error(`no site for the core on ${id}`);
  }
  const R: Rect = { x0: origin.x, y0: origin.y, x1: origin.x + CORE_W - 1, y1: origin.y + CORE_H - 1 };
  // the player may fell the trees where the town is to stand, at a small price a tile
  for (let y = R.y0; y <= R.y1; y++) for (let x = R.x0; x <= R.x1; x++) clearLand(s, x, y);
  const HOUSES: Rect = { ...R, y1: origin.y + 8 };
  const HOUSES_LOW: Rect = { ...R, y0: origin.y + 16 };
  const CIVIC: Rect = { ...R, y0: origin.y + 8, y1: origin.y + 16 };
  const C = { x: origin.x + 9, y: origin.y + 12 };
  /** Where the stores, the granary and the markets go: the civic band's two halves and the edges of the houses beside them. */
  const TOP = { civic: origin.y + 10, market: origin.y + 6 };
  const LOW = { civic: origin.y + 14, market: origin.y + 18 };
  /** The rows the houses stand in, nearest the heart of the block first. */
  const rim = new Set<number>();
  for (const i of roadTiles(origin.x, origin.y)) rim.add(i);

  const layCore = (rows: number[], y1: number): void => {
    for (const r of rows) for (let x = 0; x < CORE_W; x++) laying(origin.x + x, origin.y + r);
    for (const c of COLS) for (let y = 0; y <= y1; y++) laying(origin.x + c, origin.y + y);
  };
  const laying = (x: number, y: number): void => {
    const i = idx(x, y);
    if (s.occ[i] === ROAD || !roadable(i) || s.tiles[i] === T.water) return;
    if (s.funds >= 6) place(s, 'road', x, y);
  };
  // the entry road to the nearest tile of the core, then the housing block
  {
    const ties: number[] = [];
    for (const r of HOUSE_ROWS) for (let x = 0; x < CORE_W; x++) ties.push(idx(origin.x + x, origin.y + r));
    connect(ties);
    layCore(HOUSE_ROWS, 8);
    refreshNet();
  }
  let civicLaid = false;
  let lowLaid = false;

  // ---------- the walls ----------
  /** The tiles to wall: found once, as the cheapest cut between the raiders' edges and the core (a tile of open ground costs one, a road five). */
  let cut: number[] = [];
  const cutSet = new Set<number>();
  const open = (i: number): boolean => inCore(i % N, Math.floor(i / N)) && s.tiles[i] !== T.water && s.tiles[i] !== T.rock;
  function layPasses(): void {
    const sidesOf = (level.raidFrom ?? ['south', 'north']) as string[];
    const V = 2 * N * N + 2;
    const S = V - 2;
    const Tt = V - 1;
    const adj: number[][] = Array.from({ length: V }, () => []);
    const to: number[] = [];
    const cap: number[] = [];
    const arc = (a: number, b: number, c: number): void => {
      adj[a].push(to.length);
      to.push(b);
      cap.push(c);
      adj[b].push(to.length);
      to.push(a);
      cap.push(0);
    };
    const INF = 1e6;
    for (let y = 0; y < N; y++)
      for (let x = 0; x < N; x++) {
        const i = idx(x, y);
        if (!open(i)) continue;
        const core = within({ x0: R.x0 - 1, y0: R.y0 - 1, x1: R.x1 + 1, y1: R.y1 + 1 }, x, y);
        arc(2 * i, 2 * i + 1, core ? INF : s.occ[i] === ROAD ? 5 : 1);
        for (const [dx, dy] of DIRS) if (inCore(x + dx, y + dy) && open(idx(x + dx, y + dy))) arc(2 * i + 1, 2 * idx(x + dx, y + dy), INF);
        if ((sidesOf.includes('east') && x === land.x + CORE_SIZE - 1) || (sidesOf.includes('west') && x === land.x) || (sidesOf.includes('north') && y === land.y) || (sidesOf.includes('south') && y === land.y + CORE_SIZE - 1)) arc(S, 2 * i, INF);
        if (core) arc(2 * i + 1, Tt, INF);
      }
    for (;;) {
      const via = new Int32Array(V).fill(-1);
      via[S] = -2;
      const q = [S];
      for (let h = 0; h < q.length && via[Tt] === -1; h++) for (const e of adj[q[h]]) if (cap[e] > 0 && via[to[e]] === -1) [via[to[e]], q[q.length]] = [e, to[e]];
      if (via[Tt] === -1) break;
      let bottle = INF;
      for (let v = Tt; v !== S; v = to[via[v] ^ 1]) bottle = Math.min(bottle, cap[via[v]]);
      for (let v = Tt; v !== S; v = to[via[v] ^ 1]) [cap[via[v]], cap[via[v] ^ 1]] = [cap[via[v]] - bottle, cap[via[v] ^ 1] + bottle];
    }
    const seen = new Uint8Array(V);
    const q = [S];
    seen[S] = 1;
    for (let h = 0; h < q.length; h++) for (const e of adj[q[h]]) if (cap[e] > 0 && !seen[to[e]]) [seen[to[e]], q[q.length]] = [1, to[e]];
    cut = [];
    for (let i = 0; i < N * N; i++) if (seen[2 * i] && !seen[2 * i + 1]) cut.push(i);
    cutSet.clear();
    for (const i of cut) cutSet.add(i);
    // the town's side: open ground the core reaches without crossing a wall
    const wall = new Set(cut);
    safe = new Set<number>();
    const fill: number[] = [];
    for (let y = R.y0; y <= R.y1; y++) for (let x = R.x0; x <= R.x1; x++) if (!safe.has(idx(x, y))) [safe, fill[fill.length]] = [safe.add(idx(x, y)), idx(x, y)];
    for (let h = 0; h < fill.length; h++)
      for (const [dx, dy] of DIRS) {
        const x = (fill[h] % N) + dx;
        const y = Math.floor(fill[h] / N) + dy;
        if (!inCore(x, y)) continue;
        const j = idx(x, y);
        if (!safe.has(j) && open(j) && !wall.has(j)) {
          safe.add(j);
          fill.push(j);
        }
      }
    findStretches();
    notes.push(`passes: ${cut.length} tiles of wall in ${stretchList.length} stretches, ${safe.size} tiles inside`);
  }
  /** Stone where the ground is open, a gate where a road crosses; what the raiders broke is put back. */
  const mendPasses = (): void => {
    for (const i of cut) {
      const x = i % N;
      const y = Math.floor(i / N);
      if (s.occ[i] === WALL) walled.add(i);
      else if (walled.delete(i)) stretchList[stretchOf.get(i)!].broken++;
      if (s.occ[i] === ROAD) {
        if (!s.gates.includes(i) && s.funds >= KINDS.gate.cost + 20) place(s, 'gate', x, y);
        continue;
      }
      if (s.occ[i] !== 0) continue;
      if (s.funds < KINDS.wall.cost + 30) return;
      clearLand(s, x, y);
      place(s, 'wall', x, y);
    }
  };
  /** Stretches of wall that touch (corners too), each with the spot three tiles behind its middle towards the core, and how often it was broken. */
  let stretchList: { x: number; y: number; n: number; broken: number }[] = [];
  const stretchOf = new Map<number, number>();
  const walled = new Set<number>();
  const findStretches = (): void => {
    const left = new Set(cut);
    stretchList = [];
    while (left.size) {
      const first = left.values().next().value as number;
      left.delete(first);
      const group = [first];
      for (let h = 0; h < group.length; h++)
        for (let dy = -1; dy <= 1; dy++)
          for (let dx = -1; dx <= 1; dx++) {
            const j = idx((group[h] % N) + dx, Math.floor(group[h] / N) + dy);
            if (left.delete(j)) group.push(j);
          }
      const mx = group.reduce((n, i) => n + (i % N), 0) / group.length;
      const my = group.reduce((n, i) => n + Math.floor(i / N), 0) / group.length;
      const len = Math.max(1, Math.hypot(C.x - mx, C.y - my));
      for (const i of group) stretchOf.set(i, stretchList.length);
      stretchList.push({ x: Math.round(mx + ((C.x - mx) / len) * 3), y: Math.round(my + ((C.y - my) / len) * 3), n: group.length, broken: 0 });
    }
  };

  // ---------- placing ----------
  let godIx = 0;
  const footprint = (x: number, y: number, size: number): number[] => {
    const o: number[] = [];
    for (let dy = 0; dy < size; dy++) for (let dx = 0; dx < size; dx++) o.push(idx(x + dx, y + dy));
    return o;
  };
  /** Zones a kind may stand in: the house block, the civic strip, or anywhere off the core. */
  type Zone = 'houses' | 'civic' | 'out';
  const zoneOk = (zone: Zone, x: number, y: number, size: number): boolean => {
    if (zone === 'houses') return within(HOUSES, x, y, size) || within(HOUSES_LOW, x, y, size);
    if (zone === 'civic') return within(CIVIC, x, y, size);
    return !touches(R, x, y, size) && insideRing(x, y, size);
  };
  const findSpot = (kind: Kind, tx: number, ty: number, zone: Zone, needRoad = true, ignoreFunds = false): { x: number; y: number } | null => {
    const size = KINDS[kind].size;
    let pick: { x: number; y: number; d: number } | null = null;
    const scan = zone === 'out' ? { x0: land.x, y0: land.y, x1: land.x + CORE_SIZE - 1, y1: land.y + CORE_SIZE - 1 } : zone === 'houses' ? R : CIVIC;
    for (let y = scan.y0; y <= scan.y1; y++)
      for (let x = scan.x0; x <= scan.x1; x++) {
        const d = dist(x, y, tx, ty);
        if (pick && d >= pick.d) continue;
        if (!zoneOk(zone, x, y, size)) continue;
        // never on a street of the core
        if (zone !== 'out' && footprint(x, y, size).some((i) => rim.has(i))) continue;
        const why = canPlace(s, kind, x, y);
        if (why !== null && !(ignoreFunds && why === 'funds')) continue;
        if (needRoad && !onNet(x, y, size)) continue;
        pick = { x, y, d };
      }
    return pick;
  };
  const count = (k: Kind): number => s.buildings.filter((b) => b.kind === k).length;
  const pop = (): number => s.buildings.reduce((n, b) => n + b.pop, 0);
  const homes = (): Building[] => s.buildings.filter((b) => b.kind === 'house');
  const hands = (): number => Math.floor(pop() * WORKER_SHARES[s.wages]) + s.enslaved.people;
  const posts = (): number => s.buildings.reduce((n, b) => n + KINDS[b.kind].workers, 0);
  const wageMonth = (): number => s.buildings.reduce((n, b) => n + (b.staffed ? KINDS[b.kind].wage : 0), 0);
  /** Is the level's great work still going up? */
  const workGoing = (): boolean => goalLines(s).some((l) => l.id === 'work' && l.have < l.need);
  /** What the town keeps back before it spends: the reserve and two months of wages. */
  const cushion = (): number => reserve + 3 * wageMonth();

  /** Everything the governor has set down, so what the raiders take can be put back. */
  const wanted: { kind: Kind; x: number; y: number; god?: (typeof GODS)[number] }[] = [];
  /** Posts may run up to four ahead of the hands: crews are part-staffed, never more than a few short. */
  const hasSpare = (k: Kind): boolean => KINDS[k].workers === 0 || posts() + KINDS[k].workers <= hands() + 4;

  const FIELDS = new Set<Kind>(['farm', 'pigfarm', 'fishery']);
  const FARM_LIKE = new Set<Kind>(['farm', 'tower', 'fort', 'tradepost', 'warehouse']);
  const fails: Record<string, number> = {};
  const fail = (kind: Kind, why: string): null => {
    fails[`${kind}:${why}`] = (fails[`${kind}:${why}`] ?? 0) + 1;
    return null;
  };
  /** Services that are worth clearing ground for: a temple, a theatre or the like with nowhere to stand. */
  const ROOMED = new Set<Kind>(['temple', 'theatre', 'library', 'barber', 'school', 'baths']);
  /** Pull down the idle or surplus yard nearest the place, one a month, so a service can stand there: an unused lumberyard or mine, claypits beyond the potteries, extra pig farms. */
  let roomMonth = -1;
  const makeRoom = (kind: Kind, tx: number, ty: number): void => {
    if (roomMonth === Math.floor(s.tick / TICKS_PER_MONTH)) return;
    const going = workGoing();
    const spare = (b: Building): boolean => {
      if (b.kind === 'lumberyard') return !going && count('lumberyard') > count('carpenter');
      if (b.kind === 'mine') return !going;
      if (b.kind === 'claypit') return count('claypit') > count('pottery');
      if (b.kind === 'pigfarm') return count('pigfarm') > 2;
      return false;
    };
    const pick = s.buildings.filter((b) => spare(b) && KINDS[b.kind].size >= KINDS[kind].size).sort((a, b) => dist(a.x, a.y, tx, ty) - dist(b.x, b.y, tx, ty))[0];
    if (!pick || dist(pick.x, pick.y, tx, ty) > 16) return;
    roomMonth = Math.floor(s.tick / TICKS_PER_MONTH);
    if (demolish(s, pick.x, pick.y)) {
      const at = wanted.findIndex((w) => w.x === pick.x && w.y === pick.y);
      if (at >= 0) wanted.splice(at, 1);
      notes.push(`y${yr()}: cleared a ${pick.kind} for room at (${pick.x},${pick.y})`);
    }
  };
  const put = (kind: Kind, tx: number, ty: number, zone: Zone = 'civic', needRoad = true, god?: (typeof GODS)[number], eager = false): Building | null => {
    if (!can(kind)) {
      if (!civ.kinds.includes(kind) || levelOf(s).lacks?.includes(kind)) return null;
      queue.add(kind);
      return null;
    }
    queue.delete(kind);
    if (s.funds - KINDS[kind].cost < reserve) return fail(kind, 'funds');
    if (!eager && KINDS[kind].workers && s.funds - KINDS[kind].cost < cushion()) return fail(kind, 'cushion');
    if (KINDS[kind].workers && !(eager && (opts.eagerSlack === undefined || posts() + KINDS[kind].workers <= hands() + opts.eagerSlack)) && !hasSpare(kind)) return fail(kind, 'hands');
    let at = findSpot(kind, tx, ty, zone, needRoad);
    // the civic band is small: what does not fit there goes among the houses, and the other way about
    if (!at && zone === 'civic') at = findSpot(kind, tx, ty, 'houses', needRoad);
    if (!at && zone === 'houses' && KINDS[kind].size > 1) at = findSpot(kind, tx, ty, 'civic', needRoad);
    // and a service with no room anywhere in the core is set at its edge, where the houses beside it are in reach
    if (!at && zone !== 'out' && KINDS[kind].size > 1 && KINDS[kind].workers > 0 && !FARM_LIKE.has(kind)) return put(kind, tx, ty, 'out', needRoad, god, eager);
    if (!at && needRoad && zone === 'out') {
      const loose = findSpot(kind, tx, ty, zone, false);
      if (loose && connect(perimeter(loose.x, loose.y, KINDS[kind].size), new Set(footprint(loose.x, loose.y, KINDS[kind].size)))) at = canPlace(s, kind, loose.x, loose.y) === null ? loose : null;
    }
    // with the plan, the streets are followed outwards from the network and the nearest site any of them reaches is taken
    if (!at && opts.plan && zone === 'out' && needRoad) {
      const size = KINDS[kind].size;
      const reach = new Set<number>(net);
      const q = [...net];
      for (let h = 0; h < q.length; h++) {
        const x = q[h] % N;
        const y = Math.floor(q[h] / N);
        for (const [dx, dy] of DIRS) {
          if (!inCore(x + dx, y + dy)) continue;
          const j = idx(x + dx, y + dy);
          if (reach.has(j) || !roadable(j) || !insideRing(j % N, Math.floor(j / N), 1, true)) continue;
          reach.add(j);
          q.push(j);
        }
      }
      let best: { x: number; y: number; d: number } | null = null;
      for (let y = land.y; y < land.y + CORE_SIZE; y++)
        for (let x = land.x; x < land.x + CORE_SIZE; x++) {
          const d = dist(x, y, tx, ty);
          if (best && d >= best.d) continue;
          if (!zoneOk('out', x, y, size) || canPlace(s, kind, x, y) !== null) continue;
          if (perimeter(x, y, size).some((i) => reach.has(i))) best = { x, y, d };
        }
      if (best && connect(perimeter(best.x, best.y, size), new Set(footprint(best.x, best.y, size))) && canPlace(s, kind, best.x, best.y) === null) at = best;
    }
    // the food kinds are set on open land beyond the walls when none is left inside them (what the raiders take is put back)
    if (!at && opts.fieldsOutside && FIELDS.has(kind) && !beyondWalls) {
      beyondWalls = true;
      try {
        return put(kind, tx, ty, 'out', needRoad, god, eager);
      } finally {
        beyondWalls = false;
      }
    }
    if (!at) {
      if (opts.plan && ROOMED.has(kind)) makeRoom(kind, tx, ty);
      return fail(kind, 'nospot');
    }
    const g = god ?? GODS[godIx % GODS.length];
    if (!place(s, kind, at.x, at.y, { god: g })) return null;
    if ((kind === 'shrine' || kind === 'temple') && !god) godIx++;
    wanted.push({ kind, x: at.x, y: at.y, god: g });
    return s.buildings[s.buildings.length - 1];
  };

  /** Most posts of each kind the town keeps beyond its first three, set down where a tower or farm stands out of reach of every one. */
  const WATCH_MAX = 10;
  /** Road tiles from a staffed post within which a building counts as watched: a margin inside the call range. */
  const WATCH_REACH = CALL_RANGE - 8;
  /** What each post looks after: prefects keep fire from towers and farms; engineers keep wear from them and from the prefectures. */
  const WATCH_OF: Record<'prefecture' | 'engineer', Kind[]> = { prefecture: ['tower', 'farm'], engineer: ['tower', 'farm', 'prefecture'] };
  /** A staffed post's road distance to a building, or null when no road joins them. */
  const watchDistance = (post: Kind, b: Building): number | null => {
    const to = roadNextTo(s, b) ?? roadNear(s, b);
    if (to === null) return null;
    let best: number | null = null;
    for (const p of s.buildings) {
      if (p.kind !== post || !p.staffed) continue;
      const from = roadNextTo(s, p);
      const path = from === null ? null : roadPath(s, from, to);
      if (path && (best === null || path.length < best)) best = path.length;
    }
    return best;
  };
  /** Buildings the watch could not join to the network, and when it tried: left alone for a year before it tries again. */
  const unjoined = new Map<number, number>();
  /** One month's watch: the farthest unwatched building gets a street, if it has none, and a post beside it. */
  const watch1 = (post: 'prefecture' | 'engineer'): void => {
    // count() includes posts nobody staffs yet, so the watch can set down up to WATCH_MAX unstaffed ones beyond the first three
    if (!can(post) || count(post) < 1 || count(post) >= 3 + WATCH_MAX) return;
    let worst: { b: Building; d: number } | null = null;
    for (const b of s.buildings) {
      if (!WATCH_OF[post].includes(b.kind) || s.tick - (unjoined.get(b.id) ?? -YEAR) < YEAR) continue;
      const d = watchDistance(post, b);
      if ((d === null || d > WATCH_REACH) && (!worst || (d ?? 1e9) > worst.d)) worst = { b, d: d ?? 1e9 };
    }
    if (!worst) return;
    const { b } = worst;
    if (roadNextTo(s, b) === null && roadNear(s, b) === null) {
      refreshNet();
      clearing = true;
      const joined = connect(perimeter(b.x, b.y, KINDS[b.kind].size), new Set(footprint(b.x, b.y, KINDS[b.kind].size)));
      clearing = false;
      // a post beside a building no street reaches would only stand idle
      if (!joined) {
        unjoined.set(b.id, s.tick);
        return;
      }
    }
    // a prefecture is a first answer, set down at once; an engineer waits until the purse and the hands can carry it
    put(post, b.x, b.y, 'out', true, undefined, post === 'prefecture');
  };
  const fireWatch = (): void => {
    watch1('prefecture');
    watch1('engineer');
  };

  // ---------- waterworks ----------
  let townRes: Building | null = null;
  /** A reservoir at the water nearest the core, an aqueduct to another one in the civic strip. Only when the whole bill can be paid. */
  const waterworks = (): boolean => {
    if (townRes) return true;
    let src: { x: number; y: number; d: number } | null = null;
    for (let y = land.y; y < land.y + CORE_SIZE - 2; y++)
      for (let x = land.x; x < land.x + CORE_SIZE - 2; x++) {
        if (canPlace(s, 'reservoir', x, y) === 'terrain' || canPlace(s, 'reservoir', x, y) === 'occupied' || canPlace(s, 'reservoir', x, y) === 'bounds') continue;
        if (!perimeter(x, y, 3).some((i) => s.tiles[i] === T.water)) continue;
        if (!insideRing(x, y, 3)) continue;
        const d = dist(x, y, C.x, C.y);
        if (!src || d < src.d) src = { x, y, d };
      }
    if (!src) {
      notes.push(`y${yr()}: no reservoir site by water`);
      return false;
    }
    let at = findSpot('reservoir', C.x, C.y, 'civic', false, true);
    if (!at && opts.waterRoom) at = findSpot('reservoir', C.x, C.y, 'houses', false, true) ?? findSpot('reservoir', C.x, C.y, 'out', false, true);
    if (!at) {
      notes.push(`y${yr()}: no town reservoir site`);
      return false;
    }
    // the aqueduct path, found before any money is spent
    const goalT = new Set(perimeter(at.x, at.y, 3));
    const srcFoot = new Set(footprint(src.x, src.y, 3));
    const dstFoot = new Set(footprint(at.x, at.y, 3));
    const okA = (i: number): boolean => !srcFoot.has(i) && !dstFoot.has(i) && insideRing(i % N, Math.floor(i / N)) && (goalT.has(i) || canPlace({ ...s, funds: 1e6 } as GameState, 'aqueduct', i % N, Math.floor(i / N)) === null);
    const prev = new Map<number, number>();
    const q: number[] = [];
    for (const i of perimeter(src.x, src.y, 3).filter((tile) => s.tiles[tile] !== T.water)) if (okA(i)) {
      prev.set(i, -1);
      q.push(i);
    }
    let hit = -1;
    for (let h = 0; h < q.length && hit < 0; h++) {
      if (goalT.has(q[h])) {
        hit = q[h];
        break;
      }
      const x = q[h] % N;
      const y = Math.floor(q[h] / N);
      for (const [dx, dy] of DIRS) {
        if (!inCore(x + dx, y + dy)) continue;
        const j = idx(x + dx, y + dy);
        if (prev.has(j) || !okA(j)) continue;
        prev.set(j, q[h]);
        q.push(j);
      }
    }
    if (hit < 0) {
      notes.push(`y${yr()}: no aqueduct path`);
      return false;
    }
    const path: number[] = [];
    for (let i = hit; i >= 0; i = prev.get(i)!) path.push(i);
    const bill = 2 * KINDS.reservoir.cost + path.length * KINDS.aqueduct.cost;
    if (s.funds - bill < cushion() + 300) return false;
    place(s, 'reservoir', src.x, src.y);
    const r1 = s.buildings[s.buildings.length - 1];
    place(s, 'reservoir', at.x, at.y);
    const r2 = s.buildings[s.buildings.length - 1];
    for (const i of path) if (!s.pipes.includes(i)) place(s, 'aqueduct', i % N, Math.floor(i / N));
    townRes = r2;
    notes.push(`y${yr()}: waterworks (${path.length} arches, ${bill} denarii), ${fullReservoirs(s).has(r2) ? 'wet' : 'DRY'} (${r1.x},${r1.y}) -> (${r2.x},${r2.y})`);
    return true;
  };

  /** A wet reservoir within a bath's reach of this house, laying a new one with its aqueduct from the nearest wet pipe when there is none. */
  const waterNear = (h: Building): Building | null => {
    const wet = [...fullReservoirs(s)];
    const near = wet.find((r) => dist(r.x, r.y, h.x, h.y) <= 5);
    if (near) return near;
    if (!opts.spread || wet.length >= 5) return wet.sort((a, b) => dist(a.x, a.y, h.x, h.y) - dist(b.x, b.y, h.x, h.y))[0] ?? null;
    const at = findSpot('reservoir', h.x, h.y, 'civic', false);
    if (!at) return null;
    const dst = new Set(footprint(at.x, at.y, 3));
    const goalT = new Set(perimeter(at.x, at.y, 3));
    const prev = new Map<number, number>();
    const q: number[] = [];
    // the water runs on from any wet reservoir, over the streets' own pipes
    for (const r of wet) for (const i of perimeter(r.x, r.y, 3)) if (s.tiles[i] !== T.water && !prev.has(i) && (s.pipes.includes(i) || canPlace({ ...s, funds: 1e6 } as GameState, 'aqueduct', i % N, Math.floor(i / N)) === null)) [prev.set(i, -1), q.push(i)];
    let hit = -1;
    for (let k = 0; k < q.length && hit < 0; k++) {
      if (goalT.has(q[k])) {
        hit = q[k];
        break;
      }
      for (const [dx, dy] of DIRS) {
        const x = (q[k] % N) + dx;
        const y = Math.floor(q[k] / N) + dy;
        if (!inCore(x, y)) continue;
        const j = idx(x, y);
        if (prev.has(j) || dst.has(j) || !insideRing(x, y)) continue;
        if (!goalT.has(j) && !s.pipes.includes(j) && canPlace({ ...s, funds: 1e6 } as GameState, 'aqueduct', x, y) !== null) continue;
        prev.set(j, q[k]);
        q.push(j);
      }
    }
    if (hit < 0) return null;
    const path: number[] = [];
    for (let i = hit; i >= 0; i = prev.get(i)!) path.push(i);
    const bill = KINDS.reservoir.cost + path.filter((i) => !s.pipes.includes(i)).length * KINDS.aqueduct.cost;
    if (s.funds - bill < cushion() + 200) return null;
    if (!place(s, 'reservoir', at.x, at.y)) return null;
    const r = s.buildings[s.buildings.length - 1];
    for (const i of path) if (!s.pipes.includes(i)) place(s, 'aqueduct', i % N, Math.floor(i / N));
    wanted.push({ kind: 'reservoir', x: r.x, y: r.y });
    notes.push(`y${yr()}: another reservoir at (${r.x},${r.y}), ${fullReservoirs(s).has(r) ? 'wet' : 'DRY'}`);
    return fullReservoirs(s).has(r) ? r : null;
  };

  // ---------- trade and goods ----------
  const RAW: Partial<Record<Good, Kind>> = { clay: 'claypit', olives: 'olivegrove', timber: 'lumberyard', grapes: 'vineyard', ore: 'mine' };
  const SHOP: Partial<Record<Good, { shop: Kind; raw: Good }>> = { pots: { shop: 'pottery', raw: 'clay' }, oil: { shop: 'oilpress', raw: 'olives' }, furniture: { shop: 'carpenter', raw: 'timber' }, wine: { shop: 'winery', raw: 'grapes' } };
  const importing = new Set<Good>();
  const openFor = (g: Good, dir: 'buy' | 'sell'): boolean => {
    for (const pid of level.partners) {
      const p = partnerById(pid);
      if ((dir === 'buy' ? p.sells[g] : p.buys[g]) === undefined) continue;
      if (s.routes.includes(pid)) return true;
      const post: Kind = p.sea ? 'dock' : 'tradepost';
      // the post stands outside the core when it can; with no room there, among the houses or the civic buildings (Emerita has no free ground outside)
      if (!count(post) && !put(post, C.x, C.y, 'out') && !(post === 'tradepost' && (put(post, C.x, C.y, 'civic') || put(post, C.x, C.y, 'houses')))) continue;
      if (s.funds - p.fee > reserve && openRoute(s, pid)) {
        notes.push(`y${yr()}: route ${pid} for ${g}`);
        return true;
      }
    }
    return false;
  };
  /** Buy a good in from every town that sells it, up to their whole yearly allowance together. */
  const buyIn = (g: Good): boolean => {
    let any = false;
    let total = 0;
    for (const pid of level.partners) {
      if (partnerById(pid).sells[g] === undefined) continue;
      const post: Kind = partnerById(pid).sea ? 'dock' : 'tradepost';
      if (!s.routes.includes(pid)) {
        if (!count(post) && !put(post, C.x, C.y, 'out') && !(post === 'tradepost' && (put(post, C.x, C.y, 'civic') || put(post, C.x, C.y, 'houses')))) continue;
        if (s.funds - partnerById(pid).fee <= reserve || !openRoute(s, pid)) continue;
        notes.push(`y${yr()}: route ${pid} for ${g}`);
      }
      any = true;
      total += quotaOf(s, pid, g);
    }
    if (!any) return false;
    if (s.trade[g] !== 'import') setTrade(s, g, 'import');
    s.tradeLimit[g] = Math.max(s.tradeLimit[g] ?? 0, total);
    importing.add(g);
    return true;
  };
  /** Olives cannot be bought from any town of this level: the oil is grown for, or bought as oil. */
  const noOlives = !level.partners.some((pid) => partnerById(pid).sells.olives !== undefined);
  const warehouse = (): void => {
    const stores = s.buildings.filter((b) => b.kind === 'warehouse');
    const full = stores.length > 0 && stores.every((b) => Object.values(b.goods).reduce((n, v) => n + (v ?? 0), 0) > 240 || Object.values(b.goods).some((v) => (v ?? 0) >= WAREHOUSE_GOOD_CAP - GOODS_LOAD));
    if (opts.spread) {
      // a store beside every second market, so no buyer walks the town for a basket of pots
      const markets = s.buildings.filter((b) => b.kind === 'market');
      if (stores.length < Math.min(opts.stores ?? 5, Math.max(2, Math.ceil(markets.length * (opts.storeShare ?? 0.5))), 2 + Math.floor(Math.max(0, pop() - 300) / 150)) && markets.length) {
        const m = markets[(stores.length * 2) % markets.length];
        put('warehouse', m.x, m.y, 'civic') ?? put('warehouse', m.x, m.y, 'out');
      }
      return;
    }
    if (!stores.length || (full && stores.length < 4)) put('warehouse', C.x, stores.length % 2 ? LOW.civic : TOP.civic, stores.length < 2 ? 'civic' : 'out') ?? put('warehouse', C.x, C.y, 'out');
  };
  /** One more producer of a house good, by making it, or by buying the raw material or the good in. */
  const moreOf = (g: Good): boolean => {
    const ch = SHOP[g]!;
    const rawK = RAW[ch.raw]!;
    if (can(ch.shop) && can(rawK)) {
      warehouse();
      const shops = count(ch.shop);
      const raws = count(rawK);
      // the workshops stand by the stores in turn, so what they make is carried only a short way
      const stores = s.buildings.filter((b) => b.kind === 'warehouse');
      const at = opts.spread && stores.length ? stores[(shops + raws) % stores.length] : { x: C.x, y: C.y };
      if (raws <= shops) {
        if (put(rawK, at.x, at.y, 'out')) return true;
        // no ground for it (the fields have the fertile land): the raw material is bought in and the workshop stands without it
        if (!opts.spread) return false;
        if (!importing.has(ch.raw)) {
          // the raw material can be neither grown nor bought: the good itself is bought in, from every town that sells it
          if (!openFor(ch.raw, 'buy')) return !!opts.plan && !importing.has(g) && buyIn(g);
          setTrade(s, ch.raw, 'import');
          s.tradeLimit[ch.raw] = 32;
          importing.add(ch.raw);
          warehouse();
        }
        if (count(ch.shop) >= 3) return false;
      }
      return !!put(ch.shop, at.x, at.y, 'out');
    }
    if (can(ch.shop)) {
      if (!importing.has(ch.raw) && openFor(ch.raw, 'buy')) {
        setTrade(s, ch.raw, 'import');
        s.tradeLimit[ch.raw] = 32;
        importing.add(ch.raw);
        warehouse();
      }
      if (importing.has(ch.raw) && count(ch.shop) < 2) return !!put(ch.shop, C.x, C.y, 'out');
      return false;
    }
    if (!importing.has(g) && openFor(g, 'buy')) {
      setTrade(s, g, 'import');
      s.tradeLimit[g] = 32;
      importing.add(g);
      warehouse();
      return true;
    }
    return false;
  };

  /** Workshops a good needs: a house of the level that wants it burns a unit in thirty people a month, and a workshop makes about six. */
  const shopsWanted = (g: Good): number => {
    const slot = Object.entries(GOOD_OF).find(([, v]) => v === g)![0];
    const users = homes().filter((h) => h.level >= Number(slot.slice(5)) - 1).reduce((n, h) => n + h.pop, 0);
    return users > 0 ? Math.ceil(users / (opts.shopUsers ?? 190)) : 0;
  };
  /** How many of each service a town of this size keeps: a crew costs wages and takes a worker from the fields. */
  const CAP: Partial<Record<Kind, (p: number) => number>> = {
    baths: (p) => Math.ceil(p / 250) + 1,
    clinic: (p) => Math.ceil(p / 160),
    school: (p) => Math.ceil(p / 220),
    theatre: (p) => Math.ceil(p / 450),
    library: (p) => (p > 700 ? 2 : 1),
    barber: () => 1,
    amphitheatre: () => 0,
    circus: () => 0,
  };
  // ---------- what holds houses back ----------
  const SERVICE_OF: Record<string, Kind> = { water: 'well', shrine: 'shrine', baths: 'baths', health: 'clinic', school: 'school', fun: 'theatre', groom: 'barber', books: 'library', games: 'amphitheatre', races: 'circus' };
  const GOOD_OF: Record<string, Good> = { goods5: 'pots', goods6: 'oil', goods7: 'furniture', goods8: 'wine' };
  const lacks = (): { key: string; h: Building; up: boolean }[] => {
    const out: { key: string; h: Building; up: boolean }[] = [];
    for (const h of homes()) {
      if (h.level < 1) continue;
      const n = needs(s, h);
      for (let l = 1; l <= Math.min(MAX_HOUSE_LEVEL, h.level + 1); l++) {
        const miss = levelNeeds(s.civ, l).find((k) => !n[k]);
        const appealShort = l >= APPEAL_FROM_LEVEL && n.appeal < LEVEL_APPEAL[l];
        if (miss || appealShort) {
          out.push({ key: miss ?? 'appeal', h, up: l > h.level });
          break;
        }
      }
    }
    return out;
  };

  // ---------- defence ----------
  const onEntryWay = new Set<number>();
  const blockSpurs = (): void => {
    if (!onEntryWay.size) {
      const prev = new Map<number, number>([[entry, -1]]);
      const q = [entry];
      let hit = -1;
      for (let h = 0; h < q.length && hit < 0; h++) {
        const x = q[h] % N;
        const y = Math.floor(q[h] / N);
        if (within(R, x, y)) {
          hit = q[h];
          break;
        }
        for (const [dx, dy] of DIRS) {
          if (!inMap(x + dx, y + dy)) continue;
          const j = idx(x + dx, y + dy);
          if (!prev.has(j) && s.occ[j] === ROAD) {
            prev.set(j, q[h]);
            q.push(j);
          }
        }
      }
      for (let i = hit; i >= 0; i = prev.get(i)!) onEntryWay.add(i);
    }
    for (let y = R.y0 - 1; y <= R.y1 + 1; y++)
      for (let x = R.x0 - 1; x <= R.x1 + 1; x++) {
        if (within(R, x, y) || !inCore(x, y)) continue;
        const i = idx(x, y);
        if (s.occ[i] !== ROAD || s.blocks.includes(i) || i === entry || onEntryWay.has(i)) continue;
        if (!DIRS.some(([dx, dy]) => within(R, x + dx, y + dy) && s.occ[idx(x + dx, y + dy)] === ROAD)) continue;
        if (place(s, 'roadblock', x, y)) {
          setPass(s, i, 'order', true);
          // the services set at the core's edge (see `put`) walk in through its blockers: faith, health, schooling and shows
          for (const grp of ['faith', 'health', 'learning', 'shows'] as const) setPass(s, i, grp, true);
        }
      }
  };

  /** A point `off` tiles out from the middle of the core's side that raiders come to. */
  const front = (side: string, off: number, along = 0): [number, number] => {
    const m = { north: [C.x + along, R.y0 - off], south: [C.x + along, R.y1 + off], east: [R.x1 + off, C.y + along], west: [R.x0 - off, C.y + along] } as Record<string, [number, number]>;
    return m[side] ?? [C.x, C.y];
  };
  const sides = (level.raidFrom ?? ['south', 'north']) as string[];
  const defend = (p: number): void => {
    if (p < 100) return;
    const towers = count('tower');
    if (passes) {
      // towers behind the stretches of wall: two to each from the start, then the rest where the raiders keep coming
      const budget = Math.min(opts.towerCap ?? 16, 3 + Math.floor(p / 55));
      const share = stretchList.map((w) => 1 + w.broken * 2);
      const total = share.reduce((n, v) => n + v, 0);
      const per = stretchList.map(() => 0);
      for (const b of s.buildings) {
        if (b.kind !== 'tower') continue;
        let best = 0;
        stretchList.forEach((w, k) => {
          if (dist(w.x, w.y, b.x, b.y) < dist(stretchList[best].x, stretchList[best].y, b.x, b.y)) best = k;
        });
        per[best]++;
      }
      let pick = -1;
      let worst = 1e9;
      stretchList.forEach((w, k) => {
        const want = per[k] < (opts.towerBase ?? 2) ? (opts.towerBase ?? 2) : Math.round((budget * share[k]) / total);
        if (per[k] < want && per[k] / want < worst) [pick, worst] = [k, per[k] / want];
      });
      if (pick >= 0 && towers < Math.max(budget, (opts.towerBase ?? 2) * stretchList.length)) {
        const w = stretchList[pick];
        const have = per[pick];
        // the tower stands where the stretch needs it; the street that lets prefects and engineers reach it follows
        // a tower no street can reach would burn with no prefect called to it (none can be sent where the road does not run): a place of
        // the stretch's own that a street can reach is taken before one that none can, and when none can the first is used as it was
        let spot = -1;
        for (let k = have; k < have + 4 && spot < 0; k++) {
          const tx = w.x + ((k % 2) * 2 - 1) * (k >> 1) * 2;
          const ty = w.y + (((k >> 1) % 2) * 2 - 1) * (k >> 1) * 2;
          const at = findSpot('tower', tx, ty, 'out', false);
          if (at && connect(perimeter(at.x, at.y, 2), new Set(footprint(at.x, at.y, 2)), true)) spot = k;
        }
        if (spot < 0) spot = have;
        const tw = put('tower', w.x + ((spot % 2) * 2 - 1) * (spot >> 1) * 2, w.y + (((spot >> 1) % 2) * 2 - 1) * (spot >> 1) * 2, 'out', false, undefined, true);
        if (tw) connect(perimeter(tw.x, tw.y, 2), new Set(footprint(tw.x, tw.y, 2)));
      }
    } else if (towers < Math.min(10, 2 + Math.floor(p / 100))) {
      const side = sides[towers % sides.length];
      const [tx, ty] = front(side, 3, ((towers >> 1) % 3 - 1) * 5);
      put('tower', tx, ty, 'out');
    }
    if (level.war && p > 180 && !passes) {
      const forts = count('fort');
      if (forts < (p > 400 ? 2 : 1)) put('fort', ...front(sides[forts % sides.length], 5, forts ? 6 : -6), 'out');
    }
    for (const b of s.buildings) {
      if (b.kind !== 'fort' || !b.staffed || troopOf(s, b.id)?.standard != null) continue;
      const side = sides[count('fort') > 1 ? s.buildings.filter((o) => o.kind === 'fort').indexOf(b) % sides.length : 0];
      for (let off = 3; off < 9; off++) {
        const [fx, fy] = front(side, off);
        if (fx >= 0 && fy >= 0 && fx < N && fy < N && canSetStandard(s, b.id, idx(fx, fy)).ok && setStandard(s, b.id, idx(fx, fy)).ok) break;
      }
    }
  };

  // ---------- the monthly turn ----------
  // Map of a month: lay the passes and block spurs, answer Viriato's request, set tax and wages, put back what was lost,
  // lay streets, build by need (food, water, services, temples, markets), start works, defend, trade, then pull down heaps.
  const turn = (): void => {
    if (passes && !safe) layPasses();
    if (opts.blocks !== false && s.tick % (TICKS_PER_MONTH * 3) === 0) blockSpurs();
    sendRequest(s);
    if (opts.gifts) for (const g of [2, 1, 0]) if (giftWorth(s, g) > 0 && giftCost(s, g) <= s.savings && s.favour + giftWorth(s, g) <= 100) { giveGift(s, g); break; }
    const p = pop();
    // a town with money to spare pays the better wage, and half its people come to work
    if (opts.tax === undefined && p >= 300) setTax(s, 2);
    if (s.wages === 1 && s.funds > 800 && p > 250) setWages(s, 2);
    else if (s.wages === 2 && s.funds < 300) setWages(s, 1);
    // put back what was lost
    for (const w of wanted) if (!s.buildings.some((b) => b.kind === w.kind && b.x === w.x && b.y === w.y) && canPlace(s, w.kind, w.x, w.y) === null && (KINDS[w.kind].workers === 0 || hasSpare(w.kind)) && s.funds - KINDS[w.kind].cost > reserve) place(s, w.kind, w.x, w.y, { god: w.god });
    // the streets of the civic band when the town needs them, the lower houses' when the upper ones fill
    if (!civicLaid && s.funds > 900 && p > 120) {
      layCore(CIVIC_ROWS, 16);
      refreshNet();
      civicLaid = true;
    }
    if (civicLaid && !lowLaid && s.funds > 1200 && homes().length >= 20) {
      layCore(BOTTOM_ROWS, 24);
      refreshNet();
      lowLaid = true;
    }
    // a trading post is set down early where oil can only be bought: the ground near the core fills up and none is left by the time it is wanted
    if (opts.plan && noOlives && p > 120 && !count('tradepost')) put('tradepost', C.x, C.y, 'out', true, undefined, true);
    // fertile ground goes to olive groves first (about one to 190 people), before the farms take every site
    if (opts.plan && noOlives && p > 100 && can('olivegrove') && can('oilpress')) while (count('olivegrove') < Math.min(5, Math.ceil(p / 190)) && put('olivegrove', C.x, C.y, 'out', true, undefined, true));
    // food: granary, a market among the houses, a farm per seventy people
    if (!count('market')) put('market', C.x, TOP.market, 'houses');
    if (!count('granary')) put('granary', C.x, TOP.civic, 'civic');
    const food: Kind = can('farm') ? 'farm' : can('pigfarm') ? 'pigfarm' : 'fishery';
    const farms = count('farm') + count('pigfarm') + count('fishery') + count('orchard');
    if (farms < Math.max(2, Math.ceil(p / (opts.perFarm ?? 75)))) {
      put(food, C.x, C.y, 'out') ?? put('fishery', C.x, C.y, 'out') ?? put('pigfarm', C.x, C.y, 'out');
    }
    if (count('granary') < Math.ceil(farms / (opts.farmsPerGranary ?? 7))) put('granary', C.x, count('granary') % 2 ? LOW.civic : TOP.civic, 'civic');
    if (count('market') < Math.min(opts.markets ?? 8, 1 + Math.floor(p / 90))) put('market', C.x + ((count('market') >> 1) % 3 - 1) * 6, count('market') % 2 ? LOW.market : TOP.market, 'houses');
    // running the town
    const watch = p < 300 ? 1 : p < 650 ? 2 : 3;
    if (count('prefecture') < watch) put('prefecture', C.x + (count('prefecture') % 2 ? 5 : -5), count('prefecture') % 2 ? LOW.market : TOP.market, 'houses');
    if (count('engineer') < watch) put('engineer', C.x + (count('engineer') % 2 ? -5 : 5), count('engineer') % 2 ? LOW.market : TOP.market, 'houses');
    // a prefect comes by road from the nearest post, so every tower and farm gets a prefecture, and an engineer, within CALL_RANGE of it (a sensible player's answer to the cards' "Fire risk" and "Collapse risk")
    if (opts.fireWatch) fireWatch();
    // taxes: houses owe up to four months and a forum's taxman only walks so far; more forums where the unpaid tax piles up
    const owed = homes().reduce((n, h) => n + h.tax, 0);
    const owedMax = homes().sort((a, b) => b.tax - a.tax)[0];
    if (!count('forum') || (owedMax && owed > 0.9 * p * 0.8 && count('forum') < Math.min(5, 1 + Math.floor(p / 90)))) put('forum', owedMax ? owedMax.x : C.x, owedMax ? owedMax.y : C.y, 'houses');
    // plots: room for twenty more settlers
    const room = homes().reduce((n, h) => n + houseCapacity(h) - h.pop, 0);
    const lived = homes().filter((h) => h.level >= 1);
    const fedShare = lived.length ? lived.filter((h) => h.food > 0).length / lived.length : 1;
    if (room < 24 && homes().length < (opts.maxHouses ?? 36) && (fedShare >= 0.85 || p < 150)) for (let k = 0; k < 6; k++) {
      // a garden for every few houses, set down among them before the block fills, so no house is boxed in with nothing to lift its surroundings
      if (opts.gardens && k % 3 === 0 && count('garden') * opts.gardens < homes().length + 3) put('garden', C.x, C.y, 'houses', false);
      put('house', C.x, C.y, 'houses');
    }
    // what the houses lack, most felt first
    const tally = new Map<string, Building[]>();
    for (const l of lacks()) tally.set(l.key, [...(tally.get(l.key) ?? []), l.h]);
    const order = [...tally.entries()].sort((a, b) => b[1].reduce((n, h) => n + h.pop, 0) - a[1].reduce((n, h) => n + h.pop, 0));
    let built = 0;
    for (const [key, hs] of order) {
      if (built >= 2) break;
      const h = hs[Math.floor(hs.length / 2)];
      if (key === 'road') continue;
      if (key === 'food' || (GOOD_OF[key] && hs.length > 3 && townStock(s, GOOD_OF[key]) > 16)) {
        const near = s.buildings.filter((b) => b.kind === 'market').some((m) => dist(m.x, m.y, h.x, h.y) <= 5);
        if (!near && count('market') < (opts.markets ?? 8) && put('market', h.x, h.y, 'houses')) {
          built++;
          continue;
        }
        if (key === 'food') continue;
      }
      if (key === 'water') {
        if (put('well', h.x, h.y, 'houses', false)) built++;
        continue;
      }
      if (key === 'appeal') {
        if (put('garden', h.x, h.y, 'houses', false) || (opts.plan && put('garden', h.x, h.y, 'civic', false))) built++;
        continue;
      }
      if (GOOD_OF[key]) {
        if (opts.buyEarly?.includes(GOOD_OF[key]) && !importing.has(GOOD_OF[key])) buyIn(GOOD_OF[key]);
        if (opts.keep && !opts.keep.includes(SHOP[GOOD_OF[key]]!.shop)) continue;
        if (shopsWanted(GOOD_OF[key]) > count(SHOP[GOOD_OF[key]]!.shop) && moreOf(GOOD_OF[key])) built++;
        continue;
      }
      const k = SERVICE_OF[key];
      if (!k || !can(k) || (opts.keep && !opts.keep.includes(k))) continue;
      if (count(k) >= (opts.per?.[k] ? Math.ceil(p / opts.per[k]!) : CAP[k]?.(p) ?? 99)) continue;
      if (k === 'baths' && !waterworks()) continue;
      const small = KINDS[k].size === 1;
      const wet = k === 'baths' && townRes ? (waterNear(h) ?? townRes) : null;
      if (put(k, wet ? wet.x : h.x, wet ? wet.y : h.y, small ? 'houses' : 'civic', !small)) built++;
    }
    // a plain town (see `keep`) that falls short on culture sets up the schooling and plays its goal asks for, whatever the houses lack
    if (opts.keep && p > 200 && level.goal.culture && s.ratings.culture < level.goal.culture + 4)
      for (const k of ['school', 'theatre', 'library'] as Kind[]) if (opts.keep.includes(k) && can(k) && count(k) < (CAP[k]?.(p) ?? 1) && put(k, C.x, C.y, 'civic')) break;
    // goods in proportion to the houses that use them
    for (const g of Object.values(GOOD_OF)) {
      if ((!opts.keep || opts.keep.includes(SHOP[g]!.shop)) && shopsWanted(g) > count(SHOP[g]!.shop) && hasSpare(SHOP[g]!.shop)) moreOf(g);
    }
    if (passes) mendPasses();
    defend(p);
    if (p > 200) warehouse();
    // gods: a temple each once the town is large, and a small festival a year
    // (with the plan they are set down early, while the ground near the core is free, and a theatre with them)
    if (p > (opts.plan ? 150 : 250) && (!opts.keep || opts.keep.includes('temple'))) for (const g of GODS) if (!s.buildings.some((b) => b.kind === 'temple' && b.temple?.god === g) && s.funds > (opts.plan ? opts.early ?? 1500 : 900)) put('temple', C.x, C.y, 'civic', true, g, !!opts.plan);
    if (opts.plan && p > 200 && s.funds > (opts.early ?? 1500) && count('theatre') < Math.min(2, Math.ceil(p / 230))) put('theatre', C.x, C.y, 'civic', true, undefined, true);
    for (const g of GODS) if (s.funds > 600 && targetMood(s, g) < 70 && canHoldFestival(s, g, 'small').ok) holdFestival(s, g, 'small');
    // the great work
    if (level.goal.work && p > 150) {
      const w = level.goal.work;
      if (!count(w)) put(w, C.x, C.y, 'civic', true, undefined, true) ?? put(w, C.x, C.y, 'out', true, undefined, true);
      const b = s.buildings.find((o) => o.kind === w);
      if (b) {
        for (const g of ['clay', 'timber', 'ore'] as Good[]) {
          const k = RAW[g]!;
          if (can(k) && (!opts.plan || workGoing()) && count(k) < (g === 'clay' ? count('pottery') + 1 : g === 'timber' ? 2 + count('carpenter') : 1)) put(k, C.x, C.y, 'out', true, undefined, true);
          else if (!can(k) && !importing.has(g) && openFor(g, 'buy')) {
            setTrade(s, g, 'import');
            s.tradeLimit[g] = 48;
            importing.add(g);
          }
        }
        warehouse();
        if (canStartStage(s, b) === null) startStage(s, b);
      }
    }
    // a heap of raw material that nothing uses fills the stores and blocks the goods the houses need: the yard that makes it is pulled down
    if (opts.spread)
      for (const [kind, good, keepN] of [['mine', 'ore', 0], ['lumberyard', 'timber', opts.plan ? (workGoing() ? 1 : 0) + count('carpenter') : 1 + count('carpenter')], ['claypit', 'clay', opts.plan ? count('pottery') : count('pottery') + 1]] as [Kind, Good, number][]) {
        const yard = s.buildings.filter((b) => b.kind === kind);
        if (townStock(s, good) > 150 && yard.length > keepN) {
          const b = yard[yard.length - 1];
          if (demolish(s, b.x, b.y)) {
            const at = wanted.findIndex((w) => w.x === b.x && w.y === b.y);
            if (at >= 0) wanted.splice(at, 1);
          }
        }
      }
    // sell the surplus
    const wanting = new Set(lacks().map((l) => l.key));
    for (const g of ['pots', 'oil', 'furniture', 'wine', 'ore', 'arms', 'timber', 'clay'] as Good[]) {
      if (s.trade[g] === 'import') continue;
      // a house good is never sold while a house is short of it
      if (opts.plan && Object.entries(GOOD_OF).some(([key, good]) => good === g && wanting.has(key))) {
        if (s.trade[g] === 'export') setTrade(s, g, undefined);
        continue;
      }
      // what the houses burn is sold only from a deep heap, so the markets are never left bare
      const HOUSE_GOOD = g === 'pots' || g === 'oil' || g === 'furniture' || g === 'wine';
      if (townStock(s, g) > (HOUSE_GOOD ? 150 : 60) && s.trade[g] !== 'export' && openFor(g, 'sell')) {
        setTrade(s, g, 'export');
        s.tradeLimit[g] = HOUSE_GOOD ? 120 : 40;
      }
    }
  };

  // ---------- the record ----------
  const snapshot = (): Record<string, unknown> => {
    const hs = homes();
    const lv = Array(9).fill(0);
    for (const h of hs) lv[h.level]++;
    const t: Record<string, number> = {};
    for (const l of lacks()) t[l.key] = (t[l.key] ?? 0) + l.h.pop;
    const top = Object.entries(t).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, v]) => `${k}:${v}`).join(' ');
    const ruins: Record<string, number> = {};
    for (const r of s.ruins) ruins[`${r.kind}/${r.cause}`] = (ruins[`${r.kind}/${r.cause}`] ?? 0) + 1;
    const stock = (['oil', 'pots', 'furniture', 'wine', 'timber', 'clay', 'olives'] as Good[]).map((g) => `${g}${Math.round(townStock(s, g))}`).join(',');
    return { y: yr(), stock, pop: pop(), pros: s.ratings.prosperity, cult: s.ratings.culture, peace: s.ratings.peace, fav: Math.round(s.favour), gods: Math.floor(Math.min(...GODS.map((g) => s.gods[g].mood))), funds: Math.round(s.funds), lv: lv.join('/'), lack: top, hands: hands(), posts: posts(), owed: Math.round(homes().reduce((n, h) => n + h.tax, 0)), forums: count('forum'), fails: JSON.stringify(Object.fromEntries(Object.entries(fails).filter(([, v]) => v > 4))), led: Object.entries(s.ledger.last).filter(([, v]) => v).map(([k, v]) => `${k}${Math.round(v as number)}`).join(','), ruins };
  };
  const rows: Record<string, unknown>[] = [];

  /** Play on, one month at a time, until `until` says stop or the years are up. `playOn` keeps playing after the level is won. */
  const run = (years: number, until: () => boolean = () => s.status === 'won', playOn = false): { lowest: number } => {
    let lowest = s.funds;
    const end = YEAR * years;
    while (s.tick < end && (playOn || s.status === 'playing') && !until()) {
      if (playOn) {
        // a win stops the clock; undo it before each tick so the town plays out the whole span, with no extra rows
        s.status = 'playing';
        s.wonOnce = true;
      }
      if (s.tick % TICKS_PER_MONTH === 0 && s.tick >= (opts.lateMonths ?? 0) * TICKS_PER_MONTH) turn();
      if ((s.tick % YEAR === 0 && s.tick > 0)) rows.push(snapshot());
      step(s);
      lowest = Math.min(lowest, s.funds);
    }
    rows.push(snapshot());
    return { lowest: Math.round(lowest) };
  };
  const census = (): string => {
    const m: Record<string, number> = {};
    for (const b of s.buildings) m[b.kind] = (m[b.kind] ?? 0) + 1;
    return Object.entries(m).filter(([k]) => k !== 'house').map(([k, v]) => `${k}${v}`).join(' ');
  };
  return { s, run, notes, rows, queue, origin, count, pop, census, fails, R, cut: () => cut };
}
