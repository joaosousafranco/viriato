import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createLevel, createValley } from '../src/sim/levels';
import { SALARY, maxSalary } from '../src/sim/purse';
import { council } from '../src/ui/council';
import { S } from '../src/ui/strings';
import { Fake, installDom } from './fakeDom';

const pressed = (card: unknown, label: string): Fake => (card as Fake).all().find((e) => e.attrs['aria-label'] === label)!;

describe('the council card’s pay buttons', () => {
  let restore = (): void => {};
  beforeEach(() => {
    restore = installDom();
  });
  afterEach(() => restore());

  it('turns the “+” off at the highest pay this town offers, and the “−” off at no pay', () => {
    const s = createValley();
    s.salary = 0;
    expect(pressed(council(s, () => {}), S.council.morePay).disabled).toBe(false);
    expect(pressed(council(s, () => {}), S.council.lessPay).disabled).toBe(true);
    s.salary = maxSalary(s);
    expect(pressed(council(s, () => {}), S.council.morePay).disabled).toBe(true);
    expect(pressed(council(s, () => {}), S.council.lessPay).disabled).toBe(false);
  });

  it('raises the pay by one rung with a press and refuses once at the top', () => {
    const s = createValley();
    s.salary = maxSalary(s) - 1;
    let redraws = 0;
    pressed(council(s, () => redraws++), S.council.morePay).click();
    expect(s.salary).toBe(maxSalary(s));
    expect(SALARY[s.salary]).toBeGreaterThan(0);
    expect(redraws).toBe(1);
    pressed(council(s, () => redraws++), S.council.morePay).click();
    expect(s.salary).toBe(maxSalary(s));
    expect(redraws).toBe(1);
  });

  it('lets a higher rung of the ladder offer more pay before “+” goes grey', () => {
    const high = createLevel('emerita');
    high.salary = 4;
    expect(maxSalary(high)).toBeGreaterThan(4);
    expect(pressed(council(high, () => {}), S.council.morePay).disabled).toBe(false);
  });
});
