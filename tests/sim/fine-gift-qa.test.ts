import { describe, expect, it } from 'vitest';
import { buildingAt, canPlace, place } from '../../src/sim/build';
import { Store, loadGame, saveGame, slotKey } from '../../src/save/save';
import { sendRequest } from '../../src/sim/favour';
import { priceOf } from '../../src/sim/market';
import { FINE_CAP, FINE_GIFT, FINE_GOODS, FINE_RATE, FINE_YEAR, canSendFine, fineAgain, fineChoices, fineFavour, fineNoRoad, sendFine } from '../../src/sim/fine';
import { createLevel } from '../../src/sim/levels';
import { townStock } from '../../src/sim/trade';
import { RAID_FAVOUR, sail } from '../../src/sim/voyages';
import { GameState, Good, TICKS_PER_MONTH } from '../../src/sim/types';
import { beside, run, town } from './helpers';
import { harbour, stock } from './voyage-helpers';
import { stepStaffing } from '../../src/sim/economy';

const memory = (): Store => {
  const data: Record<string, string> = {};
  return { getItem: (k) => data[k] ?? null, setItem: (k, v) => void (data[k] = v), removeItem: (k) => void delete data[k] };
};

function norse(): GameState {
  const s = town();
  s.civ = 'norse';
  s.favour = 40;
  return s;
}
const envoys = (s: GameState) => s.walkers.filter((w) => w.role === 'envoy');
const everyStock = (s: GameState): number[] => s.buildings.flatMap((b) => Object.values(b.goods).map((n) => n ?? 0));

describe('fine gift: where the goods come from (C-3)', () => {
  it('takes from the stores in building order, one envoy per store, and leaves no store negative', () => {
    const s = norse();
    const a = beside(s, 'warehouse');
    const b = beside(s, 'warehouse');
    const c = beside(s, 'warehouse');
    a.goods.amber = 10;
    b.goods.amber = 10;
    c.goods.amber = 10;
    expect(sendFine(s, 'amber')).toBe(true);
    expect([a, b, c].map((x) => x.goods.amber)).toEqual([0, 4, 10]);
    expect(envoys(s).map((e) => e.cargo)).toEqual([10, 6]);
    expect(townStock(s, 'amber')).toBe(14);
    expect(everyStock(s).every((n) => n >= 0)).toBe(true);
  });

  it('takes whole units from stock that holds fractions, leaving the fraction behind', () => {
    const s = norse();
    const a = beside(s, 'warehouse');
    const b = beside(s, 'warehouse');
    a.goods.ivory = 5.5;
    b.goods.ivory = 12.25;
    expect(fineChoices(s)[0].amount).toBe(16); // floor(17.75) capped at 16
    expect(sendFine(s, 'ivory')).toBe(true);
    expect(a.goods.ivory).toBeCloseTo(0.5);
    expect(b.goods.ivory).toBeCloseTo(1.25);
    expect(envoys(s).reduce((n, e) => n + e.cargo, 0)).toBe(16);
    expect(everyStock(s).every((n) => n >= 0)).toBe(true);
  });

  it('counts a warehouse, a trading post and a dock, and nothing else', () => {
    const s = norse();
    const w = beside(s, 'warehouse');
    const market = beside(s, 'market');
    const house = beside(s, 'house');
    market.goods.beads = 30;
    house.goods.beads = 30;
    expect(canSendFine(s)).toBe(false);
    expect(sendFine(s, 'beads')).toBe(false);
    expect(market.goods.beads).toBe(30);
    expect(house.goods.beads).toBe(30);
    const post = beside(s, 'tradepost');
    post.goods.beads = 4;
    w.goods.beads = 0;
    expect(sendFine(s, 'beads')).toBe(true);
    expect(post.goods.beads).toBe(0);
    expect(market.goods.beads).toBe(30);
  });

  it('does not count goods already on a cart or a ship', () => {
    const s = norse();
    const w = beside(s, 'warehouse');
    // a cart already carrying 16 amber, and a warehouse that holds none
    const road = s.walkers.length;
    w.goods.amber = 0;
    s.walkers.push({ ...(envoyLike(s)), cargo: 16, good: 'amber' });
    expect(s.walkers.length).toBe(road + 1);
    expect(townStock(s, 'amber')).toBe(0);
    expect(canSendFine(s)).toBe(false);
    expect(sendFine(s, 'amber')).toBe(false);
    // when 3 are in store, only the 3 go; the cart's 16 are neither added nor taken
    w.goods.amber = 3;
    expect(sendFine(s, 'amber')).toBe(true);
    const cart = s.walkers.find((x) => x.cargo === 16)!;
    expect(cart.cargo).toBe(16);
    expect(envoys(s).reduce((n, e) => n + (e.good === 'amber' && e.cargo !== 16 ? e.cargo : 0), 0)).toBe(3);
  });

  it('takes only the good it names, and refuses a good that is not held while others are', () => {
    const s = norse();
    const w = beside(s, 'warehouse');
    w.goods.furs = 20;
    w.goods.amber = 7;
    expect(sendFine(s, 'ivory')).toBe(false);
    expect(s.lastFine).toBe(-1);
    expect(w.goods).toMatchObject({ furs: 20, amber: 7 });
    expect(sendFine(s, 'silver' as Good)).toBe(false);
    expect(sendFine(s, 'furs')).toBe(true);
    expect(w.goods.furs).toBe(4);
    expect(w.goods.amber).toBe(7);
  });
});

