import { describe, expect, it } from 'vitest';
import { loadGame, Store } from '../../src/save/save';
import { createValley } from '../../src/sim/levels';
import { moodParts, settlerBand, settlerBandOf, townMood } from '../../src/sim/mood';
import { GameState, PRESSURE_MIN_POP, TICKS_PER_MONTH } from '../../src/sim/types';
import { population } from '../../src/sim/economy';
import { S } from '../../src/ui/strings';
import { beside, houses, run, settled, town } from './helpers';

const year = TICKS_PER_MONTH * 12;
const settlers = (s: GameState) => s.walkers.filter((w) => w.role === 'settler');
const homeless = (s: GameState) => s.walkers.filter((w) => w.role === 'homeless');

/** Settler groups that set out over `ticks`, counted tick by tick. */
function groups(tax: number, wages = 1, ticks = 160): number[] {
  const s = town();
  s.tax = tax;
  s.wages = wages;
  houses(s, 20);
  s.wonOnce = true;
  const seen = new Set<number>();
  const sizes: number[] = [];
  for (let t = 0; t < ticks; t++) {
    run(s, 1);
    for (const w of settlers(s)) if (!seen.has(w.id)) (seen.add(w.id), sizes.push(w.cargo));
  }
  return sizes;
}

describe('town mood', () => {
  it('is 50 with every part 0 in a fed, employed town on the defaults', () => {
    const s = town();
    settled(s, 2); // 30 people, 13 of working age
    beside(s, 'farm');
    beside(s, 'granary');
    run(s, 40);
    expect(moodParts(s)).toEqual({ tax: 0, wages: 0, hunger: 0, idle: 0 });
    expect(townMood(s)).toBe(50);
  });

  it('is made of additive parts: the tax step, the wage step, hunger and idleness', () => {
    const s = town();
    s.tax = 0;
    expect(moodParts(s).tax).toBe(15);
    s.tax = 2;
    expect(moodParts(s).tax).toBe(-20);
    s.tax = 3;
    expect(moodParts(s).tax).toBe(-50);
    s.wages = 0;
    expect(moodParts(s).wages).toBe(-10);
    s.wages = 2;
    expect(moodParts(s).wages).toBe(10);
  });

  it('drops when people go hungry and when more than a tenth of the workforce has no job', () => {
    const s = town();
    const hs = settled(s, 12); // 180 people, no jobs at all
    expect(moodParts(s).idle).toBe(-10);
    for (const h of hs) h.food = 0;
    expect(moodParts(s).hunger).toBe(-15);
    expect(townMood(s)).toBe(25);
  });

  it('bands: 65 and over eager, 35 to 64 normal, 15 to 34 few, below 15 none', () => {
    expect([settlerBand(100), settlerBand(65), settlerBand(64), settlerBand(35), settlerBand(34), settlerBand(15), settlerBand(14), settlerBand(0)]).toEqual([
      'eager', 'eager', 'normal', 'normal', 'few', 'few', 'none', 'none',
    ]);
  });
});

describe('settlers and tax', () => {
  it('T-2: under Heavy tax settler groups are halved', () => {
    expect(groups(1)[0]).toBe(4);
    expect(groups(2)[0]).toBe(2);
  });

  it('Generous wages offset Heavy tax, so the groups stay whole', () => {
    expect(groups(2, 2)[0]).toBe(4);
  });

  it('T-3: under Crushing tax and 20 houses no settler sets out in a month', () => {
    expect(groups(3, 1, TICKS_PER_MONTH)).toEqual([]);
    expect(groups(3, 2, TICKS_PER_MONTH)).toEqual([]);
  });

  it('Light tax sends settlers a quarter more often', () => {
    const fair = groups(1).length;
    const light = groups(0).length;
    expect(light).toBeGreaterThanOrEqual(fair * 1.25);
  });

  it('hunger and idleness do not hold settlers back on the old rates', () => {
    const s = town();
    houses(s, 20);
    s.wonOnce = true;
    run(s, 100);
    expect(settlers(s).length + s.buildings.reduce((n, b) => n + b.pop, 0)).toBeGreaterThan(0);
  });
});

