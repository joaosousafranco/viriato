import { describe, expect, it } from 'vitest';
import { CROP_KINDS, cropStage } from '../../src/sim/crops';
import { CART_LOAD, GOODS_LOAD } from '../../src/sim/walkers';
import { Building, PRODUCES } from '../../src/sim/types';

const b = (kind: Building['kind'], food: number): Building => ({ kind, food } as Building);

describe('crop stages', () => {
  it('walks a wheat farm from harvested through sprouting and growing to ripe', () => {
    const stages = [0, 0.05, 0.2, 0.44, 0.5, 0.79, 0.8, 1].map((p) => cropStage(b('farm', p * CART_LOAD)));
    expect(stages).toEqual([0, 0, 1, 1, 2, 2, 3, 3]);
  });

  it('covers every planted farm, measured against its own load', () => {
    expect(CROP_KINDS).toEqual(['farm', 'orchard', 'olivegrove', 'vineyard']);
    for (const kind of CROP_KINDS) {
      expect(cropStage(b(kind, 0))).toBe(0);
      const load = PRODUCES[kind] === 'food' ? CART_LOAD : GOODS_LOAD;
      expect(cropStage(b(kind, load * 0.3))).toBe(1);
      expect(cropStage(b(kind, load))).toBe(3);
    }
  });

  it('has nothing to say about buildings that grow no crop', () => {
    expect(cropStage(b('pigfarm', 4))).toBeNull();
    expect(cropStage(b('pottery', 4))).toBeNull();
    expect(cropStage(b('house', 0))).toBeNull();
  });
});
