import { describe, expect, it } from 'vitest';
import { buildingAt, canPlace, demolish, place, rebuild, ruinAt } from '../../src/sim/build';
import { ruin, stepFire, stepStaffing } from '../../src/sim/economy';
import { appealScan } from '../../src/sim/houses';
import { CRYPTO_CULTURE, cultureNow } from '../../src/sim/ratings';
import { THEATRE_REACH } from '../../src/sim/works';
import { offers } from '../../src/sim/levels';
import { GameState, KINDS, TICKS_PER_MONTH, WORKS, Kind, WorkKind, isWorkKind, idx } from '../../src/sim/types';
import { beside, run, settled, town } from './helpers';

/** A spot the ground would take the kind on, whatever else forbids it. */
function freeSpot(s: GameState, kind: Kind): { x: number; y: number } {
  for (let y = 0; y < 55; y++) for (let x = 0; x < 55; x++) if (siteErr(s, kind, x, y)) return { x, y };
  throw new Error('no ground');
}
const siteErr = (s: GameState, kind: Kind, x: number, y: number): boolean => {
  const why = canPlace(s, kind, x, y);
  return why === null || why === 'once';
};

const KINDS_OF_WORK: WorkKind[] = ['cryptoporticus', 'greattheatre'];

describe('great works are building kinds (6.1)', () => {
  it('the Cryptoporticus is 3x3 and the Great Theatre 5x5, each with four stages', () => {
    expect(KINDS.cryptoporticus.size).toBe(3);
    expect(KINDS.greattheatre.size).toBe(5);
    for (const k of KINDS_OF_WORK) {
      expect(isWorkKind(k)).toBe(true);
      expect(WORKS[k]).toHaveLength(4);
    }
    expect(isWorkKind('arch' as Kind)).toBe(false);
  });

  it('the Valley, which offers every building, offers both', () => {
    for (const k of KINDS_OF_WORK) expect(offers('valley', k), k).toBe(true);
  });

  it('a placed work is a site at stage 0: nothing delivered, no stage begun', () => {
    for (const k of KINDS_OF_WORK) {
      const s = town();
      s.funds = 1e5;
      const b = beside(s, k);
      expect(b.build).toEqual({ stage: 0, got: {}, worked: 0, started: false });
    }
  });

  it('an ordinary building carries no construction record', () => {
    const s = town();
    expect(beside(s, 'market').build).toBeUndefined();
  });

  it('only one of each work stands in a town, and placing a second is refused with a reason', () => {
    const s = town();
    s.funds = 1e5;
    beside(s, 'cryptoporticus');
    const free = freeSpot(s, 'cryptoporticus');
    expect(canPlace(s, 'cryptoporticus', free.x, free.y)).toBe('once');
    expect(place(s, 'cryptoporticus', free.x, free.y)).toBe(false);
    // the other work is not affected
    expect(canPlace(s, 'greattheatre', free.x, free.y)).toBeNull();
  });

  it('once lost, the work may be placed again', () => {
    const s = town();
    s.funds = 1e5;
    const b = beside(s, 'cryptoporticus');
    ruin(s, b, 'fire');
    expect(s.buildings.some((o) => o.kind === 'cryptoporticus')).toBe(false);
    const again = (() => {
      for (let x = 7; x < 25; x++) for (const y of [24, 31]) if (canPlace(s, 'cryptoporticus', x, y) === null) return { x, y };
      return null;
    })();
    expect(again).not.toBeNull();
  });

  it('an unfinished work is skipped by fire and wear', () => {
    const s = town();
    s.funds = 1e5;
    const b = beside(s, 'greattheatre');
    for (let i = 0; i < 2000; i++) stepFire(s);
    expect(b.fire).toBe(0);
    expect(b.wear).toBe(0);
  });

  it('an unfinished work gives no appeal to the houses around it', () => {
    const s = town();
    s.funds = 1e5;
    const [h] = settled(s, 1, 7);
    const w = beside(s, 'cryptoporticus', 10);
    expect(appealScan(s, h)).toBe(0);
    delete w.build; // finished
    expect(appealScan(s, h)).toBeGreaterThan(0);
  });

  it('no crew is given to a work whose stage has not begun', () => {
    const s = town();
    s.funds = 1e5;
    settled(s, 20, 7);
    const w = beside(s, 'cryptoporticus', 12);
    run(s, 20);
    stepStaffing(s);
    expect(w.workers).toBe(0);
    expect(w.staffed).toBe(false);
  });

  it('a demolished work leaves nothing standing, and the town may place it again', () => {
    const s = town();
    s.funds = 1e5;
    const b = beside(s, 'cryptoporticus');
    expect(demolish(s, b.x, b.y)).toBe(true);
    expect(buildingAt(s, b.x, b.y)).toBeUndefined();
    expect(canPlace(s, 'cryptoporticus', b.x, b.y)).toBeNull();
  });

});

