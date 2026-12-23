import { describe, expect, it } from 'vitest';
import { Store, loadGame, saveGame, slotKey } from '../../src/save/save';
import { DIFFICULTIES, createLevel, levelOf } from '../../src/sim/levels';
import { exportable, openRoute, townStock } from '../../src/sim/trade';
import { nextSpring, sailing } from '../../src/sim/seasons';
import { stepStaffing } from '../../src/sim/economy';
import { FEUD_SOONER, MIN_RAID_GAP, RAID_CLOSE_MONTHS, RAID_FAVOUR, RAID_SILVER, SHIP_MONTHS, BERTHS, CREW, canSail, crewAway, lostRoll, routeClosed, sail, voyageMonths, voyageRisk } from '../../src/sim/voyages';
import { population } from '../../src/sim/economy';
import { WAREHOUSE_GOOD_CAP } from '../../src/sim/walkers';
import { GameState, TICKS_PER_MONTH } from '../../src/sim/types';
import { createLevel as fresh } from '../../src/sim/levels';
import { run } from './helpers';
import { harbour, stock } from './voyage-helpers';

const month = (n: number): number => n * TICKS_PER_MONTH;
const memory = (): Store => {
  const data: Record<string, string> = {};
  return { getItem: (k) => data[k] ?? null, setItem: (k, v) => void (data[k] = v), removeItem: (k) => void delete data[k] };
};
const BILL = { timber: 24, ore: 6, cloth: 8 };
/** What is still in the town: the warehouses, and what a shed keeps over for its next ship. */
const goodsLeft = (s: GameState): Record<string, number> => {
  const shed = s.buildings.find((b) => b.kind === 'boatshed')!;
  const have = (g: 'timber' | 'ore' | 'cloth'): number => townStock(s, g) + (shed.goods[g] ?? 0) + (shed.fleet?.got[g] ?? 0);
  return { timber: have('timber'), ore: have('ore'), cloth: have('cloth') };
};

/** A harbour with a stocked store and one ship already built. */
function withShip(): ReturnType<typeof harbour> {
  const h = harbour();
  stock(h.store, { timber: 200, ore: 60, cloth: 80, arms: 0 });
  h.shed.fleet = { ships: 1, got: {}, worked: 0 };
  stepStaffing(h.s);
  return h;
}

describe('the boat shed builds a ship', () => {
  it('takes timber, iron and cloth from the warehouse, and a crew\'s months, and uses the goods exactly', () => {
    const { s, shed, store } = harbour();
    stock(store, { timber: 40, ore: 20, cloth: 20 });
    run(s, month(SHIP_MONTHS + 4));
    expect(shed.fleet?.ships).toBe(1);
    expect(goodsLeft(s)).toEqual({ timber: 40 - BILL.timber, ore: 20 - BILL.ore, cloth: 20 - BILL.cloth });
  });
  it('does not finish a ship in fewer months than SHIP_MONTHS', () => {
    const { s, shed, store } = harbour();
    stock(store, { timber: 40, ore: 20, cloth: 20 });
    run(s, month(SHIP_MONTHS - 1));
    expect(shed.fleet?.ships ?? 0).toBe(0);
  });
  it('waits without cloth, and the ship is not built', () => {
    const { s, shed, store } = harbour();
    stock(store, { timber: 40, ore: 20 });
    run(s, month(SHIP_MONTHS + 6));
    expect(shed.fleet?.ships ?? 0).toBe(0);
    store.goods.cloth = 20;
    run(s, month(SHIP_MONTHS + 4));
    expect(shed.fleet?.ships).toBe(1);
  });
  it('builds in winter too, under the roof', () => {
    const { s, shed, store } = harbour();
    stock(store, { timber: 200, ore: 60, cloth: 80 });
    run(s, month(9)); // it is November by now
    expect(sailing(s.tick)).toBe(false);
    const before = shed.fleet?.ships ?? 0;
    run(s, month(SHIP_MONTHS + 1));
    expect(shed.fleet!.ships).toBeGreaterThan(before);
  });
  it('stops at the berths: two ships and no more', () => {
    const { s, shed, store } = harbour();
    stock(store, { timber: 400, ore: 100, cloth: 100 });
    run(s, month(SHIP_MONTHS * 3 + 6));
    expect(BERTHS).toBe(2);
    expect(shed.fleet!.ships).toBe(BERTHS);
    expect(goodsLeft(s).timber).toBe(400 - BERTHS * BILL.timber);
  });
});

