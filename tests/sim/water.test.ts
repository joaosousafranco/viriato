import { describe, expect, it } from 'vitest';
import { buildingAt, canPlace, demolish, place } from '../../src/sim/build';
import { PIPE, ROAD, T, idx } from '../../src/sim/types';
import { waterworks } from '../../src/sim/water';
import { ROAD_Y, beside, houses, run, settled, town } from './helpers';

function pond(s: ReturnType<typeof town>, x: number, y: number): void {
  s.tiles[idx(x, y)] = T.water;
}

describe('reservoirs and aqueducts', () => {
  it('fills a reservoir that stands by water and leaves a landlocked one dry', () => {
    const s = town();
    pond(s, 10, 22);
    place(s, 'reservoir', 10, 23);
    place(s, 'reservoir', 20, 23);
    run(s, 10);
    expect(buildingAt(s, 10, 23)!.water).toBeGreaterThan(0);
    expect(buildingAt(s, 20, 23)!.water).toBe(0);
  });

  it('carries water along an aqueduct to a second reservoir', () => {
    const s = town();
    pond(s, 10, 22);
    place(s, 'reservoir', 10, 23);
    place(s, 'reservoir', 20, 23);
    for (let x = 13; x < 20; x++) expect(place(s, 'aqueduct', x, 24)).toBe(true);
    run(s, 10);
    expect(buildingAt(s, 20, 23)!.water).toBeGreaterThan(0);
    demolish(s, 16, 24);
    run(s, 60);
    expect(buildingAt(s, 20, 23)!.water).toBe(0);
  });

  it('knows which channels carry water, and which way it runs', () => {
    const s = town();
    pond(s, 10, 22);
    place(s, 'reservoir', 10, 23);
    place(s, 'reservoir', 20, 23);
    for (let x = 13; x < 20; x++) place(s, 'aqueduct', x, 24);
    // a stretch joined to nothing, and one hanging off a dry reservoir
    for (let x = 13; x < 16; x++) place(s, 'aqueduct', x, 20);
    place(s, 'reservoir', 26, 26);
    place(s, 'aqueduct', 29, 27);
    const { full, flow } = waterworks(s);
    expect(full.size).toBe(2);
    for (let x = 13; x < 19; x++) expect(flow.get(idx(x + 1, 24))!).toBeGreaterThan(flow.get(idx(x, 24))!);
    // the source reservoir is upstream of its first channel, the fed one downstream of its last
    expect(flow.get(idx(12, 24))!).toBeLessThan(flow.get(idx(13, 24))!);
    expect(flow.get(idx(20, 24))!).toBeGreaterThan(flow.get(idx(19, 24))!);
    expect(flow.has(idx(14, 20))).toBe(false);
    expect(flow.has(idx(29, 27))).toBe(false);
    demolish(s, 16, 24);
    const cut = waterworks(s).flow;
    expect(cut.has(idx(15, 24))).toBe(true);
    expect(cut.has(idx(17, 24))).toBe(false);
  });

  it('lets an aqueduct cross a road without cutting it', () => {
    const s = town();
    expect(place(s, 'aqueduct', 12, ROAD_Y)).toBe(true);
    expect(s.occ[idx(12, ROAD_Y)]).toBe(ROAD);
    expect(s.pipes).toContain(idx(12, ROAD_Y));
    expect(place(s, 'aqueduct', 12, ROAD_Y - 1)).toBe(true);
    expect(s.occ[idx(12, ROAD_Y - 1)]).toBe(PIPE);
    expect(canPlace(s, 'aqueduct', 12, ROAD_Y)).toBe('occupied');
    demolish(s, 12, ROAD_Y);
    expect(s.pipes).not.toContain(idx(12, ROAD_Y));
    expect(s.occ[idx(12, ROAD_Y)]).toBe(ROAD);
    demolish(s, 12, ROAD_Y - 1);
    expect(s.occ[idx(12, ROAD_Y - 1)]).toBe(0);
  });

  it('runs a fountain only within reach of a full reservoir', () => {
    const s = town();
    const [h] = houses(s, 1, 20);
    h.level = 1;
    h.pop = 3;
    place(s, 'fountain', h.x + 2, h.y);
    run(s, 20);
    expect(h.water).toBe(0);
    pond(s, 22, 22);
    place(s, 'reservoir', 22, 23);
    run(s, 20);
    expect(h.water).toBeGreaterThan(0);
  });

  it('keeps bath attendants at home until the baths have piped water', () => {
    const s = town();
    settled(s, 4);
    const baths = beside(s, 'baths', 12);
    run(s, 300);
    expect(baths.staffed).toBe(true);
    expect(s.walkers.some((w) => w.role === 'attendant')).toBe(false);
    pond(s, 12, 22);
    place(s, 'reservoir', 12, 23);
    run(s, 300, () => s.walkers.some((w) => w.role === 'attendant'));
    expect(s.walkers.some((w) => w.role === 'attendant')).toBe(true);
  });
});

describe('bridges', () => {
  it('go only over water and carry the road across', () => {
    const s = town();
    expect(canPlace(s, 'bridge', 20, ROAD_Y - 3)).toBe('needsWater');
    // carry the street east over the river: bridge where there is water, road where there is land
    let x = 31;
    let crossed = 0;
    for (; x < 50 && (crossed === 0 || s.tiles[idx(x, ROAD_Y)] === T.water || crossed < 0); x++) {
      const wet = s.tiles[idx(x, ROAD_Y)] === T.water;
      expect(place(s, wet ? 'bridge' : 'road', x, ROAD_Y)).toBe(true);
      if (wet) crossed++;
    }
    expect(crossed).toBeGreaterThan(2);
    expect(s.occ[idx(x - 1, ROAD_Y)]).toBe(ROAD);
    for (let k = 0; k < 3; k++) s.tiles[idx(x + k, ROAD_Y)] = T.grass;
    place(s, 'road', x, ROAD_Y);
    place(s, 'road', x + 1, ROAD_Y);
    s.tiles[idx(x + 1, ROAD_Y - 1)] = T.grass;
    expect(place(s, 'house', x + 1, ROAD_Y - 1)).toBe(true);
    const h = buildingAt(s, x + 1, ROAD_Y - 1)!;
    run(s, 1200, () => h.pop > 0);
    expect(h.pop).toBeGreaterThan(0);
  });
});
