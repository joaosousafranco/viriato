import { describe, expect, it } from 'vitest';
import { LEVELS, createLevel } from '../../src/sim/levels';
import { PARTNERS, partnerById } from '../../src/sim/partners';
import { CARAVAN_LOAD, callAt, left, openRoute, partnersOf, setTrade, townStock } from '../../src/sim/trade';
import { stepStaffing } from '../../src/sim/economy';
import { GOODS, Good, Kind, PRICES, PRODUCES, TICKS_PER_MONTH } from '../../src/sim/types';
import { beside, run, settled, town } from './helpers';

/** A village with a warehouse and a trading post, and money to spare. */
function market() {
  const s = town();
  settled(s, 8);
  const store = beside(s, 'warehouse', 16);
  const post = beside(s, 'tradepost', 20);
  s.funds = 5000;
  return { s, store, post };
}

describe('the world', () => {
  it('offers every level someone to sell it each raw material its land cannot produce', () => {
    for (const level of LEVELS) {
      const s = createLevel(level.id);
      for (const kind of level.lacks ?? []) {
        const good = PRODUCES[kind as Kind] as Good;
        expect(partnersOf(s).some((p) => p.sells[good]), `${level.id} needs ${good}`).toBe(true);
      }
    }
  });

  it('has a buyer and a seller somewhere for every good', () => {
    for (const g of GOODS) {
      expect(PARTNERS.some((p) => p.buys[g]), `buyer for ${g}`).toBe(true);
      expect(PARTNERS.some((p) => p.sells[g]), `seller of ${g}`).toBe(true);
    }
  });
});

describe('trade routes', () => {
  it('cost their fee to open, once', () => {
    const s = town();
    const after = s.funds - partnerById('scallabis').fee;
    expect(openRoute(s, 'scallabis')).toBe(true);
    expect(s.funds).toBe(after);
    expect(openRoute(s, 'scallabis')).toBe(false);
    expect(s.funds).toBe(after);
    expect(s.routes).toEqual(['scallabis']);
  });

  it('cannot be opened without the money, or from a level that does not reach that town', () => {
    const s = town();
    s.funds = 10;
    expect(openRoute(s, 'scallabis')).toBe(false);
    const far = createLevel('estuary');
    expect(partnersOf(far).map((p) => p.id)).not.toContain('corduba');
    expect(openRoute(far, 'corduba')).toBe(false);
  });

  it('bring no caravan until one is open', () => {
    const { s, store } = market();
    store.goods.pots = 40;
    setTrade(s, 'pots', 'export');
    run(s, 1500);
    expect(s.walkers.some((w) => w.role === 'caravan')).toBe(false);
    expect(s.tradeIncome).toBe(0);
  });

  it('each send their own caravan', () => {
    const { s } = market();
    openRoute(s, 'scallabis');
    openRoute(s, 'ebora');
    const seen = new Set<string>();
    run(s, TICKS_PER_MONTH * 4, () => {
      for (const w of s.walkers) if (w.role === 'caravan') seen.add(w.partner!);
      return seen.size === 2;
    });
    expect([...seen].sort()).toEqual(['ebora', 'scallabis']);
  });

  it('send nothing to a town without a working trading post', () => {
    const s = town();
    settled(s, 2);
    openRoute(s, 'scallabis');
    run(s, 1500);
    expect(s.walkers.some((w) => w.role === 'caravan')).toBe(false);
  });
});

