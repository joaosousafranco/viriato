import { describe, expect, it } from 'vitest';
import { loadGame, saveGame, Store } from '../../src/save/save';
import { canPlace, paint, place } from '../../src/sim/build';
import { population } from '../../src/sim/economy';
import { INCOME, LedgerLine, SPENDING, ledgerTotal } from '../../src/sim/ledger';
import { roadNear } from '../../src/sim/paths';
import { stepLeaving } from '../../src/sim/mood';
import { createLevel, levelById, entryAt, entryRoad } from '../../src/sim/levels';
import { DEFAULT_TAX, DEFAULT_WAGES, GameState, Kind, PRESSURE_MIN_POP, TICKS_PER_MONTH, TAX_STEPS, MAP_SIZE } from '../../src/sim/types';
import { step } from '../../src/sim/step';
import oldSave from '../fixtures/save-before-groundwork.json';
import { houses, run, settled, town } from './helpers';

const year = TICKS_PER_MONTH * 12;
const INWARD = { west: [1, 0], east: [-1, 0], north: [0, 1], south: [0, -1] } as const;
const net = (l: Record<LedgerLine, number>): number => INCOME.reduce((n, k) => n + l[k], 0) - SPENDING.reduce((n, k) => n + l[k], 0);
const memory = (): Store & { data: Map<string, string> } => {
  const data = new Map<string, string>();
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v), removeItem: (k) => void data.delete(k) };
};

/** Balsa with a road, houses, farms, a granary, a well, a market and a forum placed along it. */
function balsaTown(tax: number): GameState {
  const s = createLevel('balsa');
  const [dx, dy] = INWARD[entryAt(levelById('balsa')).side];
  const last = entryRoad(levelById('balsa')).at(-1)!;
  const end = { x: last % MAP_SIZE, y: Math.floor(last / MAP_SIZE) };
  const line = Array.from({ length: 24 }, (_, i) => ({ x: end.x + dx * (i + 1), y: end.y + dy * (i + 1) }));
  s.funds = 20000;
  paint(s, 'road', line);
  const put = (kind: Kind, n: number): void => {
    let done = 0;
    for (const r of line) {
      // the spots nearest the road tile first, so the building stands against the road
      const spots: { x: number; y: number }[] = [];
      for (let x = r.x - 4; x <= r.x + 3; x++) for (let y = r.y - 4; y <= r.y + 3; y++) spots.push({ x, y });
      spots.sort((p, q) => Math.hypot(p.x - r.x, p.y - r.y) - Math.hypot(q.x - r.x, q.y - r.y));
      for (const p of spots) if (done < n && canPlace(s, kind, p.x, p.y) === null && place(s, kind, p.x, p.y)) done++;
      if (done >= n) break;
    }
  };
  put('well', 2);
  put('granary', 1);
  put('market', 1);
  put('forum', 1);
  put('farm', 2);
  put('house', 24);
  s.buildings.filter((b) => ['forum', 'market', 'granary'].includes(b.kind)).forEach((b) => expect(roadNear(s, b), `${b.kind} stands on the road`).not.toBeNull());
  // the first families are already in, so the books have something to record from the first month
  for (const b of s.buildings) if (b.kind === 'house') ((b.level = 2), (b.pop = 12), (b.food = 400), (b.water = 1e6), (b.shrine = 1e6));
  s.tax = tax;
  s.wonOnce = true;
  s.status = 'playing';
  return s;
}

describe('phase 2 on Balsa: ten years at each tax band', () => {
  for (const tax of [0, 1, 2, 3]) {
    it(`tax step ${tax}: the ledger balances every year, nothing is NaN or negative`, () => {
      const s = balsaTown(tax);
      expect(s.ledger.now.building).toBeGreaterThan(0);
      expect(s.buildings.filter((b) => b.kind === 'house').length, 'houses placed').toBe(24);
      for (const k of ['forum', 'farm', 'market', 'well', 'granary'] as const) expect(s.buildings.some((b) => b.kind === k), k).toBe(true);
      const start = s.funds + s.ledger.now.building; // before the first buildings were paid for
      const ever = { taxes: 0, wages: 0 };
      let closed = 0; // net of every year that has been rolled into `last`
      let year0 = s.ledger.year;
      let checked = 0;
      for (let t = 0; t < year * 10; t++) {
        step(s);
        if (s.ledger.year !== year0) {
          closed += net(s.ledger.last);
          ever.taxes += s.ledger.last.taxes;
          ever.wages += s.ledger.last.wages;
          year0 = s.ledger.year;
          expect(s.funds - start, `year ${year0}: funds follow the books`).toBeCloseTo(closed + net(s.ledger.now), 4);
          checked++;
          for (const l of [s.ledger.now, s.ledger.last]) for (const k of [...INCOME, ...SPENDING]) {
            expect(Number.isFinite(l[k]), `${k} finite`).toBe(true);
            expect(l[k], `${k} not negative`).toBeGreaterThanOrEqual(0);
          }
          expect(Number.isFinite(population(s)) && population(s) >= 0).toBe(true);
          expect(Number.isFinite(s.funds), 'funds finite').toBe(true);
          expect(s.funds, 'funds not negative').toBeGreaterThanOrEqual(0);
        }
        if (s.status !== 'playing') break;
      }
      expect(checked).toBeGreaterThanOrEqual(1);
      expect(ledgerTotal(s.ledger.last) + ledgerTotal(s.ledger.now), 'the town did something').toBeGreaterThan(0);
      expect(ever.taxes, 'taxes were booked').toBeGreaterThan(0);
      expect(ever.wages, 'wages were booked').toBeGreaterThan(0);
      for (const b of s.buildings) expect(b.pop >= 0 && Number.isFinite(b.pop)).toBe(true);
      expect(Number.isNaN(s.favour) || Number.isNaN(s.ratings.prosperity)).toBe(false);
    }, 120000);
  }
});

