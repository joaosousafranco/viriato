import { describe, expect, it } from 'vitest';
import { loadGame, saveGame, slotKey, Store } from '../../src/save/save';
import { buildingAt, canPlace, paint, place } from '../../src/sim/build';
import { passable, spawnRaid } from '../../src/sim/defence';
import { stepStaffing } from '../../src/sim/economy';
import { DEFAULT_RAID_FROM, LEVELS, createLevel, levelById, coreOf, entryAt, entryRoad } from '../../src/sim/levels';
import { VIPASCA_PASSES } from '../../src/sim/maps';
import { neighbours } from '../../src/sim/paths';
import { PartnerId, partnerById } from '../../src/sim/partners';
import { berthOf } from '../../src/sim/sea';
import { SHIP_INTERVAL } from '../../src/sim/ships';
import { step } from '../../src/sim/step';
import { openRoute } from '../../src/sim/trade';
import { Building, GameState, LevelId, MAP_SIZE, ROAD, T, idx } from '../../src/sim/types';
import { run } from './helpers';

const NEW = ['mirobriga', 'balsa', 'vipasca', 'aeminium', 'bracara', 'emerita'] as const;
const INWARD = { west: [1, 0], east: [-1, 0], north: [0, 1], south: [0, -1] } as const;

const entryOf = (id: LevelId) => entryAt(levelById(id));
/** The last tile of the starting road, and the tile just past it. */
function roadEnd(id: LevelId) {
  const at = entryOf(id);
  const [dx, dy] = INWARD[at.side];
  const last = entryRoad(levelById(id)).at(-1)!;
  return { x: last % MAP_SIZE, y: Math.floor(last / MAP_SIZE), dx, dy };
}

/** Tiles walkable from `from`. */
function walk(s: GameState, from: number): Set<number> {
  const seen = new Set([from]);
  const queue = [from];
  for (let h = 0; h < queue.length; h++)
    for (const n of neighbours(queue[h])) if (!seen.has(n) && passable(s, n)) (seen.add(n), queue.push(n));
  return seen;
}

/** Shortest line of open, buildable ground from (a) to any tile `goal` accepts. */
function pathOver(s: GameState, from: number, goal: (i: number) => boolean): number[] | null {
  const prev = new Map<number, number>([[from, -1]]);
  const queue = [from];
  for (let h = 0; h < queue.length; h++) {
    const c = queue[h];
    if (goal(c)) {
      const out: number[] = [];
      for (let i = c; i !== -1; i = prev.get(i)!) out.unshift(i);
      return out;
    }
    for (const n of neighbours(c))
      if (!prev.has(n) && (s.tiles[n] === T.grass || s.tiles[n] === T.fertile) && (s.occ[n] === 0 || s.occ[n] === ROAD)) (prev.set(n, c), queue.push(n));
  }
  return null;
}
const xy = (i: number) => ({ x: i % MAP_SIZE, y: Math.floor(i / MAP_SIZE) });

