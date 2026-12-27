import { describe, expect, it } from 'vitest';
import oldNorseSave from '../fixtures/save-norse-before-thralls.json';
import { Store, WON_KEY, loadGame, loadWins, recordWin, saveGame, slotKey } from '../../src/save/save';
import { buildingAt, canPlace, paint, place } from '../../src/sim/build';
import { BREACH_TICKS, passable, spawnRaid } from '../../src/sim/defence';
import { civById, relation } from '../../src/sim/civs';
import { stepStaffing } from '../../src/sim/economy';
import { LEVELS, Level, createLevel, levelById, nextLevels, offers, rankOf, unlocked, coreOf, entryRoad } from '../../src/sim/levels';
import { neighbours } from '../../src/sim/paths';
import { PARTNERS, PartnerId, partnerById } from '../../src/sim/partners';
import { berthOf } from '../../src/sim/sea';
import { SHIP_INTERVAL, SLOT } from '../../src/sim/ships';
import { step } from '../../src/sim/step';
import { openRoute, partnersOf } from '../../src/sim/trade';
import { Building, Difficulty, GameState, Kind, LevelId, MAP_SIZE, ROAD, T, WALL, idx } from '../../src/sim/types';
import { raidTip, raidWarning } from '../../src/ui/raidwarn';
import { CATEGORIES } from '../../src/ui/categories';
import { meetAllNeeds, run } from './helpers';
import { put, years } from './governor';

const COAST: LevelId[] = ['tagus', 'qabtil'];
const ANDALUS = ['ishbiliya', 'ushbuna', 'qadis', 'qurtuba'] as PartnerId[];
const SEA_ANDALUS = ['ishbiliya', 'ushbuna', 'qadis'] as PartnerId[];
const ROME = LEVELS.filter((l) => l.civ === 'rome');
const NORSE = LEVELS.filter((l) => l.civ === 'norse');

/** Stand-ins for the Norse rung 5 levels (dyflin, jorvik) that other branches add. */
const stub = (id: string, extra: Partial<Level> = {}): Level => ({ ...levelById('fjord'), id: id as LevelId, step: 5, ...extra });
const withRung5 = [...LEVELS, stub('dyflin'), stub('jorvik', { war: true })];

const home = (id: LevelId) => coreOf(levelById(id));

function memory(): Store & { data: Record<string, string> } {
  const data: Record<string, string> = {};
  return { data, getItem: (k) => data[k] ?? null, setItem: (k, v) => void (data[k] = v), removeItem: (k) => void delete data[k] };
}

describe('1. unlocks', () => {
  it('a Norse rung 5 win opens both coast levels; and every other Norse win alone does not', () => {
    for (const id of COAST) {
      const l = levelById(id);
      for (const won of [['dyflin'], ['jorvik'], ['dyflin', 'jorvik'], ['fjord', 'dyflin']] as LevelId[][]) expect(unlocked(l, won, withRung5), `${id} after ${won}`).toBe(true);
      for (const won of [[], ['fjord'], ['fjord', 'tagus'], ['fjord', 'qabtil']] as LevelId[][]) expect(unlocked(l, won, withRung5), `${id} after ${won}`).toBe(false);
    }
  });

  it('with the real roster, a win at Dyflin or Jórvík (rung 5) opens both coast levels, and no other Norse win does', () => {
    expect(NORSE.filter((l) => l.step === 5).map((l) => l.id).sort()).toEqual(['dyflin', 'jorvik']);
    for (const id of COAST) {
      for (const won of [['dyflin'], ['jorvik']] as LevelId[][]) expect(unlocked(levelById(id), won), `${id} after ${won}`).toBe(true);
      expect(unlocked(levelById(id), NORSE.filter((l) => l.step < 5).map((l) => l.id)), id).toBe(false);
    }
  });

  it('a Rome win at any rung, or every Rome level won at once, never opens them, even with rung 5 Norse levels in the roster', () => {
    for (const l of ROME) for (const id of COAST) expect(unlocked(levelById(id), [l.id], withRung5), `${id} after ${l.id}`).toBe(false);
    const all = ROME.map((l) => l.id);
    for (const id of COAST) expect(unlocked(levelById(id), all, withRung5), id).toBe(false);
    expect(rankOf(all, 'norse', withRung5)).toBe(0);
    for (const l of ROME) expect(nextLevels(l.id, withRung5).some((n) => COAST.includes(n.id)), l.id).toBe(false);
  });

  it('winning tagus or qabtil opens no Rome level (nor anything else)', () => {
    for (const won of [['tagus'], ['qabtil'], ['tagus', 'qabtil']] as LevelId[][])
      for (const l of ROME) expect(unlocked(l, won, withRung5), `${l.id} after ${won}`).toBe(l.step === 1 && l.id === 'valley');
    // the seventh rung is Norse too: Greenland follows the coast
    for (const id of COAST) expect(nextLevels(id, withRung5).map((l) => l.id), id).toEqual(['brattahlid']);
    expect(rankOf(['tagus'], 'rome', withRung5)).toBe(0);
  });
});