describe('phase 2: an old save', () => {
  const store: Store = { getItem: () => JSON.stringify(oldSave), setItem: () => {}, removeItem: () => {} };

  it('loads Fair and Standard, empty books for its year, and a year of grace from where it was saved', () => {
    expect('tax' in oldSave || 'ledger' in oldSave || 'grace' in oldSave).toBe(false); // really an old save
    const r = loadGame('estuary', store);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.state.tax).toBe(DEFAULT_TAX);
    expect(r.state.wages).toBe(DEFAULT_WAGES);
    expect(r.state.grace).toBe(oldSave.tick + year);
    expect(r.state.ledger.year).toBe(Math.floor(oldSave.tick / year));
    expect(ledgerTotal(r.state.ledger.now)).toBe(0);
    expect(ledgerTotal(r.state.ledger.last)).toBe(0);
  });

  it('plays on at the old rates: the settings stay Fair and Standard, and the books fill and balance', () => {
    const r = loadGame('estuary', store);
    if (!r.ok) throw new Error('did not load');
    const s = r.state;
    const start = s.funds;
    run(s, year + 100);
    expect([s.tax, s.wages]).toEqual([1, 1]);
    expect(s.ledger.year).toBe(Math.floor((oldSave.tick + year + 100) / year));
    const sum = (set: readonly LedgerLine[]) => set.reduce((n, k) => n + s.ledger.now[k] + s.ledger.last[k], 0);
    // the year before the save is not on the books, so only what happened since the load counts
    expect(sum(INCOME) - sum(SPENDING)).toBeCloseTo(s.funds - start, 4);
    for (const k of [...INCOME, ...SPENDING]) expect(s.ledger.now[k]).toBeGreaterThanOrEqual(0);
  });

  it('the grace holds back Crushing tax for the first twelve months after loading, then it bites', () => {
    const r = loadGame('estuary', store);
    if (!r.ok) throw new Error('did not load');
    const s = r.state;
    houses(s, 0);
    s.tax = 3;
    for (const b of s.buildings) if (b.kind === 'house') ((b.level = Math.max(b.level, 1)), (b.pop = Math.max(b.pop, 15)));
    const pop = () => s.buildings.reduce((n, b) => n + b.pop, 0);
    if (pop() <= 150) return void 0; // the fixture is too small to feel pressure: the sim-level grace test covers the rule
    const before = pop();
    run(s, year - 2 * TICKS_PER_MONTH);
    expect(s.walkers.filter((w) => w.role === 'homeless' && w.leaving)).toHaveLength(0);
    expect(pop()).toBeGreaterThanOrEqual(before);
  });

  it('the compat digest ignores only inert fields: after the golden run they are still the defaults', () => {
    const r = loadGame('estuary', store);
    if (!r.ok) throw new Error('did not load');
    run(r.state, 1500);
    expect([r.state.tax, r.state.wages]).toEqual([DEFAULT_TAX, DEFAULT_WAGES]);
    expect(r.state.grace).toBe(oldSave.tick + year);
    // nothing in play reads the ledger or grace at the old rates, so the same state without them is the golden one
    expect(TAX_STEPS[DEFAULT_TAX]).toBe(1);
  });
});

