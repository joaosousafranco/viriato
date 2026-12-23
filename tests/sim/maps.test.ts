import { describe, expect, it } from 'vitest';
import { canPlace } from '../../src/sim/build';
import { passable } from '../../src/sim/defence';
import { DEFAULT_ENTRY, DEFAULT_RAID_FROM, LEVELS, createLevel, createValley, levelById } from '../../src/sim/levels';
import { neighbours } from '../../src/sim/paths';
import { berthOf } from '../../src/sim/sea';
import { GameState, MAP_SIZE, ROAD, T, idx } from '../../src/sim/types';

const count = (s: GameState, t: number) => s.tiles.filter((v) => v === t).length;

/** Tiles a raider can walk to from the entry road. */
function reach(s: GameState, from = idx(3, 30)): Set<number> {
  const start = from;
  const seen = new Set([start]);
  const queue = [start];
  for (let head = 0; head < queue.length; head++)
    for (const n of neighbours(queue[head])) {
      if (seen.has(n) || !passable(s, n)) continue;
      seen.add(n);
      queue.push(n);
    }
  return seen;
}

/** Chebyshev distance from the end of the entry road to the nearest water. */
function waterAway(s: GameState): number {
  let best = Infinity;
  s.tiles.forEach((t, i) => {
    if (t === T.water) best = Math.min(best, Math.max(Math.abs((i % MAP_SIZE) - 5), Math.abs(Math.floor(i / MAP_SIZE) - 30)));
  });
  return best;
}

/** Places the ground would take the building, whether or not the level offers it yet. */
const spots = (town: GameState, kind: Parameters<typeof canPlace>[1]) => {
  const s: GameState = { ...town, level: 'valley', funds: 1e6, opened: levelById('valley').steps!.flatMap((x) => x.kinds), archesEarned: 9 };
  let n = 0;
  for (let y = 0; y < MAP_SIZE; y++) for (let x = 0; x < MAP_SIZE; x++) if (canPlace(s, kind, x, y) === null) n++;
  return n;
};

const inward = { west: [1, 0], east: [-1, 0], north: [0, 1], south: [0, -1] } as const;

describe.each(LEVELS.map((l) => l.id))('the map of %s', (id) => {
  const s = createLevel(id);
  const level = LEVELS.find((l) => l.id === id)!;
  const at = level.entry ?? DEFAULT_ENTRY;
  const [dx, dy] = inward[at.side];

  it('is the same every time', () => {
    expect(createLevel(id)).toEqual(createLevel(id));
    expect(s.tiles.length).toBe(MAP_SIZE * MAP_SIZE);
  });

  it('has a road in from its edge with open ground to build the first streets', () => {
    expect(s.entry).toEqual({ x: at.x, y: at.y });
    for (let i = 0; i < 6; i++) expect(s.occ[idx(at.x + dx * i, at.y + dy * i)]).toBe(ROAD);
    // a patch of meadow about the end of the road, nine tiles wide at least
    for (let i = 4; i <= 14; i++)
      for (let k = -4; k <= 4; k++) expect(s.tiles[idx(at.x + dx * i - dy * k, at.y + dy * i + dx * k)], `${i},${k}`).toBe(T.grass);
  });

  it('lets raiders walk to the town from every edge they may come from', () => {
    const open = reach(s, idx(at.x + dx * 3, at.y + dy * 3));
    const edge = (side: string) =>
      Array.from({ length: MAP_SIZE }, (_, k) => idx(side === 'west' ? 0 : side === 'east' ? MAP_SIZE - 1 : k, side === 'north' ? 0 : side === 'south' ? MAP_SIZE - 1 : k)).filter((i) => open.has(i)).length;
    for (const side of level.raidFrom ?? DEFAULT_RAID_FROM) expect(edge(side), side).toBeGreaterThan(8);
  });

  it('has ground for every kind of food and workshop material', () => {
    for (const kind of ['farm', 'olivegrove', 'vineyard', 'fishery', 'lumberyard', 'mine', 'claypit', 'pigfarm', 'reservoir'] as const)
      expect(spots(s, kind), kind).toBeGreaterThan(0);
  });
});

describe('what sets the maps apart', () => {
  const valley = createValley();
  const estuary = createLevel('estuary');
  const plain = createLevel('plain');
  const mountain = createLevel('mountain');

  it('gives the estuary much more water and less farmland than the valley', () => {
    expect(count(estuary, T.water)).toBeGreaterThan(count(valley, T.water) * 1.8);
    expect(count(estuary, T.fertile)).toBeLessThan(count(valley, T.fertile) * 0.7);
    expect(spots(estuary, 'fishery')).toBeGreaterThan(40);
  });

  it('gives the dry plain broad fields but water only at distant springs, so baths need an aqueduct', () => {
    expect(count(plain, T.water)).toBeLessThan(count(valley, T.water) * 0.5);
    expect(count(plain, T.fertile)).toBeGreaterThan(count(valley, T.fertile));
    expect(waterAway(plain)).toBeGreaterThan(18);
  });

  it('gives the mountain hold rock all round and little farmland', () => {
    expect(count(mountain, T.rock)).toBeGreaterThan(count(valley, T.rock) * 2);
    expect(count(mountain, T.fertile)).toBeLessThan(count(valley, T.fertile) * 0.6);
  });

  it('closes the mountain town in behind two ridges with narrow passes a wall can shut', () => {
    for (const y of [13, 47]) {
      const open = Array.from({ length: 40 }, (_, x) => idx(x, y)).filter((i) => passable(mountain, i)).length;
      expect(open).toBeGreaterThan(0);
      expect(open).toBeLessThan(14);
    }
  });
});

