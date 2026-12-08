import { describe, expect, it } from 'vitest';
import { createLevel } from '../../src/sim/levels';
import { GIFT_YEAR, SALARY, donate, giftCost, giftWorth, giveGift, ownPay } from '../../src/sim/purse';
import { FAVOUR_START, TICKS_PER_MONTH } from '../../src/sim/types';
import { run, settled, town } from './helpers';

const year = TICKS_PER_MONTH * 12;

describe('salary', () => {
  it('pays a new town’s governor the wage of their rank into their own savings each month', () => {
    expect(ownPay(createLevel('valley'))).toBe(1);
    expect(ownPay(createLevel('estuary'))).toBe(2);
    expect(createLevel('plain').salary).toBe(3);
    const s = town();
    const funds = s.funds;
    run(s, TICKS_PER_MONTH * 3);
    expect(s.savings).toBe(SALARY[1] * 3);
    expect(s.funds).toBe(funds - SALARY[1] * 3);
  });

  it('is not paid from an empty treasury', () => {
    const s = town();
    s.funds = SALARY[1] - 1;
    run(s, TICKS_PER_MONTH);
    expect(s.savings).toBe(0);
    expect(s.funds).toBe(SALARY[1] - 1);
  });

  it('above your rank costs favour each year, and below it earns a little until the town has won', () => {
    const greedy = town();
    greedy.salary = 3;
    greedy.wonOnce = true;
    greedy.tick = year - 1;
    run(greedy, 1);
    expect(greedy.favour).toBe(FAVOUR_START - 3);

    const modest = town();
    modest.salary = 0;
    modest.tick = year - 1;
    run(modest, 1);
    // the yearly slip of 2, less 1 for asking nothing
    expect(modest.favour).toBe(FAVOUR_START - 1);

    const won = town();
    won.salary = 0;
    settled(won, 1);
    won.tick = year - 1;
    run(won, 1);
    expect(won.favour).toBe(FAVOUR_START);
  });
});

describe('gifts', () => {
  it('are bought from savings and are worth less each time within a year', () => {
    const s = town();
    s.savings = 1000;
    const first = giftCost(s, 1);
    expect(giftWorth(s, 1)).toBe(5);
    expect(giveGift(s, 1)).toBe(true);
    expect(s.savings).toBe(1000 - first);
    expect(s.favour).toBe(FAVOUR_START + 5);
    expect(giftWorth(s, 1)).toBe(3);
    giveGift(s, 1);
    expect(giftWorth(s, 1)).toBe(1);
    s.tick += GIFT_YEAR;
    expect(giftWorth(s, 1)).toBe(5);
  });

  it('cost more the richer you are, the grander the more', () => {
    const s = town();
    s.savings = 300;
    expect(giftCost(s, 0)).toBeLessThan(giftCost(s, 1));
    expect(giftCost(s, 1)).toBeLessThan(giftCost(s, 2));
    const poor = giftCost(s, 0);
    s.savings = 3000;
    expect(giftCost(s, 0)).toBeGreaterThan(poor);
  });

  it('cannot be given without the money', () => {
    const s = town();
    s.savings = 5;
    expect(giveGift(s, 0)).toBe(false);
    expect(s.savings).toBe(5);
    expect(s.favour).toBe(FAVOUR_START);
  });

  it('savings can be given to the town instead', () => {
    const s = town();
    s.savings = 80;
    const funds = s.funds;
    donate(s, 50);
    expect([s.savings, s.funds]).toEqual([30, funds + 50]);
    donate(s, 100);
    expect([s.savings, s.funds]).toEqual([0, funds + 80]);
  });
});
