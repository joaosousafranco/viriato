import { describe, expect, it } from 'vitest';
import { spawnRaid, stepDefence } from '../../src/sim/defence';
import { exposure, outside, wallWatched } from '../../src/sim/exposure';
import { createLevel } from '../../src/sim/levels';
import { step } from '../../src/sim/step';
import { GameState, KINDS, MAP_SIZE, ROAD, T, WALL, idx } from '../../src/sim/types';
import { raidTip, raidWarning } from '../../src/ui/raidwarn';
import { S, textOf } from '../../src/ui/strings';
import { beside, town } from './helpers';

/** A house with a ring of wall tiles round it (a gate where a road tile is), one tile left out if asked, or the left-out tile made forest. */
function ringed(level: 'valley' | 'fjord', leaveOut = -1, as: 'open' | 'forest' = 'open') {
  const s = level === 'valley' ? town() : createLevel('fjord');
  const h = beside(s, 'house');
  const n = KINDS.house.size;
  const ring: number[] = [];
  for (let x = h.x - 1; x <= h.x + n; x++)
    for (let y = h.y - 1; y <= h.y + n; y++) {
      const inside = x >= h.x && x < h.x + n && y >= h.y && y < h.y + n;
      const corner = (x < h.x || x >= h.x + n) && (y < h.y || y >= h.y + n);
      if (!inside && !corner) ring.push(idx(x, y));
    }
  for (const i of ring) {
    if (s.occ[i] === 0) s.occ[i] = WALL;
    else if (!s.gates.includes(i)) s.gates.push(i);
  }
  if (leaveOut >= 0) {
    const i = ring[leaveOut];
    s.occ[i] = 0;
    s.gates = s.gates.filter((g) => g !== i);
    if (as === 'forest') s.tiles[i] = T.forest;
  }
  return { s, h, ring };
}

interface Outcome {
  /** the first building a raider walked up to or robbed, in ticks; null if none before the end */
  sackedAt: number | null;
  /** the first time a wall or gate tile fell */
  breachedAt: number | null;
  /** a raider stood on a tile the opening flood had marked as inside, before the first breach */
  trespassed: boolean;
  /** what the warning's scan said at the tick the first wall tile fell */
  exposedAtBreach: number | null;
}

/** Send a band of 4 at the town through stepDefence alone and watch what it does. */
function raid(s: GameState, ticks = 2500): Outcome {
  s.nextRaid = Infinity;
  const inside = outside(s).map((v) => (v ? 0 : 1));
  const barriers = () => s.gates.length + s.occ.filter((o) => o === WALL).length;
  const first = barriers();
  spawnRaid(s, 4);
  const out: Outcome = { sackedAt: null, breachedAt: null, trespassed: false, exposedAtBreach: null };
  for (let t = 1; t <= ticks; t++) {
    s.tick++;
    stepDefence(s);
    if (out.breachedAt === null && barriers() < first) {
      out.breachedAt = t;
      out.exposedAtBreach = exposure(s).exposed;
    }
    if (out.breachedAt === null)
      for (const r of s.raiders) if (inside[idx(Math.round(r.x), Math.round(r.y))] === 1 && r.prey !== -2) out.trespassed = true;
    if (out.sackedAt === null && s.ruins.some((u) => u.kind !== 'wall')) out.sackedAt = t;
    if (out.sackedAt !== null) break;
  }
  return out;
}