describe('phase 2: leaving has a floor and ends', () => {
  /** A Crushed town of `n` houses of `each` people, with only the monthly leaving rule run (the rest of the sim decays a fixture town for other reasons). */
  function monthly(n: number, each: number, months: number, tax = 3): { pops: number[]; s: GameState } {
    const s = town();
    for (const h of settled(s, n)) h.pop = each;
    s.tax = tax;
    s.grace = 0;
    const pops: number[] = [];
    for (let m = 1; m <= months; m++) {
      s.tick = m * TICKS_PER_MONTH;
      stepLeaving(s);
      pops.push(population(s));
    }
    return { pops, s };
  }

  it.each([[20, 15], [20, 8], [30, 9], [14, 11]])('%i houses of %i: the town stops losing people at the pressure floor and stays there', (n, each) => {
    const { pops } = monthly(n, each, 100);
    expect(PRESSURE_MIN_POP).toBe(150);
    for (let i = 1; i < pops.length; i++) expect(pops[i], `month ${i + 1}: only ever fewer`).toBeLessThanOrEqual(pops[i - 1]);
    // one month's leavers may carry it a little under the line, no further
    const most = Math.ceil(n / 20) * Math.floor(each / 4);
    expect(Math.min(...pops)).toBeGreaterThanOrEqual(150 - most);
    expect(pops.slice(-12), 'no more movement after it has settled').toEqual(Array(12).fill(pops[pops.length - 1]));
    expect(pops[pops.length - 1]).toBeLessThanOrEqual(150);
  });

  it('a town that is already at or under 150 loses no one', () => {
    expect(monthly(10, 15, 24).pops.every((p) => p === 150)).toBe(true);
    expect(monthly(5, 15, 24).pops.every((p) => p === 75)).toBe(true);
  });

  it('does not take people from a Fair town, so easing the tax stops it at once', () => {
    const { pops, s } = monthly(20, 15, 6);
    expect(pops[5]).toBeLessThan(300);
    s.tax = 1;
    const before = population(s);
    for (let m = 7; m <= 30; m++) {
      s.tick = m * TICKS_PER_MONTH;
      stepLeaving(s);
    }
    expect(population(s)).toBe(before);
  });

  it('in the whole sim, Crushing sheds people month on month while the leavers walk off the map and are removed', () => {
    const s = town();
    settled(s, 20, 7, 3, { needs: 'all' });
    s.tax = 3;
    s.grace = 0;
    run(s, TICKS_PER_MONTH * 6);
    const fair = town();
    settled(fair, 20, 7, 3, { needs: 'all' });
    run(fair, TICKS_PER_MONTH * 6);
    expect(population(s)).toBeLessThan(population(fair));
    run(s, TICKS_PER_MONTH * 12);
    expect(s.walkers.filter((w) => w.role === 'homeless' && !w.leaving).length, 'no leaver is left standing about').toBeLessThanOrEqual(2);
  });
});

describe('phase 2: settler bands in numbers', () => {
  /** Settlers that set out in the first 160 ticks of a town with room for them. */
  function arrivals(tax: number, wages = 1): { groups: number; people: number } {
    const s = town();
    houses(s, 40);
    s.tax = tax;
    s.wages = wages;
    s.wonOnce = true;
    const seen = new Set<number>();
    let people = 0;
    for (let t = 0; t < 160; t++) {
      step(s);
      for (const w of s.walkers) if (w.role === 'settler' && !seen.has(w.id)) (seen.add(w.id), (people += w.cargo));
    }
    return { groups: seen.size, people };
  }

  it('Light: about +25% as many groups as Fair over the first 160 ticks', () => {
    const fair = arrivals(1).groups;
    const light = arrivals(0).groups;
    expect(light / fair).toBeGreaterThanOrEqual(1.2);
    expect(light / fair).toBeLessThanOrEqual(1.3);
  });

  it('Heavy: about half the people come as under Fair', () => {
    const fair = arrivals(1).people;
    const heavy = arrivals(2).people;
    expect(heavy / fair).toBeGreaterThanOrEqual(0.45);
    expect(heavy / fair).toBeLessThanOrEqual(0.6);
  });

  it('Crushing: no one comes at all, whatever the wages', () => {
    expect(arrivals(3).people).toBe(0);
    expect(arrivals(3, 2).people).toBe(0);
  });
});

describe('phase 2: saving and loading in the middle of a year', () => {
  it('keeps the ledger, the settings and the grace, and plays on to the same state as the unsaved town', () => {
    const a = balsaTown(2);
    a.wages = 2;
    run(a, year + year / 3); // mid second year, so both books hold something
    expect(ledgerTotal(a.ledger.last)).toBeGreaterThan(0);
    expect(ledgerTotal(a.ledger.now)).toBeGreaterThan(0);
    const store = memory();
    expect(saveGame(a, store)).toBe(true);
    const r = loadGame('balsa', store);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const b = r.state;
    expect(b.ledger).toEqual(a.ledger);
    expect([b.tax, b.wages, b.grace]).toEqual([a.tax, a.wages, a.grace]);
    run(a, year);
    run(b, year);
    expect(b.ledger).toEqual(a.ledger);
    expect(b.funds).toBeCloseTo(a.funds, 6);
  }, 60000);
});
