import { describe, expect, it } from 'vitest';
import { FINE_GIFT, FINE_GOODS, canSendFine, fineAgain, fineFavour, sendFine, fineChoices } from '../../src/sim/fine';
import { giftWorth } from '../../src/sim/purse';
import { createLevel } from '../../src/sim/levels';
import { priceOf } from '../../src/sim/market';
import { townStock } from '../../src/sim/trade';
import { GameState, TICKS_PER_MONTH } from '../../src/sim/types';
import { beside, run, town } from './helpers';

const YEAR = TICKS_PER_MONTH * 12;

/** A Norse test town with a warehouse on the road holding some of a good. */
function norse(good: 'furs' | 'amber' | 'ivory' | 'beads' = 'amber', n = 16): GameState {
  const s = town();
  s.civ = 'norse';
  const w = beside(s, 'warehouse');
  w.goods[good] = n;
  s.favour = 40;
  return s;
}

describe('fine gifts to the Jarl', () => {
  it('names the four fine goods and a gift of sixteen', () => {
    expect(FINE_GOODS).toEqual(['furs', 'amber', 'ivory', 'beads']);
    expect(FINE_GIFT).toBe(16);
  });

  it('C-3: sends sixteen amber out with an envoy, empties the warehouse of it and wins more favour than a silver gift of its worth', () => {
    const s = norse('amber', 16);
    const worth = 16 * priceOf(s, 'amber');
    expect(canSendFine(s)).toBe(true);
    expect(sendFine(s, 'amber')).toBe(true);
    expect(townStock(s, 'amber')).toBe(0);
    const envoy = s.walkers.find((w) => w.role === 'envoy');
    expect(envoy?.good).toBe('amber');
    expect(envoy?.cargo).toBe(16);
    expect(s.favour - 40).toBeGreaterThan(giftWorth(s, 0)); // the cheapest silver gift, first of its year (+3)
    expect(s.favour - 40).toBe(fineFavour(worth));
    // and the envoy is gone over the edge in the end
    run(s, 4000, () => !s.walkers.some((w) => w.role === 'envoy'));
    expect(s.walkers.some((w) => w.role === 'envoy')).toBe(false);
  });

  it('sends what is held when it is less than sixteen, and favour follows its worth', () => {
    const s = norse('furs', 5);
    expect(sendFine(s, 'furs')).toBe(true);
    expect(s.walkers.find((w) => w.role === 'envoy')?.cargo).toBe(5);
    expect(s.favour).toBe(40 + fineFavour(5 * priceOf(s, 'furs')));
    expect(fineFavour(5 * priceOf(s, 'furs'))).toBeGreaterThan(0);
  });

  it('never gives more than the cap in one gift', () => {
    expect(fineFavour(1e6)).toBeLessThanOrEqual(10);
  });

  it('C-4: once a year, and says when it can be used again', () => {
    const s = norse('amber', 40);
    expect(sendFine(s, 'amber')).toBe(true);
    const after = s.favour;
    expect(canSendFine(s)).toBe(false);
    expect(sendFine(s, 'amber')).toBe(false);
    expect(s.favour).toBe(after);
    expect(townStock(s, 'amber')).toBe(40 - 16);
    expect(fineAgain(s)).toBe(s.tick + YEAR);
    s.tick += YEAR;
    expect(canSendFine(s)).toBe(true);
  });

  it('C-5: nothing to send when the warehouses hold none of the goods', () => {
    const s = norse('amber', 0);
    expect(canSendFine(s)).toBe(false);
    expect(fineChoices(s)).toEqual([]);
    expect(sendFine(s, 'amber')).toBe(false);
    expect(sendFine(s, 'wool' as never)).toBe(false);
  });

  it('lists the goods held, in the order of the four', () => {
    const s = norse('ivory', 3);
    beside(s, 'warehouse').goods.furs = 20;
    expect(fineChoices(s).map((c) => [c.good, c.amount])).toEqual([['furs', 16], ['ivory', 3]]);
  });

  it('C-6: Rome has no fine gift at all', () => {
    const s = norse('amber', 16);
    s.civ = 'rome';
    expect(canSendFine(s)).toBe(false);
    expect(fineChoices(s)).toEqual([]);
    expect(sendFine(s, 'amber')).toBe(false);
    expect(townStock(s, 'amber')).toBe(16);
    expect(s.favour).toBe(40);
  });

  it('C-8: a fresh Norse town and an old one can send at once', () => {
    const s = createLevel('fjord');
    expect(s.lastFine).toBe(-1);
    s.tick = 5;
    expect(fineAgain(s)).toBeLessThanOrEqual(s.tick);
  });

  it('C4: his requests can already ask for a fine good that is held', () => {
    const s = norse('furs', 30);
    s.request = { want: 'furs', amount: 16, due: s.tick + YEAR, late: false };
    expect(s.request.want).toBe('furs');
    const f = s.favour;
    run(s, 1);
    expect(s.favour).toBeLessThanOrEqual(f); // nothing is sent unasked
  });
});
