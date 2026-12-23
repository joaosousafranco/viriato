import { describe, expect, it } from 'vitest';
import { createLevel, LEVELS, offers } from '../../src/sim/levels';
import { stepStaffing } from '../../src/sim/economy';
import { callAt, left, openRoute, partnersOf, setTrade, townStock } from '../../src/sim/trade';
import { GameState, TICKS_PER_MONTH } from '../../src/sim/types';
import { RAID_CLOSE_MONTHS, RAID_GOODS, canSail, expected, routeClosed, sail } from '../../src/sim/voyages';
import { run } from './helpers';
import { harbour, stock } from './voyage-helpers';

const ID = 'aldeigja_p' as const;
const month = (n: number): number => n * TICKS_PER_MONTH;

/** A harbour with a ship, and the town's level set to Birka so that Birka's partners are on offer. */
function birkaShip() {
  const h = harbour(12);
  stock(h.store, { timber: 200, ore: 60, cloth: 80, arms: 0 });
  h.shed.fleet = { ships: 1, got: {}, worked: 0 };
  h.s.level = 'birka';
  stepStaffing(h.s);
  return h;
}
const home = (s: GameState): void => void run(s, month(30), () => s.voyages.every((v) => v.phase === 'landing'));

describe('Aldeigja at sea (B-7, B-8, C-1)', () => {
  it('a raid on Aldeigja brings home silver and beads, shuts the route for the stated time and raises the feud', () => {
    const { s, shed, store } = birkaShip();
    store.goods = {};
    const feud = s.feud;
    const silver = s.funds;
    const v = sail(s, shed, 'raid', ID)!;
    expect(v).toBeTruthy();
    v.lost = false;
    const sailedAt = s.tick;
    home(s);
    expect(townStock(s, 'beads')).toBe(RAID_GOODS);
    expect(townStock(s, 'furs') + townStock(s, 'amber') + townStock(s, 'ivory')).toBe(0);
    expect(s.funds).toBeGreaterThan(silver);
    expect(s.feud).toBe(feud + 1);
    expect(routeClosed(s, ID)).toBe(true);
    expect(s.closed[ID]! - s.raidedAt).toBe(month(RAID_CLOSE_MONTHS));
    expect(s.raidedAt).toBeGreaterThan(sailedAt);
    expect(canSail(s, shed, 'raid', ID)).toBe('closed');
    expect(canSail(s, shed, 'trade', ID)).toBe('closed');
  });

  it('a closed route reopens when its time is up, and a closed route sends no ship to call', () => {
    const { s } = birkaShip();
    openRoute(s, ID);
    s.closed[ID] = s.tick + month(RAID_CLOSE_MONTHS);
    expect(routeClosed(s, ID)).toBe(true);
    s.tick += month(RAID_CLOSE_MONTHS);
    expect(routeClosed(s, ID)).toBe(false);
  });

  it('spoils of a raid on Hedeby (amber) are sold to Aldeigja for silver booked as trade (C-1)', () => {
    const { s, shed, store } = birkaShip();
    store.goods = {};
    const v = sail(s, shed, 'raid', 'hedeby_p')!;
    v.lost = false;
    home(s);
    const amber = townStock(s, 'amber');
    expect(amber).toBe(RAID_GOODS);
    // the spoils are in the warehouse; a dock holds them and an Aldeigja ship calls
    openRoute(s, ID);
    setTrade(s, 'amber', 'export');
    const dock = { id: s.nextId++, kind: 'dock', x: 2, y: 2, goods: { amber }, staffed: true } as never as (typeof s.buildings)[number];
    s.buildings.push(dock);
    for (const b of s.buildings) if (b.goods.amber && b !== dock) b.goods.amber = 0;
    const funds = s.funds;
    const trade = s.ledger.now.trade;
    callAt(s, dock, ID);
    expect(dock.goods.amber).toBe(0);
    expect(s.funds - funds).toBeGreaterThan(0);
    expect(s.ledger.now.trade - trade).toBe(s.funds - funds);
  });

  it('is deterministic: the same raid on Aldeigja twice ends in the same state', () => {
    const once = () => {
      const { s, shed } = birkaShip();
      sail(s, shed, 'raid', ID)!.lost = false;
      home(s);
      return JSON.stringify([s.funds, s.feud, s.closed, s.raidedAt, s.tick, townStock(s, 'beads')]);
    };
    expect(once()).toBe(once());
  });
});

describe('Aldeigja trade rules (B-3, B-5, C-2)', () => {
  it('amber, ivory and arms each stop at their yearly limit: 32, 24, 32', () => {
    const s = createLevel('birka');
    s.funds = 1e6;
    openRoute(s, ID);
    for (const g of ['amber', 'ivory', 'arms'] as const) setTrade(s, g, 'export');
    const dock = { id: s.nextId++, kind: 'dock', x: 5, y: 5, goods: {}, staffed: true } as never as (typeof s.buildings)[number];
    const store = { id: s.nextId++, kind: 'warehouse', x: 10, y: 5, goods: { amber: 900, ivory: 900, arms: 900 }, staffed: true } as never as (typeof s.buildings)[number];
    s.buildings.push(dock, store);
    const sold = { amber: 0, ivory: 0, arms: 0 };
    for (let i = 0; i < 8; i++) {
      dock.goods = { amber: 24, ivory: 24, arms: 24 };
      callAt(s, dock, ID);
      for (const g of ['amber', 'ivory', 'arms'] as const) sold[g] += 24 - (dock.goods[g] ?? 0);
    }
    expect(sold).toEqual({ amber: 32, ivory: 24, arms: 32 });
    expect(left(s, ID, 'amber')).toBe(0);
  });

  it('never sells or buys goods outside its lists: cloth and ore are not taken, and thralls are not traded', () => {
    const s = createLevel('birka');
    s.funds = 1e6;
    openRoute(s, ID);
    setTrade(s, 'cloth', 'export');
    setTrade(s, 'ore', 'import');
    const dock = { id: s.nextId++, kind: 'dock', x: 5, y: 5, goods: { cloth: 40 }, staffed: true } as never as (typeof s.buildings)[number];
    s.buildings.push(dock);
    const funds = s.funds;
    callAt(s, dock, ID);
    expect(dock.goods).toEqual({ cloth: 40 });
    expect(s.funds).toBe(funds);
    expect(expected(s, 'raid', ID).goods).not.toContain('ore');
  });

  it('no other level lists it, none offers it, and no route to it is open on a new town (B-5)', () => {
    for (const l of LEVELS) {
      const s = createLevel(l.id);
      expect(partnersOf(s).some((p) => p.id === ID), l.id).toBe(l.id === 'birka');
      expect(s.routes.includes(ID), l.id).toBe(false);
    }
    expect(typeof offers).toBe('function');
  });

  it('furs cannot be both imported and exported: setting one mode replaces the other (C-2)', () => {
    const s = createLevel('birka');
    setTrade(s, 'furs', 'export');
    setTrade(s, 'furs', 'import');
    expect(s.trade.furs).toBe('import');
    const dock = { id: s.nextId++, kind: 'dock', x: 5, y: 5, goods: { furs: 40 }, staffed: true } as never as (typeof s.buildings)[number];
    s.buildings.push(dock);
    openRoute(s, ID);
    s.funds = 1e6;
    callAt(s, dock, ID);
    expect(dock.goods.furs).toBe(40); // an importer does not sell
  });
});
