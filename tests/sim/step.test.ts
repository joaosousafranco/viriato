import { describe, expect, it } from 'vitest';
import { demolish, place } from '../../src/sim/build';
import { population, report, step, date } from '../../src/sim/step';
import { KINDS, ROAD, TICKS_PER_MONTH, idx } from '../../src/sim/types';
import { beside, houses, run, town } from './helpers';

describe('simulation', () => {
  it('settles a vacant plot beside the road', () => {
    const s = town();
    const [h] = houses(s, 1);
    run(s, 600);
    expect(h.level).toBe(1);
    expect(h.pop).toBeGreaterThan(0);
  });

  it('grows a house into a hut only with well water', () => {
    const dry = town();
    const [a] = houses(dry, 1);
    run(dry, 1500);
    expect(a.level).toBe(1);

    const wet = town();
    const [b] = houses(wet, 1);
    place(wet, 'well', b.x + 1, b.y - 2);
    run(wet, 1500);
    expect(b.level).toBe(2);
    expect(b.pop).toBeGreaterThan(5);
  });

  it('grows stone houses with food and villas with a shrine', () => {
    const s = town();
    const hs = houses(s, 8); // 8 houses stay below the winning population
    place(s, 'well', 9, 27);
    place(s, 'well', 9, 33);
    beside(s, 'prefecture', 12);
    beside(s, 'market', 13);
    beside(s, 'granary', 16);
    beside(s, 'farm', 22);
    const t3 = run(s, 8000, () => hs.some((h) => h.level >= 3));
    expect(t3).toBeLessThan(8000);
    expect(hs.every((h) => h.level <= 3)).toBe(true);
    beside(s, 'shrine', 12);
    const t4 = run(s, 12000, () => hs.some((h) => h.level === 4));
    expect(t4).toBeLessThan(12000);
  });

  it('drops a hut back to a tent when its well is demolished', () => {
    const s = town();
    const [h] = houses(s, 1);
    place(s, 'well', h.x + 1, h.y - 2);
    run(s, 1500);
    expect(h.level).toBe(2);
    demolish(s, h.x + 1, h.y - 2);
    run(s, 400);
    expect(h.level).toBe(1);
    expect(h.pop).toBeLessThanOrEqual(5);
  });

  it('pays wages for staffed buildings at the month boundary', () => {
    const s = town();
    s.salary = 0; // the governor's own wage is counted apart
    houses(s, 6);
    const p = beside(s, 'prefecture', 14);
    run(s, 1200, () => p.staffed && s.tick % TICKS_PER_MONTH === 1);
    expect(p.staffed).toBe(true);
    const before = s.funds;
    run(s, TICKS_PER_MONTH);
    expect(s.funds).toBe(before - KINDS.prefecture.wage);
  });

  it('loses below -500 denarii and wins at 150 people once at least half of them are fed', () => {
    const broke = town();
    broke.funds = -501;
    step(broke);
    expect(broke.status).toBe('lost');
    const before = broke.tick;
    step(broke);
    expect(broke.tick).toBe(before);

    const big = town();
    const hs = houses(big, 10);
    for (const h of hs) {
      h.level = 3;
      h.pop = 15;
    }
    step(big);
    expect(population(big)).toBe(150);
    expect(big.status).toBe('playing'); // nobody has food yet
    for (const h of hs.slice(0, 5)) h.food = 10;
    step(big);
    expect(big.status).toBe('won');
  });

  it('survives demolishing roads and buildings under active walkers', () => {
    const s = town();
    houses(s, 8);
    place(s, 'well', 9, 27);
    beside(s, 'prefecture', 12);
    const m = beside(s, 'market', 13);
    beside(s, 'granary', 16);
    beside(s, 'farm', 22);
    run(s, 2500);
    expect(s.walkers.length).toBeGreaterThan(0);
    demolish(s, m.x, m.y);
    for (let x = 4; x <= 30; x += 3) demolish(s, x, 30);
    run(s, 40);
    for (let x = 0; x <= 30; x++) demolish(s, x, 30);
    expect(() => run(s, 500)).not.toThrow();
    for (const w of s.walkers) expect(s.occ[idx(Math.round(w.x), Math.round(w.y))]).toBe(ROAD);
    expect(s.walkers.length).toBe(0);
  });

  it('frees reserved house slots when settlers are lost on the way', () => {
    const s = town();
    const hs = houses(s, 3, 24);
    run(s, 200, () => s.walkers.some((w) => w.role === 'settler' && w.x > 8));
    expect(hs.reduce((n, h) => n + h.incoming, 0)).toBeGreaterThan(0);
    for (let x = 10; x <= 20; x++) demolish(s, x, 30);
    run(s, 400);
    expect(s.walkers.filter((w) => w.role === 'settler').length).toBe(0);
    expect(hs.map((h) => h.incoming)).toEqual([0, 0, 0]);
  });

  it('is deterministic', () => {
    const make = () => {
      const s = town();
      houses(s, 8);
      place(s, 'well', 9, 27);
      beside(s, 'prefecture', 12);
      beside(s, 'market', 13);
      beside(s, 'granary', 16);
      beside(s, 'farm', 22);
      run(s, 3000);
      return s;
    };
    expect(make()).toEqual(make());
  });

  it('reports dates and unmet needs', () => {
    const s = town();
    houses(s, 2);
    run(s, 700);
    const r = report(s);
    expect(r.pop).toBe(population(s));
    expect(r.needs.water).toBe(2);
    expect(date(s)).toEqual({ day: 7, month: 4, year: 0 });
  });
});
