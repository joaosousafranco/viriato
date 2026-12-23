import { describe, expect, it } from 'vitest';
import { exposure, outside, wallWatched } from '../../src/sim/exposure';
import { createLevel, levelOf } from '../../src/sim/levels';
import { buildingAt, place } from '../../src/sim/build';
import { KINDS, GameState, MAP_SIZE, T, WALL, idx } from '../../src/sim/types';
import { raidWarning } from '../../src/ui/raidwarn';
import { textOf } from '../../src/ui/strings';
import { beside, town } from './helpers';

/** A town with one house, ringed tight with wall tiles (a tile left out, if asked). */
function ringed(civLevel: 'valley' | 'fjord', leaveOut = -1) {
  const s = civLevel === 'valley' ? town() : createLevel('fjord');
  const h = beside(s, 'house');
  const size = KINDS.house.size;
  const ring: number[] = [];
  for (let x = h.x - 1; x <= h.x + size; x++)
    for (let y = h.y - 1; y <= h.y + size; y++) {
      const inside = x >= h.x && x < h.x + size && y >= h.y && y < h.y + size;
      const corner = (x < h.x || x >= h.x + size) && (y < h.y || y >= h.y + size);
      if (!inside && !corner) ring.push(idx(x, y)); // a road tile in the ring is gated below
    }
  for (const i of ring) {
    if (s.occ[i] === 0) s.occ[i] = WALL;
    else if (!s.gates.includes(i)) s.gates.push(i); // a gated road tile
  }
  if (leaveOut >= 0) {
    s.occ[ring[leaveOut]] = 0;
    s.gates = s.gates.filter((g) => g !== ring[leaveOut]);
  }
  return { s, h, ring };
}
const tower = (s: GameState, x: number, y: number, staffed = true) => {
  s.buildings.push({ id: 9000, kind: 'tower', x, y, staffed } as never);
};

describe('where the town lies open to raiders', () => {
  it('counts a house nobody walled in, and marks the open tile beside it', () => {
    const s = town();
    const h = beside(s, 'house');
    const e = exposure(s);
    expect(e.exposed).toBe(1);
    expect(e.gap).not.toBeNull();
    const gx = e.gap! % MAP_SIZE;
    const gy = Math.floor(e.gap! / MAP_SIZE);
    expect(Math.abs(gx - Math.min(Math.max(gx, h.x), h.x + 1)) + Math.abs(gy - Math.min(Math.max(gy, h.y), h.y + 1))).toBe(1);
  });

  it('finds nothing exposed in an empty valley, and no gap to mark', () => {
    expect(exposure(createLevel('valley'))).toEqual({ exposed: 0, gap: null });
  });

  it('finds the house inside a closed ring (walls and a gate) safe', () => {
    const { s } = ringed('valley');
    expect(s.gates.length).toBeGreaterThan(0);
    expect(exposure(s)).toEqual({ exposed: 0, gap: null });
  });

  it('opens again with one tile missing, and marks that tile', () => {
    const { s, ring } = ringed('valley', 0);
    const e = exposure(s);
    expect(e.exposed).toBe(1);
    expect(e.gap).toBe(ring[0]);
  });

  describe('with two openings in the ring, one north of the house and one south', () => {
    function twoOpenings() {
      const s = createLevel('valley');
      place(s, 'house', 20, 20);
      const h = buildingAt(s, 20, 20)!;
      const size = KINDS.house.size;
      for (let x = h.x - 1; x <= h.x + size; x++)
        for (let y = h.y - 1; y <= h.y + size; y++) {
          const inside = x >= h.x && x < h.x + size && y >= h.y && y < h.y + size;
          const corner = (x < h.x || x >= h.x + size) && (y < h.y || y >= h.y + size);
          if (!inside && !corner) s.occ[idx(x, y)] = WALL;
        }
      const north = idx(h.x, h.y - 1);
      const south = idx(h.x, h.y + size);
      s.occ[north] = 0;
      s.occ[south] = 0;
      return { s, north, south };
    }
    const from = (s: GameState, sides: ('north' | 'south')[], run: () => void) => {
      const lv = levelOf(s);
      const saved = lv.raidFrom;
      lv.raidFrom = sides;
      try {
        run();
      } finally {
        lv.raidFrom = saved;
      }
    };
    it('marks the one nearer a northern entry', () => {
      const { s, north } = twoOpenings();
      from(s, ['north'], () => expect(exposure(s).gap).toBe(north));
    });
    it('marks the one nearer a southern entry', () => {
      const { s, south } = twoOpenings();
      from(s, ['south'], () => expect(exposure(s).gap).toBe(south));
    });
    it('with raiders from both sides, still marks one of them, the same each time', () => {
      const { s, north, south } = twoOpenings();
      from(s, ['north', 'south'], () => {
        const a = exposure(s);
        expect([north, south]).toContain(a.gap);
        expect(exposure(s)).toEqual(a);
        expect(a.exposed).toBe(1);
      });
    });
  });

  it('reports a wall laid afterwards at once, with no tick passing', () => {
    const { s, ring } = ringed('valley', 0);
    const tick = s.tick;
    expect(exposure(s).gap).toBe(ring[0]);
    s.occ[ring[0]] = WALL;
    expect(s.tick).toBe(tick);
    expect(exposure(s)).toEqual({ exposed: 0, gap: null });
  });

  it('treats one lone wall tile as no protection', () => {
    const s = town();
    beside(s, 'house');
    s.occ[idx(20, 20)] = WALL;
    expect(exposure(s).exposed).toBe(1);
  });

  it('counts forest as open and water as shut', () => {
    const { s, h } = ringed('valley', 0);
    // swap the missing tile for forest: still open
    const gap = exposure(s).gap!;
    s.tiles[gap] = T.forest;
    expect(exposure(s).exposed).toBe(1);
    s.tiles[gap] = T.water;
    expect(exposure(s).exposed, `house ${h.id} behind water`).toBe(0);
  });

  it('ignores wells and gardens: raiders do not rob them', () => {
    const s = town();
    beside(s, 'well');
    expect(exposure(s).exposed).toBe(0);
  });

  it('is the same every time it is asked, and changes nothing', () => {
    const { s } = ringed('valley', 1);
    const before = JSON.stringify(s);
    const a = exposure(s);
    expect(exposure(s)).toEqual(a);
    expect(JSON.stringify(s)).toBe(before);
  });
});