/** An envoy-shaped walker to stand for a cart already on the road. */
function envoyLike(s: GameState) {
  const w = beside(s, 'warehouse');
  w.goods.amber = 1;
  sendFine(s, 'amber'); // spawns a real one to copy
  const real = envoys(s)[0];
  s.walkers.splice(s.walkers.indexOf(real), 1);
  s.lastFine = -1;
  w.goods.amber = 0;
  return real;
}

describe('fine gift: refusals leave everything alone (C-4, C-5)', () => {
  it('refuses when nothing is held, changing nothing', () => {
    const s = norse();
    beside(s, 'warehouse');
    const before = JSON.stringify(s);
    for (const g of ['furs', 'amber', 'ivory', 'beads'] as const) expect(sendFine(s, g)).toBe(false);
    expect(JSON.stringify(s)).toBe(before);
  });

  it('refuses within the year, up to the last tick, and allows it on the tick the year is out', () => {
    const s = norse();
    const w = beside(s, 'warehouse');
    w.goods.furs = 100;
    s.tick = 500;
    expect(sendFine(s, 'furs')).toBe(true);
    expect(s.lastFine).toBe(500);
    expect(FINE_YEAR).toBe(TICKS_PER_MONTH * 12);
    const walkers = s.walkers.length;
    const favour = s.favour;
    s.tick = 500 + FINE_YEAR - 1;
    expect(canSendFine(s)).toBe(false);
    expect(sendFine(s, 'furs')).toBe(false);
    expect(sendFine(s, 'amber')).toBe(false);
    expect(w.goods.furs).toBe(84);
    expect(s.walkers.length).toBe(walkers);
    expect(s.favour).toBe(favour);
    expect(s.lastFine).toBe(500);
    s.tick = 500 + FINE_YEAR;
    expect(fineAgain(s)).toBe(s.tick);
    expect(sendFine(s, 'furs')).toBe(true);
    expect(s.lastFine).toBe(s.tick);
  });

  it('can be sent at tick 0 of a new town (lastFine is -1, never)', () => {
    const s = norse();
    beside(s, 'warehouse').goods.furs = 1;
    s.tick = 0;
    expect(s.lastFine).toBe(-1);
    expect(sendFine(s, 'furs')).toBe(true);
    expect(s.lastFine).toBe(0);
    expect(canSendFine(s)).toBe(false); // a gift at tick 0 still locks the year
  });

  it('the year limit is shared by all four goods: one gift of one good, then none of any', () => {
    const s = norse();
    const w = beside(s, 'warehouse');
    for (const g of ['furs', 'amber', 'ivory', 'beads'] as const) w.goods[g] = 16;
    expect(sendFine(s, 'furs')).toBe(true);
    for (const g of ['amber', 'ivory', 'beads'] as const) expect(sendFine(s, g)).toBe(false);
    expect(w.goods).toMatchObject({ amber: 16, ivory: 16, beads: 16 });
  });
});