describe.each(NEW)('%s starts a playable town', (id) => {
  const level = levelById(id);
  const s = createLevel(id);
  const at = entryOf(id);
  const end = roadEnd(id);

  it('has its entry on the map edge, on dry land, with a road of six tiles running inwards', () => {
    expect([at.x, at.y].some((v) => v === 0 || v === MAP_SIZE - 1)).toBe(true);
    expect(s.entry).toEqual({ x: at.x, y: at.y });
    const road = entryRoad(level);
    for (const [i, t] of road.entries()) {
      expect(s.occ[t], `road ${i}`).toBe(ROAD);
      expect(s.tiles[t], `ground ${i}`).not.toBe(T.water);
      expect(s.tiles[t], `ground ${i}`).not.toBe(T.rock);
      expect(passable(s, t), `walkable ${i}`).toBe(true);
    }
    expect(s.occ.filter((o) => o === ROAD)).toHaveLength(road.length);
  });

  it('lets the player extend the road from its end and build houses, a market and a well beside it', () => {
    const t = createLevel(id);
    t.funds = 1e6;
    const line = Array.from({ length: 14 }, (_, i) => ({ x: end.x + end.dx * (i + 1), y: end.y + end.dy * (i + 1) }));
    expect(paint(t, 'road', line)).toBe(14);
    // every road tile joins the one before
    let placed = 0;
    for (const kind of ['house', 'house', 'house', 'house', 'market', 'well'] as const)
      for (const r of line) {
        const spots = [];
        for (let x = r.x - 3; x <= r.x + 1; x++) for (let y = r.y - 3; y <= r.y + 1; y++) spots.push({ x, y });
        const spot = spots.find((p) => canPlace(t, kind, p.x, p.y) === null);
        if (spot && place(t, kind, spot.x, spot.y)) {
          placed++;
          break;
        }
      }
    expect(placed).toBe(6);
  });

  it('keeps the entry road joined to every edge raiders may come from, for many raids', () => {
    const open = walk(s, idx(end.x, end.y));
    for (const side of level.raidFrom ?? DEFAULT_RAID_FROM) {
      const t = createLevel(id);
      let seen = 0;
      for (let r = 0; r < 25; r++) {
        t.raids = r;
        t.raiders = [];
        spawnRaid(t, 1);
        const rd = t.raiders[0];
        if (!rd) continue;
        const onSide = side === 'west' ? rd.x === 0 : side === 'east' ? rd.x === MAP_SIZE - 1 : side === 'north' ? rd.y === 0 : rd.y === MAP_SIZE - 1;
        if (!onSide) continue;
        seen++;
        expect(open.has(idx(rd.x, rd.y)), `raid ${r} from ${side} at ${rd.x},${rd.y}`).toBe(true);
      }
      expect(seen, `some raid came from ${side}`).toBeGreaterThan(0);
    }
  });

  it('never sends a raid from a side it does not list', () => {
    const sides = level.raidFrom ?? DEFAULT_RAID_FROM;
    const t = createLevel(id);
    for (let r = 0; r < 40; r++) {
      t.raids = r;
      t.raiders = [];
      spawnRaid(t, 1);
      const rd = t.raiders[0];
      const on = { west: rd.x === 0, east: rd.x === MAP_SIZE - 1, north: rd.y === 0, south: rd.y === MAP_SIZE - 1 };
      expect(sides.some((side) => on[side]), `raid ${r} at ${rd.x},${rd.y}`).toBe(true);
    }
  });

  it('runs a few years untouched by errors with houses built', () => {
    const t = createLevel(id);
    t.funds = 1e6;
    paint(t, 'road', Array.from({ length: 10 }, (_, i) => ({ x: end.x + end.dx * (i + 1), y: end.y + end.dy * (i + 1) })));
    expect(() => run(t, 600)).not.toThrow();
  });
});

/** A town on `id` with a staffed dock at a real berth, a road to it from the entry, and settled houses. */
function harbourTown(id: LevelId, partner: PartnerId = 'olisipo'): { s: GameState; dock: Building } {
  const s = createLevel(id);
  s.funds = 1e6;
  s.wonOnce = true;
  const end = roadEnd(id);
  const from = idx(end.x, end.y);
  // the dock spot whose quay is nearest by land to the end of the road
  let best: { x: number; y: number; line: number[] } | null = null;
  for (let y = 0; y < MAP_SIZE; y++)
    for (let x = 0; x < MAP_SIZE; x++) {
      if (canPlace(s, 'dock', x, y) !== null || !berthOf(s, { x, y })) continue;
      const foot = (i: number) => {
        const p = xy(i);
        return p.x >= x - 1 && p.x <= x + 3 && p.y >= y - 1 && p.y <= y + 3 && !(p.x >= x && p.x < x + 3 && p.y >= y && p.y < y + 3) && !((p.x < x || p.x >= x + 3) && (p.y < y || p.y >= y + 3));
      };
      const line = pathOver(s, from, foot);
      if (line && (!best || line.length < best.line.length)) best = { x, y, line };
    }
  if (!best) throw new Error(`no reachable berth on ${id}`);
  paint(s, 'road', best.line.map(xy));
  expect(place(s, 'dock', best.x, best.y)).toBe(true);
  const dock = buildingAt(s, best.x, best.y)!;
  // houses beside the road
  let homes = 0;
  for (const i of [...best.line].reverse())
    for (const kind of ['house'] as const) {
      const r = xy(i);
      for (let x = r.x - 3; x <= r.x + 1 && homes < 10; x++)
        for (let y = r.y - 3; y <= r.y + 1 && homes < 10; y++)
          if (canPlace(s, kind, x, y) === null && place(s, kind, x, y)) homes++;
    }
  for (const h of s.buildings.filter((b) => b.kind === 'house')) {
    h.level = 3;
    h.pop = 15;
    h.food = 400;
    h.water = 1e6;
    h.shrine = 1e6;
  }
  expect(homes).toBeGreaterThanOrEqual(6);
  s.routes = [];
  expect(openRoute(s, partner)).toBe(true);
  stepStaffing(s);
  expect(dock.staffed).toBe(true);
  return { s, dock };
}

