import { describe, expect, it } from 'vitest';
import { treeModel } from '../../src/render/nature';

const KINDS = ['stonepine', 'broadleaf', 'cypress', 'holmoak', 'olive', 'spruce', 'birch', 'reeds'] as const;

describe('trees', () => {
  for (const k of KINDS) {
    it(`builds a ${k} that is the same every time`, () => {
      const a = treeModel(k, 3);
      expect(a.leaves.attributes.position.count).toBeGreaterThan(0);
      if (k === 'reeds') expect(a.wood.attributes.position.count).toBe(0);
      else expect(a.wood.attributes.position.count).toBeGreaterThan(0);
      expect(treeModel(k, 3).leaves.attributes.position.count).toBe(a.leaves.attributes.position.count);
    });
  }

  it('makes a spruce taller than it is wide, and a holm oak wider than it is tall', () => {
    const size = (k: (typeof KINDS)[number]): { w: number; h: number } => {
      const g = treeModel(k, 1).leaves;
      g.computeBoundingBox();
      const b = g.boundingBox!;
      return { w: b.max.x - b.min.x, h: b.max.y - b.min.y };
    };
    const s = size('spruce');
    const o = size('holmoak');
    expect(s.h).toBeGreaterThan(s.w);
    expect(o.w).toBeGreaterThan(o.h);
  });
});
