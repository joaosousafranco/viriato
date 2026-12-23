import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createLevel, createValley } from '../src/sim/levels';
import { FINE_GIFT } from '../src/sim/fine';
import { priceOf } from '../src/sim/market';
import { TICKS_PER_MONTH } from '../src/sim/types';
import { buildingAt, canPlace, place } from '../src/sim/build';
import { beside, town } from './sim/helpers';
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

describe('the council card’s fine gift', () => {
  let restore = (): void => {};
  beforeEach(() => {
    restore = installDom();
  });
  afterEach(() => restore());
  /** The buttons under "Send him fine goods": the grid right after that heading. */
  const fine = (card: unknown): Fake[] => {
    const head = (card as Fake).all().find((e) => e.tag === 'h3' && e.textContent === S.council.fineHead);
    const grid = head?.parent?.children[head.parent.children.indexOf(head) + 1];
    return grid ? grid.all().filter((e) => e.tag === 'button') : [];
  };
  const texts = (card: unknown): string => (card as Fake).all().map((e) => e.textContent).join(' | ');
  const norse = (good: 'amber' | 'furs', n: number) => {
    const s = town();
    s.civ = 'norse';
    beside(s, 'warehouse').goods[good] = n;
    return s;
  };

  it('C-3: a button for each fine good held, which sends it and redraws', () => {
    const s = norse('amber', 20);
    beside(s, 'warehouse').goods.furs = 3;
    let redraws = 0;
    const buttons = fine(council(s, () => redraws++));
    expect(buttons).toHaveLength(2);
    expect(buttons.every((b) => !b.disabled)).toBe(true);
    expect(texts(council(s, () => {}))).toContain(S.council.fineAmount(3, 'Furs'));
    expect(texts(council(s, () => {}))).toContain(S.council.fineAmount(16, 'Amber'));
    buttons[1].click();
    expect(s.walkers.some((w) => w.role === 'envoy')).toBe(true);
    expect(redraws).toBe(1);
    expect(s.favour).toBeGreaterThan(50);
    expect(priceOf(s, 'amber')).toBeGreaterThan(0);
    expect(FINE_GIFT).toBe(16);
  });

  it('C-5: one grey button, and a reason naming the goods, when none are held', () => {
    const s = norse('amber', 0);
    const card = council(s, () => {});
    const buttons = fine(card);
    expect(buttons).toHaveLength(1);
    expect(buttons[0].disabled).toBe(true);
    expect(texts(card)).toContain(S.council.fineNone(['furs', 'amber', 'walrus ivory', 'glass beads']));
  });

  it('C-4: grey with the months to wait once one has gone this year', () => {
    const s = norse('amber', 40);
    fine(council(s, () => {}))[0].click();
    const card = council(s, () => {});
    expect(fine(card).every((b) => b.disabled)).toBe(true);
    expect(texts(card)).toContain(S.council.fineWait(12));
    s.tick += TICKS_PER_MONTH * 12;
    expect(fine(council(s, () => {}))[0].disabled).toBe(false);
  });

  it('greys the button at full favour, and says why', () => {
    const s = norse('amber', 20);
    s.favour = 100;
    const card = council(s, () => {});
    expect(fine(card).every((b) => b.disabled)).toBe(true);
    expect(texts(card)).toContain(S.council.fineFull);
  });

  it('greys the button with the road reason when no road leads out of the stores', () => {
    const s = createLevel('fjord');
    s.favour = 40;
    for (let x = 10; x < 40; x++) if (canPlace(s, 'warehouse', x, 20) === null) {
      place(s, 'warehouse', x, 20);
      buildingAt(s, x, 20)!.goods.amber = 16;
      break;
    }
    const card = council(s, () => {});
    expect(fine(card)).toHaveLength(1);
    expect(fine(card)[0].disabled).toBe(true);
    expect(texts(card)).toContain(S.council.fineNoRoad);
  });

  it('C-6: Rome sees no fine gift', () => {
    const s = createValley();
    expect(fine(council(s, () => {}))).toHaveLength(0);
    expect(texts(council(s, () => {}))).not.toContain(S.council.fineHead);
  });
});