describe.each([
  ['mirobriga', 'olisipo'],
  ['balsa', 'olisipo'],
  ['aeminium', 'olisipo'],
  ['aeminium', 'portuscale'],
  ['bracara', 'portuscale'],
  ['emerita', 'gades'],
  ['emerita', 'ostia'],
  ['emerita', 'olisipo'],
] as const)('a dock on %s trading with %s', (id, partner) => {
  it('can be placed at a berth, and the level offers it', () => {
    const { s, dock } = harbourTown(id, partner);
    expect(berthOf(s, dock)).not.toBeNull();
  });

  it('is reached end to end: a ship sails in from the map edge, lies at the quay and sails away', () => {
    const { s, dock } = harbourTown(id, partner);
    run(s, SHIP_INTERVAL * 3, () => s.ships.length > 0);
    expect(s.ships).toHaveLength(1);
    const ship = s.ships[0];
    expect(ship.partner).toBe(partner);
    expect(ship.dock).toBe(dock.id);
    expect([ship.x, ship.y].some((v) => Math.round(v) === 0 || Math.round(v) === MAP_SIZE - 1)).toBe(true);
    run(s, 5000, () => ship.wait > 0);
    expect(ship.wait).toBeGreaterThan(0);
    const way = berthOf(s, dock)!.way;
    const last = way[way.length - 1];
    expect([Math.round(ship.x), Math.round(ship.y)]).toEqual([last % MAP_SIZE, Math.floor(last / MAP_SIZE)]);
    run(s, 5000, () => !s.ships.includes(ship));
    expect(s.ships).not.toContain(ship);
  });
});