/** FNV-1a (32 bit) over the tiles as text: pure TypeScript, so no Node typings are needed. */
function fnv(tiles: number[]): string {
  let h = 0x811c9dc5;
  for (const c of tiles.join(',')) h = Math.imul(h ^ c.charCodeAt(0), 0x01000193) >>> 0;
  return h.toString(16).padStart(8, '0');
}

describe('existing maps are unchanged', () => {
  // captured at a1a797c, before the map toolkit refactor: new games on these levels must keep their land tile for tile
  const GOLDEN: Record<string, string> = { valley: '812402ef', estuary: 'b802b5a7', plain: 'c72af7af', mountain: 'a1b3282f' };
  // the later levels, captured when each was added
  Object.assign(GOLDEN, { mirobriga: '0d4f34e0', balsa: '6d1ce893', vipasca: '403e8609', aeminium: 'cf62c499', bracara: 'db1f67e5', emerita: 'b7cf4e91' });
  for (const level of LEVELS.filter((l) => l.id in GOLDEN))
    it(`${level.id} is tile for tile what it was`, () => {
      const tiles = level.tiles();
      expect(tiles.length).toBe(MAP_SIZE * MAP_SIZE);
      expect(fnv(tiles)).toBe(GOLDEN[level.id]);
    });
});

describe('Mirobriga', () => {
  const s = createLevel('mirobriga');

  it('is a hill town with the sea to the west, a road in from the south and raiders from the north and east', () => {
    expect(LEVELS.find((l) => l.id === 'mirobriga')!.entry).toEqual({ x: 36, y: 59, side: 'south' });
    expect(LEVELS.find((l) => l.id === 'mirobriga')!.raidFrom).toEqual(['north', 'east']);
    // water along the whole western edge, but nowhere near the road in
    for (let y = 0; y < MAP_SIZE; y++) expect(s.tiles[idx(0, y)], `x=0,y=${y}`).toBe(T.water);
    expect(count(s, T.water)).toBeGreaterThan(count(createValley(), T.water) * 0.8);
  });

  it('has a harbour: docks have somewhere to stand and ships a way in from the edge of the map', () => {
    const spotsFor = spots({ ...s, level: 'mirobriga' }, 'dock');
    expect(spotsFor).toBeGreaterThan(10);
    let berths = 0;
    for (let y = 0; y < MAP_SIZE; y++) for (let x = 0; x < MAP_SIZE; x++) if (canPlace({ ...s, funds: 1e6 }, 'dock', x, y) === null && berthOf(s, { x, y })) berths++;
    expect(berths).toBeGreaterThan(10);
  });

  it('has hills of rock for the sanctuary and ground for a mine-less, farming town', () => {
    expect(count(s, T.rock)).toBeGreaterThan(40);
    expect(count(s, T.fertile)).toBeGreaterThan(count(createLevel('estuary'), T.fertile));
  });
});

describe('Balsa', () => {
  const s = createLevel('balsa');
  const level = LEVELS.find((l) => l.id === 'balsa')!;

  it('comes in from the north, with the sea along the whole southern edge and raiders from the east and west', () => {
    expect(level.entry).toEqual({ x: 30, y: 0, side: 'north' });
    expect(level.raidFrom).toEqual(['east', 'west']);
    for (let x = 0; x < MAP_SIZE; x++) expect(s.tiles[idx(x, MAP_SIZE - 1)], `x=${x}`).toBe(T.water);
  });

  it('is a lagoon coast: a lot of water, some marsh pools, and only a narrow band of farmland', () => {
    expect(count(s, T.water)).toBeGreaterThan(count(createLevel('mirobriga'), T.water));
    expect(count(s, T.fertile)).toBeGreaterThan(80);
    expect(count(s, T.fertile)).toBeLessThan(count(createValley(), T.fertile));
    // the farmland keeps to the band between the hills and the marsh
    const rows = s.tiles.flatMap((t, i) => (t === T.fertile ? [Math.floor(i / MAP_SIZE)] : []));
    expect(Math.min(...rows)).toBeGreaterThanOrEqual(19);
    expect(Math.max(...rows)).toBeLessThanOrEqual(32);
  });

  it('has quays on the lagoon with a sailing way in from the edge of the map', () => {
    let berths = 0;
    for (let y = 0; y < MAP_SIZE; y++) for (let x = 0; x < MAP_SIZE; x++) if (canPlace({ ...s, funds: 1e6 }, 'dock', x, y) === null && berthOf(s, { x, y })) berths++;
    expect(berths).toBeGreaterThan(10);
  });
});

describe('Vipasca', () => {
  const s = createLevel('vipasca');

  it('is dry, rocky hills: little water, a lot of rock for mines, and only patches of farmland', () => {
    expect(count(s, T.water)).toBeLessThan(count(createValley(), T.water) * 0.25);
    expect(count(s, T.rock)).toBeGreaterThan(count(createValley(), T.rock) * 2);
    expect(count(s, T.fertile)).toBeGreaterThan(60);
    // passes level 'valley' so canPlace judges only the ground, not Vipasca's own list of available buildings
    expect(spots({ ...s, level: 'valley' } as GameState, 'mine')).toBeGreaterThan(20);
  });

  it('is shut off to the east by a ridge with three narrow passes a wall can close', () => {
    // down the column of the crest, the walkable stretches are the passes
    const open = Array.from({ length: MAP_SIZE }, (_, y) => passable(s, idx(Math.round(43 + 1.8 * Math.sin(y / 6.5)), y)));
    const passes: [number, number][] = [];
    open.forEach((ok, y) => {
      if (!ok) return;
      if (passes.length && passes[passes.length - 1][1] === y - 1) passes[passes.length - 1][1] = y;
      else passes.push([y, y]);
    });
    expect(passes.length).toBe(3);
    for (const [a, b] of passes) expect(b - a + 1).toBeLessThan(10);
  });
});
