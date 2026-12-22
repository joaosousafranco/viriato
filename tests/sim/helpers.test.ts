import { describe, expect, it } from 'vitest';
import { LEVEL_APPEAL, LEVEL_NEEDS, needs } from '../../src/sim/houses';
import { settled, town } from './helpers';

describe('settled with every need met', () => {
  it('leaves every house need other than appeal and the road met', () => {
    const s = town();
    const [h] = settled(s, 1, 7, 3, { needs: 'all' });
    const n = needs(s, h);
    for (const level of LEVEL_NEEDS) for (const k of level) expect(n[k], k).toBe(true);
    expect(LEVEL_APPEAL[3]).toBe(0);
  });
});
