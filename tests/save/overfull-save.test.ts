import { describe, expect, it } from 'vitest';
import { Store, loadGame, saveGame } from '../../src/save/save';
import { warehouseTakes } from '../../src/sim/economy';
import { WAREHOUSE_CAP, WAREHOUSE_GOOD_CAP, GOODS_LOAD, stored } from '../../src/sim/walkers';
import { Building, GameState, Good, TICKS_PER_MONTH } from '../../src/sim/types';
import { beside, run, settled, town } from '../sim/helpers';

function memory(): Store {
  const data: Record<string, string> = {};
  return { getItem: (k) => (k in data ? data[k] : null), setItem: (k, v) => void (data[k] = v), removeItem: (k) => void delete data[k] };
}

/** What a save from main may hold: a warehouse with far more of a raw good than the cap, even full of it. */
function overfull(goods: Building['goods']): { s: GameState; store: Building } {
  const s = town();
  settled(s, 10);
  const store = beside(s, 'warehouse', 16);
  store.goods = { ...goods };
  run(s, 20);
  return { s, store };
}

function reload(s: GameState): GameState {
  const mem = memory();
  expect(saveGame(s, mem)).toBe(true);
  const r = loadGame('valley', mem);
  expect(r.ok).toBe(true);
  if (!r.ok) throw new Error('did not load');
  return r.state;
}

const total = (s: GameState, g: Good): number => s.buildings.reduce((n, b) => n + (b.goods[g] ?? 0), 0);

describe('an old save with a warehouse holding more raw goods than the cap', () => {
  it('loads and keeps every unit', () => {
    const { s } = overfull({ timber: 200, ore: 100 });
    const back = reload(s);
    const w = back.buildings.find((b) => b.kind === 'warehouse')!;
    expect(w.goods.timber).toBe(200);
    expect(w.goods.ore).toBe(100);
    expect(WAREHOUSE_GOOD_CAP).toBeLessThan(200);
  });

  it('destroys nothing in a year when nothing uses the goods', () => {
    const { s } = overfull({ timber: 200, ore: 100 });
    const back = reload(s);
    run(back, TICKS_PER_MONTH * 12);
    expect(total(back, 'timber')).toBe(200);
    expect(total(back, 'ore')).toBe(100);
  });

  it('a warehouse over its cap takes no more of that good, and still takes a house good while there is room', () => {
    const { s } = overfull({ timber: 200 });
    const back = reload(s);
    const w = back.buildings.find((b) => b.kind === 'warehouse')!;
    expect(warehouseTakes(back, w, 'timber', GOODS_LOAD)).toBe(false);
    expect(warehouseTakes(back, w, 'pots', GOODS_LOAD)).toBe(true);
    expect(stored(w)).toBeLessThanOrEqual(WAREHOUSE_CAP);
  });

  it('the surplus is spent as normal: a carpenter draws it down, and no new timber is put in over the cap', () => {
    const { s } = overfull({ timber: 200 });
    const back = reload(s);
    const c = beside(back, 'carpenter', 8);
    c.workers = 4;
    run(back, TICKS_PER_MONTH * 12);
    const w = back.buildings.find((b) => b.kind === 'warehouse')!;
    expect(w.goods.timber ?? 0).toBeLessThan(200);
    expect(w.goods.timber ?? 0).toBeGreaterThanOrEqual(0);
    expect(back.status).toBe('playing');
  });

  it('a warehouse filled to the brim with one raw good (as the old rule allowed) loads and stays whole', () => {
    const { s } = overfull({ clay: WAREHOUSE_CAP });
    const back = reload(s);
    run(back, TICKS_PER_MONTH * 6);
    const w = back.buildings.find((b) => b.kind === 'warehouse')!;
    expect(w.goods.clay).toBe(WAREHOUSE_CAP);
    // and it stays inside the cap: nothing more is put in
    expect(stored(w)).toBe(WAREHOUSE_CAP);
  });
});
