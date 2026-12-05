import { describe, expect, it } from 'vitest';
import { canPlace, demolish, place } from '../../src/sim/build';
import { RAID_MIN_POP, spawnRaid } from '../../src/sim/defence';
import { ROAD, WALL, idx } from '../../src/sim/types';
import { ROAD_Y, beside, houses, run, settled, town } from './helpers';

describe('walls and gates', () => {
  it('builds walls on open ground and gates on a road', () => {
    const s = town();
    expect(place(s, 'wall', 12, 27)).toBe(true);
    expect(s.occ[idx(12, 27)]).toBe(WALL);
    expect(canPlace(s, 'gate', 12, 26)).toBe('needsRoad');
    expect(place(s, 'gate', 12, ROAD_Y)).toBe(true);
    expect(s.occ[idx(12, ROAD_Y)]).toBe(ROAD);
    expect(s.gates).toEqual([idx(12, ROAD_Y)]);
    demolish(s, 12, ROAD_Y);
    expect(s.gates).toEqual([]);
    expect(s.occ[idx(12, ROAD_Y)]).toBe(ROAD);
    demolish(s, 12, 27);
    expect(s.occ[idx(12, 27)]).toBe(0);
  });

  it('lets settlers through a gate', () => {
    const s = town();
    place(s, 'gate', 4, ROAD_Y);
    const [h] = houses(s, 1, 10);
    run(s, 600, () => h.pop > 0);
    expect(h.pop).toBeGreaterThan(0);
  });
});

describe('raiders', () => {
  it('come once the town is worth robbing, and not before', () => {
    const s = town();
    settled(s, 2);
    s.nextRaid = 5;
    run(s, 20);
    expect(s.raiders.length).toBe(0);
    const more = settled(s, 8);
    expect(more.length * 15 + 30).toBeGreaterThanOrEqual(RAID_MIN_POP);
    s.nextRaid = s.tick + 1;
    run(s, 5);
    expect(s.raiders.length).toBeGreaterThan(0);
    expect(s.raids).toBe(1);
    expect(s.nextRaid).toBeGreaterThan(s.tick + 100);
  });

  it('sack a building, take some money and run', () => {
    const s = town();
    settled(s, 3);
    const before = s.buildings.length;
    const funds = s.funds;
    spawnRaid(s, 1);
    expect(s.raiders.length).toBe(1);
    run(s, 3000, () => s.raiders.length === 0);
    expect(s.raiders.length).toBe(0);
    expect(s.buildings.length).toBe(before - 1);
    expect(s.funds).toBeLessThan(funds);
    expect(s.rubble.length).toBe(1);
  });

  it('walk past wells and gardens to rob a house', () => {
    const s = town();
    const [h] = settled(s, 1, 14);
    for (let x = 4; x <= 26; x++) for (const y of [20, 40]) if (canPlace(s, 'well', x, y) === null) place(s, 'well', x, y);
    const wells = s.buildings.length - 1;
    spawnRaid(s, 1);
    run(s, 3000, () => s.raiders.length === 0);
    expect(s.buildings.includes(h)).toBe(false);
    expect(s.buildings.length).toBe(wells);
  });

  it('fall to a manned watchtower before they reach the houses', () => {
    const s = town();
    settled(s, 6, 14);
    // towers on both sides of the street, where raiders from either edge must pass
    for (const x of [8, 11, 20, 23]) beside(s, 'tower', x);
    run(s, 20);
    const before = s.buildings.length;
    spawnRaid(s, 2);
    run(s, 3000, () => s.raiders.length === 0);
    expect(s.raiders.length).toBe(0);
    expect(s.buildings.length).toBe(before);
    expect(s.raidersSlain).toBe(2);
  });

  it('have to break through a wall that stands in their way', () => {
    const s = town();
    const [h] = settled(s, 1, 14);
    // ring the house: walls on every side, the street closed by gates
    for (let x = 12; x <= 17; x++)
      for (let y = ROAD_Y - 3; y <= ROAD_Y + 2; y++) {
        const edge = x === 12 || x === 17 || y === ROAD_Y - 3 || y === ROAD_Y + 2;
        if (!edge) continue;
        if (y === ROAD_Y) place(s, 'gate', x, y);
        else place(s, 'wall', x, y);
      }
    const walls = s.occ.filter((o) => o === WALL).length;
    spawnRaid(s, 1);
    run(s, 4000, () => s.raiders.length === 0);
    const broken = walls - s.occ.filter((o) => o === WALL).length + (2 - s.gates.length);
    expect(broken).toBeGreaterThan(0);
    expect(s.buildings.includes(h)).toBe(false);
  });

  it('are met by soldiers from a fort with more force when it has arms', () => {
    const s = town();
    settled(s, 8, 14);
    const fort = beside(s, 'fort', 8);
    fort.goods.arms = 8;
    run(s, 20);
    spawnRaid(s, 1);
    run(s, 3000, () => s.raiders.length === 0);
    expect(s.raidersSlain).toBe(1);
    expect(fort.goods.arms).toBeLessThan(8);
  });
});