describe('2. partners', () => {
  it('a Norse coast town can reach all four al-Andalus towns, and opens a route to each for its fee', () => {
    expect(relation(civById('norse'), civById('andalus'))?.trade).toBe(true);
    for (const id of COAST) {
      const s = createLevel(id);
      expect(partnersOf(s).map((p) => p.id).sort(), id).toEqual([...ANDALUS].sort());
      s.funds = 1e6;
      for (const p of ANDALUS) {
        const before = s.funds;
        expect(openRoute(s, p), `${id} ${p}`).toBe(true);
        expect(before - s.funds).toBe(partnerById(p).fee);
      }
      expect(s.routes.sort()).toEqual([...ANDALUS].sort());
    }
  });

  it('no Rome level lists them, and a Rome town cannot open a route to them even by name', () => {
    expect(relation(civById('rome'), civById('andalus'))?.trade ?? false).toBe(false);
    for (const l of ROME) {
      expect(l.partners.filter((p) => ANDALUS.includes(p)), l.id).toEqual([]);
      const s = createLevel(l.id);
      s.funds = 1e6;
      expect(partnersOf(s).some((p) => p.civ === 'andalus'), l.id).toBe(false);
      for (const p of ANDALUS) expect(openRoute(s, p), `${l.id} ${p}`).toBe(false);
      expect(s.routes.filter((r) => ANDALUS.includes(r))).toEqual([]);
    }
  });

  /** A dock at a real berth, a road to it from the entry, settled houses, and the route to `partner` open. */
  function harbourTown(id: LevelId, partner: PartnerId): { s: GameState; dock: Building } {
    const s = createLevel(id);
    s.funds = 1e6;
    s.wonOnce = true;
    // the sixth tile inside the level's own land, where the entry road ends
    const from = entryRoad(levelById(id)).at(-1)!;
    const xy = (i: number) => ({ x: i % MAP_SIZE, y: Math.floor(i / MAP_SIZE) });
    const over = (goal: (i: number) => boolean): number[] | null => {
      const prev = new Map<number, number>([[from, -1]]);
      const queue = [from];
      for (let h = 0; h < queue.length; h++) {
        const c = queue[h];
        if (goal(c)) {
          const out: number[] = [];
          for (let i = c; i !== -1; i = prev.get(i)!) out.unshift(i);
          return out;
        }
        for (const n of neighbours(c)) if (!prev.has(n) && (s.tiles[n] === T.grass || s.tiles[n] === T.fertile) && (s.occ[n] === 0 || s.occ[n] === ROAD)) (prev.set(n, c), queue.push(n));
      }
      return null;
    };
    let best: { x: number; y: number; line: number[] } | null = null;
    for (let y = 0; y < MAP_SIZE; y++)
      for (let x = 0; x < MAP_SIZE; x++) {
        if (canPlace(s, 'dock', x, y) !== null || !berthOf(s, { x, y })) continue;
        const next = (i: number) => {
          const p = xy(i);
          return p.x >= x - 1 && p.x <= x + 3 && p.y >= y - 1 && p.y <= y + 3 && !(p.x >= x && p.x < x + 3 && p.y >= y && p.y < y + 3) && !((p.x < x || p.x >= x + 3) && (p.y < y || p.y >= y + 3));
        };
        const line = over(next);
        if (line && (!best || line.length < best.line.length)) best = { x, y, line };
      }
    if (!best) throw new Error(`no reachable berth on ${id}`);
    paint(s, 'road', best.line.map(xy));
    expect(place(s, 'dock', best.x, best.y)).toBe(true);
    const dock = buildingAt(s, best.x, best.y)!;
    let homes = 0;
    for (const i of [...best.line].reverse()) {
      const r = xy(i);
      for (let x = r.x - 3; x <= r.x + 1 && homes < 10; x++)
        for (let y = r.y - 3; y <= r.y + 1 && homes < 10; y++) if (canPlace(s, 'house', x, y) === null && place(s, 'house', x, y)) homes++;
    }
    for (const h of s.buildings.filter((b) => b.kind === 'house')) {
      [h.level, h.pop, h.food, h.water, h.shrine] = [3, 15, 400, 1e6, 1e6];
    }
    expect(homes).toBeGreaterThanOrEqual(6);
    expect(openRoute(s, partner)).toBe(true);
    stepStaffing(s);
    expect(dock.staffed).toBe(true);
    return { s, dock };
  }

  describe.each(COAST)('ships on %s', (id) => {
    it.each(SEA_ANDALUS)('%s sends a ship that lies at the quay, sells and buys, and sails away', (partner) => {
      const { s, dock } = harbourTown(id, partner);
      const p = partnerById(partner);
      const sells = Object.keys(p.sells)[0] as keyof typeof p.sells;
      const buys = Object.keys(p.buys)[0] as keyof typeof p.buys;
      // sell one of its wants from the quay and take one of its wares
      s.trade[buys] = 'export';
      dock.goods[buys] = 20;
      s.trade[sells] = 'import';
      const funds = s.funds;
      run(s, SHIP_INTERVAL * 3, () => s.ships.length > 0);
      expect(s.ships, 'a ship came').toHaveLength(1);
      const ship = s.ships[0];
      expect(ship.partner).toBe(partner);
      expect(ship.dock).toBe(dock.id);
      run(s, 6000, () => !s.ships.includes(ship));
      expect(s.ships).not.toContain(ship);
      expect(s.traded[`${partner}:${buys}`] ?? 0, `${buys} sold`).toBeGreaterThan(0);
      expect(s.traded[`${partner}:${sells}`] ?? 0, `${sells} bought`).toBeGreaterThan(0);
      expect(dock.goods[buys]).toBeLessThan(20);
      expect(Number.isFinite(s.funds)).toBe(true);
      void funds;
    });
  });

  describe.each(COAST)('caravans on %s', (id) => {
    it('qurtuba, inland, sends a caravan to a trading post, which comes and goes with its trade done', () => {
      const s = createLevel(id);
      s.funds = 1e6;
      s.wonOnce = true;
      paint(s, 'road', Array.from({ length: 21 }, (_, i) => ({ x: home(id).x + 6 + i, y: home(id).y + 30 })));
      const post = put(s, 'tradepost')!;
      expect(post, 'a post fits').toBeTruthy();
      for (let i = 0; i < 8; i++) {
        const h = put(s, 'house')!;
        [h.level, h.pop, h.food, h.water, h.shrine] = [3, 15, 400, 1e6, 1e6];
      }
      stepStaffing(s);
      expect(post.staffed).toBe(true);
      expect(openRoute(s, 'qurtuba')).toBe(true);
      const buys = Object.keys(partnerById('qurtuba').buys)[0] as 'arms';
      s.trade[buys] = 'export';
      post.goods[buys] = 20;
      run(s, SHIP_INTERVAL * 3, () => s.walkers.some((w) => w.role === 'caravan' && w.partner === 'qurtuba'));
      expect(s.walkers.some((w) => w.role === 'caravan' && w.partner === 'qurtuba'), 'a caravan set out').toBe(true);
      run(s, 4000, () => !s.walkers.some((w) => w.role === 'caravan'));
      expect(s.walkers.some((w) => w.role === 'caravan'), 'and left again').toBe(false);
      expect(s.traded[`qurtuba:${buys}`] ?? 0).toBeGreaterThan(0);
    });
  });
});