describe('the warning agrees with where raiders really go (defence.ts)', () => {
  it.each(['valley', 'fjord'] as const)('%s: exposure says open -> a band sacks the house', (lv) => {
    const s = lv === 'valley' ? town() : createLevel('fjord');
    beside(s, 'house');
    expect(exposure(s).exposed).toBe(1);
    const o = raid(s);
    expect(o.sackedAt).not.toBeNull();
    expect(o.breachedAt).toBeNull();
  });

  it.each(['valley', 'fjord'] as const)('%s: exposure says none -> no raider reaches the house until a wall tile falls', (lv) => {
    const { s } = ringed(lv);
    expect(exposure(s).exposed).toBe(0);
    const o = raid(s);
    expect(o.trespassed).toBe(false);
    expect(o.breachedAt, 'the band does break through in the end').not.toBeNull();
    if (o.sackedAt !== null) expect(o.sackedAt).toBeGreaterThan(o.breachedAt!);
    expect(o.exposedAtBreach, 'the moment a wall tile falls the warning says the house is open').toBeGreaterThan(0);
  });

  it('a gap of one open tile: exposure says open, and the band goes in through it before any wall falls', () => {
    const { s, ring } = ringed('valley', 3);
    const e = exposure(s);
    expect(e.exposed).toBe(1);
    expect(e.gap).toBe(ring[3]);
    const o = raid(s);
    expect(o.sackedAt).not.toBeNull();
    expect(o.breachedAt).toBeNull();
  });

  it('a gap that is forest counts as open, and raiders do walk through it', () => {
    const { s, ring } = ringed('valley', 3, 'forest');
    expect(exposure(s).exposed).toBe(1);
    expect(raidWarning(s)).toMatch(/1 building/);
    const o = raid(s);
    expect(o.sackedAt).not.toBeNull();
    expect(o.breachedAt).toBeNull();
    expect(s.tiles[ring[3]]).toBe(T.forest);
  });

  it('a gate closes the ring: swap one wall tile for a gate and nothing is exposed; remove the gate and it opens', () => {
    const { s, ring } = ringed('valley');
    const w = ring.find((i) => s.occ[i] === WALL)!;
    s.occ[w] = 0;
    expect(exposure(s).exposed).toBe(1);
    s.occ[w] = ROAD; // a gate stands on a road tile
    s.gates.push(w);
    expect(exposure(s)).toEqual({ exposed: 0, gap: null });
    s.gates = s.gates.filter((g) => g !== w);
    s.occ[w] = 0;
    expect(exposure(s).exposed).toBe(1);
  });

  it('a band meeting a gate-only ring attacks the gate and does not pass it', () => {
    const { s } = ringed('valley');
    const o = raid(s, 400);
    expect(o.trespassed).toBe(false);
  });

  it('a raider made by the raid warning scan or by stepping changes nothing about the warning itself (read only)', () => {
    const { s } = ringed('valley', 2);
    const before = JSON.stringify(s);
    raidWarning(s);
    raidTip(s, true);
    expect(JSON.stringify(s)).toBe(before);
  });

  it('is a pure function of the layout: stepping a quiet town leaves the warning as it was', () => {
    const { s } = ringed('valley', 2);
    s.nextRaid = Infinity;
    const line = raidWarning(s);
    for (let i = 0; i < 30; i++) step(s);
    expect(raidWarning(s)).toBe(line);
  });

  it('raiders from the side the level allows: a house walled off on the north and south only is exposed, from the east or west it is not asked', () => {
    // the valley lets raiders in from north and south; a tile row walled across the whole map shuts both
    const s = town();
    beside(s, 'house');
    for (let x = 0; x < MAP_SIZE; x++) s.occ[idx(x, 1)] = WALL;
    for (let x = 0; x < MAP_SIZE; x++) s.occ[idx(x, MAP_SIZE - 2)] = WALL;
    expect(exposure(s).exposed).toBe(0);
  });
});