describe('fine gift: favour (C-3, C-7)', () => {
  it('is worth × 0.15, rounded, never above 4, never below 0', () => {
    expect(FINE_RATE).toBe(0.15);
    expect(FINE_CAP).toBe(4);
    expect(fineFavour(0)).toBe(0);
    expect(fineFavour(10)).toBe(2); // 1.5 rounds up
    expect(fineFavour(20)).toBe(3);
    expect(fineFavour(26)).toBe(4);
    expect(fineFavour(1e9)).toBe(4);
  });

  it('never pushes his favour past 100', () => {
    const s = norse();
    beside(s, 'warehouse').goods.amber = 16;
    s.favour = 99;
    expect(sendFine(s, 'amber')).toBe(true);
    expect(s.favour).toBeLessThanOrEqual(100);
    expect(s.favour).toBeGreaterThanOrEqual(99);
  });
});

describe('fine gift: Rome (C-6)', () => {
  it('has no gift in a Rome town, even holding the goods, and the goods stay put', () => {
    const s = town();
    expect(s.civ).toBe('rome');
    const w = beside(s, 'warehouse');
    w.goods.amber = 16;
    w.goods.furs = 16;
    expect(fineChoices(s)).toEqual([]);
    expect(canSendFine(s)).toBe(false);
    expect(sendFine(s, 'amber')).toBe(false);
    expect(w.goods.amber).toBe(16);
    expect(s.lastFine).toBe(-1);
  });

  it('leaves the old convoy for a request exactly as it was, and does not touch the fine year', () => {
    const s = town();
    const w = beside(s, 'warehouse');
    w.goods.wine = 30;
    s.request = { want: 'wine', amount: 20, due: s.tick + FINE_YEAR, late: false };
    const favour = s.favour;
    expect(sendRequest(s)).toBe(true);
    expect(w.goods.wine).toBe(10);
    expect(s.lastFine).toBe(-1);
    expect(s.favour).toBeGreaterThan(favour);
    const e = envoys(s);
    expect(e.length).toBeGreaterThan(0);
    expect(e.reduce((n, x) => n + x.cargo, 0)).toBe(20);
    expect(e.every((x) => x.good === 'wine')).toBe(true);
  });
});

/** The Norse level's slot, on ground that has a road to the edge of the map (the level's own bare ground has none). */
function fjordWithRoad(): GameState {
  const s = town();
  s.level = 'fjord';
  s.civ = 'norse';
  return s;
}

describe('fine gift: saving and loading (C-8)', () => {
  it('the year limit survives a save and a load', () => {
    const s = fjordWithRoad();
    beside(s, 'warehouse').goods.amber = 40;
    s.tick = 3 * TICKS_PER_MONTH;
    expect(sendFine(s, 'amber')).toBe(true);
    const store = memory();
    saveGame(s, store);
    const r = loadGame('fjord', store);
    if (!r.ok) throw new Error('not loaded');
    const l = r.state;
    expect(l.lastFine).toBe(s.lastFine);
    expect(fineAgain(l)).toBe(fineAgain(s));
    expect(canSendFine(l)).toBe(false);
    expect(sendFine(l, 'amber')).toBe(false);
    l.tick = fineAgain(l);
    expect(canSendFine(l)).toBe(true);
  });

  it('an old Norse save with no lastFine loads, and can send at once', () => {
    const s = fjordWithRoad();
    beside(s, 'warehouse').goods.furs = 16;
    s.tick = 40 * TICKS_PER_MONTH;
    const old = JSON.parse(JSON.stringify(s)) as Record<string, unknown>;
    delete old.lastFine;
    const store = memory();
    store.setItem(slotKey('fjord'), JSON.stringify(old));
    const r = loadGame('fjord', store);
    if (!r.ok) throw new Error('not loaded');
    expect(r.state.lastFine).toBe(-1);
    expect(canSendFine(r.state)).toBe(true);
    expect(sendFine(r.state, 'furs')).toBe(true);
    expect(r.state.lastFine).toBe(40 * TICKS_PER_MONTH);
  });

  it('a save with a lastFine in the future (corrupt or clock-turned) is not locked for ever', () => {
    const s = fjordWithRoad();
    beside(s, 'warehouse').goods.furs = 16;
    s.tick = 10;
    const bad = JSON.parse(JSON.stringify(s)) as Record<string, unknown>;
    bad.lastFine = 1e12;
    const store = memory();
    store.setItem(slotKey('fjord'), JSON.stringify(bad));
    const r = loadGame('fjord', store);
    if (!r.ok) throw new Error('not loaded');
    expect(canSendFine(r.state)).toBe(true);
  });
});

