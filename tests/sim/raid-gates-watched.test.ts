import { describe, expect, it } from 'vitest';
import { TOWER_RANGE } from '../../src/sim/defence';
import { exposure, unwatchedGates, wallWatched, warningTile } from '../../src/sim/exposure';
import { createLevel } from '../../src/sim/levels';
import { GameState, MAP_SIZE } from '../../src/sim/types';
import { raidWarning } from '../../src/ui/raidwarn';
import { textOf } from '../../src/ui/strings';
import { beside, houses, town } from './helpers';
import { ringTown } from './ring';

const tower = (s: GameState, x: number, y: number, staffed = true) => s.buildings.push({ id: s.nextId++, kind: 'tower', x, y, staffed } as never);
const at = (i: number) => ({ x: i % MAP_SIZE, y: Math.floor(i / MAP_SIZE) });

/** A long walled town: a gate at each end of the road, further apart than one tower reaches. */
function walled(level: 'valley' | 'fjord' = 'valley') {
  const s = level === 'valley' ? town() : createLevel('fjord');
  if (level === 'valley') houses(s, 16);
  else {
    for (let i = 0; i < 16; i++) beside(s, 'house');
  }
  const ring = ringTown(s);
  expect(exposure(s).exposed, 'the ring is closed').toBe(0);
  expect(ring.gates.length).toBe(2);
  const [a, b] = ring.gates;
  expect(Math.abs(at(a).x - at(b).x), 'one tower cannot reach both gates').toBeGreaterThan(2 * TOWER_RANGE);
  return { s, a, b };
}

describe('a gate no manned tower covers keeps the raid warning up', () => {
  it('towers near the walls but not the gates leave both gates unwatched', () => {
    const { s, a, b } = walled();
    tower(s, at(a).x + 2, at(a).y - 2 * TOWER_RANGE); // manned, but out of reach of either gate
    expect(unwatchedGates(s).sort()).toEqual([a, b].sort());
    expect(wallWatched(s)).toBe(false);
  });

  it('a manned tower at one gate leaves the other unwatched, names it and is not "watched"', () => {
    const { s, a, b } = walled();
    tower(s, at(a).x + 2, at(a).y - 3);
    expect(unwatchedGates(s)).toEqual([b]);
    expect(wallWatched(s)).toBe(false);
    expect(warningTile(s)).toBe(b);
    const line = raidWarning(s)!;
    expect(line).toMatch(/^The (north|south|east|west) gate is unwatched: man a watchtower near it\.$/);
  });

  it('the direction is where the gate lies from the middle of the town', () => {
    const { s, a, b } = walled();
    tower(s, at(a).x + 2, at(a).y - 3);
    const east = at(b).x > at(a).x;
    expect(raidWarning(s)).toContain(east ? 'east gate' : 'west gate');
  });

  it('an unmanned tower does not count', () => {
    const { s, a, b } = walled();
    tower(s, at(a).x + 2, at(a).y - 3, false);
    tower(s, at(b).x - 2, at(b).y - 3, false);
    expect(unwatchedGates(s).length).toBe(2);
    expect(raidWarning(s)).toMatch(/gates are unwatched|gate is unwatched/);
  });

  it('with two unwatched, the line names one and counts the other', () => {
    const { s } = walled();
    expect(raidWarning(s)).toMatch(/gate is unwatched: man a watchtower near it\. 1 more gate is unwatched too\.$/);
  });

  it('a manned tower at each gate quiets the warning, and wallWatched is true', () => {
    const { s, a, b } = walled();
    tower(s, at(a).x + 2, at(a).y - 3);
    tower(s, at(b).x - 2, at(b).y - 3);
    expect(unwatchedGates(s)).toEqual([]);
    expect(wallWatched(s)).toBe(true);
    expect(raidWarning(s)).toBeNull();
    expect(warningTile(s)).toBeNull();
  });

  it('an open town points the marker at the gap, as before', () => {
    const s = town();
    beside(s, 'house');
    expect(warningTile(s)).toBe(exposure(s).gap);
    expect(warningTile(s)).not.toBeNull();
  });

  it('the Norse line is in the Norse words (the gatehouse and the tower)', () => {
    const { s } = walled('fjord');
    const t = textOf(s.civ).tools;
    const line = raidWarning(s)!;
    expect(line).toContain(t.gate.toLowerCase());
    expect(line).toContain(t.tower.toLowerCase());
  });
});
