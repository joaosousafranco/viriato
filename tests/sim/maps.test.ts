import { describe, expect, it } from 'vitest';
import { canPlace } from '../../src/sim/build';
import { passable } from '../../src/sim/defence';
import { DEFAULT_RAID_FROM, LEVELS, coreOf, createLevel, createValley, entryAt, entryRoad, levelById } from '../../src/sim/levels';
import { neighbours } from '../../src/sim/paths';
import { berthOf } from '../../src/sim/sea';
import { CORE_SIZE, GameState, MAP_SIZE, ROAD, T, idx } from '../../src/sim/types';

/** The same count over the level's own land, which is what gives each its character. */
const own = (s: GameState, t: number) => coreCrop(s, s.level).filter((v) => v === t).length;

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
  const at = entryAt(level);
  const [dx, dy] = inward[at.side];
  const road = entryRoad(level);
  /** Where the road reaches the town's own land: five tiles short of its end. */
  const start = { x: road[road.length - 6] % MAP_SIZE, y: Math.floor(road[road.length - 6] / MAP_SIZE) };

  it('is the same every time', () => {
    expect(createLevel(id)).toEqual(createLevel(id));
    expect(s.tiles.length).toBe(MAP_SIZE * MAP_SIZE);
  });

  it('has a road in from its edge with open ground to build the first streets', () => {
    expect(s.entry).toEqual({ x: at.x, y: at.y });
    for (const i of road) expect(s.occ[i]).toBe(ROAD);
    // a patch of meadow about the end of the road, nine tiles wide at least
    for (let i = 4; i <= 14; i++)
      for (let k = -4; k <= 4; k++) expect(s.tiles[idx(start.x + dx * i - dy * k, start.y + dy * i + dx * k)], `${i},${k}`).toBe(T.grass);
  });

  it('lets raiders walk to the town from every edge they may come from', () => {
    const open = reach(s, idx(at.x + dx * 3, at.y + dy * 3));
    const edge = (side: string) =>
      Array.from({ length: MAP_SIZE }, (_, k) => idx(side === 'west' ? 0 : side === 'east' ? MAP_SIZE - 1 : k, side === 'north' ? 0 : side === 'south' ? MAP_SIZE - 1 : k)).filter((i) => open.has(i)).length;
    for (const side of level.raidFrom ?? DEFAULT_RAID_FROM) expect(edge(side), side).toBeGreaterThan(8);
  });

  it('brings no band down on new ground that is cut off from the town', () => {
    const open = reach(s, road.at(-1)!);
    const core = coreOf(level);
    for (const side of level.raidFrom ?? DEFAULT_RAID_FROM) {
      const edge = (c: number) => ({ x: side === 'west' ? 0 : side === 'east' ? MAP_SIZE - 1 : c, y: side === 'north' ? 0 : side === 'south' ? MAP_SIZE - 1 : c });
      // a band looks along its edge from one of these places for the first open tile (see `spawnRaid`)
      for (let start = 4; start < 26; start++) {
        let k = 0;
        while (k < MAP_SIZE && !passable(s, idx(edge((start + k) % MAP_SIZE).x, edge((start + k) % MAP_SIZE).y))) k++;
        const { x, y } = edge((start + k) % MAP_SIZE);
        const old = x >= core.x && y >= core.y && x < core.x + CORE_SIZE && y < core.y + CORE_SIZE;
        if (!old) expect(open.has(idx(x, y)), `${side} ${x},${y}`).toBe(true);
      }
    }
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
    expect(own(estuary, T.water)).toBeGreaterThan(own(valley, T.water) * 1.8);
    expect(own(estuary, T.fertile)).toBeLessThan(own(valley, T.fertile) * 0.7);
    expect(spots(estuary, 'fishery')).toBeGreaterThan(40);
  });

  it('gives the dry plain broad fields but water only at distant springs, so baths need an aqueduct', () => {
    expect(own(plain, T.water)).toBeLessThan(own(valley, T.water) * 0.5);
    expect(own(plain, T.fertile)).toBeGreaterThan(own(valley, T.fertile));
    expect(waterAway(plain)).toBeGreaterThan(18);
  });

  it('gives the mountain hold rock all round and little farmland', () => {
    expect(own(mountain, T.rock)).toBeGreaterThan(own(valley, T.rock) * 2);
    expect(own(mountain, T.fertile)).toBeLessThan(own(valley, T.fertile) * 0.6);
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

/** The old 60 by 60 land of a level, cut out of the larger map. */
const coreCrop = (s: GameState, id: GameState['level']): number[] => {
  const core = coreOf(levelById(id));
  return Array.from({ length: CORE_SIZE * CORE_SIZE }, (_, i) => s.tiles[idx((i % CORE_SIZE) + core.x, Math.floor(i / CORE_SIZE) + core.y)]);
};

describe('existing maps are unchanged', () => {
  // captured at a1a797c (the first four), when each was added (the next six) and at c9fb645, the last commit of the 60 by 60 map (the rest)
  const GOLDEN: Record<string, string> = {
    valley: '812402ef', estuary: 'b802b5a7', plain: 'c72af7af', mountain: 'a1b3282f', mirobriga: '0d4f34e0', balsa: '6d1ce893',
    vipasca: '403e8609', aeminium: 'cf62c499', bracara: 'db1f67e5', emerita: 'b7cf4e91', palatium: 'f555ae46', tusculum: '83136f93',
    veii: 'b13ba7ec', capua: 'f96ed394', bovianum: '330dd55a', tarentum: 'ce5e05e3', syracusae: '714bbffe', canusium: '67822d1a',
    aquileia: 'b7e95894', roma: '49d3e581', fjord: '44f1ebe4', ribe: 'ca0ceff3', kaupang: 'cff074f9', hedeby: 'b86e64a4',
    birka: '06ecc0d9', dyflin: '48b24286', jorvik: '37d8b4a0', tagus: '657f1ae8', qabtil: '2be85092', brattahlid: '014c3eb9',
  };
  it('covers every level', () => expect(Object.keys(GOLDEN).sort()).toEqual(LEVELS.map((l) => l.id).sort()));
  for (const level of LEVELS)
    it(`${level.id} keeps its old land tile for tile`, () => {
      expect(fnv(coreCrop(createLevel(level.id), level.id))).toBe(GOLDEN[level.id]);
    });
});

describe('the new land round the old', () => {
  it('is 90 by 90', () => expect([MAP_SIZE, CORE_SIZE]).toEqual([90, 60]));

  for (const level of LEVELS)
    it(`${level.id} has room to build and farm there`, () => {
      const s = createLevel(level.id);
      const core = coreOf(level);
      const rim = s.tiles.filter((_, i) => {
        const x = (i % MAP_SIZE) - core.x;
        const y = Math.floor(i / MAP_SIZE) - core.y;
        return x < 0 || y < 0 || x >= CORE_SIZE || y >= CORE_SIZE;
      });
      const share = (...kinds: number[]) => rim.filter((t) => kinds.includes(t)).length / rim.length;
      const hard = level.id === 'mountain' || level.id === 'brattahlid';
      expect(share(T.grass, T.fertile)).toBeGreaterThanOrEqual(hard ? 0.25 : 0.4);
      expect(share(T.fertile)).toBeGreaterThanOrEqual(hard ? 0.01 : 0.04);
    });
});

describe('Mirobriga', () => {
  const s = createLevel('mirobriga');

  it('is a hill town with the sea to the west, a road in from the south and raiders from the north and east', () => {
    expect(LEVELS.find((l) => l.id === 'mirobriga')!.entry).toEqual({ x: 36, y: 59, side: 'south' });
    expect(LEVELS.find((l) => l.id === 'mirobriga')!.raidFrom).toEqual(['north', 'east']);
    // water along the whole western edge, but nowhere near the road in
    for (let y = 0; y < MAP_SIZE; y++) expect(s.tiles[idx(0, y)], `x=0,y=${y}`).toBe(T.water);
    expect(own(s, T.water)).toBeGreaterThan(own(createValley(), T.water) * 0.8);
  });

  it('has a harbour: docks have somewhere to stand and ships a way in from the edge of the map', () => {
    const spotsFor = spots({ ...s, level: 'mirobriga' }, 'dock');
    expect(spotsFor).toBeGreaterThan(10);
    let berths = 0;
    for (let y = 0; y < MAP_SIZE; y++) for (let x = 0; x < MAP_SIZE; x++) if (canPlace({ ...s, funds: 1e6 }, 'dock', x, y) === null && berthOf(s, { x, y })) berths++;
    expect(berths).toBeGreaterThan(10);
  });

  it('has hills of rock for the sanctuary and ground for a mine-less, farming town', () => {
    expect(own(s, T.rock)).toBeGreaterThan(40);
    expect(own(s, T.fertile)).toBeGreaterThan(own(createLevel('estuary'), T.fertile));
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
    expect(own(s, T.water)).toBeGreaterThan(own(createLevel('mirobriga'), T.water));
    expect(own(s, T.fertile)).toBeGreaterThan(80);
    expect(own(s, T.fertile)).toBeLessThan(own(createValley(), T.fertile));
    // the farmland keeps to the band between the hills and the marsh
    const rows = coreCrop(s, 'balsa').flatMap((t, i) => (t === T.fertile ? [Math.floor(i / CORE_SIZE)] : []));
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
    expect(own(s, T.water)).toBeLessThan(own(createValley(), T.water) * 0.25);
    expect(own(s, T.rock)).toBeGreaterThan(own(createValley(), T.rock) * 2);
    expect(own(s, T.fertile)).toBeGreaterThan(60);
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
