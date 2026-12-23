import { describe, expect, it } from 'vitest';
import { Store, loadGame, saveGame } from '../../src/save/save';
import { closedRoutes, reopensIn, routeClosed } from '../../src/sim/fleet';
import { createLevel } from '../../src/sim/levels';
import { TICKS_PER_MONTH } from '../../src/sim/types';
import { RAID_CLOSE_MONTHS, sail } from '../../src/sim/voyages';
import { S } from '../../src/ui/strings';
import { feudLines } from '../../src/ui/feud';
import { Fake, withFakeDocument } from './gods-golden';
import { run } from './helpers';
import { PLACE, ready } from './qa-scenarios';

const words = (s: Parameters<typeof feudLines>[0]): string[] => withFakeDocument(() => feudLines(s).flatMap((e) => (e as unknown as Fake).text()));
const memory = (): Store & { data: Record<string, string> } => {
  const data: Record<string, string> = {};
  return { data, getItem: (k) => data[k] ?? null, setItem: (k, v) => void (data[k] = v), removeItem: (k) => void delete data[k] };
};

describe('a route that has already reopened shows nothing', () => {
  it('is open at the very tick it reopens, and a closing date in the past never counts', () => {
    const s = createLevel('fjord');
    for (const date of [s.tick - TICKS_PER_MONTH * 5, s.tick - 1, s.tick, 0]) {
      s.closed.hedeby_p = date;
      expect(routeClosed(s, 'hedeby_p'), `closed until ${date}`).toBe(false);
      expect(reopensIn(s, 'hedeby_p')).toBe(0);
      expect(closedRoutes(s)).toEqual([]);
    }
  });
  it('the advisor says nothing of it: no heading, no line, whatever the old record still holds', () => {
    const s = createLevel('fjord');
    s.tick = 5000;
    s.closed = { hedeby_p: 100, ribe_p: 4999 };
    expect(words(s)).toEqual([]);
    // with a feud still standing the feud is shown, but no route is listed as shut
    s.feud = 1;
    const text = words(s).join(' ');
    expect(text).toContain(S.voyage.feudHead);
    expect(text).not.toContain(S.voyage.shutHead);
    expect(text).not.toContain('will trade again');
  });
  it('a route nobody has raided is not in the list, and its card would say it is open', () => {
    const s = createLevel('fjord');
    s.closed.hedeby_p = s.tick + TICKS_PER_MONTH * 2;
    expect(closedRoutes(s).map((r) => r.id)).toEqual(['hedeby_p']);
    expect(routeClosed(s, 'ribe_p')).toBe(false);
    expect(words(s).join(' ')).not.toContain('Ribe will');
  });
});

describe('the months count down month by month', () => {
  it('a raid shuts the route for 24 months, and each month played takes one off, to nothing', () => {
    const h = ready();
    const v = sail(h.s, h.shed, 'raid', PLACE.raid)!;
    v.lost = false;
    run(h.s, 4 * 12 * TICKS_PER_MONTH, () => h.s.voyages.length === 0);
    const s = h.s;
    const seen: number[] = [];
    for (let m = 0; m <= RAID_CLOSE_MONTHS + 1; m++) {
      seen.push(reopensIn(s, PLACE.raid));
      if (seen[m] > 0) expect(words(s).join(' ')).toContain(S.voyage.reopens('Hedeby', seen[m]));
      run(s, TICKS_PER_MONTH);
    }
    expect(seen).toEqual([...Array.from({ length: RAID_CLOSE_MONTHS }, (_, i) => RAID_CLOSE_MONTHS - i), 0, 0]);
    expect(routeClosed(s, PLACE.raid)).toBe(false);
    expect(words(s).join(' ')).not.toContain(S.voyage.shutHead);
  });
  it('never goes up, never skips a month, and stays whole between the months', () => {
    const s = createLevel('fjord');
    s.closed.hedeby_p = s.tick + TICKS_PER_MONTH * 6 + 37;
    let last = reopensIn(s, 'hedeby_p');
    expect(last).toBe(7);
    for (let i = 0; i < TICKS_PER_MONTH * 8; i++) {
      s.tick++;
      const now = reopensIn(s, 'hedeby_p');
      expect(now).toBeLessThanOrEqual(last);
      expect(last - now).toBeLessThanOrEqual(1);
      expect(Number.isInteger(now)).toBe(true);
      last = now;
    }
    expect(last).toBe(0);
  });
  it('lists the routes soonest first and drops each as it opens', () => {
    const s = createLevel('fjord');
    s.closed = { hedeby_p: s.tick + TICKS_PER_MONTH * 9, birka_p: s.tick + TICKS_PER_MONTH * 2, ribe_p: s.tick + TICKS_PER_MONTH * 5 };
    expect(closedRoutes(s).map((r) => [r.id, r.months])).toEqual([['birka_p', 2], ['ribe_p', 5], ['hedeby_p', 9]]);
    s.tick += TICKS_PER_MONTH * 3;
    expect(closedRoutes(s).map((r) => [r.id, r.months])).toEqual([['ribe_p', 2], ['hedeby_p', 6]]);
    s.tick += TICKS_PER_MONTH * 6;
    expect(closedRoutes(s)).toEqual([]);
  });
});

describe('a save made in the middle of a feud keeps the same reopening date', () => {
  it('after a raid: the date, the months left, the feud and the list are the same when loaded, and stay the same as time passes', () => {
    const h = ready();
    const v = sail(h.s, h.shed, 'raid', PLACE.raid)!;
    v.lost = false;
    run(h.s, 4 * 12 * TICKS_PER_MONTH, () => h.s.voyages.length === 0);
    run(h.s, TICKS_PER_MONTH * 7 + 11);
    const store = memory();
    expect(saveGame(h.s, store)).toBe(true);
    const r = loadGame('fjord', store);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const l = r.state;
    expect(l.closed).toEqual(h.s.closed);
    expect([l.feud, l.raidedAt, l.tick]).toEqual([h.s.feud, h.s.raidedAt, h.s.tick]);
    expect(reopensIn(l, PLACE.raid)).toBe(reopensIn(h.s, PLACE.raid));
    expect(closedRoutes(l)).toEqual(closedRoutes(h.s));
    expect(words(l)).toEqual(words(h.s));
    // saved again after more play, and again: the date does not move
    const date = h.s.closed[PLACE.raid];
    run(l, TICKS_PER_MONTH * 5);
    saveGame(l, store);
    const again = loadGame('fjord', store);
    if (!again.ok) throw new Error('second load failed');
    expect(again.state.closed[PLACE.raid]).toBe(date);
    expect(reopensIn(again.state, PLACE.raid)).toBe(reopensIn(l, PLACE.raid));
    run(again.state, (date! - again.state.tick) + 1);
    expect(routeClosed(again.state, PLACE.raid)).toBe(false);
  });
  it('a save made on main, from before the feud was shown, loads with the route open and no feud lines', () => {
    const s = createLevel('fjord');
    const store = memory();
    saveGame(s, store);
    const raw = JSON.parse(Object.values(store.data)[0]);
    delete raw.closed;
    delete raw.feud;
    delete raw.raidedAt;
    const old = memory();
    old.setItem(Object.keys(store.data)[0], JSON.stringify(raw));
    const r = loadGame('fjord', old);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(closedRoutes(r.state)).toEqual([]);
    expect(words(r.state)).toEqual([]);
  });
});
