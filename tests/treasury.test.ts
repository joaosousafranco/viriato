import { beforeAll, describe, expect, it } from 'vitest';
import { book, rollLedger } from '../src/sim/ledger';
import { createLevel } from '../src/sim/levels';
import { TICKS_PER_MONTH } from '../src/sim/types';
import { advisorTabs, createAdvisor } from '../src/ui/advisor';
import { S } from '../src/ui/strings';
import { treasury } from '../src/ui/treasury';

/** Just enough of an element for the treasury to be built and pressed without a browser. */
class Fake {
  className = '';
  textContent = '';
  disabled = false;
  type = '';
  dataset: Record<string, string> = {};
  style: Record<string, string> = {};
  children: Fake[] = [];
  attrs: Record<string, string> = {};
  listeners: Record<string, (() => void)[]> = {};
  constructor(public tag: string) {}
  append(...kids: Fake[]): void {
    this.children.push(...kids);
  }
  setAttribute(k: string, v: string): void {
    this.attrs[k] = v;
  }
  addEventListener(k: string, f: () => void): void {
    (this.listeners[k] ??= []).push(f);
  }
  click(): void {
    if (!this.disabled) for (const f of this.listeners.click ?? []) f();
  }
  /** Every text in the subtree, in order. */
  text(): string[] {
    return [this.textContent, ...this.children.flatMap((c) => c.text())].filter(Boolean);
  }
  find(pred: (e: Fake) => boolean): Fake[] {
    return [...(pred(this) ? [this] : []), ...this.children.flatMap((c) => c.find(pred))];
  }
  /** The stepper buttons of the section after this heading. */
  button(label: string): Fake {
    return this.find((e) => e.attrs['aria-label'] === label)[0];
  }
}

beforeAll(() => {
  (globalThis as unknown as { document: unknown }).document = { createElement: (tag: string) => new Fake(tag) };
});

const render = (s: ReturnType<typeof createLevel>, changed = (): void => {}): Fake => treasury(s, changed) as unknown as Fake;
const T = S.treasury;

describe('the Treasury tab', () => {
  it('joins the advisor after Town and Viriato', () => {
    const ids = advisorTabs().map((t) => t.id);
    expect(ids.slice(0, 2)).toEqual(['town', 'viriato']);
    expect(ids).toContain('treasury');
    expect(createAdvisor('treasury', () => {}).tabs).toBeDefined();
  });

  it('shows Fair and Standard in a new town, with what each does', () => {
    const t = render(createLevel('valley')).text();
    expect(t).toContain(T.taxNames[1]);
    expect(t).toContain(T.taxLines[1]);
    expect(t).toContain(T.wageNames[1]);
    expect(t).toContain(T.wageLines[1]);
    expect(t).toContain(T.moodOf(50));
  });

  it('the tax stepper changes s.tax, tells the screen, and is disabled at both ends', () => {
    const s = createLevel('valley');
    let told = 0;
    const press = (label: string): void => render(s, () => told++).button(label).click();
    press(T.moreTax);
    expect(s.tax).toBe(2);
    expect(told).toBe(1);
    press(T.moreTax);
    expect(s.tax).toBe(3);
    expect(render(s).button(T.moreTax).disabled).toBe(true);
    press(T.moreTax);
    expect(s.tax).toBe(3);
    for (let i = 0; i < 5; i++) press(T.lessTax);
    expect(s.tax).toBe(0);
    expect(render(s).button(T.lessTax).disabled).toBe(true);
  });

  it('the wage stepper works the same way over its three steps', () => {
    const s = createLevel('valley');
    render(s).button(T.moreWages).click();
    render(s).button(T.moreWages).click();
    expect(s.wages).toBe(2);
    expect(render(s).button(T.moreWages).disabled).toBe(true);
    render(s).button(T.lessWages).click();
    render(s).button(T.lessWages).click();
    render(s).button(T.lessWages).click();
    expect(s.wages).toBe(0);
    expect(render(s).button(T.lessWages).disabled).toBe(true);
  });

  it('the steppers are the council pay stepper in shape, so they share its size and lettering', () => {
    const t = render(createLevel('valley'));
    expect(t.className).toContain('council');
    expect(t.find((e) => e.className === 'pay')).toHaveLength(2);
  });

  it('lists the parts of the mood that are not zero, and says so when hunger or idleness weigh on it', () => {
    const s = createLevel('valley');
    s.tax = 2;
    const t = render(s).text();
    expect(t).toContain(T.parts.tax);
    expect(t).toContain('−20');
    expect(t).toContain(T.moodOf(30));
    expect(t).toContain(T.bands.few);
  });

  it('the books show last year’s numbers beside this year’s', () => {
    const s = createLevel('valley');
    book(s, 'taxes', 500);
    book(s, 'wages', 300);
    s.tick = TICKS_PER_MONTH * 12;
    rollLedger(s);
    book(s, 'taxes', 40);
    const t = render(s).text();
    expect(t).toContain(T.lines.taxes);
    expect(t).toContain('500');
    expect(t).toContain('300');
    expect(t).toContain('40');
    expect(t).toContain(T.thisYear);
    expect(t).toContain(T.lastYear);
    // net last year is 200 in
    expect(t).toContain('+200');
  });
});