describe('3. raiders on qabtil', () => {
  const q = () => createLevel('qabtil');

  it('are only from al-Andalus, every one marked so, whatever the difficulty', () => {
    expect(levelById('qabtil').raiders).toEqual(['andalus']);
    for (const d of ['gentle', 'normal', 'hard'] as Difficulty[]) {
      const s = createLevel('qabtil', d);
      s.buildings.push({ kind: 'house', pop: 100 } as never);
      for (let k = 0; k < 6; k++) (spawnRaid(s, 4), s.raids++);
      expect(s.raiders.length).toBe(24);
      expect(s.raiders.every((r) => r.civ === 'andalus' && !r.sent), d).toBe(true);
    }
  });

  it('come from the land edges only (the sea is to the south) and onto walkable ground', () => {
    const s = q();
    for (let k = 0; k < 12; k++) (spawnRaid(s, 1), s.raids++);
    for (const r of s.raiders) {
      expect(r.x === 0 || r.y === 0 || r.x === MAP_SIZE - 1, `${r.x},${r.y} on the north or east edge`).toBe(true);
      expect(passable(s, idx(r.x, r.y))).toBe(true);
    }
  });

  it('are announced before the first raid, naming the palisade and the watchtower', () => {
    const s = q();
    expect(s.nextRaid).toBeGreaterThan(0);
    const first = s.nextRaid;
    expect(s.tick).toBeLessThan(first);
    const warn = raidWarning(s)!;
    expect(warn).toMatch(/palisade/i);
    expect(warn).toMatch(/watchtower/i);
    // still standing, unchanged, on the last day before the raid, and when only one of the two stands
    s.tick = first - 1;
    expect(raidWarning(s)).toBe(warn);
    s.buildings.push({ kind: 'tower' } as never);
    expect(raidWarning(s), 'a tower alone is not enough').toBe(warn);
    s.buildings.pop();
    s.occ[idx(10, 28)] = WALL;
    expect(raidWarning(s), 'a palisade alone is not enough').toMatch(/watchtower/i);
    s.occ[idx(10, 28)] = 0;
    // the gathering line names both too
    expect(raidTip(s, true)).toMatch(/palisade/i);
    expect(raidTip(s, true)).toMatch(/watchtower/i);
    expect(raidTip(s, false)).toBeNull();
  });

  it('are met by remedies that are on offer and not locked: palisade, gate, watchtower and fort', () => {
    const l = levelById('qabtil');
    for (const k of ['wall', 'tower'] as Kind[]) {
      expect(l.lacks ?? [], k).not.toContain(k);
      expect(offers('qabtil', k), k).toBe(true);
      expect(civById('norse').kinds, k).toContain(k);
    }
    for (const k of ['gate', 'fort'] as Kind[]) expect(l.lacks ?? [], k).not.toContain(k);
    const defence = CATEGORIES.find((c) => c.id === 'defence')!.tools;
    expect(defence).toEqual(expect.arrayContaining(['wall', 'tower']));
    // and a town can actually raise them there, with the funds the level gives
    const s = q();
    const y = home('qabtil').y;
    paint(s, 'road', Array.from({ length: 21 }, (_, i) => ({ x: 6 + i, y: y + 30 })));
    expect(put(s, 'tower'), 'a watchtower can be placed').toBeTruthy();
    expect(canPlace(s, 'wall', 10, y + 28), 'a palisade tile can be placed').toBeNull();
    expect(place(s, 'wall', 10, y + 28)).toBe(true);
  });

  it('keeps the standing warning while a real watchtower and a lone palisade tile leave the town open', () => {
    const s = q();
    const y = home('qabtil').y;
    paint(s, 'road', Array.from({ length: 21 }, (_, i) => ({ x: 6 + i, y: y + 30 })));
    const tower = put(s, 'tower')!;
    place(s, 'wall', 10, y + 28);
    expect(raidWarning(s), 'an unmanned tower does not silence it').not.toBeNull();
    tower.staffed = true;
    // the watchtower itself stands in the open, so a lone palisade tile does not close the town: the warning stays, and says so
    expect(raidWarning(s)).toMatch(/1 building lies open/);
  });
});

