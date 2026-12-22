import { describe, expect, it } from 'vitest';
import { canPlace } from '../../src/sim/build';
import { needs } from '../../src/sim/houses';
import { GOODS_LOAD } from '../../src/sim/walkers';
import { T, idx } from '../../src/sim/types';
import { ROAD_Y, beside, run, settled, town } from './helpers';

describe('where things can be built', () => {
  it('wants water beside a fishing wharf, forest by a timber yard and rock by a mine', () => {
    const s = town();
    expect(canPlace(s, 'fishery', 10, 27)).toBe('needsWater');
    s.tiles[idx(12, 27)] = T.water;
    expect(canPlace(s, 'fishery', 10, 27)).toBeNull();
    expect(canPlace(s, 'lumberyard', 16, 27)).toBe('needsForest');
    s.tiles[idx(19, 27)] = T.forest;
    expect(canPlace(s, 'lumberyard', 16, 27)).toBeNull();
    expect(canPlace(s, 'mine', 22, 27)).toBe('needsRock');
    s.tiles[idx(22, 25)] = T.rock;
    expect(canPlace(s, 'mine', 22, 27)).toBeNull();
  });

  it('wants fertile soil for orchards, olives and vines but lets pigs graze anywhere', () => {
    const s = town();
    for (const kind of ['orchard', 'olivegrove', 'vineyard'] as const) expect(canPlace(s, kind, 10, 26)).toBe('needsFertile');
    expect(canPlace(s, 'pigfarm', 10, 26)).toBeNull();
  });
});

describe('food from more than wheat', () => {
  it('a pig farm carts its meat to the granary', () => {
    const s = town();
    settled(s, 6);
    beside(s, 'pigfarm', 14);
    const g = beside(s, 'granary', 18);
    run(s, 900, () => g.food > 0);
    expect(g.food).toBeGreaterThan(0);
  });
});

describe('workshops', () => {
  it('a clay pit feeds a pottery, which sends pots to the warehouse', () => {
    const s = town();
    settled(s, 8);
    beside(s, 'claypit', 16);
    const pottery = beside(s, 'pottery', 19);
    const store = beside(s, 'warehouse', 22);
    run(s, 600, () => (pottery.goods.clay ?? 0) > 0);
    expect(pottery.goods.clay).toBeGreaterThan(0);
    run(s, 1200, () => (store.goods.pots ?? 0) > 0);
    expect(store.goods.pots).toBe(GOODS_LOAD);
  });

  it('with no workshop to take it, raw clay goes into the warehouse', () => {
    const s = town();
    settled(s, 8);
    beside(s, 'claypit', 16);
    const store = beside(s, 'warehouse', 22);
    run(s, 900, () => (store.goods.clay ?? 0) > 0);
    expect(store.goods.clay).toBe(GOODS_LOAD);
  });

  it('a workshop sends a porter to the warehouse for the material it lacks', () => {
    const s = town();
    settled(s, 8);
    const press = beside(s, 'oilpress', 16);
    const store = beside(s, 'warehouse', 22);
    store.goods.olives = 20;
    run(s, 600, () => (press.goods.olives ?? 0) > 0);
    expect(press.goods.olives).toBeGreaterThan(0);
    expect(store.goods.olives).toBeLessThan(20);
  });

  it('a market fetches pots from the warehouse and its seller leaves them in the better houses', () => {
    const s = town();
    const hs = settled(s, 8, 7, 4);
    beside(s, 'market', 16);
    const store = beside(s, 'warehouse', 22);
    store.goods.pots = 24;
    run(s, 1500, () => hs.some((h) => (h.goods.pots ?? 0) > 0));
    expect(hs.some((h) => (h.goods.pots ?? 0) > 0)).toBe(true);
    const h = hs.find((o) => (o.goods.pots ?? 0) > 0)!;
    expect(needs(s, h).goods5).toBe(true);
  });

  it('a house uses up its pots over time', () => {
    const s = town();
    const [h] = settled(s, 1, 7, 4);
    h.goods.pots = 1;
    run(s, 800);
    expect(h.goods.pots ?? 0).toBeLessThan(1);
  });

  it('keeps the smith\'s arms for the fort when there is one', () => {
    const s = town();
    settled(s, 9);
    const smithy = beside(s, 'smithy', 18);
    const fort = beside(s, 'fort', 22);
    smithy.goods.ore = 16;
    run(s, 1500, () => (fort.goods.arms ?? 0) > 0);
    expect(fort.goods.arms).toBe(GOODS_LOAD);
    expect(ROAD_Y).toBe(30);
  });
});
