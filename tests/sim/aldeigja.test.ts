import { describe, expect, it } from 'vitest';
import { loadGame, saveGame, Store } from '../../src/save/save';
import { createLevel, LEVELS } from '../../src/sim/levels';
import { priceOf } from '../../src/sim/market';
import { PARTNERS, partnerById } from '../../src/sim/partners';
import { SLOT, SHIP_INTERVAL } from '../../src/sim/ships';
import { SHIP_LOAD, callAt, left, openRoute, partnersOf, setTrade } from '../../src/sim/trade';
import { TICKS_PER_MONTH } from '../../src/sim/types';
import { destinationsOf, expected, voyageMonths } from '../../src/sim/voyages';
import { step } from '../../src/sim/step';
import { TOWNS, OFF_MAP } from '../../src/ui/worldmap';
import { placeText } from '../../src/ui/strings';

const ID = 'aldeigja_p' as const;

function birka() {
  const s = createLevel('birka');
  s.funds = 1e6;
  const dock = { id: s.nextId++, kind: 'dock', x: 5, y: 5, goods: { furs: 60, amber: 40, ivory: 30, arms: 40 }, staffed: true } as never;
  s.buildings.push(dock);
  const warehouse = { id: s.nextId++, kind: 'warehouse', x: 10, y: 5, goods: { furs: 500, amber: 500, ivory: 500, arms: 500 }, staffed: true } as never;
  s.buildings.push(warehouse);
  return { s, dock: dock as never as (typeof s.buildings)[number] };
}

describe('Aldeigja, the eastern partner of Birka', () => {
  it('sells silver and beads, buys furs, amber, ivory and arms, takes a fee of 550 and trades no people', () => {
    const p = partnerById(ID);
    expect(p.civ).toBe('norse');
    expect(p.sea).toBe(true);
    expect(p.fee).toBe(550);
    expect(p.sells).toEqual({ silver: 64, beads: 24 });
    expect(p.buys).toEqual({ furs: 64, amber: 32, ivory: 24, arms: 32 });
    expect(p.slaves).toBeUndefined();
  });

  it('is offered by Birka alone, last in its list, and no existing partner moved', () => {
    for (const l of LEVELS) expect(l.partners.includes(ID), l.id).toBe(l.id === 'birka');
    expect(LEVELS.find((l) => l.id === 'birka')!.partners).toEqual(['hedeby_p', 'kaupang_p', 'ribe_p', 'dyflin_p', ID]);
    expect(partnersOf(createLevel('birka')).map((p) => p.id)).toContain(ID);
    expect(partnersOf(createLevel('fjord')).map((p) => p.id)).not.toContain(ID);
  });

  it('opens for 550 and is a sea destination', () => {
    const s = createLevel('birka');
    s.funds = 549;
    expect(openRoute(s, ID)).toBe(false);
    s.funds = 600;
    expect(openRoute(s, ID)).toBe(true);
    expect(s.funds).toBe(50);
    expect(destinationsOf(s)).toContain(ID);
  });

  it('has its own sailing slot and a voyage time', () => {
    const slots = PARTNERS.filter((p) => p.sea && p.civ === 'norse').map((p) => SLOT[p.id]);
    expect(slots.every((v) => v !== undefined)).toBe(true);
    expect(new Set(slots).size).toBe(slots.length);
    expect(SLOT[ID]).toBeGreaterThanOrEqual(0);
    expect(SLOT[ID]).toBeLessThan(1);
    expect(SHIP_INTERVAL).toBeGreaterThan(0);
    expect(voyageMonths(ID)).toBeGreaterThan(voyageMonths('dyflin_p'));
  });

  it('a ship takes up to 24 furs and pays furs × price (B-2)', () => {
    const { s, dock } = birka();
    openRoute(s, ID);
    setTrade(s, 'furs', 'export');
    const before = s.funds;
    callAt(s, dock, ID);
    expect(dock.goods.furs).toBe(60 - SHIP_LOAD);
    expect(s.funds - before).toBe(SHIP_LOAD * priceOf(s, 'furs'));
  });

  it('buys amber and ivory too, which gives raid spoils a buyer (C-1)', () => {
    const { s, dock } = birka();
    openRoute(s, ID);
    setTrade(s, 'amber', 'export');
    setTrade(s, 'ivory', 'export');
    const before = s.funds;
    callAt(s, dock, ID);
    expect(dock.goods.amber).toBe(40 - 24);
    expect(dock.goods.ivory).toBe(30 - 24);
    expect(s.funds - before).toBe(24 * priceOf(s, 'amber') + 24 * priceOf(s, 'ivory'));
    expect(s.ledger.now.trade).toBe(24 * priceOf(s, 'amber') + 24 * priceOf(s, 'ivory'));
  });

  it('takes no more than 64 furs a year, and the allowance resets with the year (B-3)', () => {
    const { s, dock } = birka();
    openRoute(s, ID);
    setTrade(s, 'furs', 'export');
    let sold = 0;
    for (let i = 0; i < 6; i++) {
      dock.goods.furs = 60;
      const b = dock.goods.furs;
      callAt(s, dock, ID);
      sold += b - (dock.goods.furs ?? 0);
    }
    expect(sold).toBe(64);
    expect(left(s, ID, 'furs')).toBe(0);
    s.tick = TICKS_PER_MONTH * 12 - 1;
    step(s);
    expect(left(s, ID, 'furs')).toBe(64);
  });

  it('pays more per fur after the month-18 rise in the price of furs (B-6)', () => {
    const { s } = birka();
    s.tick = 0;
    const early = priceOf(s, 'furs');
    s.tick = TICKS_PER_MONTH * 19;
    expect(priceOf(s, 'furs')).toBeGreaterThan(early);
  });

  it('sells silver and beads on import, at the usual markup', () => {
    const { s, dock } = birka();
    openRoute(s, ID);
    setTrade(s, 'beads', 'import');
    setTrade(s, 'silver', 'import');
    dock.goods = {};
    callAt(s, dock, ID);
    expect(dock.goods.beads).toBe(24);
    expect(dock.goods.silver).toBe(SHIP_LOAD);
  });

  it('a raid brings home its sale goods, silver and beads (B-7)', () => {
    const { s } = birka();
    const r = expected(s, 'raid', ID);
    expect(r.goods.sort()).toEqual(['beads', 'silver']);
  });

  it('an old Birka save without the route offers it, closed, and nothing else changed (B-4)', () => {
    const s = createLevel('birka');
    const data: Record<string, string> = {};
    const store: Store = { getItem: (k) => data[k] ?? null, setItem: (k, v) => void (data[k] = v), removeItem: (k) => void delete data[k] };
    saveGame(s, store);
    const r = loadGame('birka', store);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(partnersOf(r.state).map((p) => p.id)).toContain(ID);
      expect(r.state.routes).not.toContain(ID);
      expect(r.state.routes).toEqual(s.routes);
    }
  });

  it('is an arrow on the east edge of the northern map, with its name and a line of text (B-1)', () => {
    expect(OFF_MAP[ID]).toBe(true);
    expect(TOWNS[ID][0]).toBeGreaterThan(18);
    expect(TOWNS[ID][1]).toBeGreaterThan(50);
    const t = placeText(ID);
    expect(t.name).toBe('Aldeigja');
    expect(t.line).toMatch(/Volkhov/);
    expect(t.line).not.toMatch(/thrall|slave/i);
  });
});