/**
 * One qabtil town: the same roads, the same 36 lived-in houses, a market pair, two warehouses, an engineer pair and a prefect pair.
 * Only the defence differs: `towers` watchtowers and a palisade along the north and east edges of the town (y = 18, x = 29),
 * `palisade` being 'full' (both lines), 'half' (the north line only) or 'none'.
 */
function qabtilTown(towers: number, palisade: 'full' | 'half' | 'none', difficulty: Difficulty = 'normal', forts = 0): { s: GameState; walls: number } {
  const s = createLevel('qabtil', difficulty);
  s.funds = 1e7;
  const at = home('qabtil');
  const line = (y: number) => Array.from({ length: 21 }, (_, i) => ({ x: at.x + 6 + i, y: at.y + y }));
  paint(s, 'road', line(30));
  paint(s, 'road', line(22));
  paint(s, 'road', line(38));
  paint(s, 'road', Array.from({ length: 17 }, (_, i) => ({ x: at.x + 14, y: at.y + 22 + i })));
  for (const k of ['market', 'market', 'warehouse', 'warehouse', 'engineer', 'engineer', 'prefecture', 'prefecture'] as Kind[]) put(s, k);
  for (let i = 0; i < towers; i++) put(s, 'tower');
  for (let i = 0; i < forts; i++) put(s, 'fort');
  for (let i = 0; i < 36; i++) {
    const h = put(s, 'house');
    if (!h) break;
    [h.level, h.pop, h.food, h.water, h.shrine] = [3, 15, 1e5, 1e6, 1e6];
    meetAllNeeds(h, s.civ);
  }
  const north = Array.from({ length: 27 }, (_, i) => [3 + i, 18]);
  const east = Array.from({ length: 24 }, (_, i) => [29, 18 + i]);
  const tiles = palisade === 'none' ? [] : palisade === 'half' ? north : [...north, ...east];
  let walls = 0;
  for (const [x, y] of tiles) if (canPlace(s, 'wall', x, y) === null && place(s, 'wall', x, y)) walls++;
  return { s, walls };
}

