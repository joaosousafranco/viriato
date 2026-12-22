import { beforeAll, describe, expect, it } from 'vitest';
import { place } from '../src/sim/build';
import { FESTIVALS } from '../src/sim/gods';
import { GODS, GameState, TICKS_PER_MONTH } from '../src/sim/types';
import { advisorTabs } from '../src/ui/advisor';
import { dedication, godCard, gods, godsKey } from '../src/ui/gods';
import { noticeText } from '../src/ui/notice';
import { S, textOf } from '../src/ui/strings';
import { town as baseTown } from './sim/helpers';

/** Just enough of an element for the gods' screens to be built and pressed without a browser. */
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
  prepend(...kids: Fake[]): void {
    this.children.unshift(...kids);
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
  text(): string[] {
    return [this.textContent, ...this.children.flatMap((c) => c.text())].filter(Boolean);
  }
  find(pred: (e: Fake) => boolean): Fake[] {
    return [...(pred(this) ? [this] : []), ...this.children.flatMap((c) => c.find(pred))];
  }
}

beforeAll(() => {
  (globalThis as unknown as { document: unknown }).document = { createElement: (tag: string) => new Fake(tag) };
});

const G = S.gods;
const asFake = (e: unknown): Fake => e as Fake;

/** A town with a shrine to Nabia and funds enough for a festival. */
function town(): GameState {
  const s = baseTown();
  s.funds = 1000;
  expect(place(s, 'shrine', 10, 27, { god: 'nabia' })).toBe(true);
  s.tick = 5000;
  return s;
}

describe('the Gods tab', () => {
  it('joins the advisor after the other tabs', () => {
    const ids = advisorTabs().map((t) => t.id);
    expect(ids).toContain('gods');
    expect(ids.indexOf('gods')).toBeGreaterThan(ids.indexOf('treasury'));
  });

  it('has a section for each of the four gods, with name, domain, mood and meter', () => {
    const root = asFake(gods(town(), () => {}));
    const sections = root.find((e) => e.tag === 'section');
    expect(sections).toHaveLength(4);
    const text = root.text();
    for (const g of GODS) {
      expect(text).toContain(G.names[g]);
      expect(text).toContain(G.domains[g]);
    }
    expect(root.find((e) => e.className.startsWith('meter'))).toHaveLength(4);
    expect(text).toContain(G.moodOf(50));
  });

  it('counts the shrines and temples of each god', () => {
    const text = asFake(gods(town(), () => {})).text();
    expect(text.some((t) => t.startsWith(G.served(1, 0)))).toBe(true);
    expect(text.some((t) => t.startsWith(G.served(0, 0)))).toBe(true);
  });

  it('turns the meter red and says so at 30 or less', () => {
    const s = town();
    s.gods.bandua.mood = 30;
    const root = asFake(gods(s, () => {}));
    expect(root.find((e) => e.className === 'meter low')).toHaveLength(1);
    expect(root.text()).toContain(G.moodNote.angry);
    s.gods.bandua.mood = 31;
    expect(asFake(gods(s, () => {})).find((e) => e.className === 'meter low')).toHaveLength(0);
  });

  it('offers three sizes for each god, with its price', () => {
    const root = asFake(gods(town(), () => {}));
    const buttons = root.find((e) => e.tag === 'button');
    expect(buttons).toHaveLength(12);
    const text = root.text();
    expect(text).toContain(G.cost(textOf('rome'), FESTIVALS.small.cost, 0));
    expect(text).toContain(G.cost(textOf('rome'), FESTIVALS.grand.cost, FESTIVALS.grand.wine));
  });

  it('holds a festival when a size is pressed, and reports the change', () => {
    const s = town();
    let changed = 0;
    const root = asFake(gods(s, () => changed++));
    const nabia = root.find((e) => e.tag === 'section')[1];
    const small = nabia.find((e) => e.tag === 'button')[0];
    expect(small.disabled).toBe(false);
    const funds = s.funds;
    small.click();
    expect(s.funds).toBe(funds - FESTIVALS.small.cost);
    expect(changed).toBe(1);
  });

  it('disables a festival and says why: no shrine, no wine, a year not passed, no money', () => {
    const s = town();
    let root = asFake(gods(s, () => {}));
    const ataegina = root.find((e) => e.tag === 'section')[0];
    expect(ataegina.find((e) => e.tag === 'button').every((b) => b.disabled)).toBe(true);
    expect(ataegina.text()).toContain(G.why.temple(textOf('rome')));
    const nabia = root.find((e) => e.tag === 'section')[1];
    const [, , grand] = nabia.find((e) => e.tag === 'button');
    expect(grand.disabled).toBe(true);
    expect(nabia.text()).toContain(G.why.drink(textOf('rome')));
    s.funds = 10;
    root = asFake(gods(s, () => {}));
    expect(root.find((e) => e.tag === 'section')[1].text()).toContain(G.why.money(textOf('rome')));
    s.funds = 1000;
    s.gods.nabia.lastFestival = s.tick - 5;
    root = asFake(gods(s, () => {}));
    const sec = root.find((e) => e.tag === 'section')[1];
    expect(sec.text()).toContain(G.why.year);
    expect(sec.text()).toContain(G.lastFestival(0));
  });

  it('is redrawn only when something it shows has changed', () => {
    const s = town();
    const key = godsKey(s);
    s.tick += 3;
    expect(godsKey(s)).toBe(key);
    s.gods.nabia.mood = 20;
    expect(godsKey(s)).not.toBe(key);
    const k2 = godsKey(s);
    s.funds = 0;
    expect(godsKey(s)).not.toBe(k2);
  });
});

