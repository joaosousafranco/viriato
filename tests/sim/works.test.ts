import { describe, expect, it } from 'vitest';
import { buildingAt, canPlace, demolish, place } from '../../src/sim/build';
import { ruin, stepFire, stepStaffing } from '../../src/sim/economy';
import { appealScan } from '../../src/sim/houses';
import { offers } from '../../src/sim/levels';
import { GameState, KINDS, WORKS, Kind, WorkKind, isWorkKind } from '../../src/sim/types';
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
