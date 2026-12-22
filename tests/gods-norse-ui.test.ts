import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { stepStaffing } from '../src/sim/economy';
import { createLevel } from '../src/sim/levels';
import { openRoute } from '../src/sim/trade';
import { GODS, TICKS_PER_MONTH } from '../src/sim/types';
import { dedication, godCard, gods, godsKey } from '../src/ui/gods';
import { voyageCard } from '../src/ui/voyage';
import { S, textOf } from '../src/ui/strings';
import { FESTIVALS } from '../src/sim/gods';
import { harbour, stock } from './sim/voyage-helpers';
import { beside, houses, town as baseTown } from './sim/helpers';

/** Just enough of an element for the gods' screens to be built without a browser. */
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

const LUSITANIAN = /Ataegina|Nabia|Bandua|Endovelicus/i;
const norse = textOf('norse').gods;

describe('the Gods tab in a Fjord town', () => {
  it('names Freyja, Njord, Thor and Odin, with Norse domains, blessings and wrath, and no Lusitanian god', () => {
    const s = createLevel('fjord');
    const text = (gods(s, () => {}) as unknown as Fake).text().join('\n');
    for (const g of GODS) for (const w of [norse.names[g], norse.domains[g], norse.blessing[g], norse.wrath[g]]) expect(text).toContain(w);
    expect(text).not.toMatch(LUSITANIAN);
    expect(text).toContain('No holy grove or hof');
  });
  it('the dedication choice offers the four Norse gods, and the card of an angry one names the holy grove', () => {
    const s = createLevel('fjord');
    const names = (dedication(s, () => {}) as unknown as Fake).text();
    expect(names).toEqual(expect.arrayContaining(['Freyja', 'Njord', 'Thor', 'Odin']));
    expect(names.join()).not.toMatch(LUSITANIAN);
    s.gods.bandua.mood = 10;
    const card = godCard(s, 'bandua', () => {}).flatMap((e) => (e as unknown as Fake).text()).join('\n');
    expect(card).toContain('Thor');
    expect(card).toContain(norse.angry);
    expect(card).not.toMatch(LUSITANIAN);
  });
  it('says why a festival cannot be held in the Norse words, and the redraw key still moves', () => {
    const s = createLevel('fjord');
    expect((gods(s, () => {}) as unknown as Fake).text().join('\n')).toContain('There is no holy grove or hof to this god.');
    const k = godsKey(s);
    s.gods.ataegina.mood = 90;
    expect(godsKey(s)).not.toBe(k);
  });
  it('a Norse grand festival says mead, on the button and in the reason it is shut, and Rome still says wine', () => {
    const tab = (civ: 'norse' | 'rome', drink: number): Fake => {
      const s = baseTown();
      s.civ = civ;
      houses(s, 12, 7);
      beside(s, 'shrine', 7).temple = { god: 'ataegina' };
      const store = beside(s, 'warehouse', 20);
      s.funds = 5000;
      s.tick = TICKS_PER_MONTH * 24;
      store.goods[civ === 'norse' ? 'mead' : 'wine'] = drink;
      return gods(s, () => {}) as unknown as Fake;
    };
    const none = tab('norse', 0).text().join('\n');
    expect(none).toContain(`${FESTIVALS.grand.cost} silver and ${FESTIVALS.grand.wine} mead`);
    expect(none).toContain('Not enough mead in the warehouses.');
    expect(none).not.toMatch(/wine/i);
    expect(tab('norse', 30).text().join('\n')).not.toContain('Not enough');
    const rome = tab('rome', 0).text().join('\n');
    expect(rome).toContain(`${FESTIVALS.grand.wine} wine`);
    expect(rome).toContain('Not enough wine in the warehouses.');
  });
  it("Rome's tab still says shrine and temple, and still names Ataegina", () => {
    const text = (gods(createLevel('valley'), () => {}) as unknown as Fake).text().join('\n');
    expect(text).toContain('Ataegina');
    expect(text).toContain(S.gods.why.temple(textOf('rome')));
  });
});

describe("Njord's ward on the boat shed card", () => {
  const card = (ward: boolean, arms = 0): string => {
    const h = harbour(12);
    stock(h.store, { timber: 200, ore: 60, cloth: 80, arms });
    h.shed.fleet = { ships: 1, got: {}, worked: 0 };
    stepStaffing(h.s);
    openRoute(h.s, 'ribe_p');
    h.s.gods.nabia.ward = ward;
    h.s.gods.nabia.until = h.s.tick + 1000;
    return (voyageCard(h.s, h.shed, () => {}) as unknown as Fake[]).flatMap((c) => c.text()).join('\n');
  };
  it('is told before the ship sails, and only while it is on', () => {
    // the card tells the real cut: this voyage is at 9%, and the floor is 5%, so the ward takes off 4 points
    expect(card(true)).toContain(S.voyage.ward('Njord', 4));
    expect(card(false)).not.toContain('Njord');
    expect(card(true)).not.toMatch(LUSITANIAN);
  });
  it('says nothing of the ward for a voyage already at the floor, where it would change nothing', () => {
    expect(card(true, 400)).not.toContain('Njord');
    expect(card(true, 400)).not.toContain('blessing is on');
  });
});
