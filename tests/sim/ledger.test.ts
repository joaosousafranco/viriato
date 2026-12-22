import { describe, expect, it } from 'vitest';
import { loadGame, Store } from '../../src/save/save';
import { paint, place } from '../../src/sim/build';
import { donate } from '../../src/sim/purse';
import { sendRequest } from '../../src/sim/favour';
import { INCOME, LedgerLine, SPENDING, book, ledgerTotal, newBooks, rollLedger } from '../../src/sim/ledger';
import { createLevel } from '../../src/sim/levels';
import { createSandbox } from '../../src/sim/sandbox';
import { openRoute, partnersOf, setTrade } from '../../src/sim/trade';
import { GOODS, KINDS, TICKS_PER_MONTH } from '../../src/sim/types';
import { step } from '../../src/sim/step';
import { beside, run, settled, town } from './helpers';

const year = TICKS_PER_MONTH * 12;

describe('the yearly ledger', { timeout: 30_000 }, () => {
  it('a new town has empty books for the year it is in', () => {
    const s = createLevel('valley');
    expect(s.ledger.year).toBe(0);
    expect(Object.values(s.ledger.now).every((n) => n === 0)).toBe(true);
    expect(Object.values(s.ledger.last).every((n) => n === 0)).toBe(true);
  });

  it('T-5: 500 in taxes and 300 in wages show as last year once the year turns, and this year starts at 0', () => {
    const s = town();
    book(s, 'taxes', 500);
    book(s, 'wages', 300);
    expect(s.ledger.now.taxes).toBe(500);
    run(s, year - 1);
    expect(s.ledger.now.taxes).toBeGreaterThanOrEqual(500); // still the first year
    run(s, 1);
    expect(s.ledger.year).toBe(1);
    expect(s.ledger.last.taxes).toBeGreaterThanOrEqual(500);
    expect(s.ledger.last.wages).toBeGreaterThanOrEqual(300);
    expect(s.ledger.now.taxes).toBeLessThan(10);
  });

  it('rolls only when the year has turned, and drops books older than last year', () => {
    const s = town();
    book(s, 'fees', 7);
    rollLedger(s);
    expect(s.ledger.now.fees).toBe(7);
    s.tick = year * 2 + 5;
    rollLedger(s);
    expect(s.ledger.year).toBe(2);
    expect(s.ledger.last.fees).toBe(0); // the year before was a blank one
  });

  it('names every income and spending line once', () => {
    const lines: LedgerLine[] = [...INCOME, ...SPENDING];
    expect(new Set(lines).size).toBe(lines.length);
    expect(Object.keys(createLevel('valley').ledger.now).sort()).toEqual([...lines].sort());
  });

  it('a save from before the ledger gets empty books for the year it was saved in', () => {
    const s = createLevel('valley');
    s.tick = year * 3 + 10;
    const raw = JSON.parse(JSON.stringify(s));
    delete raw.ledger;
    const store: Store = { getItem: () => JSON.stringify(raw), setItem: () => {}, removeItem: () => {} };
    const r = loadGame('valley', store);
    expect(r.ok && r.state.ledger.year).toBe(3);
    expect(r.ok && ledgerTotal(r.state.ledger.now)).toBe(0);
  });

  it('funds change equals income minus spending over a busy year (every money movement is booked)', () => {
    const s = createSandbox();
    s.funds = 20000;
    s.savings = 400;
    s.ledger = newBooks(s.tick); // the sandbox's own building is not part of the year
    for (const g of GOODS) setTrade(s, g, 'export');
    const start = s.funds;
    // things done by the player along the way
    paint(s, 'road', Array.from({ length: 6 }, (_, i) => ({ x: 8 + i, y: 3 })));
    place(s, 'well', 9, 5);
    donate(s, 100);
    s.request = { want: 'money', amount: 150, due: year, late: false };
    expect(sendRequest(s)).toBe(true);
    run(s, year + year / 2); // into the second year: this year and last are both on the books
    const lines = [s.ledger.now, s.ledger.last];
    const sum = (set: readonly LedgerLine[]): number => lines.reduce((n, l) => n + set.reduce((m, k) => m + l[k], 0), 0);
    expect(sum(INCOME) - sum(SPENDING)).toBeCloseTo(s.funds - start, 6);
    expect(sum(INCOME)).toBeGreaterThan(0);
    for (const k of ['taxes', 'trade', 'wages', 'salary'] as const) expect(sum([k]), k).toBeGreaterThan(0);
    expect(s.ledger.now.requests + s.ledger.last.requests).toBe(150);
    expect(s.ledger.now.gifts + s.ledger.last.gifts).toBe(100);
  });

  it('building and clearing the land book what they cost', () => {
    const s = town();
    const start = s.funds;
    const before = s.ledger.now.building;
    beside(s, 'well');
    expect(s.ledger.now.building - before).toBe(KINDS.well.cost);
    expect(s.funds).toBe(start - KINDS.well.cost);
  });

  it('opening a trade route books its fee, and a quiet town books its wages and taxes', () => {
    const s = town();
    settled(s, 6);
    const [p] = partnersOf(s);
    const fee = p.fee;
    s.funds = 5000;
    s.ledger = newBooks(s.tick);
    const start = s.funds;
    expect(openRoute(s, p.id)).toBe(true);
    expect(s.ledger.now.fees).toBe(fee);
    run(s, year);
    const sum = (set: readonly LedgerLine[]): number => set.reduce((m, k) => m + s.ledger.now[k] + s.ledger.last[k], 0);
    expect(sum(INCOME) - sum(SPENDING)).toBeCloseTo(s.funds - start, 6);
  });
});

describe('the ledger at the year boundary', () => {
  it('the pay of the first month of a new year goes in the new year, not the old', () => {
    const s = town();
    s.salary = 2; // pays 5 a month
    s.funds = 1000;
    s.tick = year - 1;
    step(s);
    expect(s.ledger.year).toBe(1);
    expect(s.ledger.now.salary).toBe(5);
    expect(s.ledger.last.salary).toBe(0);
  });
});
