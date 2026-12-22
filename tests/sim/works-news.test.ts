import { describe, expect, it } from 'vitest';
import { GameState, Building, TICKS_PER_MONTH } from '../../src/sim/types';
import { startStage, stepWorks } from '../../src/sim/works';
import { beside, town } from './helpers';

/** A work whose current stage has every good in and all its time worked, so the next tick finishes it. */
function ready(kind: 'cryptoporticus' | 'jarlshall'): { s: GameState; w: Building } {
  const s = town();
  if (kind === 'jarlshall') [s.level, s.civ] = ['fjord', 'norse'];
  s.funds = 1e6;
  const w = beside(s, kind, 20);
  expect(startStage(s, w)).toBe(true);
  w.goods = { timber: 999, clay: 999, ore: 999, cloth: 999, brooches: 999, mead: 999, stone: 999, marble: 999 };
  w.staffed = true;
  w.workers = 99;
  w.build!.worked = 1e6 * TICKS_PER_MONTH;
  return { s, w };
}

describe('finishing a great work is never lost behind other news', () => {
  for (const kind of ['cryptoporticus', 'jarlshall'] as const) {
    it(`${kind}: a finished stage is told even when the news list is full`, () => {
      const { s, w } = ready(kind);
      s.news = Array.from({ length: 12 }, () => 'fire' as const);
      stepWorks(s);
      expect(s.news).toContain('stageDone');
      expect(s.news.length).toBeLessThanOrEqual(12);
      expect(w.build).toBeDefined();
    });

    it(`${kind}: the oldest line goes, not the new one`, () => {
      const { s } = ready(kind);
      s.news = ['ablaze', ...Array.from({ length: 11 }, () => 'fire' as const)];
      stepWorks(s);
      expect(s.news[s.news.length - 1]).toBe('stageDone');
      expect(s.news).not.toContain('ablaze');
    });
  }

  it('the last stage is told as workDone with a full list', () => {
    const { s, w } = ready('cryptoporticus');
    while (w.build && w.build.stage < 99) {
      s.news = Array.from({ length: 12 }, () => 'fire' as const);
      stepWorks(s);
      if (s.news.includes('workDone')) break;
      w.goods = { timber: 999, clay: 999, ore: 999, stone: 999, marble: 999 };
      if (!startStage(s, w)) break;
      w.build!.worked = 1e6 * TICKS_PER_MONTH;
    }
    expect(s.news).toContain('workDone');
  });
});