describe('a caravan at the trading post', () => {
  it('buys only what its town takes, a load at a time, up to the yearly limit', () => {
    const { s, post } = market();
    openRoute(s, 'scallabis');
    setTrade(s, 'pots', 'export');
    setTrade(s, 'wine', 'export');
    const limit = partnerById('scallabis').buys.pots!;
    const funds = s.funds;
    for (let visit = 0; visit < 10; visit++) {
      post.goods.pots = 40;
      post.goods.wine = 40;
      callAt(s, post, 'scallabis');
      if (visit === 0) expect(post.goods.pots).toBe(40 - CARAVAN_LOAD);
    }
    expect(post.goods.wine).toBe(40); // Scallabis buys no wine
    expect(s.funds - funds).toBe(limit * PRICES.pots);
    expect(s.tradeIncome).toBe(limit * PRICES.pots);
    expect(left(s, 'scallabis', 'pots')).toBe(0);
  });

  it('takes up trade again when the year turns', () => {
    const { s, post } = market();
    openRoute(s, 'scallabis');
    setTrade(s, 'pots', 'export');
    for (let visit = 0; visit < 10; visit++) {
      post.goods.pots = 40;
      callAt(s, post, 'scallabis');
    }
    s.tick = TICKS_PER_MONTH * 12 - 1;
    run(s, 1);
    expect(left(s, 'scallabis', 'pots')).toBe(partnerById('scallabis').buys.pots);
  });

  it('leaves the reserve the town asked to keep', () => {
    const { s, store, post } = market();
    openRoute(s, 'scallabis');
    setTrade(s, 'pots', 'export');
    s.tradeLimit.pots = 24;
    store.goods.pots = 16;
    post.goods.pots = 16;
    callAt(s, post, 'scallabis');
    expect(townStock(s, 'pots')).toBe(24);
    callAt(s, post, 'scallabis');
    expect(townStock(s, 'pots')).toBe(24);
  });

  it('sells the town no more than it asked to hold', () => {
    const { s, store, post } = market();
    openRoute(s, 'scallabis');
    setTrade(s, 'olives', 'import');
    s.tradeLimit.olives = 20;
    store.goods.olives = 12;
    callAt(s, post, 'scallabis');
    expect(townStock(s, 'olives')).toBe(20);
    expect(s.tradeSpent).toBe(Math.ceil(8 * PRICES.olives * 1.5));
  });

  it('forgets a threshold when the good is set another way', () => {
    const s = town();
    setTrade(s, 'pots', 'export');
    s.tradeLimit.pots = 24;
    setTrade(s, 'pots', 'import');
    expect(s.tradeLimit.pots).toBeUndefined();
    setTrade(s, 'pots', undefined);
    expect(s.trade.pots).toBeUndefined();
  });
});

describe('goods on the road', () => {
  it('go from the warehouse to the post and away with the caravan', () => {
    const { s, store } = market();
    openRoute(s, 'scallabis');
    store.goods.pots = 40;
    setTrade(s, 'pots', 'export');
    run(s, 4000, () => s.tradeIncome > 0);
    expect(s.tradeIncome).toBeGreaterThan(0);
    expect(store.goods.pots).toBeLessThan(40);
  });

  it('stay in the warehouse when not marked for sale', () => {
    const { s, store } = market();
    openRoute(s, 'scallabis');
    store.goods.pots = 40;
    run(s, 2500);
    expect(store.goods.pots).toBe(40);
    expect(s.tradeIncome).toBe(0);
  });

  it('come in with the caravan and are carted to the warehouse', () => {
    const { s, store } = market();
    openRoute(s, 'corduba');
    setTrade(s, 'wine', 'import');
    run(s, 4000, () => (store.goods.wine ?? 0) > 0);
    expect(store.goods.wine).toBeGreaterThan(0);
    expect(s.tradeSpent).toBeGreaterThan(0);
  });
});

describe('workshops stood down', () => {
  it('take no workers until set to work again', () => {
    const { s } = market();
    const pit = beside(s, 'claypit', 24);
    stepStaffing(s);
    expect(pit.staffed).toBe(true);
    s.idled = ['clay'];
    stepStaffing(s);
    expect(pit.staffed).toBe(false);
    expect(pit.workers).toBe(0);
    s.idled = [];
    stepStaffing(s);
    expect(pit.staffed).toBe(true);
  });
});