describe('sending a ship', () => {
  it('is refused in winter, and says so', () => {
    const { s, shed } = withShip();
    s.tick = month(9);
    expect(canSail(s, shed, 'trade', 'ribe_p')).toBe('winter');
  });
  it('is refused with no ship, no route (trade), too few hands, or a closed route', () => {
    const h = harbour();
    s0(h.s);
    expect(canSail(h.s, h.shed, 'raid', 'ribe_p')).toBe('noship');
    const w = withShip();
    expect(canSail(w.s, w.shed, 'trade', 'ribe_p')).toBe('noroute');
    expect(canSail(w.s, w.shed, 'raid', 'ribe_p')).toBeNull();
    openRoute(w.s, 'ribe_p');
    expect(canSail(w.s, w.shed, 'trade', 'ribe_p')).toBeNull();
    w.s.closed.ribe_p = month(30);
    expect(canSail(w.s, w.shed, 'trade', 'ribe_p')).toBe('closed');
    expect(canSail(w.s, w.shed, 'raid', 'ribe_p')).toBe('closed');
    w.s.closed.ribe_p = 0;
    for (const x of w.houses) x.pop = 1;
    expect(canSail(w.s, w.shed, 'raid', 'ribe_p')).toBe('hands');
  });
  it('is refused for a town that is not by sea', () => {
    const { s, shed } = withShip();
    expect(canSail(s, shed, 'raid', 'kaupang_p')).toBe('nosea');
  });
  it('takes the ship from its berth and sets the voyage out', () => {
    const { s, shed } = withShip();
    openRoute(s, 'ribe_p');
    const v = sail(s, shed, 'trade', 'ribe_p')!;
    expect(v).toBeTruthy();
    expect(shed.fleet!.ships).toBe(0);
    expect(s.voyages).toHaveLength(1);
    expect(v.crew).toBe(CREW.trade);
    expect(v.back).toBe(s.tick + month(voyageMonths('ribe_p')));
    expect(v.phase).toBe('boarding');
    expect(crewAway(s)).toBe(CREW.trade);
  });
  it('a voyage that would land in winter is held until spring, and says so', () => {
    const { s, shed } = withShip();
    s.tick = month(6) + 5;
    const v = sail(s, shed, 'raid', 'hedeby_p')!;
    expect(v.back).toBe(nextSpring(s.tick + month(voyageMonths('hedeby_p'))));
    expect(sailing(v.back)).toBe(true);
  });
  it('a voyage held for spring docks at or after the first tick of spring, not in the last winter month', () => {
    for (let k = 0; k < 20; k++) {
      const { s, shed } = withShip();
      s.tick = month(6) + 5 + k;
      const v = sail(s, shed, 'raid', 'hedeby_p')!;
      if (v.lost) continue;
      const back = v.back;
      let guard = 0;
      while (s.voyages.length && guard++ < 5000) run(s, 1);
      expect(s.tick).toBeGreaterThanOrEqual(back);
      expect(sailing(s.tick)).toBe(true);
    }
  });
  it('its crew leave their jobs: staffing hands out that many fewer workers, and they come back with the ship', () => {
    const { s, shed } = withShip();
    stepStaffing(s);
    const working = (): number => s.buildings.reduce((n, b) => n + b.workers, 0);
    const pool = Math.floor(population(s) * 0.45);
    // short the town so the loss is felt
    s.buildings.forEach((b) => b.kind === 'house' || (b.workers = 0));
    stepStaffing(s);
    const before = working();
    openRoute(s, 'ribe_p');
    sail(s, shed, 'raid', 'ribe_p');
    stepStaffing(s);
    expect(pool - crewAway(s)).toBeGreaterThanOrEqual(0);
    expect(working()).toBeLessThanOrEqual(Math.max(0, Math.min(before, pool - CREW.raid)));
    s.voyages = [];
    stepStaffing(s);
    expect(working()).toBe(before);
  });
  it('shows the risk before it sails, and it is what the ship runs', () => {
    const { s, shed } = withShip();
    const trade = voyageRisk(s, 'trade', 'ribe_p');
    const raid = voyageRisk(s, 'raid', 'ribe_p');
    expect(raid).toBeGreaterThan(trade);
    expect(voyageRisk(s, 'trade', 'hedeby_p')).toBeGreaterThan(trade);
    openRoute(s, 'ribe_p');
    expect(sail(s, shed, 'trade', 'ribe_p')!.risk).toBe(voyageRisk(s, 'trade', 'ribe_p'));
  });
  it('arms in the warehouses lower the risk, and are taken when the ship sails', () => {
    const { s, shed, store } = withShip();
    const bare = voyageRisk(s, 'raid', 'hedeby_p');
    store.goods.arms = 12;
    const armed = voyageRisk(s, 'raid', 'hedeby_p');
    expect(armed).toBeLessThan(bare);
    sail(s, shed, 'raid', 'hedeby_p');
    expect(store.goods.arms).toBeLessThan(12);
  });
  it('the risk stays inside 5% and 60%', () => {
    const { s } = withShip();
    for (const p of ['ribe_p', 'hedeby_p'] as const) for (const aim of ['trade', 'raid'] as const) expect(voyageRisk(s, aim, p)).toBeGreaterThanOrEqual(0.05);
    for (const p of ['ribe_p', 'hedeby_p'] as const) for (const aim of ['trade', 'raid'] as const) expect(voyageRisk(s, aim, p)).toBeLessThanOrEqual(0.6);
  });
});