describe('the choice of god when placing', () => {
  it('has one button for each god, with the last choice pressed', () => {
    const s = town();
    s.lastGod = 'endovelicus';
    const root = asFake(dedication(s, () => {}));
    const buttons = root.find((e) => e.tag === 'button');
    expect(buttons.map((b) => b.attrs['aria-pressed'])).toEqual(['false', 'false', 'false', 'true']);
    expect(buttons.map((b) => b.textContent)).toEqual(GODS.map((g) => G.names[g]));
  });

  it('remembers a new choice, so the next shrine goes to that god', () => {
    const s = town();
    let changed = 0;
    const buttons = asFake(dedication(s, () => changed++)).find((e) => e.tag === 'button');
    buttons[2].click();
    expect(s.lastGod).toBe('bandua');
    expect(changed).toBe(1);
    place(s, 'temple', 20, 26);
    expect(s.buildings[s.buildings.length - 1].temple?.god).toBe('bandua');
  });
});

describe("a shrine's card", () => {
  it('says whom it is dedicated to, how the god feels, and has a way to the festivals', () => {
    const s = town();
    let opened = 0;
    const els = godCard(s, 'nabia', () => opened++).map(asFake);
    const text = els.flatMap((e) => e.text());
    expect(text).toContain(G.dedicated('nabia'));
    expect(text).toContain(G.mood);
    expect(text).toContain(G.moodOf(50));
    const go = els.flatMap((e) => e.find((x) => x.tag === 'button'))[0];
    go.click();
    expect(opened).toBe(1);
  });

  it('warns and turns red at 30 or less', () => {
    const s = town();
    s.gods.nabia.mood = 25;
    const els = godCard(s, 'nabia', () => {}).map(asFake);
    expect(els.some((e) => e.className === 'row danger')).toBe(true);
    expect(els.some((e) => e.className === 'meter low')).toBe(true);
    expect(els.flatMap((e) => e.text())).toContain(G.moodNote.angry);
  });
});

describe('what a god has done to the town is told (principle 2)', () => {
  it("Bandua's curse is read on the card and in the Gods tab, with the months left", () => {
    const s = town();
    s.gods.bandua.until = s.tick + TICKS_PER_MONTH * 5 - 1;
    const card = godCard(s, 'bandua', () => {}).map(asFake).flatMap((e) => e.text());
    expect(card).toContain(G.curse(5));
    const tab = asFake(gods(s, () => {})).text();
    expect(tab).toContain(G.curse(5));
    s.tick = s.gods.bandua.until + 1;
    expect(asFake(gods(s, () => {})).text()).not.toContain(G.curse(1));
  });

  it("Bandua's blessing waiting is read as the next raid being halved", () => {
    const s = town();
    s.gods.bandua.ward = true;
    expect(asFake(gods(s, () => {})).text()).toContain(G.warded);
    expect(godCard(s, 'bandua', () => {}).map(asFake).flatMap((e) => e.text())).toContain(G.warded);
  });

  it('the news of a wrath says what was taken and the remedy', () => {
    const s = town();
    for (const g of GODS) {
      const text = noticeText(s, `smitten:${g}`);
      expect(text).toContain(G.taken[g]);
      expect(text).toContain(`Hold a festival to ${G.names[g]}`);
    }
  });
});
