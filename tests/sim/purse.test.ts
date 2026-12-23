import { describe, expect, it } from 'vitest';
import { TOP_RANK, createLevel, createValley } from '../../src/sim/levels';
import { GIFT_YEAR, SALARY, donate, giftCost, giftWorth, giveGift, ownPay } from '../../src/sim/purse';
import { FAVOUR_START, TICKS_PER_MONTH } from '../../src/sim/types';
import { S } from '../../src/ui/strings';
import { run, settled, town } from './helpers';

const year = TICKS_PER_MONTH * 12;

describe('salary', () => {
  it('pays a new town’s governor the wage of their rank into their own savings each month', () => {
    expect(ownPay(createValley())).toBe(1);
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

describe('the seven rungs', () => {
  it('have a wage and a rank name each, with the first five wages as they were', () => {
    expect(TOP_RANK).toBe(7);
    expect(SALARY.length).toBe(TOP_RANK + 2);
    expect(SALARY.slice(0, 5)).toEqual([0, 2, 5, 10, 20]);
    expect(SALARY.slice(5)).toEqual([30, 45, 60, 80]);
    expect(SALARY.every((n, i) => i === 0 || n > SALARY[i - 1])).toBe(true);
    expect(S.ranks.length).toBe(TOP_RANK + 1);
    expect(S.ranks.slice(0, 4)).toEqual(['Shepherd', 'Headman', 'Chieftain', 'Leader of the Lusitani']);
    expect(S.ranks.slice(4)).toEqual(['Elder of the Council', 'Lord of the Hill Forts', 'Keeper of the Peace', 'Heir of Viriato']);
  });

  it('pay the new wage at the top of the council stepper and no more', () => {
    const s = town();
    s.salary = SALARY.length - 1;
    s.tick = TICKS_PER_MONTH;
    s.funds = 1000;
    const funds = s.funds;
    run(s, TICKS_PER_MONTH);
    expect(s.savings).toBe(80);
    expect(s.funds).toBeLessThan(funds);
  });
});
