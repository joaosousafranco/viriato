import { describe, expect, it } from 'vitest';
import { Store, loadGame, saveGame, slotKey } from '../../src/save/save';
import { canPlace, place } from '../../src/sim/build';
import { coreOf, createLevel, entryAt, levelById } from '../../src/sim/levels';
import { neighbours, roadPath } from '../../src/sim/paths';
import { step } from '../../src/sim/step';
import { GameState, LevelId, MAP_SIZE, ROAD, T, TICKS_PER_MONTH, idx } from '../../src/sim/types';
import balsa60 from '../fixtures/save-balsa-60.json';
import valley60 from '../fixtures/save-valley-60.json';

function memory(start: Record<string, string> = {}): Store & { data: Record<string, string> } {
  const data = { ...start };
  return { data, getItem: (k) => (k in data ? data[k] : null), setItem: (k, v) => void (data[k] = v), removeItem: (k) => void delete data[k] };
}

const load = (level: LevelId, save: unknown): GameState => {
  const r = loadGame(level, memory({ [slotKey(level)]: JSON.stringify(save) }));
  if (!r.ok) throw new Error(r.reason);
  return r.state;
};

/** A tile of the old 60 by 60 map, and where it lies now. */
const old = (x: number, y: number): number => y * 60 + x;
const moved = (level: LevelId, i: number): number => {
  const core = coreOf(levelById(level));
  return idx((i % 60) + core.x, Math.floor(i / 60) + core.y);
};

const SAVES = [
  ['valley', valley60],
  ['balsa', balsa60],
] as const;

describe.each(SAVES)('a 60 by 60 town of %s', (level, saved) => {
  const core = coreOf(levelById(level));

  it('has every building at its place in the old land, and its land under it', () => {
    const s = load(level, saved);
    expect(s.tiles).toHaveLength(MAP_SIZE * MAP_SIZE);
    expect(s.occ).toHaveLength(MAP_SIZE * MAP_SIZE);
    expect(s.buildings.map((b) => [b.kind, b.x, b.y])).toEqual(saved.buildings.map((b) => [b.kind, b.x + core.x, b.y + core.y]));
    saved.tiles.forEach((t, i) => expect(s.tiles[moved(level, i)]).toBe(t));
    saved.occ.forEach((o, i) => o && expect(s.occ[moved(level, i)]).toBe(o));
  });

  it('has the new land round it, and the road carried out to the map’s edge', () => {
    const s = load(level, saved);
    const at = entryAt(levelById(level));
    expect(s.entry).toEqual({ x: at.x, y: at.y });
    expect(roadPath(s, idx(at.x, at.y), idx(saved.entry.x + core.x, saved.entry.y + core.y))).not.toBeNull();
    const fresh = createLevel(level);
    // far from the road in, the new land is the level's own
    expect(s.tiles[idx(MAP_SIZE - 1, MAP_SIZE - 1)]).toBe(fresh.tiles[idx(MAP_SIZE - 1, MAP_SIZE - 1)]);
  });

  it('plays on for two years and takes settlers', () => {
    const s = load(level, saved);
    s.nextRaid = 1e9;
    s.raiders = [];
    // an empty plot beside the road, for someone to come to
    const before = s.buildings.filter((b) => b.kind === 'house').length;
    for (let i = 0; i < s.occ.length && s.buildings.filter((b) => b.kind === 'house').length === before; i++)
      if (s.occ[i] === ROAD) for (const n of neighbours(i)) if (canPlace(s, 'house', n % MAP_SIZE, Math.floor(n / MAP_SIZE)) === null) { place(s, 'house', n % MAP_SIZE, Math.floor(n / MAP_SIZE)); break; }
    const house = s.buildings[s.buildings.length - 1];
    expect(house.kind).toBe('house');
    for (let i = 0; i < TICKS_PER_MONTH * 24; i++) step(s);
    expect(s.tick).toBeGreaterThan(saved.tick + TICKS_PER_MONTH * 23);
    expect(s.buildings.find((b) => b.id === house.id)!.pop).toBeGreaterThan(0);
  });

  it('is the same town after being saved and loaded again, twice', () => {
    const s = load(level, saved);
    const once = load(level, s);
    expect(once).toEqual(s);
    expect(load(level, once)).toEqual(s);
  });
});