function s0(s: GameState): void {
  s.tick = 0;
}

describe('outcomes', () => {
  it('are fixed by hash: the same voyage rolls the same', () => {
    expect(lostRoll(5, 1000, 1, 0.3)).toBe(lostRoll(5, 1000, 1, 0.3));
  });
  it('over 1000 sailings at risk 0.1, between 80 and 120 are lost', () => {
    let lost = 0;
    for (let id = 1; id <= 1000; id++) if (lostRoll(id, id * 37, id % 3, 0.1)) lost++;
    expect(lost).toBeGreaterThanOrEqual(80);
    expect(lost).toBeLessThanOrEqual(120);
  });
  it('a lost ship and its crew do not come back, and the people are taken from the houses', () => {
    const { s, shed } = withShip();
    const people = population(s);
    const v = sail(s, shed, 'raid', 'ribe_p')!;
    v.lost = true;
    let before = people;
    for (let i = 0; i < v.back - s.tick + 1000 && !s.news.includes('voyageLost'); i++) {
      before = population(s);
      run(s, 1);
    }
    expect(s.news).toContain('voyageLost');
    expect(s.voyages).toHaveLength(0);
    expect(shed.fleet!.ships).toBe(0);
    expect(before - population(s)).toBe(v.crew);
  });
  it('a trade voyage that comes home sells what it carried, at the partner\'s prices, inside the yearly limit', () => {
    const { s, shed, store } = withShip();
    openRoute(s, 'ribe_p');
    s.trade.cloth = 'export';
    s.trade.wool = 'export';
    store.goods.wool = 100;
    store.goods.cloth = 100;
    const wool = townStock(s, 'wool');
    const v = sail(s, shed, 'trade', 'ribe_p')!;
    v.lost = false;
    const taken = townStock(s, 'wool');
    expect(taken).toBeLessThan(wool);
    // what it carries came out of the warehouse, and none of it sits aboard after the sale
    run(s, v.back - s.tick + 600);
    expect(s.voyages).toHaveLength(0);
    expect(s.tradeIncome).toBeGreaterThan(0);
    expect(shed.fleet!.ships).toBeGreaterThanOrEqual(1); // the ship is home, and the shed has built another meanwhile
    expect(s.traded['ribe_p:wool']).toBeLessThanOrEqual(48);
    expect(townStock(s, 'wool')).toBe(taken);
  });
  it('imports obey the room kept for house goods and the cap on each raw good', () => {
    const run1 = (goods: Record<string, number>): number => {
      const { s, shed, store } = withShip();
      openRoute(s, 'ribe_p');
      s.trade.silver = 'import';
      store.goods = {};
      stock(store, goods);
      const v = sail(s, shed, 'trade', 'ribe_p')!;
      stock(store, goods);
      v.lost = false;
      run(s, v.back - s.tick + 600);
      return store.goods.silver ?? 0;
    };
    // control: an empty-enough store takes the silver
    expect(run1({})).toBeGreaterThan(0);
    // silver already at its cap: no more comes in
    expect(run1({ silver: WAREHOUSE_GOOD_CAP })).toBe(WAREHOUSE_GOOD_CAP);
    // six raw goods at their caps leave only the room kept for the four house goods
    expect(run1({ timber: 48, ore: 48, wool: 48, honey: 48, soapstone: 48, arms: 48 })).toBe(0);
  }, 60000);
  it('a raid brings silver, closes the route, pleases the Jarl and raises the feud', () => {
    const { s, shed } = withShip();
    s.favour = 50;
    const v = sail(s, shed, 'raid', 'hedeby_p')!;
    v.lost = false;
    const home = v.back;
    run(s, home - s.tick + 600);
    expect(s.tradeIncome).toBeGreaterThanOrEqual(RAID_SILVER * CREW.raid * 0.6 - 1);
    expect(s.favour).toBe(50 + RAID_FAVOUR);
    expect(s.closed.hedeby_p).toBeGreaterThanOrEqual(home + month(RAID_CLOSE_MONTHS) - 1000);
    expect(routeClosed(s, 'hedeby_p')).toBe(true);
    expect(s.feud).toBe(1);
    expect(s.news).toContain('raidedRoute');
  });
  it('a closed route cannot be opened, and sends no caravan or ship', () => {
    const { s } = withShip();
    s.closed.ribe_p = month(30);
    expect(openRoute(s, 'ribe_p')).toBe(false);
    s.closed.ribe_p = 0;
    expect(openRoute(s, 'ribe_p')).toBe(true);
  });
});

