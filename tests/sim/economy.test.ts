import { describe, expect, it } from 'vitest';
import { loadGame, Store } from '../../src/save/save';
import { wageBill, workerShare } from '../../src/sim/economy';
import { createLevel } from '../../src/sim/levels';
import { createSandbox } from '../../src/sim/sandbox';
import { report } from '../../src/sim/step';
import { KINDS, TAX_STEPS, TICKS_PER_MONTH, WAGE_STEPS, WORKER_SHARES } from '../../src/sim/types';
import { run, settled, town, beside } from './helpers';

const year = TICKS_PER_MONTH * 12;

describe('tax and wage steps', { timeout: 30_000 }, () => {
  it('start at Fair and Standard in a new town, and the tables are as designed', () => {
    const s = createLevel('valley');
    expect([s.tax, s.wages]).toEqual([1, 1]);
    expect(TAX_STEPS).toEqual([0.5, 1, 1.5, 2]);
    expect(WAGE_STEPS).toEqual([0.8, 1, 1.25]);
    expect(WORKER_SHARES).toEqual([0.4, 0.45, 0.5]);
  });

  it('T-1: with the defaults a settled sandbox town ends its first year with the funds it always had', () => {
    const s = createSandbox();
    run(s, year);
    expect(Math.floor(s.funds)).toBe(46721); // recorded before tax and wage steps existed
  });

  it('T-2 (tax part): Heavy tax is due at one and a half times Fair', () => {
    const due = (tax: number): number => {
      const s = town();
      s.tax = tax;
      const [h] = settled(s, 1);
      run(s, 30); // before the house grows and settlers come
      return h.tax;
    };
    expect(due(2) / due(1)).toBeCloseTo(1.5, 5);
    expect(due(0) / due(1)).toBeCloseTo(0.5, 5);
    expect(due(3) / due(1)).toBeCloseTo(2, 5);
  });

  it('T-4: Low wages cost 0.8 of the bill and leave workers at 40% of the people', () => {
    const s = town();
    settled(s, 4);
    const farm = beside(s, 'farm');
    farm.workers = KINDS.farm.workers;
    expect(wageBill(s, farm)).toBe(10);
    s.wages = 0;
    expect(wageBill(s, farm)).toBe(8);
    s.wages = 2;
    expect(wageBill(s, farm)).toBe(13); // 12.5, rounded
    s.wages = 0;
    expect(workerShare(s)).toBe(0.4);
    expect(report(s).workers).toBe(Math.floor(60 * 0.4));
    s.wages = 2;
    expect(report(s).workers).toBe(Math.floor(60 * 0.5));
  });

  it('old saves without the settings load as Fair and Standard', () => {
    const s = createLevel('valley');
    const raw = JSON.parse(JSON.stringify(s));
    delete raw.tax;
    delete raw.wages;
    const store: Store = { getItem: () => JSON.stringify(raw), setItem: () => {}, removeItem: () => {} };
    const r = loadGame('valley', store);
    expect(r.ok && [r.state.tax, r.state.wages]).toEqual([1, 1]);
  });

  it('a stored setting outside the table is brought back inside it', () => {
    const raw = { ...JSON.parse(JSON.stringify(createLevel('valley'))), tax: 9, wages: -3 };
    const store: Store = { getItem: () => JSON.stringify(raw), setItem: () => {}, removeItem: () => {} };
    const r = loadGame('valley', store);
    expect(r.ok && [r.state.tax, r.state.wages]).toEqual([3, 0]);
  });
});
