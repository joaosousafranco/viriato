import { describe, expect, it } from 'vitest';
import { createLevel1 } from '../../src/sim/level1';
import { T } from '../../src/sim/types';

describe('level 1', () => {
  it('builds the valley map with water, fertile land and an edge entry', () => {
    const s = createLevel1();
    expect(s.tiles.length).toBe(3600);
    expect(s.funds).toBe(3000);
    expect(s.tiles.filter((t) => t === T.water).length).toBeGreaterThan(100);
    expect(s.tiles.filter((t) => t === T.fertile).length).toBeGreaterThan(150);
    expect(s.tiles[s.entry.y * 60 + s.entry.x]).toBe(T.grass);
    expect(s.entry.x === 0 || s.entry.y === 0 || s.entry.x === 59 || s.entry.y === 59).toBe(true);
  });
  it('is deterministic', () => {
    expect(createLevel1()).toEqual(createLevel1());
  });
});
