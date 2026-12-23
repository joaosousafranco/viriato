import { describe, expect, it } from 'vitest';
import { createLevel } from '../src/sim/levels';
import { TICKS_PER_MONTH } from '../src/sim/types';
import { S, placeText } from '../src/ui/strings';

describe('the words about a shut route', () => {
  it('say when the town will trade again, in months', () => {
    expect(S.voyage.reopens(placeText('hedeby_p').name, 20)).toBe('Hedeby will trade again in 20 months.');
    expect(S.voyage.reopens('Hedeby', 1)).toBe('Hedeby will trade again in 1 month.');
  });
  it('a Norse town that has raided carries a feud and a shut route', () => {
    const s = createLevel('fjord');
    s.feud = 2;
    s.closed.hedeby_p = s.tick + TICKS_PER_MONTH * 6;
    expect(S.voyage.feud(s.feud)).toContain('Feud 2');
  });
});
