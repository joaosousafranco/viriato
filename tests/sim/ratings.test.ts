import { describe, expect, it } from 'vitest';
import { RAIDER_HP, SACK_TICKS } from '../../src/sim/defence';
import { PEACE_GAIN, PEACE_LOSS_SACKED, RATING_STEP, cultureNow, prosperityNow } from '../../src/sim/ratings';
import { step } from '../../src/sim/step';
import { TICKS_PER_MONTH, idx } from '../../src/sim/types';
import { run, settled, town } from './helpers';

describe('culture', () => {
  it('counts the share of people whom faith, learning and shows reach', () => {
    const s = town();
    const homes = settled(s, 4);
    expect(cultureNow(s)).toBe(40);
    homes[0].school = homes[1].school = 100;
    expect(cultureNow(s)).toBe(50);
    for (const h of homes) h.fun = h.school = h.books = h.games = h.races = 100;
    expect(cultureNow(s)).toBe(100);
  });
});

describe('prosperity', () => {
  it('is how well the people live, on average', () => {
    const s = town();
    expect(prosperityNow(s)).toBe(0);
    const homes = settled(s, 2);
    expect(prosperityNow(s)).toBe(38);
    homes[0].level = 7;
    expect(prosperityNow(s)).toBe(63);
  });
});

describe('ratings over time', () => {
  it('climb month by month toward what the town offers', () => {
    const s = town();
    settled(s, 4);
    run(s, TICKS_PER_MONTH);
    expect(s.ratings.culture).toBe(RATING_STEP);
    expect(s.ratings.prosperity).toBe(RATING_STEP);
    run(s, TICKS_PER_MONTH * 14);
    expect(s.ratings.culture).toBe(40);
    // with water, food and a shrine the houses have grown one more level
    expect(s.ratings.prosperity).toBe(50);
  });

  it('grow no peace in an empty valley', () => {
    const s = town();
    run(s, TICKS_PER_MONTH * 5);
    expect(s.ratings.peace).toBe(0);
  });

  it('lose peace when raiders sack a building, and give none back that month', () => {
    const s = town();
    const [home] = settled(s, 4);
    run(s, TICKS_PER_MONTH * 10);
    expect(s.ratings.peace).toBe(PEACE_GAIN * 10);
    s.raiders.push({ id: s.nextId++, x: home.x, y: home.y - 1, path: [], hp: RAIDER_HP, prey: idx(home.x, home.y), work: SACK_TICKS - 1, fleeing: false });
    step(s);
    expect(s.buildings).not.toContain(home);
    const after = PEACE_GAIN * 10 - PEACE_LOSS_SACKED;
    expect(s.ratings.peace).toBe(after);
    run(s, TICKS_PER_MONTH - 1);
    expect(s.ratings.peace).toBe(after);
    run(s, TICKS_PER_MONTH);
    expect(s.ratings.peace).toBe(after + PEACE_GAIN);
  });
});
