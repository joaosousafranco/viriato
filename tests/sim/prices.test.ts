import { describe, expect, it } from 'vitest';
import { LEVELS, createLevel, levelById } from '../../src/sim/levels';
import { priceOf, quotaOf, stepMarket } from '../../src/sim/market';
import { partnerById } from '../../src/sim/partners';
import { callAt, costOf, left } from '../../src/sim/trade';
import { GOODS, PRICES, TICKS_PER_MONTH } from '../../src/sim/types';
import { noticeText } from '../../src/ui/notice';
import { beside, run, town } from './helpers';

const at = (month: number): number => month * TICKS_PER_MONTH;

describe('prices and demand', () => {
  it('change on their date, and the town is told', () => {
    const s = town();
    const first = levelById('valley').market[0];
    expect(first).toMatchObject({ good: 'pots', price: 1 });
    s.tick = at(first.month) - 1;
    expect(priceOf(s, 'pots')).toBe(PRICES.pots);
    run(s, 1);
    expect(priceOf(s, 'pots')).toBe(PRICES.pots + 1);
    expect(s.news).toContain('market:0');
    expect(noticeText(s, 'market:0')).toBe(`The price of pots rises to ${PRICES.pots + 1} denarii.`);
    s.news = [];
    s.tick += 1;
    stepMarket(s);
    expect(s.news).toEqual([]);
  });

  it('are what the caravans pay and ask', () => {
    const s = town();
    const post = beside(s, 'tradepost');
    s.routes = ['scallabis'];
    s.trade.pots = 'export';
    s.tick = at(levelById('valley').market[0].month);
    post.goods.pots = 16;
    const funds = s.funds;
    callAt(s, post, 'scallabis');
    expect(s.funds).toBe(funds + 16 * (PRICES.pots + 1));
    expect(costOf(s, 'pots', 2)).toBe(Math.ceil(2 * (PRICES.pots + 1) * 1.5));
  });

  it('move how much a town will deal in a year', () => {
    const s = town();
    const change = levelById('valley').market[1];
    if (!('partner' in change)) throw new Error('expected a change of demand');
    const { partner, good, quota, month } = change;
    const before = partnerById(partner).buys[good]!;
    expect(quota).toBeGreaterThan(before);
    expect(left(s, partner, good)).toBe(before);
    s.tick = at(month);
    expect(quotaOf(s, partner, good)).toBe(quota);
    expect(left(s, partner, good)).toBe(quota);
    s.traded[`${partner}:${good}`] = before;
    expect(left(s, partner, good)).toBe(quota - before);
    stepMarket(s);
    expect(noticeText(s, 'market:1')).toBe(`Scallabis will now buy ${quota} timber a year.`);
  });

  it('are set out for every level: in date order, with towns it can reach and nothing worth nothing', () => {
    for (const level of LEVELS) {
      expect(level.market.length, level.id).toBeGreaterThanOrEqual(3);
      const months = level.market.map((e) => e.month);
      expect([...months].sort((a, b) => a - b), level.id).toEqual(months);
      expect(new Set(months).size, level.id).toBe(months.length);
      for (const e of level.market) {
        if (!('partner' in e)) continue;
        expect(level.partners, level.id).toContain(e.partner);
        const p = partnerById(e.partner);
        expect(p.buys[e.good] ?? p.sells[e.good], `${level.id} ${e.partner} ${e.good}`).toBeGreaterThan(0);
        expect(e.quota).toBeGreaterThan(0);
      }
      const s = createLevel(level.id);
      s.tick = at(1200);
      for (const g of GOODS) expect(priceOf(s, g), `${level.id} ${g}`).toBeGreaterThanOrEqual(1);
    }
  });
});