describe('fine gift: raid spoils (C-1)', () => {
  it('goods a raid brings home can be sent to the Jarl, and are then gone from the store', () => {
    const { s, shed, store } = harbour();
    stock(store, { timber: 30, ore: 8, cloth: 10, arms: 0 });
    shed.fleet = { ships: 1, got: {}, worked: 0 };
    stepStaffing(s);
    s.favour = 50;
    const v = sail(s, shed, 'raid', 'hedeby_p')!;
    v.lost = false;
    run(s, v.back - s.tick + 600);
    expect(s.favour).toBe(50 + RAID_FAVOUR);
    const spoils = fineChoices(s);
    expect(spoils.map((c) => c.good).sort()).toEqual(['amber', 'beads']);
    const had = townStock(s, 'amber');
    expect(had).toBeGreaterThan(0);
    const favour = s.favour;
    expect(sendFine(s, 'amber')).toBe(true);
    expect(townStock(s, 'amber')).toBe(had - Math.min(16, Math.floor(had)));
    expect(s.favour).toBeGreaterThan(favour);
    expect(sendFine(s, 'beads')).toBe(false); // the year is used
  }, 60000);
});

describe('fine gift: determinism', () => {
  it('two identical towns end in the same state after the same gift and the same ticks', () => {
    const make = (): GameState => {
      const s = norse();
      const a = beside(s, 'warehouse');
      const b = beside(s, 'warehouse');
      a.goods.furs = 9;
      b.goods.furs = 9;
      expect(sendFine(s, 'furs')).toBe(true);
      run(s, 600);
      return s;
    };
    expect(JSON.stringify(make())).toBe(JSON.stringify(make()));
  });
});

describe('fine gift: a warehouse with no road to the edge of the map', () => {
  // Was a bug: sendFine took the goods and won the favour, but no envoy appeared. The gift is now refused and the goods stay.
  it('refuses the gift, and the goods and favour stay, rather than lose the goods unseen', () => {
    const s = createLevel('fjord');
    const w = (() => {
      for (let x = 10; x < 40; x++) if (canPlace(s, 'warehouse', x, 20) === null) {
        place(s, 'warehouse', x, 20);
        return buildingAt(s, x, 20)!;
      }
      throw new Error('no room');
    })();
    w.goods.amber = 16;
    const favour = s.favour;
    expect(fineChoices(s)).toEqual([]);
    expect(canSendFine(s)).toBe(false);
    expect(fineNoRoad(s)).toBe(true);
    expect(sendFine(s, 'amber')).toBe(false);
    expect(townStock(s, 'amber')).toBe(16);
    expect(s.favour).toBe(favour);
    expect(s.lastFine).toBe(-1);
  });
});

describe('fine gift: favour already full', () => {
  it('is not possible at 100 favour, so no goods are spent for nothing', () => {
    const s = norse();
    beside(s, 'warehouse').goods.amber = 9;
    s.favour = 100;
    expect(canSendFine(s)).toBe(false);
    expect(sendFine(s, 'amber')).toBe(false);
    expect(townStock(s, 'amber')).toBe(9);
    s.favour = 99;
    expect(sendFine(s, 'amber')).toBe(true);
  });

  it('never wins more than the cap even from the dearest good at a full load', () => {
    const s = norse();
    expect(fineFavour(FINE_GIFT * Math.max(...FINE_GOODS.map((g) => priceOf(s, g))))).toBeLessThanOrEqual(FINE_CAP);
  });
});
