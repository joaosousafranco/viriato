import { describe, expect, it } from 'vitest';
import { demolish, paint } from '../../src/sim/build';
import { createValley } from '../../src/sim/levels';
import { roadPath } from '../../src/sim/paths';
import { idx } from '../../src/sim/types';

describe('roadPath', () => {
  it('follows an L-shaped road', () => {
    const s = createValley();
    paint(s, 'road', [6, 7, 8].map((x) => ({ x, y: 30 })));
    paint(s, 'road', [29, 28, 27].map((y) => ({ x: 8, y })));
    const p = roadPath(s, idx(0, 30), idx(8, 27))!;
    expect(p.length).toBe(11);
    expect(p[p.length - 1]).toBe(idx(8, 27));
    expect(roadPath(s, idx(0, 30), idx(0, 30))).toEqual([]);
  });
  it('returns null across a gap', () => {
    const s = createValley();
    demolish(s, 3, 30);
    expect(roadPath(s, idx(0, 30), idx(5, 30))).toBeNull();
  });
});