describe('everything that names a tile moves with the land', () => {
  const core = coreOf(levelById('balsa'));
  const man = { x: 10, y: 11, hp: 10, path: [old(12, 11)], state: 'out' };
  const data = {
    ...structuredClone(balsa60),
    rubble: [old(40, 26)],
    blocks: [old(30, 8)],
    pipes: [old(3, 44)],
    gates: [old(30, 18)],
    passes: { [old(30, 8)]: ['market'] },
    wallDamage: { [old(31, 18)]: 40 },
    walkers: [{ ...structuredClone(balsa60.walkers[0]), x: 30, y: 4.5, path: [old(30, 5), old(30, 6)], prev: old(30, 3), seen: [old(30, 2)], mend: old(31, 18) }],
    raiders: [{ id: 900, x: 1, y: 2.5, path: [old(2, 2)], hp: 10, prey: old(31, 18), work: 0, fleeing: false }, { id: 901, x: 1, y: 1, path: [], hp: 10, prey: -1, work: 0, fleeing: false }],
    ships: [{ id: 902, partner: 'gades', dock: 1, x: 3, y: 50, path: [old(3, 51)], wait: 0, returning: false }],
    voyages: [{ id: 903, shed: 1, aim: 'trade', partner: 'gades', crew: 1, sailed: 0, back: 1e9, risk: 0, lost: false, cargo: {}, phase: 'out', x: 4, y: 52, path: [old(4, 53)] }],
    ruins: [{ kind: 'well', x: 40, y: 26, cause: 'fire', tick: 1 }],
    troops: [{ fort: 1, standard: old(20, 20), men: [man] }, { fort: 2, standard: null, men: [] }, { fort: 3, standard: -1, men: [] }],
  };
  const s = load('balsa', data);
  const to = (x: number, y: number) => idx(x + core.x, y + core.y);

  it('moves the tile lists and what is kept by tile', () => {
    expect([s.rubble, s.blocks, s.pipes, s.gates]).toEqual([[to(40, 26)], [to(30, 8)], [to(3, 44)], [to(30, 18)]]);
    expect(s.passes).toEqual({ [to(30, 8)]: ['market'] });
    expect(s.wallDamage).toEqual({ [to(31, 18)]: 40 });
  });

  it('moves everyone and everything with a place, and the way each is going', () => {
    for (const [got, x, y, path] of [
      [s.walkers[0], 30, 4.5, [to(30, 5), to(30, 6)]],
      [s.raiders[0], 1, 2.5, [to(2, 2)]],
      [s.ships[0], 3, 50, [to(3, 51)]],
      [s.voyages[0], 4, 52, [to(4, 53)]],
      [s.troops[0].men[0], 10, 11, [to(12, 11)]],
    ] as const)
      expect([got.x, got.y, got.path]).toEqual([x + core.x, y + core.y, path]);
    expect([s.ruins[0].x, s.ruins[0].y]).toEqual([40 + core.x, 26 + core.y]);
  });

  it('moves the single tiles, and leaves none as none', () => {
    expect([s.walkers[0].prev, s.walkers[0].seen, s.walkers[0].mend]).toEqual([to(30, 3), [to(30, 2)], to(31, 18)]);
    expect([s.raiders[0].prey, s.raiders[1].prey]).toEqual([to(31, 18), -1]);
    expect(s.troops.map((t) => t.standard)).toEqual([to(20, 20), null, -1]);
  });
});

describe('every save kept from earlier builds', () => {
  const files = import.meta.glob<Record<string, unknown>>('../fixtures/{save,main-voyage}-*.json', { eager: true, import: 'default' });

  it.each(Object.entries(files))('%s loads onto the larger map', (_, saved) => {
    const s = load(saved.level as LevelId, saved);
    expect(s.tiles).toHaveLength(MAP_SIZE * MAP_SIZE);
  });
});

describe('a damaged old save', () => {
  const broken = (patch: Record<string, unknown>) => loadGame('balsa', memory({ [slotKey('balsa')]: JSON.stringify({ ...structuredClone(balsa60), ...patch }) }));

  it('does not throw, and is refused or mended as before', () => {
    expect(broken({ troops: [null] }).ok).toBe(true);
    expect(broken({ raiders: [null, { path: 'x' }], ships: 'x', passes: null, wallDamage: 7, ruins: [null] }).ok).toBe(true);
    expect(broken({ entry: undefined })).toEqual({ ok: false, reason: 'corrupt' });
    expect(broken({ walkers: [{ ...balsa60.walkers[0], path: 'x' }] })).toEqual({ ok: false, reason: 'corrupt' });
    expect(broken({ buildings: 'x' })).toEqual({ ok: false, reason: 'corrupt' });
    expect(broken({ tiles: balsa60.tiles.slice(1) })).toEqual({ ok: false, reason: 'corrupt' });
  });
});

describe('the untouched original', () => {
  const text = JSON.stringify(balsa60);
  const key = slotKey('balsa');

  it('is copied aside before the first grown town is written, and never again', () => {
    const mem = memory({ [key]: text });
    const r = loadGame('balsa', mem);
    if (!r.ok) throw new Error(r.reason);
    expect(mem.data[`${key}.before90`]).toBeUndefined();
    saveGame(r.state, mem);
    expect(mem.data[`${key}.before90`]).toBe(text);
    saveGame(r.state, mem);
    expect(mem.data[`${key}.before90`]).toBe(text);
    // another old town over the same slot does not replace the first copy
    mem.data[key] = JSON.stringify({ ...balsa60, funds: 1 });
    saveGame(r.state, mem);
    expect(mem.data[`${key}.before90`]).toBe(text);
  });

  it('is not made for a town already on the larger map', () => {
    const mem = memory();
    const s = createLevel('balsa');
    saveGame(s, mem);
    saveGame(s, mem);
    expect(Object.keys(mem.data).filter((k) => k.endsWith('.before90'))).toEqual([]);
  });

  it('does not stop the save when it cannot be written', () => {
    const mem = memory({ [key]: text });
    const full: Store = { ...mem, setItem: (k, v) => { if (k.endsWith('.before90')) throw new Error('full'); mem.setItem(k, v); } };
    const s = load('balsa', balsa60);
    expect(saveGame(s, full)).toBe(true);
    expect(mem.data[key]).not.toBe(text);
  });
});

describe('a town already on the larger map', () => {
  it('is loaded as it was saved', () => {
    const s = createLevel('fjord');
    s.tiles[0] = T.rock;
    expect(load('fjord', s)).toMatchObject({ tiles: s.tiles, occ: s.occ, entry: s.entry });
  });
});