describe('people leaving', () => {
  /** A big settled town under Crushing tax, past its grace. */
  function crushed(pop = 20): GameState {
    const s = town();
    const hs = settled(s, pop);
    s.tax = 3;
    s.grace = 0;
    void hs;
    return s;
  }

  it('under Crushing tax a house in twenty sends a quarter of its people away each month, and they leave the map', () => {
    const s = crushed(20); // 300 people
    const before = s.buildings.reduce((n, b) => n + b.pop, 0);
    run(s, TICKS_PER_MONTH);
    const leaving = homeless(s);
    expect(leaving.length).toBeGreaterThanOrEqual(1);
    expect(leaving.every((w) => w.leaving)).toBe(true);
    expect(s.news).toContain('leaving');
    run(s, TICKS_PER_MONTH);
    expect(s.buildings.reduce((n, b) => n + b.pop, 0)).toBeLessThan(before);
  });

  it('the leavers walk past empty houses to the edge of the map and are gone', () => {
    const s = crushed(20);
    houses(s, 4); // empty rooms they could have taken
    run(s, TICKS_PER_MONTH * 3);
    const total = s.buildings.reduce((n, b) => n + b.pop, 0);
    expect(total).toBeLessThan(300);
    expect(homeless(s).every((w) => w.leaving)).toBe(true);
  });

  it('is only felt above the pressure size, and not within the grace', () => {
    const small = crushed(5); // 75 people
    run(small, TICKS_PER_MONTH * 3);
    expect(small.buildings.reduce((n, b) => n + b.pop, 0)).toBe(75);
    expect(PRESSURE_MIN_POP).toBe(150);
    const graced = crushed(20);
    graced.grace = year;
    run(graced, TICKS_PER_MONTH * 3);
    expect(graced.buildings.reduce((n, b) => n + b.pop, 0)).toBe(300);
  });

  it('does not happen on Fair tax even when the town is hungry and idle', () => {
    const s = crushed(20);
    s.tax = 1;
    for (const b of s.buildings) b.food = 0;
    run(s, TICKS_PER_MONTH * 3);
    expect(homeless(s).filter((w) => w.leaving)).toHaveLength(0);
  });
});

describe('grace for old saves', () => {
  it('a new town has none, and a save without it gets twelve months from where it was saved', () => {
    expect(createValley().grace).toBe(0);
    const s = createValley();
    s.tick = 5000;
    const raw = JSON.parse(JSON.stringify(s));
    delete raw.grace;
    const store: Store = { getItem: () => JSON.stringify(raw), setItem: () => {}, removeItem: () => {} };
    const r = loadGame('valley', store);
    expect(r.ok && r.state.grace).toBe(5000 + year);
  });
});

describe('the Treasury card names why people leave', () => {
  it('Heavy tax with hunger and idleness (mood 5) names all three causes and their remedies', () => {
    const parts = { tax: -20, wages: 0, hunger: -15, idle: -10 };
    const text = S.treasury.leavingWhy(parts, true);
    expect(text).toContain('taxes');
    expect(text).toContain('hunger');
    expect(text).toContain('idleness');
    expect(text).toMatch(/ease the taxes/i);
    expect(text).toMatch(/feed the town/i);
    expect(text).toMatch(/find the people work/i);
    expect(S.treasury.leavingWhy(parts, false)).toContain('feed the town');
    expect(S.treasury.leavingWhy({ tax: -50, wages: 0, hunger: 0, idle: 0 }, true)).not.toContain('feed the town');
  });
});

describe('the 150 floor', () => {
  it('a town of 151 never drops below 150 in a month of leaving', () => {
    const s = town();
    const hs = settled(s, 11); // 165 people
    s.tax = 3;
    s.grace = 0;
    hs[0].pop -= 14;
    expect(population(s)).toBe(151);
    run(s, TICKS_PER_MONTH);
    expect(population(s)).toBe(150);
  });
});

describe('a young town under Heavy tax', () => {
  /** Heavy tax, hungry and idle: mood 5 on the whole, 30 on tax and wages alone. */
  function heavy(n: number): GameState {
    const s = town();
    const hs = settled(s, n);
    for (const h of hs) h.food = 0;
    s.tax = 2;
    return s;
  }

  it('below the pressure size still draws a few settlers, by tax and wages alone', () => {
    const s = heavy(5); // 75 people
    expect(population(s)).toBeLessThan(PRESSURE_MIN_POP);
    expect(townMood(s)).toBeLessThan(15);
    expect(settlerBandOf(s)).toBe('few');
  });

  it('at the pressure size and above, a mood below 15 still draws no one', () => {
    const s = heavy(11); // 165 people
    expect(population(s)).toBeGreaterThan(PRESSURE_MIN_POP);
    expect(townMood(s)).toBeLessThan(15);
    expect(settlerBandOf(s)).toBe('none');
  });

  it('at exactly the pressure size nothing is frozen: the gate matches stepLeaving (past the size, not at it)', () => {
    const s = heavy(10); // 150 people
    expect(population(s)).toBe(PRESSURE_MIN_POP);
    expect(townMood(s)).toBeLessThan(15);
    expect(settlerBandOf(s)).toBe('few');
  });

  it('above the floor people still leave as before', () => {
    const s = heavy(20);
    s.grace = 0;
    run(s, TICKS_PER_MONTH * 2);
    expect(homeless(s).some((w) => w.leaving)).toBe(true);
  });
});