describe('when the standing warning goes quiet', () => {
  const tower = (s: GameState, x: number, y: number, staffed = true, kind: 'tower' | 'fort' = 'tower') => {
    s.buildings.push({ id: s.nextId++, kind, x, y, staffed } as never);
  };

  it('a closed ring with the tower out of range keeps the warning and names the tower', () => {
    const { s, ring } = ringed('valley');
    tower(s, (ring[0] % MAP_SIZE) + 20, Math.floor(ring[0] / MAP_SIZE) + 20);
    expect(wallWatched(s)).toBe(false);
    const line = raidWarning(s)!;
    // the ring has a gate, and no tower has it in range: the gate is named, with the tower as the remedy
    expect(line).toContain(textOf(s.civ).tools.gate.toLowerCase());
    expect(line).toContain(textOf(s.civ).tools.tower.toLowerCase());
    expect(line).toMatch(/unwatched/);
  });

  it('an unmanned tower in range does not count; a manned one does', () => {
    const { s, ring } = ringed('valley');
    const x = (ring[0] % MAP_SIZE) - 2;
    const y = Math.floor(ring[0] / MAP_SIZE);
    tower(s, x, y, false);
    tower(s, x, y + 2);
    expect(raidWarning(s)).not.toBeNull();
    s.buildings[s.buildings.length - 2].staffed = true;
    expect(raidWarning(s)).toBeNull();
  });

  it('a manned fort covers the ring from further than a tower can', () => {
    const { s, ring } = ringed('valley');
    // far enough that only a fort reaches: walk a tower away from the whole barrier until a tower no longer covers it
    const y = Math.floor(ring[0] / MAP_SIZE);
    let x = ring.reduce((m, i) => Math.min(m, i % MAP_SIZE), MAP_SIZE) - 2;
    tower(s, x + 2, y + 2, true, 'tower'); // the second watcher, always in reach
    tower(s, x, y, true, 'tower');
    while (wallWatched(s)) s.buildings[s.buildings.length - 1].x = --x;
    expect(wallWatched(s), 'out of a tower\'s reach').toBe(false);
    s.buildings[s.buildings.length - 1].x = x + 1; // one step back is the last place a tower covers
    expect(wallWatched(s)).toBe(true);
    s.buildings[s.buildings.length - 1].x = x;
    s.buildings[s.buildings.length - 1].kind = 'fort';
    expect(wallWatched(s), 'a fort reaches further than a tower').toBe(true);
    expect(raidWarning(s)).toBeNull();
  });

  it('a tower in range of a gate alone counts', () => {
    const s = town();
    const h = beside(s, 'house');
    const g = idx(h.x - 1, h.y);
    s.gates.push(g);
    tower(s, h.x - 3, h.y);
    tower(s, h.x - 3, h.y + 2);
    expect(wallWatched(s)).toBe(true);
  });

  it('an open town with a manned tower and a wall is still warned, even though wallWatched is true', () => {
    const s = town();
    beside(s, 'house');
    s.occ[idx(10, 10)] = WALL;
    tower(s, 10, 12);
    expect(wallWatched(s)).toBe(true);
    expect(raidWarning(s)).toMatch(/1 building/);
  });
});

describe('the words follow the civilization (Rome and Norse)', () => {
  it.each(['valley', 'fjord'] as const)('%s: the open line names that civilization\'s wall, gate and tower', (lv) => {
    const s = lv === 'valley' ? town() : createLevel('fjord');
    beside(s, 'house');
    const t = textOf(s.civ);
    const line = raidWarning(s)!;
    for (const w of [t.tools.wall, t.tools.gate, t.tools.tower]) expect(line.toLowerCase()).toContain(w.toLowerCase());
  });

  it('Rome and the Norse really do use different words for them', () => {
    const r = textOf('rome').tools;
    const n = textOf('norse').tools;
    expect([r.wall, r.gate, r.tower]).not.toEqual([n.wall, n.gate, n.tower]);
  });

  it('the first-day line, before any wall, names the wall and tower; singular and plural of buildings read well', () => {
    const s = town();
    expect(raidWarning(s)).toBe(S.advisorLines.raidStanding(textOf(s.civ).tools.wall, textOf(s.civ).tools.tower));
    beside(s, 'house');
    expect(raidWarning(s)).toMatch(/\b1 building\b(?!s)/);
    beside(s, 'house', 12);
    expect(raidWarning(s)).toMatch(/\b2 buildings\b/);
  });
});

describe('the warning never changes how a raid goes', () => {
  it('the same open town raided with and without asking for the warning ends the same', () => {
    const run = (ask: boolean) => {
      const s = town();
      beside(s, 'house');
      s.occ[idx(20, 20)] = WALL;
      s.nextRaid = Infinity;
      spawnRaid(s, 4);
      for (let t = 0; t < 1500; t++) {
        s.tick++;
        if (ask && t % 25 === 0) { raidWarning(s); exposure(s); }
        stepDefence(s);
      }
      return JSON.stringify([s.raiders, s.ruins, s.raidersSlain, s.buildings.length, s.ratings.peace]);
    };
    expect(run(true)).toBe(run(false));
  }, 30000);
});