describe('what a finished work gives, and what losing one costs (6.3, W-5)', () => {
  /** A work finished and crewed, among settled houses. */
  function finished(kind: WorkKind) {
    const s = town();
    s.funds = 1e5;
    const hs = settled(s, 8, 14);
    const w = beside(s, kind, 20);
    delete w.build;
    run(s, 30);
    return { s, w, hs };
  }

  it('a finished Cryptoporticus raises the town’s culture, and an unfinished one does not', () => {
    const { s, w } = finished('cryptoporticus');
    expect(w.staffed).toBe(true);
    const done = cultureNow(s);
    w.build = { stage: 1, got: {}, worked: 0, started: false };
    expect(cultureNow(s)).toBeLessThan(done);
    delete w.build;
    expect(cultureNow(s)).toBe(done);
    w.staffed = false; // a vault with no keepers gives nothing
    expect(cultureNow(s)).toBeLessThan(done);
  });

  it('culture reaches the ratings once the work is finished', () => {
    const { s } = finished('cryptoporticus');
    run(s, TICKS_PER_MONTH * 6);
    expect(s.ratings.culture).toBeGreaterThanOrEqual(CRYPTO_CULTURE);
  });

  it('a finished Great Theatre gives fun to the houses within its wide reach, and an unfinished one gives none', () => {
    const { s, w, hs } = finished('greattheatre');
    run(s, 40);
    expect(hs.every((h) => h.fun > 0)).toBe(true);
    const far = beside(s, 'house', 7);
    far.level = 3;
    far.pop = 15;
    expect(w.x - far.x).toBeGreaterThan(THEATRE_REACH);
    run(s, 40);
    expect(far.fun).toBe(0);
    const t2 = town();
    t2.funds = 1e5;
    const h2 = settled(t2, 4, 7);
    const w2 = beside(t2, 'greattheatre', 20);
    w2.build = { stage: 3, got: {}, worked: 0, started: true };
    run(t2, 60);
    expect(h2.every((h) => h.fun === 0)).toBe(true);
  });

  it('a finished work can burn or collapse like any large building: engineers and prefects look after it', () => {
    const { s, w } = finished('greattheatre');
    stepFire(s);
    expect(w.fire).toBeGreaterThan(0);
    expect(w.wear).toBeGreaterThan(0);
  });

  it('pulling down a part-built work leaves a ruin of its site, with no refund', () => {
    const s = town();
    s.funds = 1e5;
    const w = beside(s, 'greattheatre', 12);
    w.build = { stage: 2, got: {}, worked: 0, started: false };
    const funds = s.funds;
    const tile = idx(w.x, w.y);
    expect(demolish(s, w.x, w.y)).toBe(true);
    expect(s.funds).toBe(funds);
    expect(s.buildings.some((b) => b.kind === 'greattheatre')).toBe(false);
    const r = ruinAt(s, tile)!;
    expect(r.kind).toBe('greattheatre');
    expect(r.cause).toBe('demolished');
    expect(s.rubble).toContain(tile);
  });

  it('a work that burns down leaves the same ruin, and the town may begin it again', () => {
    const s = town();
    s.funds = 1e5;
    const w = beside(s, 'cryptoporticus', 12);
    w.build = { stage: 3, got: {}, worked: 0, started: false };
    const [x, y] = [w.x, w.y];
    ruin(s, w, 'fire');
    expect(ruinAt(s, idx(x, y))?.kind).toBe('cryptoporticus');
    expect(rebuild(s, ruinAt(s, idx(x, y))!)).toBe(true);
    expect(buildingAt(s, x, y)!.build).toEqual({ stage: 0, got: {}, worked: 0, started: false });
  });
});
