import { describe, expect, it } from 'vitest';
import { beside, settled, town } from './helpers';
import { appeal, appealScan } from '../../src/sim/houses';
import { createSandbox } from '../../src/sim/sandbox';
import { step } from '../../src/sim/step';
import { TICKS_PER_MONTH } from '../../src/sim/types';

describe('cached appeal', () => {
  it('gives what a full scan gives, for every house, through ten years of the sandbox town', () => {
    const s = createSandbox();
    let checked = 0;
    for (let t = 0; t < TICKS_PER_MONTH * 12 * 10; t++) {
      step(s);
      if (t % 7 !== 0) continue;
      for (const b of s.buildings) if (b.kind === 'house') {
        expect(appeal(s, b)).toBe(appealScan(s, b));
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(1000);
  });

  it('follows a statue put up and torn down beside a house, within the same tick', () => {
    const s = town();
    const [h] = settled(s, 1);
    const before = appeal(s, h);
    const statue = beside(s, 'statue', 7);
    expect(appeal(s, h)).toBe(appealScan(s, h));
    expect(appeal(s, h)).toBeGreaterThan(before);
    s.buildings.splice(s.buildings.indexOf(statue), 1);
    expect(appeal(s, h)).toBe(before);
  });
});
