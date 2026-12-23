import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createLevel } from '../src/sim/levels';
import { openRoute } from '../src/sim/trade';
import { dealLines, labour } from '../src/ui/labour';

class Fake {
  className = '';
  textContent = '';
  disabled = false;
  type = '';
  style: Record<string, string> = {};
  classList = { toggle: () => {} };
  children: Fake[] = [];
  constructor(public tag: string) {}
  append(...k: Fake[]): void { this.children.push(...k); }
  prepend(...k: Fake[]): void { this.children.unshift(...k); }
  setAttribute(): void {}
  addEventListener(): void {}
  text(): string[] { return [this.textContent, ...this.children.flatMap((c) => c.text())].filter(Boolean); }
}
const saved = (globalThis as unknown as { document?: unknown }).document;
beforeAll(() => void ((globalThis as unknown as { document: unknown }).document = { createElement: (tag: string) => new Fake(tag) }));
afterAll(() => void ((globalThis as unknown as { document?: unknown }).document = saved));
const words = (els: unknown[]): string[] => (els as Fake[]).flatMap((e) => e.text());

describe('people on the trade card', () => {
  it('shows what a town sells and buys in people, in the words of the Labour tab, once its route is open', () => {
    const s = createLevel('fjord');
    expect(dealLines(s, 'hedeby_p', () => {})).toEqual([]);
    openRoute(s, 'hedeby_p');
    s.funds = 5000;
    const lines = words(dealLines(s, 'hedeby_p', () => {}));
    expect(lines.length).toBeGreaterThan(1);
    expect(lines.join(' ')).toMatch(/Hedeby/);
    // the Labour tab still carries every one of the lines, as its own copy
    const tab = words([labour(s, () => {})]);
    for (const l of lines) expect(tab).toContain(l);
  });
  it('shows nothing for a town that deals in no people', () => {
    const s = createLevel('fjord');
    openRoute(s, 'ribe_p');
    expect(dealLines(s, 'ribe_p', () => {})).toEqual([]);
  });
  it('shows the buying side for a town that buys, and the selling side for one that sells', () => {
    const s = createLevel('fjord');
    s.funds = 5000;
    openRoute(s, 'hedeby_p');
    expect(words(dealLines(s, 'hedeby_p', () => {})).join(' ')).toMatch(/sells|Buy/i);
  });
});
