import { describe, expect, it } from 'vitest';
import { CIVS, FOREIGN_ROUTE_FAVOUR, civById } from '../../src/sim/civs';
import { LEVELS, createLevel } from '../../src/sim/levels';
import { PARTNERS, partnerById } from '../../src/sim/partners';
import { CARAVAN_LOAD, callAt, left, openRoute, partnersOf, setTrade, townStock } from '../../src/sim/trade';
import { CARAVAN_INTERVAL, stepStaffing } from '../../src/sim/economy';
import { ROMAN_GOODS, Good, Kind, PRICES, PRODUCES, TICKS_PER_MONTH } from '../../src/sim/types';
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
    for (const g of ROMAN_GOODS) {
      expect(PARTNERS.some((p) => p.buys[g]), `buyer for ${g}`).toBe(true);
      expect(PARTNERS.some((p) => p.sells[g]), `seller of ${g}`).toBe(true);
    }
  });
});

describe('Hispalis and Ostia', () => {
  it('are two more towns to trade with: Hispalis by land, Ostia by sea', () => {
    expect(partnerById('hispalis').sea).toBeUndefined();
    expect(partnerById('hispalis').civ).toBe('rome');
    expect(partnerById('ostia').sea).toBe(true);
    expect(partnerById('ostia').fee).toBe(600);
    expect(Object.keys(partnerById('hispalis').sells).sort()).toEqual(['furniture', 'oil']);
    expect(Object.keys(partnerById('hispalis').buys).sort()).toEqual(['pots', 'timber']);
    expect(Object.keys(partnerById('ostia').sells).sort()).toEqual(['furniture', 'wine']);
    expect(Object.keys(partnerById('ostia').buys).sort()).toEqual(['arms', 'oil', 'wine']);
  });
  it('start with yearly quotas of 48 to 72', () => {
    for (const id of ['hispalis', 'ostia'] as const) for (const side of ['sells', 'buys'] as const) for (const n of Object.values(partnerById(id)[side])) expect(n).toBeGreaterThanOrEqual(48), expect(n).toBeLessThanOrEqual(72);
  });
  it('are offered only from Balsa on, and every partner a level lists exists', () => {
    const ids = PARTNERS.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const level of LEVELS) {
      // Hispalis arrives with Balsa; Ostia with Emerita
      if (level.step < 5) expect(level.partners).not.toContain('hispalis');
      if (level.step < 7) expect(level.partners).not.toContain('ostia');
      for (const p of level.partners) expect(ids).toContain(p);
      expect(ids).not.toContain(level.id);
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

  it('every land partner of every level sends a caravan within one interval', () => {
    for (const p of PARTNERS.filter((o) => !o.sea)) {
      const { s } = market();
      s.routes.push(p.id);
      let seen = false;
      run(s, CARAVAN_INTERVAL + 1, () => (seen ||= s.walkers.some((w) => w.role === 'caravan' && w.partner === p.id)));
      expect(seen, p.id).toBe(true);
    }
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

describe('a good held in store', () => {
  it('goes to the warehouse, and no workshop takes it out', () => {
    const s = town();
    settled(s, 6);
    const store = beside(s, 'warehouse', 14);
    beside(s, 'claypit');
    const pottery = beside(s, 'pottery', 10);
    s.stockpiled = ['clay'];
    run(s, 1500);
    expect(store.goods.clay ?? 0).toBeGreaterThan(0);
    expect(pottery.goods.clay ?? 0).toBe(0);
    s.stockpiled = [];
    run(s, 600);
    expect(pottery.goods.clay ?? 0).toBeGreaterThan(0);
  });

  it('is not carried to the markets or gathered for sale', () => {
    const s = town();
    settled(s, 6);
    const store = beside(s, 'warehouse', 14);
    store.goods.pots = 40;
    const market = beside(s, 'market');
    const post = beside(s, 'tradepost', 18);
    expect(openRoute(s, 'scallabis')).toBe(true);
    setTrade(s, 'pots', 'export');
    s.stockpiled = ['pots'];
    run(s, 900);
    expect(store.goods.pots).toBe(40);
    expect(market.goods.pots ?? 0).toBe(0);
    expect(post.goods.pots ?? 0).toBe(0);
  });

  it('is not sold even from what already lies at the trading post', () => {
    const s = town();
    const post = beside(s, 'tradepost', 18);
    post.goods.pots = 16;
    setTrade(s, 'pots', 'export');
    s.stockpiled = ['pots'];
    callAt(s, post, 'scallabis');
    expect(post.goods.pots).toBe(16);
  });
});

describe('civilizations and trade', () => {
  it('leave every level reaching the same towns as before', () => {
    expect(LEVELS.map((l) => [l.id, partnersOf(createLevel(l.id)).map((p) => p.id)])).toEqual(
      LEVELS.map((l) => [l.id, PARTNERS.filter((p) => l.partners.includes(p.id)).map((p) => p.id)]),
    );
  });

  it('leave favour where it was when a route to a Roman town is opened', () => {
    const s = town();
    const before = s.favour;
    expect(openRoute(s, 'scallabis')).toBe(true);
    expect(s.favour).toBe(before);
  });

  it('cost favour when the town belongs to another civilization that lived at the same time', () => {
    const s = town();
    const p = partnerById('scallabis');
    const other = { ...civById('rome'), id: 'other' as never, from: 100, to: 700 };
    CIVS.push(other);
    (p as { civ: string }).civ = 'other';
    try {
      const before = s.favour;
      expect(openRoute(s, 'scallabis')).toBe(true);
      expect(s.favour).toBe(before + FOREIGN_ROUTE_FAVOUR);
    } finally {
      CIVS.pop();
      p.civ = 'rome';
    }
  });

  it('keep a town out of reach when its civilization never lived at the same time', () => {
    const s = town();
    const p = partnerById('scallabis');
    CIVS.push({ ...civById('rome'), id: 'early' as never, from: -900, to: -300 });
    (p as { civ: string }).civ = 'early';
    try {
      expect(partnersOf(s).map((x) => x.id)).not.toContain('scallabis');
      expect(openRoute(s, 'scallabis')).toBe(false);
    } finally {
      CIVS.pop();
      p.civ = 'rome';
    }
  });
});
