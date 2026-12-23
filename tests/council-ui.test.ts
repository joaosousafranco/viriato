import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createLevel, createValley } from '../src/sim/levels';
import { SALARY, maxSalary } from '../src/sim/purse';
import { council } from '../src/ui/council';
import { S } from '../src/ui/strings';

/** The few parts of an element the council card uses: the tests run in node, with no browser. */
class Fake {
  children: Fake[] = [];
  className = '';
  textContent = '';
  disabled = false;
  type = '';
  style: Record<string, string> = {};
  attrs: Record<string, string> = {};
  private clicks: (() => void)[] = [];
  constructor(readonly tag: string) {}
  append(...nodes: (Fake | string)[]): void {
    for (const n of nodes) this.children.push(typeof n === 'string' ? Object.assign(new Fake('#text'), { textContent: n }) : n);
  }
  setAttribute(k: string, v: string): void {
    this.attrs[k] = v;
  }
  addEventListener(_: string, f: () => void): void {
    this.clicks.push(f);
  }
  click(): void {
    if (!this.disabled) for (const f of this.clicks) f();
  }
  all(): Fake[] {
    return [this, ...this.children.flatMap((c) => c.all())];
  }
}

const pressed = (card: unknown, label: string): Fake => (card as Fake).all().find((e) => e.attrs['aria-label'] === label)!;

describe('the council card’s pay buttons', () => {
  const saved = (globalThis as { document?: unknown }).document;
  beforeEach(() => {
    (globalThis as { document?: unknown }).document = { createElement: (tag: string) => new Fake(tag) };
  });
  afterEach(() => {
    (globalThis as { document?: unknown }).document = saved;
  });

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
