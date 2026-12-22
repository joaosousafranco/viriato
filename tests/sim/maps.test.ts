import { describe, expect, it } from 'vitest';
import { canPlace } from '../../src/sim/build';
import { passable } from '../../src/sim/defence';
import { LEVELS, createLevel } from '../../src/sim/levels';
import { neighbours } from '../../src/sim/paths';
import { GameState, MAP_SIZE, ROAD, T, idx } from '../../src/sim/types';

const count = (s: GameState, t: number) => s.tiles.filter((v) => v === t).length;

/** Tiles a raider can walk to from the entry road. */
function reach(s: GameState): Set<number> {
  const start = idx(3, 30);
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
  const s: GameState = { ...town, level: 'valley', funds: 1e6 };
  let n = 0;
  for (let y = 0; y < MAP_SIZE; y++) for (let x = 0; x < MAP_SIZE; x++) if (canPlace(s, kind, x, y) === null) n++;
  return n;
};

describe.each(LEVELS.map((l) => l.id))('the map of %s', (id) => {
  const s = createLevel(id);

  it('is the same every time', () => {
    expect(createLevel(id)).toEqual(createLevel(id));
    expect(s.tiles.length).toBe(MAP_SIZE * MAP_SIZE);
  });

  it('has a road in from the western edge with open ground to build the first streets', () => {
    expect(s.entry).toEqual({ x: 0, y: 30 });
    for (let x = 0; x < 6; x++) expect(s.occ[idx(x, 30)]).toBe(ROAD);
    for (let y = 26; y <= 34; y++) for (let x = 0; x <= 18; x++) expect(s.tiles[idx(x, y)]).toBe(T.grass);
  });

  it('lets raiders walk to the town from both the northern and the southern edge', () => {
    const open = reach(s);
    const edge = (y: number) => Array.from({ length: MAP_SIZE }, (_, x) => idx(x, y)).filter((i) => open.has(i)).length;
    expect(edge(0)).toBeGreaterThan(8);
    expect(edge(MAP_SIZE - 1)).toBeGreaterThan(8);
  });

  it('has ground for every kind of food and workshop material', () => {
    for (const kind of ['farm', 'olivegrove', 'vineyard', 'fishery', 'lumberyard', 'mine', 'claypit', 'pigfarm', 'reservoir'] as const)
      expect(spots(s, kind), kind).toBeGreaterThan(0);
  });
});

describe('what sets the maps apart', () => {
  const valley = createLevel('valley');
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
  for (const level of LEVELS)
    it(`${level.id} is tile for tile what it was`, () => {
      const tiles = level.tiles();
      expect(tiles.length).toBe(MAP_SIZE * MAP_SIZE);
      expect(fnv(tiles)).toBe(GOLDEN[level.id]);
    });
});
