import { holdFestival, stepGods } from '../../src/sim/gods';
import { step } from '../../src/sim/step';
import { GODS, GameState, TICKS_PER_MONTH } from '../../src/sim/types';
import { dedication, godCard, gods } from '../../src/ui/gods';
import { noticeText } from '../../src/ui/notice';
import { S } from '../../src/ui/strings';
import { beside, settled, town } from './helpers';

/** Just enough of an element for the gods' screens to be built without a browser. */
export class Fake {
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
export const withFakeDocument = <T>(f: () => T): T => {
  const g = globalThis as unknown as { document?: unknown };
  const saved = g.document;
  g.document = { createElement: (tag: string) => new Fake(tag) };
  try {
    return f();
  } finally {
    g.document = saved;
  }
};

/** FNV-1a (32 bit) over a text, as 8 hex digits. */
export const fnv = (text: string): string => {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193) >>> 0;
  return h.toString(16).padStart(8, '0');
};

/** The god words of a town in a given god state, as one text: the tab, a card per god, the dedication, every news line. */
export function godWords(s: GameState): string {
  const out: string[] = [];
  withFakeDocument(() => {
    out.push(...(gods(s, () => {}) as unknown as Fake).text());
    out.push(...(dedication(s, () => {}) as unknown as Fake).text());
    for (const g of GODS) out.push(...godCard(s, g, () => {}).flatMap((e) => (e as unknown as Fake).text()));
  });
  for (const g of GODS) for (const k of ['angry', 'smitten', 'blessed', 'festival']) out.push(noticeText(s, `${k}:${g}` as never));
  return out.join('\n');
}

/** Rome's gods text in four moods, which must not change when the Norse words are added. */
export function romeGodText(): string {
  const out: string[] = [JSON.stringify([S.gods.intro, S.gods.names, S.gods.domains, S.gods.blessing, S.gods.wrath, S.gods.taken, S.gods.moodNote])];
  for (const mood of [5, 20, 50, 95]) {
    const s = town();
    for (const g of GODS) s.gods[g].mood = mood;
    s.gods.bandua.ward = mood > 90;
    out.push(godWords(s));
  }
  return out.join('\n----\n');
}

/** A Roman town with a shrine to each god, festivals and blessings, run for ten years: the whole state as a digest. */
export function romeGodRun(): string {
  const s = town();
  settled(s, 10);
  for (const g of GODS) {
    s.lastGod = g;
    beside(s, 'shrine', 7);
  }
  s.funds = 1e6;
  s.status = 'playing';
  for (const g of GODS) s.gods[g].mood = 90;
  for (let t = 0; t < TICKS_PER_MONTH * 12 * 10; t++) {
    if (t % (TICKS_PER_MONTH * 13) === 0) holdFestival(s, GODS[(t / (TICKS_PER_MONTH * 13)) % 4], 'small');
    step(s);
  }
  void stepGods;
  return fnv(JSON.stringify(s, (k, v) => (k === 'opened' || k === 'archesEarned' || k === 'wallDamage' || k === 'lastFine' || k === 'found' || k === 'hillforts' || k === 'campaigns' || k === 'raceDays' ? undefined : v)));
}
