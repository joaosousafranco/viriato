import { describe, expect, it } from 'vitest';
import { place } from '../../src/sim/build';
import { TAX_PER_PERSON_MONTH, WEAR_PER_TICK } from '../../src/sim/economy';
import { needs } from '../../src/sim/houses';
import { TICKS_PER_MONTH } from '../../src/sim/types';
import { beside, run, settled, town } from './helpers';

describe('upkeep and government', () => {
  it('wears large buildings down until an engineer calls', () => {
    const s = town();
    settled(s, 4);
    const g = beside(s, 'granary', 12);
    run(s, 50);
    expect(g.wear).toBeCloseTo(50 * WEAR_PER_TICK, 5);
    g.wear = 80;
    beside(s, 'engineer', 16);
    run(s, 600, () => g.wear < 10);
    expect(g.wear).toBeLessThan(10);
  });

  it('a building left to wear out collapses', () => {
    const s = town();
    const g = beside(s, 'granary', 12);
    g.wear = 100;
    run(s, 3000, () => !s.buildings.includes(g));
    expect(s.buildings.includes(g)).toBe(false);
    expect(s.rubble.length).toBe(9);
  });

  it('a working curia adds a quarter to the taxes the houses owe', () => {
    const plain = town();
    const [a] = settled(plain, 4);
    run(plain, TICKS_PER_MONTH);
    const withCuria = town();
    const [b] = settled(withCuria, 4);
    const forum = beside(withCuria, 'forum', 20); // a curia may only be placed once a forum stands; take the forum away again so only the curia differs
    beside(withCuria, 'curia', 14);
    withCuria.buildings.splice(withCuria.buildings.indexOf(forum), 1);
    run(withCuria, 20);
    b.tax = 0;
    const start = withCuria.tick;
    run(withCuria, TICKS_PER_MONTH);
    expect(a.tax).toBeCloseTo(15 * TAX_PER_PERSON_MONTH, 0);
    expect(b.tax).toBeGreaterThan(a.tax * 1.2);
    expect(withCuria.tick - start).toBe(TICKS_PER_MONTH);
  });

  it('a circus sends charioteers whose races the grandest houses want', () => {
    const s = town();
    const hs = settled(s, 6);
    beside(s, 'circus', 14);
    run(s, 800, () => hs.some((h) => h.races > 0));
    const h = hs.find((o) => o.races > 0)!;
    expect(needs(s, h).races).toBe(true);
  });

  it('a triumphal arch lifts the surroundings', () => {
    const s = town();
    s.archesEarned = 1;
    const [h] = settled(s, 1, 20, 6);
    const dy = h.y < 30 ? -2 : 1;
    expect(place(s, 'arch', h.x, h.y + dy)).toBe(true);
    expect(needs(s, h).appeal).toBe(5);
  });
});