/** Buildings (not palisade tiles) the raiders ruined. */
const razed = (s: GameState): number => s.ruins.filter((r) => r.cause === 'raid' && r.kind !== 'wall').length;

describe('3b. a town that builds the remedy loses less (qabtil, ten years, same seed)', () => {
  it.each(['gentle', 'normal', 'hard'] as Difficulty[])('%s: watchtowers and a palisade lose fewer buildings than neither', { timeout: 120_000 }, (d) => {
    // the answer a war level asks for: four watchtowers and two forts as well as the palisade (four towers alone are overrun by year nine on hard)
    const strong = qabtilTown(4, 'full', d, 2);
    const none = qabtilTown(0, 'none', d);
    expect(strong.walls, 'the palisade went up').toBeGreaterThan(10);
    years(strong.s, 10);
    years(none.s, 10);
    expect(strong.s.raids, 'raids came').toBeGreaterThan(0);
    expect(razed(strong.s), d).toBeLessThan(razed(none.s));
    expect(strong.s.raidersSlain).toBeGreaterThan(none.s.raidersSlain);
  });

  it('watchtowers do the work: the same palisade without them is no better than none', { timeout: 120_000 }, () => {
    const withTowers = qabtilTown(4, 'half');
    const without = qabtilTown(0, 'half');
    years(withTowers.s, 10);
    years(without.s, 10);
    expect(razed(withTowers.s)).toBeLessThan(razed(without.s));
  });
});

