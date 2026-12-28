import { describe, expect, it } from 'vitest';
import { createValley } from '../../src/sim/levels';
import { T, MAP_SIZE, idx } from '../../src/sim/types';

describe('level 1', () => {
  it('builds the valley map with water, fertile land and an edge entry', () => {
    const s = createValley();
    expect(s.tiles.length).toBe(MAP_SIZE * MAP_SIZE);
    expect(s.funds).toBe(3000);
    expect(s.tiles.filter((t) => t === T.water).length).toBeGreaterThan(100);
    expect(s.tiles.filter((t) => t === T.fertile).length).toBeGreaterThan(150);
    expect(s.tiles[idx(s.entry.x, s.entry.y)]).toBe(T.grass);
    expect(s.entry.x === 0 || s.entry.y === 0 || s.entry.x === MAP_SIZE - 1 || s.entry.y === MAP_SIZE - 1).toBe(true);
  });
  it('is deterministic', () => {
    expect(createValley()).toEqual(createValley());
  });
});
