import { describe, expect, it } from 'vitest';
import { warehouseTakes } from '../../src/sim/economy';
import { HOUSE_GOOD_ROOM, WAREHOUSE_CAP, WAREHOUSE_GOOD_CAP, GOODS_LOAD, stored } from '../../src/sim/walkers';
import { houseGoodsOf } from '../../src/sim/civs';
import { createLevel } from '../../src/sim/levels';
import { T, idx } from '../../src/sim/types';
import { beside, run, settled, town } from './helpers';

describe('raw materials cannot jam a warehouse', () => {
  it('a timber yard stops delivering at the most of one raw good a warehouse takes', () => {
    const s = town();
    settled(s, 10);
    for (let x = 16; x < 22; x++) for (let y = 24; y < 28; y++) s.tiles[idx(x, y)] = T.forest;
    const yard = beside(s, 'lumberyard', 16);
    yard.workers = 5;
    const store = beside(s, 'warehouse', 22);
    run(s, 16000);
    expect(store.goods.timber ?? 0).toBeGreaterThan(0);
    expect(store.goods.timber ?? 0).toBeLessThanOrEqual(WAREHOUSE_GOOD_CAP);
  }, 60000);

  it('raw goods leave each house good its room, however many kinds there are', () => {
    const s = createLevel('dyflin');
    const w = { goods: {} as Record<string, number> } as unknown as Parameters<typeof warehouseTakes>[1];
    for (const g of ['timber', 'ore', 'wool', 'honey', 'soapstone', 'silver', 'arms'] as const) while (warehouseTakes(s, w, g, GOODS_LOAD)) w.goods[g] = (w.goods[g] ?? 0) + GOODS_LOAD;
    expect(stored(w)).toBeLessThanOrEqual(WAREHOUSE_CAP - 4 * HOUSE_GOOD_ROOM);
    // all four house goods still go in, to their room and no further
    for (const g of ['ware', 'cloth', 'mead', 'brooches'] as const) {
      while (warehouseTakes(s, w, g, GOODS_LOAD)) w.goods[g] = (w.goods[g] ?? 0) + GOODS_LOAD;
      expect(w.goods[g]).toBe(HOUSE_GOOD_ROOM);
    }
    expect(stored(w)).toBeLessThanOrEqual(WAREHOUSE_CAP);
  });

  it('Rome keeps the same room: raw goods leave each Roman house good its own', () => {
    const s = createLevel('valley');
    const w = { goods: {} as Record<string, number> } as unknown as Parameters<typeof warehouseTakes>[1];
    for (const g of ['timber', 'ore', 'wool', 'clay', 'arms'] as const) while (warehouseTakes(s, w, g, GOODS_LOAD)) w.goods[g] = (w.goods[g] ?? 0) + GOODS_LOAD;
    expect(stored(w)).toBeLessThanOrEqual(WAREHOUSE_CAP - houseGoodsOf('rome').length * HOUSE_GOOD_ROOM);
    for (const g of houseGoodsOf('rome')) {
      while (warehouseTakes(s, w, g, GOODS_LOAD)) w.goods[g] = (w.goods[g] ?? 0) + GOODS_LOAD;
      expect(w.goods[g]).toBe(HOUSE_GOOD_ROOM);
    }
    expect(stored(w)).toBeLessThanOrEqual(WAREHOUSE_CAP);
  });

  it('a good the player stockpiles may fill a Roman warehouse, up to the whole room and no further', () => {
    const s = createLevel('valley');
    const w = { goods: {} as Record<string, number> } as unknown as Parameters<typeof warehouseTakes>[1];
    expect(warehouseTakes(s, w, 'timber', GOODS_LOAD)).toBe(true);
    w.goods.timber = WAREHOUSE_GOOD_CAP;
    expect(warehouseTakes(s, w, 'timber', GOODS_LOAD)).toBe(false);
    s.stockpiled = ['timber'];
    while (warehouseTakes(s, w, 'timber', GOODS_LOAD)) w.goods.timber = (w.goods.timber ?? 0) + GOODS_LOAD;
    expect(w.goods.timber).toBeGreaterThan(WAREHOUSE_GOOD_CAP);
    expect(WAREHOUSE_CAP - stored(w)).toBeLessThan(GOODS_LOAD);
  });
});
