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

/** Every span of time a step names, in months: "three years", "two and a half years", "a year and a half", "ten months". */
function spans(text: string): { said: string; months: number }[] {
  const out: { said: string; months: number }[] = [];
  const t = text.toLowerCase();
  for (const m of t.matchAll(/\ba year and a half\b/g)) out.push({ said: m[0], months: 18 });
  const rest = t.replace(/\ba year and a half\b/g, '');
  for (const m of rest.matchAll(/\b([a-z-]+|\d+)( and a half)? (year|years|month|months)\b/g)) {
    const n = num(m[1]);
    if (n === undefined) continue; // "the years pass", "every few months": no number said
    const unit = m[3].startsWith('year') ? 12 : 1;
    out.push({ said: m[0], months: n * unit + (m[2] ? unit / 2 : 0) });
  }
  return out;
}

describe('numbers written into the step texts agree with each level’s own data', () => {
  it('reads the phrases it is built to read', () => {
    expect(spans('after two and a half years, every ten months, within a year').map((x) => x.months)).toEqual([30, 10, 12]);
    expect(spans('after a year and a half').map((x) => x.months)).toEqual([18]);
    expect(spans('as the years pass')).toEqual([]);
  });

  for (const l of LEVELS) {
    it(`${l.id}: every span of time, and every count, its steps name is one the level has`, () => {
      const steps = textOf(l.civ).levels[l.id].steps;
      const has = new Set<number>([l.firstRaid / TICKS_PER_MONTH, l.raidEvery / TICKS_PER_MONTH]);
      if (l.limit) has.add(l.limit * 12);
      if (l.goal.years) has.add(l.goal.years * 12);
      for (const text of steps) {
        for (const sp of spans(text)) expect(has.has(sp.months), `${l.id}: “${sp.said}” in “${text.slice(0, 70)}…”, level has ${[...has].join('/')} months`).toBe(true);
        const hold = text.match(/hold out ([a-z-]+|\d+) years/i);
        if (hold) expect(num(hold[1].toLowerCase()), `${l.id} hold out`).toBe(l.goal.years);
        const have = text.match(/you have ([a-z-]+|\d+) years/i);
        if (have) expect(num(have[1].toLowerCase()), `${l.id} you have`).toBe(l.limit);
        const grow = text.match(/grow to (\d+) people/i);
        if (grow) expect(Number(grow[1]), `${l.id} grow to`).toBe(l.goal.people);
        const range = text.match(/within (\d+) tiles/i);
        if (range) expect(Number(range[1]), `${l.id} standard range`).toBe(STANDARD_RANGE);
      }
    });
  }
});
