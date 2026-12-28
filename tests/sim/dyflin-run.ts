import { canPlace, clearLand, place } from '../../src/sim/build';
import { openAllSteps } from '../../src/sim/availability';
import { houseGoodsOf } from '../../src/sim/civs';
import { createLevel, coreOf, levelById } from '../../src/sim/levels';
import { step } from '../../src/sim/step';
import { openRoute, setTrade } from '../../src/sim/trade';
import { canStartStage, startStage } from '../../src/sim/works';
import { Building, GameState, Good, KINDS, Kind, LevelId, MAP_SIZE, ROAD, TICKS_PER_MONTH, T, idx, CORE_SIZE } from '../../src/sim/types';
import { meetAllNeeds } from './helpers';

/** Lay a street as a player does: clear any forest on the way, then paint it. Water is left alone. */
export function paint(s: GameState, kind: Kind, tiles: { x: number; y: number }[]): number {
  let n = 0;
  for (const p of tiles) {
    if (s.tiles[idx(p.x, p.y)] === T.forest) clearLand(s, p.x, p.y);
    if (place(s, kind, p.x, p.y)) n++;
  }
  return n;
}

/** The services a house is given each month; the goods it holds are never touched. */
export function serve(h: Building, civ: GameState['civ']): void {
  const goods = { ...h.goods };
  meetAllNeeds(h, civ);
  h.goods = goods;
}

export interface Chain {
  /** Workshop kinds (one or two each) that make the Norse house goods. */
  makers: Kind[];
  /** Goods the town buys from its partners. */
  imports: Good[];
  /** Routes to open, in order. */
  routes: GameState['routes'];
}

export const NORSE_CHAIN: Chain = {
  makers: ['olivegrove', 'olivegrove', 'olivegrove', 'oilpress', 'oilpress', 'oilpress', 'vineyard', 'vineyard', 'vineyard', 'winery', 'winery', 'winery', 'claypit', 'claypit', 'claypit', 'pottery', 'pottery', 'pottery', 'carpenter', 'carpenter', 'lumberyard', 'lumberyard', 'mine'],
  imports: ['silver'],
  routes: [],
};

export interface Month {
  month: number;
  funds: number;
  pop: number;
  houses: number;
  /** Mean level of the ring's houses this month. */
  level: number;
  /** Houses at level 5 this month. */
  level5: number;
  /** Stock lying in warehouses. */
  store: Partial<Record<Good, number>>;
  /** House-slots (houses with level>=1) holding none of each house good. */
  empty: Record<string, number>;
  stage: number | null;
}

export interface DyflinRun {
  s: GameState;
  months: Month[];
  /** Month each stage was started and finished. */
  started: number[];
  finished: number | null;
  downgrades: number;
  lostHouses: number;
  /** Units of each good bought (+) or sold (-) over the run, and the silver spent and earned on them. */
  traded: Record<string, number>;
  marketShort: number;
  placed: Record<string, number>;
  failed: Kind[];
}