describe('the feud', () => {
  it('brings the next raid on the town sooner and with a bigger band, and falls with each quiet year', () => {
    const a = fresh('fjord');
    const b = fresh('fjord');
    b.feud = 2;
    for (const s of [a, b]) {
      s.tick = month(30);
      s.nextRaid = 0;
      s.buildings.push({ ...harbour(1).houses[0], id: 999, pop: 400 });
    }
    expect(FEUD_SOONER).toBeGreaterThan(0);
    expect(MIN_RAID_GAP).toBeGreaterThan(0);
    const gap = (s: GameState): number => {
      run(s, 1);
      return s.nextRaid - s.tick;
    };
    expect(gap(b)).toBeLessThan(gap(a));
    expect(b.raiders.length).toBeGreaterThan(a.raiders.length);
    const q = harbour();
    q.s.feud = 2;
    q.s.raidedAt = 0;
    run(q.s, month(12) + 2);
    expect(q.s.feud).toBe(1);
    run(q.s, month(12));
    expect(q.s.feud).toBe(0);
    run(q.s, month(12));
    expect(q.s.feud).toBe(0);
  });
});

describe('the same run twice', () => {
  const play = (): GameState => {
    const { s, shed, store } = harbour();
    stock(store, { timber: 400, ore: 100, cloth: 100, wool: 100, arms: 20 });
    s.trade.wool = 'export';
    openRoute(s, 'ribe_p');
    for (let y = 0; y < 10; y++) {
      run(s, month(2));
      sail(s, shed, y % 2 ? 'raid' : 'trade', y % 2 ? 'hedeby_p' : 'ribe_p');
      run(s, month(10));
      store.goods.timber = 400;
      store.goods.cloth = 100;
      store.goods.ore = 100;
    }
    return s;
  };
  it('gives identical states for ten years', () => {
    expect(JSON.stringify(play())).toBe(JSON.stringify(play()));
    // two ten-year plays: ~0.8 s alone but 2 s or more beside the whole suite, so the 5 s default is too close; allow what the other decade tests allow
  }, 60_000);
});

