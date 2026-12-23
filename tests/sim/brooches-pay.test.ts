import { describe, expect, it } from 'vitest';
import { PRICES, PRODUCES, ROMAN_GOODS, TICKS_PER_MONTH } from '../../src/sim/types';
import { IMPORT_MARKUP, costOf } from '../../src/sim/trade';
import { runDyflin } from './dyflin-run';
import { createLevel } from '../../src/sim/levels';

// Prices of every Roman good as they stood on main 8ebbf9d. The silver change touches only Norse goods.
const ROME_ON_MAIN = { clay: 2, pots: 5, olives: 2, oil: 6, grapes: 2, wine: 7, timber: 2, furniture: 6, ore: 4, arms: 9 } as const;

describe('brooches at silver 5', () => {
  it('silver costs 5 to buy a unit abroad at base price and a brooch sells for 9, so each brooch leaves a profit even imported', () => {
    expect(PRICES.silver).toBe(5);
    expect(costOf(createLevel('dyflin'), 'silver')).toBeLessThan(PRICES.brooches);
    expect(Math.ceil(PRICES.silver * IMPORT_MARKUP)).toBeLessThan(PRICES.brooches);
  });

  it('a Norse brooch workshop fed with bought silver sells brooches for more than the silver cost, and the town gains over two years', () => {
    const r = runDyflin(2, {
      on: 'dyflin',
      chain: { makers: ['carpenter', 'carpenter'], imports: [], routes: [] },
      houses: 14,
      level: 3,
      markets: 1,
      warehouses: 2,
      towers: 1,
      funds: 1e6,
      raids: false,
      routes: ['hedeby_p'],
      imports: ['silver'],
      exports: ['brooches'],
    });
    const bought = r.traded['hedeby_p:silver'] ?? 0;
    const sold = r.traded['hedeby_p:brooches'] ?? 0;
    expect(bought, 'silver was bought').toBeGreaterThan(0);
    expect(sold, 'brooches were sold').toBeGreaterThan(0);
    // each unit sold brings in more than each unit bought cost
    expect(r.s.tradeIncome / sold).toBeGreaterThan(r.s.tradeSpent / bought);
    // The town's cash can lag (silver bought ahead of the brooches' yearly quota), so count the brooches still in store at their price.
    const held = r.s.buildings.reduce((n, b) => n + (b.goods.brooches ?? 0), 0);
    expect(r.s.tradeIncome - r.s.tradeSpent + held * PRICES.brooches).toBeGreaterThan(0);
  }, 120_000);

  it('Rome\'s goods prices are untouched', () => {
    for (const [g, p] of Object.entries(ROME_ON_MAIN)) expect(PRICES[g as keyof typeof PRICES], g).toBe(p);
    for (const g of ROMAN_GOODS) expect(PRICES[g]).toBeGreaterThan(0);
    expect(Object.keys(PRODUCES).length).toBeGreaterThan(0);
    expect(TICKS_PER_MONTH).toBeGreaterThan(0);
  });
});
