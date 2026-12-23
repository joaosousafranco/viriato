import { describe, expect, it } from 'vitest';
import { WAREHOUSE_GOOD_CAP } from '../../src/sim/walkers';
import { KINDS } from '../../src/sim/types';
import { workerShare } from '../../src/sim/economy';
import { beside, run, settled, town } from './helpers';

describe('market buyers fetch house goods straight from a trading post', () => {
  it('walks to a staffed trading post holding an imported good, with no warehouse about', () => {
    const s = town();
    settled(s, 8);
    const p = beside(s, 'tradepost', 16);
    const m = beside(s, 'market', 22);
    p.staffed = true;
    s.trade.furniture = 'import';
    p.goods.furniture = 16;
    let fetched = false;
    run(s, 300, () => (fetched = m.goods.furniture !== undefined && m.goods.furniture > 0));
    expect(fetched).toBe(true);
    expect(p.goods.furniture ?? 0).toBeLessThan(16);
  });

  it('leaves a post alone when its good is not being imported', () => {
    const s = town();
    settled(s, 8);
    const p = beside(s, 'tradepost', 16);
    const m = beside(s, 'market', 22);
    p.staffed = true;
    p.goods.furniture = 16;
    run(s, 300);
    expect(m.goods.furniture ?? 0).toBe(0);
    expect(p.goods.furniture).toBe(16);
  });
});

describe('market buyers fetch only from a working post or dock', () => {
  it('does not fetch from an unstaffed trading post', () => {
    const s = town();
    settled(s, 8);
    const p = beside(s, 'tradepost', 16);
    const m = beside(s, 'market', 22);
    s.trade.furniture = 'import';
    p.goods.furniture = 16;
    // hands for the market alone: staffing goes in a fixed order and the market comes before the post, so the post is left without a crew
    const houses = s.buildings.filter((b) => b.kind === 'house');
    const hands = Math.ceil(KINDS.market.workers / workerShare(s));
    const thin = (): void => {
      for (const h of houses) h.pop = h === houses[0] ? hands : 0; // newcomers arrive in the town; send them off again
    };
    thin();
    run(s, 10, () => (thin(), false));
    expect(m.staffed, 'the market has a crew').toBe(true);
    expect(p.staffed, 'the post has none').toBe(false);
    let crewed = false;
    run(s, 300, () => (thin(), (crewed ||= p.staffed), false));
    expect(crewed, 'the post was never crewed').toBe(false);
    expect(m.goods.furniture ?? 0).toBe(0);
    expect(p.goods.furniture).toBe(16);
  });

  it('feeds a market from a staffed dock whose good is imported', () => {
    const s = town();
    settled(s, 8);
    const d = beside(s, 'tradepost', 16);
    d.kind = 'dock'; // the buyer's rule looks at the kind and the store only, so no water is needed
    const m = beside(s, 'market', 22);
    d.staffed = true;
    s.trade.furniture = 'import';
    d.goods.furniture = 16;
    let fetched = false;
    run(s, 300, () => (fetched = (m.goods.furniture ?? 0) > 0));
    expect(fetched).toBe(true);
    expect(d.goods.furniture ?? 0).toBeLessThan(16);
  });
});

describe('a trading post carts its fullest good first and skips one it cannot place', () => {
  it('sends the fullest imported good to the warehouse first', () => {
    const s = town();
    settled(s, 8);
    const p = beside(s, 'tradepost', 16);
    const w = beside(s, 'warehouse', 22);
    p.staffed = true;
    w.staffed = true;
    s.trade.pots = 'import';
    s.trade.oil = 'import';
    p.goods.pots = 16;
    p.goods.oil = 48;
    let first: string | undefined;
    run(s, 100, () => {
      first = s.walkers.find((x) => x.role === 'cart' && x.home === p.id)?.good;
      return first !== undefined;
    });
    expect(first).toBe('oil');
  });

  it('carts a good that fits when the fullest one has no room anywhere', () => {
    const s = town();
    settled(s, 8);
    const p = beside(s, 'tradepost', 16);
    const w = beside(s, 'warehouse', 22);
    p.staffed = true;
    w.staffed = true;
    s.trade.pots = 'import';
    s.trade.oil = 'import';
    w.goods.oil = WAREHOUSE_GOOD_CAP; // full of oil: the warehouse takes no more of it
    p.goods.oil = 48;
    p.goods.pots = 16;
    let first: string | undefined;
    run(s, 100, () => {
      first = s.walkers.find((x) => x.role === 'cart' && x.home === p.id)?.good;
      return first !== undefined;
    });
    expect(first).toBe('pots');
  });
});
