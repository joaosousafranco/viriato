import { describe, expect, it } from 'vitest';
import { LEVELS } from '../src/sim/levels';
import { STANDARD_RANGE } from '../src/sim/troops';
import { TICKS_PER_MONTH } from '../src/sim/types';
import { textOf } from '../src/ui/strings';

const WORDS: Record<string, number> = {
  a: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
  fifteen: 15, eighteen: 18, twenty: 20, 'twenty-five': 25,
};
const num = (w: string): number => (/^\d+$/.test(w) ? Number(w) : WORDS[w]);

/** Words that stand where a number could, but name none: "the years pass", "every few months". Anything else unknown must fail. */
const NOT_NUMBERS = new Set(['the', 'few', 'many', 'some', 'these', 'those', 'of', 'in', 'by']);

type Slot = 'first' | 'every' | 'limit' | 'years';
interface Span { said: string; months: number; slot: Slot | null; unknownWord?: string }

/** Every span of time a step names, with the slot its lead-in puts it in: "after/once/within/when" the first raid, "every" the gap, "you have" the limit, "hold out" the goal. */
function spans(text: string): Span[] {
  const out: Span[] = [];
  const t = text.toLowerCase();
  for (const m of t.matchAll(/\b(a year and a half|([a-z-]+|\d+)( and a half)? (year|years|month|months))\b/g)) {
    const before = t.slice(0, m.index).trimEnd();
    const slot: Slot | null = /\bevery$/.test(before) ? 'every'
      : /\b(after|within|once|when)$/.test(before) ? 'first'
      : /\byou have$/.test(before) ? 'limit'
      : /\bhold out$/.test(before) ? 'years'
      : null;
    if (m[1] === 'a year and a half') { out.push({ said: m[0], months: 18, slot }); continue; }
    const n = num(m[2]);
    if (n === undefined) {
      if (NOT_NUMBERS.has(m[2])) continue;
      out.push({ said: m[0], months: NaN, slot, unknownWord: m[2] });
      continue;
    }
    const unit = m[4].startsWith('year') ? 12 : 1;
    out.push({ said: m[0], months: n * unit + (m[3] ? unit / 2 : 0), slot });
  }
  return out;
}

describe('numbers written into the step texts agree with each level’s own data', () => {
  it('reads the phrases it is built to read, each in its slot', () => {
    expect(spans('after two and a half years, every ten months, within a year').map((x) => [x.months, x.slot])).toEqual([[30, 'first'], [10, 'every'], [12, 'first']]);
    expect(spans('after a year and a half').map((x) => [x.months, x.slot])).toEqual([[18, 'first']]);
    expect(spans('You have eighteen years. Hold out ten years.').map((x) => [x.months, x.slot])).toEqual([[216, 'limit'], [120, 'years']]);
    expect(spans('as the years pass, every few months')).toEqual([]);
  });

  it('a number word it does not know is reported, not skipped', () => {
    const [sp] = spans('Raiders come every thirteen months.');
    expect(sp.unknownWord).toBe('thirteen');
  });

  it('a span in the wrong slot is told apart from one in the right slot', () => {
    // "every ten months" must be read against the gap, not against the first raid
    expect(spans('every ten months')[0].slot).toBe('every');
    expect(spans('after ten months')[0].slot).toBe('first');
  });

  for (const l of LEVELS) {
    it(`${l.id}: every span of time, and every count, its steps name is the level's own, in its own slot`, () => {
      const steps = textOf(l.civ).levels[l.id].steps;
      const want: Record<Slot, number | undefined> = {
        first: l.firstRaid / TICKS_PER_MONTH,
        every: l.raidEvery / TICKS_PER_MONTH,
        limit: l.limit ? l.limit * 12 : undefined,
        years: l.goal.years ? l.goal.years * 12 : undefined,
      };
      for (const text of steps) {
        for (const sp of spans(text)) {
          const where = `${l.id}: “${sp.said}” in “${text.slice(0, 70)}…”`;
          expect(sp.unknownWord, `${where}: number word “${sp.unknownWord}” is not in WORDS`).toBeUndefined();
          expect(sp.slot, `${where}: no lead-in (after/once/within/when, every, you have, hold out) says what it counts`).not.toBeNull();
          expect(sp.months, `${where}: ${sp.slot} is ${want[sp.slot!]} months for this level`).toBe(want[sp.slot!]);
        }
        const grow = text.match(/grow to (\d+) people/i);
        if (grow) expect(Number(grow[1]), `${l.id} grow to`).toBe(l.goal.people);
        const range = text.match(/within (\d+) tiles/i);
        if (range) expect(Number(range[1]), `${l.id} standard range`).toBe(STANDARD_RANGE);
      }
    });
  }
});
