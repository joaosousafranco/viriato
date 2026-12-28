import { describe, expect, it } from 'vitest';
import { canPlace, clearLand, demolish, paint, place, buildingAt, quote } from '../../src/sim/build';
import { createValley } from '../../src/sim/levels';
import { GameState, ROAD, T, idx, MAP_SIZE } from '../../src/sim/types';

function find(s: GameState, tile: number, size = 1): { x: number; y: number } {
  for (let y = 0; y < 60 - size; y++)
    for (let x = 0; x < 60 - size; x++) {
      let ok = true;
      for (let dy = 0; dy < size; dy++)
        for (let dx = 0; dx < size; dx++)
          if (s.tiles[idx(x + dx, y + dy)] !== tile || s.occ[idx(x + dx, y + dy)] !== 0) ok = false;
      if (ok) return { x, y };
    }
  throw new Error('no tile');
}

describe('placement', () => {
  it('places a well on grass, charging 30 and occupying the tile', () => {
    const s = createValley();
    expect(place(s, 'well', 10, 28)).toBe(true);
    expect(s.funds).toBe(2970);
    expect(buildingAt(s, 10, 28)?.kind).toBe('well');
    expect(s.occ[idx(10, 28)]).toBeGreaterThan(0);
  });
  it('rejects water, out of bounds and occupied tiles', () => {
    const s = createValley();
    const w = find(s, T.water);
    expect(canPlace(s, 'well', w.x, w.y)).toBe('terrain');
    expect(canPlace(s, 'well', -1, 4)).toBe('bounds');
    expect(canPlace(s, 'granary', MAP_SIZE - 2, 30)).toBe('bounds');
    place(s, 'well', 10, 28);
    expect(canPlace(s, 'house', 10, 28)).toBe('occupied');
    expect(canPlace(s, 'house', 2, 30)).toBe('occupied'); // entry road
  });
  it('requires fertile land for farms', () => {
    const s = createValley();
    expect(canPlace(s, 'farm', 10, 26)).toBe('needsFertile');
    const f = find(s, T.fertile, 3);
    expect(canPlace(s, 'farm', f.x, f.y)).toBeNull();
  });
  it('refuses to build without funds and leaves state unchanged', () => {
    const s = createValley();
    s.funds = 5;
    const before = JSON.stringify(s);
    expect(canPlace(s, 'well', 10, 28)).toBe('funds');
    expect(place(s, 'well', 10, 28)).toBe(false);
    expect(JSON.stringify(s)).toBe(before);
  });
  it('paints roads only on valid tiles and charges per tile placed', () => {
    const s = createValley();
    const w = find(s, T.water);
    const line = [];
    for (let x = w.x - 6; x <= w.x + 6; x++) line.push({ x, y: w.y });
    const land = line.filter((p) => s.tiles[idx(p.x, p.y)] !== T.water && s.tiles[idx(p.x, p.y)] !== T.rock && s.tiles[idx(p.x, p.y)] !== T.forest).length;
    const placed = paint(s, 'road', [...line, { x: -3, y: 2 }, { x: 2, y: 30 }]);
    expect(placed).toBe(land);
    expect(placed).toBeLessThan(line.length);
    expect(s.funds).toBe(3000 - 4 * placed);
  });
  it('stops painting when funds run out', () => {
    const s = createValley();
    s.funds = 10;
    const placed = paint(s, 'road', [8, 9, 10, 11, 12].map((x) => ({ x, y: 27 })));
    expect(placed).toBe(2);
    expect(s.funds).toBe(2);
  });
  it('quotes the full price of a drag regardless of funds', () => {
    const s = createValley();
    s.funds = 10;
    const tiles = [8, 9, 10, 11, 12].map((x) => ({ x, y: 27 }));
    expect(quote(s, 'road', [...tiles, { x: 2, y: 30 }, { x: -1, y: 0 }])).toEqual({ count: 5, cost: 20 });
    const f = find(s, T.forest);
    expect(quote(s, 'clear', [f, { x: 10, y: 27 }])).toEqual({ count: 1, cost: 2 });
    expect(quote(s, 'demolish', [{ x: 2, y: 30 }, { x: 10, y: 27 }])).toEqual({ count: 1, cost: 0 });
    expect(quote(s, 'granary', [{ x: 10, y: 24 }])).toEqual({ count: 1, cost: 120 });
  });
  it('the demolish tool fells trees and carts off rubble where nothing is built, at the clearing price', () => {
    const s = createValley();
    const f = find(s, T.forest);
    expect(quote(s, 'demolish', [f, { x: 2, y: 30 }, { x: 10, y: 27 }])).toEqual({ count: 2, cost: 2 });
    const before = s.funds;
    expect(demolish(s, f.x, f.y)).toBe(true);
    expect(s.tiles[idx(f.x, f.y)]).toBe(T.grass);
    expect(s.funds).toBe(before - 2);
    s.rubble.push(idx(10, 27));
    expect(demolish(s, 10, 27)).toBe(true);
    expect(s.rubble).toEqual([]);
    expect(demolish(s, 10, 27)).toBe(false);
  });
  it('demolishes every footprint tile of a granary and its walkers', () => {
    const s = createValley();
    place(s, 'granary', 10, 25);
    const id = buildingAt(s, 11, 26)!.id;
    s.walkers.push({ id: 99, role: 'cart', home: id, target: 0, x: 3, y: 30, path: [], cargo: 0, steps: 0, prev: -1, returning: false });
    expect(demolish(s, 12, 27)).toBe(true);
    for (let y = 25; y < 28; y++) for (let x = 10; x < 13; x++) expect(s.occ[idx(x, y)]).toBe(0);
    expect(s.buildings.length).toBe(0);
    expect(s.walkers.length).toBe(0);
    expect(demolish(s, 12, 27)).toBe(false);
  });
  it('demolishes roads and clears forest to grass', () => {
    const s = createValley();
    expect(s.occ[idx(3, 30)]).toBe(ROAD);
    expect(demolish(s, 3, 30)).toBe(true);
    expect(s.occ[idx(3, 30)]).toBe(0);
    const f = find(s, T.forest);
    expect(canPlace(s, 'house', f.x, f.y)).toBe('terrain');
    expect(clearLand(s, f.x, f.y)).toBe(true);
    expect(s.tiles[idx(f.x, f.y)]).toBe(T.grass);
    expect(s.funds).toBe(2998);
    expect(clearLand(s, f.x, f.y)).toBe(false);
  });
  it('builds over rubble and clears it', () => {
    const s = createValley();
    s.rubble.push(idx(10, 28));
    expect(place(s, 'well', 10, 28)).toBe(true);
    expect(s.rubble).toEqual([]);
  });
});