describe('a manned tower that covers the wall', () => {
  it('needs a wall or gate tile within its range', () => {
    const s = createLevel('valley');
    s.occ[idx(20, 20)] = WALL;
    tower(s, 18, 20);
    expect(wallWatched(s)).toBe(true);
    s.buildings[s.buildings.length - 1].x = 5;
    expect(wallWatched(s), 'too far').toBe(false);
  });
  it('needs a manned tower', () => {
    const s = createLevel('valley');
    s.occ[idx(20, 20)] = WALL;
    tower(s, 18, 20, false);
    expect(wallWatched(s)).toBe(false);
  });
});

describe('the raid warning tells the truth', () => {
  it.each(['valley', 'fjord'] as const)('%s: one wall tile and one manned tower do not silence it while a house lies open', (lv) => {
    const s = lv === 'valley' ? town() : createLevel('fjord');
    beside(s, 'house');
    s.occ[idx(20, 20)] = WALL;
    tower(s, 18, 20);
    const line = raidWarning(s)!;
    expect(line).toBeTruthy();
    const t = textOf(s.civ);
    expect(line).toContain('1 building');
    expect(line).toContain(t.tools.wall.toLowerCase());
    expect(line).toContain(t.tools.gate.toLowerCase());
    expect(line).toContain(t.tools.tower.toLowerCase());
  });

  it.each(['valley', 'fjord'] as const)('%s: a closed ring without a manned tower still warns, and names the tower', (lv) => {
    const { s } = ringed(lv);
    const line = raidWarning(s)!;
    expect(line).toBeTruthy();
    expect(line).toContain(textOf(s.civ).tools.tower.toLowerCase());
    expect(line).not.toMatch(/\d+ building/);
  });

  it.each(['valley', 'fjord'] as const)('%s: goes quiet only when the ring is closed and two manned towers cover it', (lv) => {
    const { s, ring } = ringed(lv);
    const [x, y] = [ring.map((i) => i % MAP_SIZE)[0] - 2, Math.floor(ring[0] / MAP_SIZE)];
    tower(s, x, y);
    if (lv === 'valley') expect(raidWarning(s), 'one tower is not enough').not.toBeNull(); // fjord starts with a tower of its own
    tower(s, x, y + 2);
    expect(raidWarning(s)).toBeNull();
  });

  it('says how many are open', () => {
    const s = town();
    beside(s, 'house');
    beside(s, 'house', 12);
    expect(raidWarning(s)).toContain('2 buildings');
  });

  it('can still be built against: a wall tile placed in the real game counts', () => {
    const s = town();
    expect(place(s, 'wall', 12, 27)).toBe(true);
  });
});

describe('outside: the tiles raiders can walk on', () => {
  it('reaches the edge tiles and the open tile beside an open house, but not the inside of a ring', () => {
    const open = town();
    const oh = beside(open, 'house');
    const flood = outside(open);
    expect(flood[idx(0, 0)] || flood[idx(0, 1)] || flood[idx(1, 0)]).toBeTruthy();
    expect(flood[idx(oh.x - 1, oh.y)] || flood[idx(oh.x, oh.y - 1)]).toBeTruthy();
    const { s, h } = ringed('valley');
    const f = outside(s);
    expect(f[idx(h.x - 1, h.y)]).toBe(0); // a wall tile itself is not walkable
    expect(f.length).toBe(MAP_SIZE * MAP_SIZE);
  });
});