/** Build a town on a level the way a player would: roads, then the buildings of the chain, no goods handed over. */
export function realTown(id: LevelId, opts: { reserve?: number;  houses?: number; hall?: boolean; chain?: Chain; level?: number; funds?: number; markets?: number; warehouses?: number; raids?: boolean; towers?: number; routes?: GameState['routes']; imports?: Good[]; exports?: Good[] } = {}) {
  const s = createLevel(id);
  // the Roman levels open workshops and mines in steps (VALLEY_STEPS); a harness town is built whole, as the sandbox is
  if (s.civ === 'rome') openAllSteps(s);
  if (opts.funds) s.funds = opts.funds;
  s.wonOnce = true;
  const chain = opts.chain ?? NORSE_CHAIN;
  const land = (x: number, y: number): boolean => s.tiles[idx(x, y)] !== T.water;
  const c = coreOf(levelById(id));
  const row = (y: number) => Array.from({ length: 54 }, (_, i) => ({ x: c.x + 6 + i, y: c.y + y })).filter((p) => p.x < MAP_SIZE && land(p.x, p.y));
  paint(s, 'road', row(30));
  paint(s, 'road', row(22).filter((p) => p.x < c.x + 40));
  paint(s, 'road', row(38).filter((p) => p.x < c.x + 40));
  paint(s, 'road', Array.from({ length: 17 }, (_, i) => ({ x: c.x + 14, y: c.y + 22 + i })));
  paint(s, 'road', Array.from({ length: 17 }, (_, i) => ({ x: c.x + 28, y: c.y + 22 + i })));
  const placed: Record<string, number> = {};
  const failed: Kind[] = [];
  const add = (k: Kind): Building | null => {
    const b = putNear(s, k, c.x + 24, c.y + 30) ?? putSpur(s, k);
    if (b) placed[k] = (placed[k] ?? 0) + 1;
    else failed.push(k);
    return b;
  };
  // the sea trade needs a dock where the water allows it
  if ((opts.routes ?? []).some((r) => r.endsWith('_p') && ['ribe_p', 'hedeby_p', 'birka_p', 'dyflin_p'].includes(r))) dockOnShore(s, placed);
  if (!placed.dock && opts.routes?.some((r) => r.endsWith('_p') && r !== 'kaupang_p')) {
    if (putSpur(s, 'dock')) placed.dock = 1;
    else failed.push('dock');
  }
  const centre: Kind[] = [...Array<Kind>(opts.markets ?? 2).fill('market'), ...Array<Kind>(opts.towers ?? 2).fill('tower'), ...Array<Kind>(opts.warehouses ?? 3).fill('warehouse'), 'engineer', 'prefecture', 'tradepost', ...chain.makers];
  for (const k of centre) add(k);
  const homes: Building[] = [];
  const goods = houseGoodsOf(s.civ);
  for (let i = 0; i < (opts.houses ?? 24); i++) {
    const h = add('house');
    if (!h) break;
    [h.level, h.pop, h.food] = [opts.level ?? 5, 15, 1e5];
    serve(h, s.civ);
    for (const g of goods) h.goods[g] = 6;
    homes.push(h);
  }
  const hall = opts.hall ? add('jarlshall') : null;
  if (opts.raids === false) s.nextRaid = 1e9;
  for (const r of opts.routes ?? []) openRoute(s, r);
  for (const g of opts.imports ?? []) setTrade(s, g, 'import');
  for (const g of opts.exports ?? []) {
    setTrade(s, g, 'export');
    if (opts.reserve) s.tradeLimit[g] = opts.reserve;
  }
  return { s, homes, hall, placed, failed, goods };
}

const touchesRoad = (s: GameState, x: number, y: number, size: number): boolean => {
  for (let k = 0; k < size; k++)
    for (const [rx, ry] of [[x + k, y - 1], [x + k, y + size], [x - 1, y + k], [x + size, y + k]]) if (s.occ[idx(rx, ry)] === ROAD) return true;
  return false;
};

/** The place along a street nearest to a point, as a player builds out from a centre. */
export function putNear(s: GameState, kind: Kind, ax: number, ay: number): Building | null {
  const size = KINDS[kind].size;
  let best: { x: number; y: number; d: number } | null = null;
  const c = coreOf(levelById(s.level));
  for (let x = c.x + 4; x <= c.x + CORE_SIZE - size - 2; x++)
    for (let y = c.y + 4; y <= c.y + CORE_SIZE - size - 2; y++) {
      if (canPlace(s, kind, x, y) !== null || !touchesRoad(s, x, y, size)) continue;
      const d = Math.hypot(x - ax, y - ay);
      if (!best || d < best.d) best = { x, y, d };
    }
  if (!best) return null;
  place(s, kind, best.x, best.y);
  return s.buildings.find((b) => b.x === best!.x && b.y === best!.y && b.kind === kind) ?? null;
}

/** A place for the kind anywhere on the map, joined to the nearest street by a straight spur, the way a player lays one. */
export function putSpur(s: GameState, kind: Kind): Building | null {
  const size = KINDS[kind].size;
  const mid = size >> 1;
  const cand: { x: number; y: number; spur: { x: number; y: number }[] }[] = [];
  const c = coreOf(levelById(s.level));
  for (let x = c.x + 2; x <= c.x + CORE_SIZE - size - 2; x++)
    for (let y = c.y + 2; y <= c.y + CORE_SIZE - size - 2; y++) {
      if (canPlace(s, kind, x, y) !== null) continue;
      // straight out of the middle of each side until a road is met
      for (const [dx, dy, sx, sy] of [[0, -1, x + mid, y - 1], [0, 1, x + mid, y + size], [-1, 0, x - 1, y + mid], [1, 0, x + size, y + mid]]) {
        const spur: { x: number; y: number }[] = [];
        let [px, py] = [sx, sy];
        while (px > c.x && py > c.y && px < c.x + CORE_SIZE - 1 && py < c.y + CORE_SIZE - 1 && s.occ[idx(px, py)] !== ROAD && spur.length < 14) {
          spur.push({ x: px, y: py });
          [px, py] = [px + dx, py + dy];
        }
        const ends = s.occ[idx(px, py)] === ROAD;
        if (ends && spur.every((p) => (s.tiles[idx(p.x, p.y)] === T.forest ? s.occ[idx(p.x, p.y)] === 0 : canPlace(s, 'road', p.x, p.y) === null))) cand.push({ x, y, spur });
      }
    }
  cand.sort((a, b) => a.spur.length - b.spur.length);
  const near = cand[0];
  if (!near) return null;
  paint(s, 'road', near.spur);
  place(s, kind, near.x, near.y);
  return s.buildings.find((b) => b.x === near.x && b.y === near.y && b.kind === kind) ?? null;
}