describe('old saves', () => {
  it('load with no voyages, no closed routes and no feud, and a shed keeps no ships', () => {
    const { s, shed } = harbour();
    const st = memory();
    const raw = JSON.parse(JSON.stringify(s)) as Record<string, unknown>;
    delete raw.voyages;
    delete raw.closed;
    delete raw.feud;
    delete raw.raidedAt;
    st.setItem(slotKey('fjord'), JSON.stringify(raw));
    expect(shed.fleet).toBeUndefined();
    saveGame(s, st);
    st.setItem(slotKey('fjord'), JSON.stringify(raw));
    const r = loadGame('fjord', st);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.state.voyages).toEqual([]);
    expect(r.state.closed).toEqual({});
    expect(r.state.feud).toBe(0);
    expect(r.state.buildings.find((b) => b.kind === 'boatshed')?.fleet).toBeUndefined();
  });
  it('a voyage out survives a save', () => {
    const { s, shed } = withShip();
    sail(s, shed, 'raid', 'ribe_p');
    const st = memory();
    saveGame(s, st);
    const r = loadGame('fjord', st);
    expect(r.ok && r.state.voyages).toHaveLength(1);
    expect(r.ok && r.state.buildings.find((b) => b.kind === 'boatshed')?.fleet).toEqual({ ships: 0, got: {}, worked: 0 });
  });
  it('createLevel starts with the new fields', () => {
    const s = createLevel('fjord');
    expect([s.voyages, s.closed, s.feud, s.raidedAt]).toEqual([[], {}, 0, 0]);
    expect(levelOf(s).id).toBe('fjord');
    expect(DIFFICULTIES.normal.raiders).toBe(1);
  });
});

describe('the remedy for the raids back', () => {
  it('the watchtower, the palisade and the ring fort are on offer wherever a boat shed is, and the card names them', async () => {
    const { LEVELS, offers } = await import('../../src/sim/levels');
    const { textOf } = await import('../../src/ui/strings');
    const { calendarMonth } = await import('../../src/sim/seasons');
    for (const l of LEVELS.filter((x) => offers(x.id, 'boatshed'))) for (const k of ['tower', 'wall', 'fort'] as const) expect(offers(l.id, k), `${l.id} ${k}`).toBe(true);
    for (const l of LEVELS.filter((x) => x.civ === 'rome')) expect(offers(l.id, 'boatshed'), l.id).toBe(false);
    expect(offers('fjord', 'boatshed')).toBe(true);
    const t = textOf('norse');
    expect(t.tools.tower && t.tools.wall && t.tools.fort).toBeTruthy();
    // the Norse year opens in March on the calendar; Rome's is unchanged
    expect(calendarMonth('norse', 0)).toBe(2);
    expect(calendarMonth('rome', 0)).toBe(0);
  });
});

describe('review fixes: slice 5', () => {
  it('a closed route draws no exports to the dock', () => {
    const { s, store } = withShip();
    openRoute(s, 'ribe_p');
    s.trade.wool = 'export';
    store.goods.wool = 100;
    expect(exportable(s, 'wool', true)).toBe(true);
    s.closed.ribe_p = s.tick + month(10);
    expect(exportable(s, 'wool', true)).toBe(false);
  });
  it('a raid coming home never puts the next raid on the town later', () => {
    const { s, shed } = withShip();
    const v = sail(s, shed, 'raid', 'hedeby_p')!;
    v.lost = false;
    s.nextRaid = v.back + month(1); // already close: sooner than a raid-gap away
    const before = s.nextRaid;
    for (let i = 0; i < month(12) && s.feud === 0; i++) run(s, 1);
    expect(s.feud).toBe(1);
    expect(s.tick).toBeLessThan(before);
    expect(s.nextRaid).toBeLessThanOrEqual(before);
  });
  it('a shed lost while its ship is away: the crew still bring the spoils, the ship is lost, and the news says so', () => {
    const { s, shed } = withShip();
    const v = sail(s, shed, 'raid', 'hedeby_p')!;
    v.lost = false;
    const funds = s.funds;
    s.buildings = s.buildings.filter((b) => b.id !== shed.id);
    run(s, v.back - s.tick + 600);
    expect(s.voyages).toHaveLength(0);
    expect(s.funds).toBeGreaterThan(funds);
    expect(s.news).toContain('shipLostAtHome');
    expect(s.news).not.toContain('voyageHome');
  });
  it('a shed with no crew cannot send a ship, and says why', () => {
    const { s, shed } = withShip();
    expect(canSail(s, shed, 'trade', 'ribe_p')).not.toBe('nocrew');
    shed.staffed = false;
    expect(canSail(s, shed, 'raid', 'hedeby_p')).toBe('nocrew');
    expect(sail(s, shed, 'raid', 'hedeby_p')).toBeNull();
  });
});
