import { describe, expect, it } from 'vitest';
import { step } from '../../src/sim/step';
import { SHIP_INTERVAL } from '../../src/sim/ships';
import { TICKS_PER_MONTH } from '../../src/sim/types';

// `step` is loaded first, as the game loads it: ships.ts and economy.ts import each other through gods.ts, so a constant
// that ships.ts took from economy.ts at load time was undefined here and no ship ever sailed.
describe('the ships\' timetable does not depend on which module loads first', () => {
  it('sails every other month when the step is loaded first', () => {
    expect(typeof step).toBe('function');
    expect(SHIP_INTERVAL).toBe(TICKS_PER_MONTH * 2);
  });
});

import { CARAVAN_INTERVAL } from '../../src/sim/economy';
describe('ships and caravans keep one timetable', () => {
  it('a sea town is called on as often as a land town (ships.ts cannot import economy.ts, so the two are tied here)', async () => {
    const { SHIP_INTERVAL } = await import('../../src/sim/ships');
    expect(SHIP_INTERVAL).toBe(CARAVAN_INTERVAL);
  });
});