/** A dock on the east shore, with a road out to it. */
function dockOnShore(s: GameState, placed: Record<string, number>): void {
  const c = coreOf(levelById(s.level));
  for (let x = c.x + 30; x < c.x + CORE_SIZE - 3; x++)
    for (const ry of [c.y + 30]) {
      for (const y of [ry - KINDS.dock.size, ry + 1]) {
        if (canPlace(s, 'dock', x, y) !== null) continue;
        paint(s, 'road', Array.from({ length: x + 3 - c.x - 6 }, (_, i) => ({ x: c.x + 6 + i, y: ry })).filter((p) => s.tiles[idx(p.x, p.y)] !== T.water));
        if (place(s, 'dock', x, y)) placed.dock = 1;
        return;
      }
    }
}

export function runDyflin(years: number, opts: Parameters<typeof realTown>[1] & { on?: LevelId } = {}): DyflinRun {
  const { s, homes, hall, placed, failed, goods } = realTown(opts.on ?? 'dyflin', opts);
  const months: Month[] = [];
  const started: number[] = [];
  const lvl = new Map(homes.map((h) => [h.id, h.level]));
  let downgrades = 0;
  let lostHouses = 0;
  let finished: number | null = null;
  const traded: Record<string, number> = {};
  let seen: Record<string, number> = {};
  let lastStage = -1;
  for (let i = 0; i < TICKS_PER_MONTH * 12 * years && s.status === 'playing'; i++) {
    if (i % TICKS_PER_MONTH === 0) {
      for (const h of homes) {
        const b = s.buildings.find((x) => x.id === h.id);
        if (b) {
          b.food = 1e5;
          serve(b, s.civ);
        }
      }
      const empty: Record<string, number> = {};
      for (const g of goods) empty[g] = 0;
      for (const b of s.buildings) if (b.kind === 'house' && b.level >= 1) for (const g of goods) if (!(b.goods[g] ?? 0)) empty[g]++;
      const store: Partial<Record<Good, number>> = {};
      for (const b of s.buildings) if (b.kind === 'warehouse') for (const [g, n] of Object.entries(b.goods) as [Good, number][]) store[g] = Math.round((store[g] ?? 0) + n);
      const w = hall && s.buildings.find((b) => b.id === hall.id);
      months.push({ month: i / TICKS_PER_MONTH, funds: Math.round(s.funds), pop: s.buildings.reduce((n, b) => n + b.pop, 0), houses: s.buildings.filter((b) => b.kind === 'house').length, level: Math.round((homes.reduce((n, h) => n + (s.buildings.find((x) => x.id === h.id)?.level ?? 0), 0) / homes.length) * 100) / 100, level5: s.buildings.filter((b) => b.kind === 'house' && b.level === 5).length, store, empty, stage: w ? (w.build ? w.build.stage : 4) : null });
    }
    const w = hall && s.buildings.find((x) => x.id === hall.id);
    if (w?.build && !w.build.started && canStartStage(s, w) === null) {
      startStage(s, w);
      started.push(Math.round(s.tick / TICKS_PER_MONTH));
    }
    step(s);
    for (const [k, n] of Object.entries(s.traded)) traded[k] = (traded[k] ?? 0) + n - (seen[k] ?? 0);
    seen = { ...s.traded };
    const standing = hall && s.buildings.find((x) => x.id === hall.id);
    if (hall && finished === null && standing && !standing.build) finished = Math.round(s.tick / TICKS_PER_MONTH);
    void lastStage;
    for (const h of homes) {
      const b = s.buildings.find((x) => x.id === h.id);
      if (!b) {
        if (lvl.get(h.id)! > 0) lostHouses++;
        lvl.set(h.id, 0);
      } else {
        if (b.level < lvl.get(h.id)!) downgrades++;
        lvl.set(h.id, b.level);
      }
    }
  }
  return { s, months, started, finished, downgrades, lostHouses, traded, marketShort: 0, placed, failed };
}