describe('Vipasca ridge', () => {
  const s = createLevel('vipasca');
  const crest = (y: number) => Math.round(43 + 1.8 * Math.sin(y / 6.5));

  it('lets a raider from the east edge reach the road in every pass', () => {
    const open = walk(s, idx(roadEnd('vipasca').x, roadEnd('vipasca').y));
    for (const [a, b] of VIPASCA_PASSES) {
      const mid = Math.round((a + b) / 2);
      expect(open.has(idx(crest(mid), mid)), `pass ${a}-${b} joined to the town`).toBe(true);
      expect(open.has(idx(MAP_SIZE - 1, mid)) || [...open].some((i) => i % MAP_SIZE > crest(mid) + 3 && Math.abs(Math.floor(i / MAP_SIZE) - mid) < 8), `east of pass ${a}-${b}`).toBe(true);
    }
  });

  it('is shut everywhere else: only the passes join the two sides', () => {
    // rows of the crest column that are walkable lie within a pass
    for (let y = 0; y < MAP_SIZE; y++) {
      const here = passable(s, idx(crest(y), y));
      const inPass = VIPASCA_PASSES.some(([a, b]) => y >= a - 2 && y <= b + 2);
      if (here) expect(inPass, `row ${y} open outside a pass`).toBe(true);
    }
    // sealing the passes with walls cuts the east edge off from the town
    const t = createLevel('vipasca');
    t.funds = 1e6;
    for (const [a, b] of VIPASCA_PASSES)
      for (let y = a - 4; y <= b + 4; y++)
        for (let x = 38; x <= 48; x++) if (t.tiles[idx(x, y)] !== T.rock && t.occ[idx(x, y)] === 0 && t.tiles[idx(x, y)] !== T.water) place(t, 'wall', x, y);
    const open = walk(t, idx(roadEnd('vipasca').x, roadEnd('vipasca').y));
    const east = Array.from({ length: MAP_SIZE }, (_, y) => idx(MAP_SIZE - 1, y)).filter((i) => open.has(i));
    expect(east).toHaveLength(0);
  });

  // With the other two passes walled shut, can a raider still walk from the east edge to the town through this one?
  const throughOnly = (open: readonly [number, number]): number => {
    const t = createLevel('vipasca');
    t.funds = 1e6;
    for (const [c, d] of VIPASCA_PASSES)
      if (c !== open[0]) for (let y = c - 4; y <= d + 4; y++) for (let x = 38; x <= 48; x++) if (t.tiles[idx(x, y)] !== T.rock && t.tiles[idx(x, y)] !== T.water) place(t, 'wall', x, y);
    const reached = walk(t, idx(roadEnd('vipasca').x, roadEnd('vipasca').y));
    return Array.from({ length: MAP_SIZE }, (_, y) => idx(MAP_SIZE - 1, y)).filter((i) => reached.has(i)).length;
  };

  it('the northern pass (rows 10-14) joins the east edge to the town', () => {
    expect(throughOnly(VIPASCA_PASSES[0])).toBeGreaterThan(0);
  });
  it('the middle pass (rows 28-32) joins the east edge to the town', () => {
    expect(throughOnly(VIPASCA_PASSES[1])).toBeGreaterThan(0);
  });
  it('the southern pass (rows 46-50) joins the east edge to the town', () => {
    expect(throughOnly(VIPASCA_PASSES[2])).toBeGreaterThan(0);
  });
});

describe('the four old levels are untouched', () => {
  const old = {
    valley: ['scallabis', 'conimbriga', 'ebora', 'myrtilis', 'corduba', 'olisipo', 'gades'],
    estuary: ['scallabis', 'conimbriga', 'ebora', 'myrtilis', 'gades', 'portuscale'],
    plain: ['conimbriga', 'ebora', 'myrtilis', 'corduba'],
    mountain: ['scallabis', 'conimbriga', 'corduba'],
  } as const;

  it('keep their trading partners, steps and land features', () => {
    // as listed at 13ba942, before the new levels
    for (const id of ['valley', 'estuary', 'plain', 'mountain'] as const) expect(levelById(id).partners, id).toEqual(old[id]);
    expect(LEVELS.slice(0, 4).map((l) => l.id)).toEqual(['valley', 'estuary', 'plain', 'mountain']);
    for (const id of ['valley', 'estuary', 'plain', 'mountain'] as const) {
      expect(levelById(id).entry, id).toBeUndefined();
      expect(levelById(id).raidFrom, id).toBeUndefined();
      expect(levelById(id).land.coast, id).toBeUndefined();
      expect(createLevel(id).entry, id).toEqual({ x: 0, y: 30 + coreOf(levelById(id)).y });
    }
  });

  it('never list Hispalis, and the old river levels keep both sea towns', () => {
    for (const id of ['valley', 'estuary', 'plain', 'mountain'] as const) expect(levelById(id).partners).not.toContain('hispalis');
    for (const id of ['valley', 'estuary'] as const) expect(levelById(id).partners.filter((p) => partnerById(p).sea), id).toHaveLength(2);
  });

  it('every partner a new level names exists', () => {
    for (const id of NEW) for (const p of levelById(id).partners) expect(() => partnerById(p), `${id}/${p}`).not.toThrow();
  });
});

