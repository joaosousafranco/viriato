import { describe, expect, it } from 'vitest';
import { PRICES } from '../../src/sim/types';
import { beside, run, settled, town } from './helpers';

describe('trade', () => {
  it('sells goods marked for export when a caravan calls at the trading post', () => {
    const s = town();
    settled(s, 8);
    const store = beside(s, 'warehouse', 16);
    beside(s, 'tradepost', 20);
    store.goods.pots = 40;
    s.trade.pots = 'export';
    s.funds = 5000;
    run(s, 4000, () => s.tradeIncome > 0);
    expect(s.tradeIncome).toBeGreaterThan(0);
    expect(s.tradeIncome % PRICES.pots).toBe(0);
    expect(store.goods.pots).toBeLessThan(40);
  });

  it('leaves goods alone that are not marked for export', () => {
    const s = town();
    settled(s, 8);
    const store = beside(s, 'warehouse', 16);
    beside(s, 'tradepost', 20);
    store.goods.pots = 40;
    run(s, 2500);
    expect(store.goods.pots).toBe(40);
    expect(s.tradeIncome).toBe(0);
  });

  it('buys imports from the caravan and carts them to the warehouse', () => {
    const s = town();
    settled(s, 8);
    const store = beside(s, 'warehouse', 16);
    beside(s, 'tradepost', 20);
    s.trade.wine = 'import';
    run(s, 4000, () => (store.goods.wine ?? 0) > 0);
    expect(store.goods.wine).toBeGreaterThan(0);
    expect(s.tradeSpent).toBeGreaterThan(0);
  });

  it('sends no caravans to a town without a working trading post', () => {
    const s = town();
    settled(s, 2);
    run(s, 1500);
    expect(s.walkers.some((w) => w.role === 'caravan')).toBe(false);
  });
});