describe('5. determinism', () => {
  it.each(COAST)('%s: the same seed gives the same ten years', { timeout: 120_000 }, (id) => {
    const play = () => {
      const { s } = qabtilTownFor(id);
      years(s, 10);
      return s;
    };
    const a = play();
    const b = play();
    expect(a.tick).toBe(b.tick);
    expect(a.raids).toBe(b.raids);
    expect(a.ruins).toEqual(b.ruins);
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });
});

function qabtilTownFor(id: LevelId): { s: GameState } {
  if (id === 'qabtil') return qabtilTown(2, 'half');
  const s = createLevel(id);
  s.funds = 1e7;
  paint(s, 'road', Array.from({ length: 21 }, (_, i) => ({ x: home(id).x + 6 + i, y: home(id).y + 30 })));
  for (const k of ['market', 'warehouse', 'engineer', 'prefecture', 'tower'] as Kind[]) put(s, k);
  for (let i = 0; i < 16; i++) {
    const h = put(s, 'house');
    if (!h) break;
    [h.level, h.pop, h.food, h.water, h.shrine] = [3, 15, 1e5, 1e6, 1e6];
    meetAllNeeds(h, s.civ);
  }
  return { s };
}

describe('4. a save from before the coast levels', () => {
  it('loads on, with its win record kept and the new levels not won', () => {
    const store = memory();
    // a player who had won the Valley, the Estuary and the Fjord, before tagus and qabtil existed
    store.setItem(WON_KEY, JSON.stringify(['valley', 'estuary', 'fjord']));
    const fjord = createLevel('fjord');
    saveGame(fjord, store);
    expect(loadWins(store)).toEqual(['valley', 'estuary', 'fjord']);
    const r = loadGame('fjord', store);
    expect(r.ok).toBe(true);
    // recording a new win keeps the old ones
    recordWin('tagus', store);
    expect(loadWins(store)).toEqual(['valley', 'estuary', 'fjord', 'tagus']);
    expect(loadGame('qabtil', store).ok, 'no save in the new slot').toBe(false);
  });

  it('keeps a win record that names a level a later version does not know, and one written with only old ids', () => {
    const store = memory();
    store.setItem(WON_KEY, JSON.stringify(['valley', 'atlantis']));
    expect(loadWins(store)).toEqual(['valley']);
  });

  it('loads a real Norse save written before the thralls, and the win record beside it survives', () => {
    const store = memory();
    store.setItem(WON_KEY, JSON.stringify(['valley', 'fjord']));
    store.setItem(slotKey('fjord'), JSON.stringify(oldNorseSave));
    const r = loadGame('fjord', store);
    expect(r.ok).toBe(true);
    if (r.ok) expect(() => run(r.state, 200)).not.toThrow();
    expect(loadWins(store)).toEqual(['valley', 'fjord']);
  });

  it('a town on each coast level saves and loads back to the same town, and plays on', () => {
    for (const id of COAST) {
      const store = memory();
      const s = createLevel(id);
      s.funds = 1e5;
      run(s, 300);
      expect(saveGame(s, store)).toBe(true);
      const r = loadGame(id, store);
      expect(r.ok, id).toBe(true);
      if (!r.ok) continue;
      expect(r.state.level).toBe(id);
      expect(r.state.civ).toBe('norse');
      expect(r.state.nextRaid).toBe(s.nextRaid);
      run(r.state, 300);
      run(s, 300);
      expect(JSON.stringify(r.state)).toBe(JSON.stringify(s));
    }
  });
});