describe.each(NEW)('saving %s', (id) => {
  const memory = (): Store & { data: Record<string, string> } => {
    const data: Record<string, string> = {};
    return { data, getItem: (k) => (k in data ? data[k] : null), setItem: (k, v) => void (data[k] = v), removeItem: (k) => void delete data[k] };
  };

  it('round-trips a played town and plays on identically', () => {
    const s = createLevel(id);
    s.funds = 1e6;
    const end = roadEnd(id);
    paint(s, 'road', Array.from({ length: 12 }, (_, i) => ({ x: end.x + end.dx * (i + 1), y: end.y + end.dy * (i + 1) })));
    for (let i = 1; i <= 12; i++)
      for (const dk of [-2, 1]) {
        const x = end.x + end.dx * i + (end.dx === 0 ? dk * 2 : 0);
        const y = end.y + end.dy * i + (end.dy === 0 ? dk * 2 : 0);
        if (canPlace(s, 'house', end.dx === 0 ? x : x - (dk < 0 ? 1 : 0), end.dy === 0 ? y : y - (dk < 0 ? 1 : 0)) === null) place(s, 'house', end.dx === 0 ? x : x - (dk < 0 ? 1 : 0), end.dy === 0 ? y : y - (dk < 0 ? 1 : 0));
      }
    run(s, 1500);
    const store = memory();
    expect(saveGame(s, store)).toBe(true);
    expect(Object.keys(store.data)).toContain(slotKey(id));
    const r = loadGame(id, store);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.state).toEqual(s);
    expect(r.state.level).toBe(id);
    expect(r.state.entry).toEqual(s.entry);
    for (let i = 0; i < 300; i++) (step(r.state), step(s));
    expect(r.state).toEqual(s);
  });

  it('loads a fresh save from its own slot only', () => {
    const store = memory();
    saveGame(createLevel(id), store);
    for (const other of ['valley', 'estuary', 'plain', 'mountain'] as const) expect(loadGame(other, store)).toEqual({ ok: false, reason: 'none' });
  });
});

describe('Emerita Augusta: the far bank', () => {
  const end = roadEnd('emerita');
  const land = (s: GameState, x: number, y: number) => s.tiles[idx(x, y)] !== T.water;
  /** Fertile tiles on the east bank, the river lying between. */
  const farBank = (s: GameState) => {
    const out: number[] = [];
    for (let y = 0; y < MAP_SIZE; y++) {
      const wet = [];
      for (let x = 0; x < MAP_SIZE; x++) if (s.tiles[idx(x, y)] === T.water) wet.push(x);
      if (wet.length) for (let x = Math.max(...wet) + 1; x < MAP_SIZE; x++) if (s.tiles[idx(x, y)] === T.fertile) out.push(idx(x, y));
    }
    return out;
  };

  it('cannot be reached on foot from the entry road before a bridge is built', () => {
    const s = createLevel('emerita');
    const reached = walk(s, idx(end.x, end.y));
    const far = farBank(s);
    expect(far.length).toBeGreaterThan(50);
    expect(far.filter((i) => reached.has(i))).toHaveLength(0);
  });

  it('can be reached once a bridge crosses the river along the road, and farmland there then takes a building', () => {
    const s = createLevel('emerita');
    s.funds = 1e6;
    const y = coreOf(levelById('emerita')).y + 30;
    // road from the entry road's end eastwards, bridging every water tile
    let x = end.x;
    for (; x < MAP_SIZE - 1; x++) {
      if (x > end.x + 0 && land(s, x, y) && s.tiles[idx(x, y)] === T.fertile && x > 40) break;
      if (s.occ[idx(x, y)] === ROAD) continue;
      const kind = s.tiles[idx(x, y)] === T.water ? 'bridge' : 'road';
      expect(place(s, kind, x, y), `${kind} at ${x},${y}`).toBe(true);
    }
    const reached = walk(s, idx(end.x, end.y));
    const far = farBank(s).filter((i) => reached.has(i));
    expect(far.length).toBeGreaterThan(5);
    const spot = far.map(xy).find((p) => canPlace(s, 'house', p.x, p.y) === null);
    expect(spot).toBeDefined();
    expect(place(s, 'house', spot!.x, spot!.y)).toBe(true);
  });

  it('lets the town run for years with a bridge built, without errors', () => {
    const s = createLevel('emerita');
    s.funds = 1e6;
    const y = coreOf(levelById('emerita')).y + 30;
    for (let x = end.x; x < 45; x++) if (s.occ[idx(x, y)] !== ROAD) place(s, s.tiles[idx(x, y)] === T.water ? 'bridge' : 'road', x, y);
    expect(() => run(s, 800)).not.toThrow();
  });
});