describe('6. balance: qabtil with a weak defence, ten years (a measurement, with only loose bounds)', () => {
  const rows: string[] = [];
  const measure = (label: string, towers: number, palisade: 'full' | 'half' | 'none', d: Difficulty, forts = 0) => {
    const { s, walls } = qabtilTown(towers, palisade, d, forts);
    const t = years(s, 10);
    const row = `${d.padEnd(6)} towers=${towers} palisade=${palisade}(${walls} tiles) raids=${s.raids} slain=${s.raidersSlain} buildings lost to raids=${razed(s)} walls lost=${s.ruins.filter((r) => r.cause === 'raid' && r.kind === 'wall').length} houses left=${t.houses}/36 peace=${t.peace}`;
    rows.push(`${label}: ${row}`);
    return { s, lost: razed(s) };
  };

  it('with no watchtower and a half palisade, a war level costs the town dear', { timeout: 300_000 }, () => {
    for (const d of ['normal', 'hard'] as Difficulty[]) {
      const weak = measure('weak', 0, 'half', d);
      const strong = measure('strong', 4, 'full', d, 2);
      expect(weak.lost, d).toBeGreaterThan(strong.lost);
      expect(weak.s.raids).toBeGreaterThan(0);
    }
    console.log(['qabtil, 10 years, 36 houses and the same centre in every row', ...rows].join('\n'));
  });
});

describe('ship slots', () => {
  it('give every sea town of a civilization (and the Norse with al-Andalus, who trade on one coast) its own sailing tick', () => {
    const sea = (civs: string[]) => PARTNERS.filter((p) => p.sea && civs.includes(p.civ)).map((p) => Math.floor((SLOT[p.id] ?? 0) * SHIP_INTERVAL));
    for (const civs of [['rome'], ['norse', 'andalus']]) {
      const ticks = sea(civs);
      expect(ticks.length, civs.join()).toBeGreaterThan(3);
      expect(new Set(ticks).size, civs.join()).toBe(ticks.length);
    }
  });
});

describe('a palisade in the raiders\' way', () => {
  /** A band sent at a town with no tower: the tick the first building falls, with the wall ring up or not. */
  const firstFall = (ring: boolean): { tick: number; breached: number } => {
    const { s } = qabtilTown(0, 'none');
    if (ring) {
      // the streets run from x 6 to 26 and y 22 to 38: the palisade stands one tile outside them all, water and rock closing the rest
      const dy = home('qabtil').y;
      const [x0, x1, y0, y1] = [4, 28, dy + 18, dy + 40];
      // level the ring's ground first (a palisade cannot stand in a wood, and a wood does not stop a raider)
      for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) if ((x === x0 || x === x1 || y === y0 || y === y1) && s.tiles[idx(x, y)] === T.forest) s.tiles[idx(x, y)] = T.grass;
      for (let x = x0; x <= x1; x++) for (const y of [y0, y1]) if (canPlace(s, 'wall', x, y) === null) place(s, 'wall', x, y);
      for (let y = y0; y <= y1; y++) for (const x of [x0, x1]) if (canPlace(s, 'wall', x, y) === null) place(s, 'wall', x, y);
      // the street out to the west crosses the ring: a gate stands there
      expect(place(s, 'gate', 4, dy + 30)).toBe(true);
    }
    const gates = s.gates.length;
    s.nextRaid = s.tick;
    for (let i = 0; i < 4000 && !s.ruins.some((r) => r.cause === 'raid' && r.kind !== 'wall'); i++) step(s);
    return { tick: s.tick, breached: s.ruins.filter((r) => r.cause === 'raid' && r.kind === 'wall').length + (gates - s.gates.length) };
  };

  it('a palisade (with a gate where the street crosses it) closed round the town must be broken down before anything is sacked, and that costs the raiders time', () => {
    const open = firstFall(false);
    const closed = firstFall(true);
    expect(open.breached).toBe(0);
    expect(closed.breached, 'they breached the palisade').toBeGreaterThan(0);
    expect(closed.tick - open.tick, 'and lost the time it takes').toBeGreaterThanOrEqual(BREACH_TICKS / 2);
  });
});
