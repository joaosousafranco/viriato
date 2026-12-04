import { describe, expect, it } from 'vitest';
import { FARM_GROW_TICKS, stepMoney, stepServices, stepStaffing } from '../../src/sim/economy';
import { CART_LOAD } from '../../src/sim/walkers';
import { GameState, KINDS, T, TICKS_PER_MONTH, idx } from '../../src/sim/types';
import { beside, houses, town } from './helpers';

/** A town with exactly `workers` people free to work. */
function withWorkers(workers: number): GameState {
  const s = town();
  for (let x = 7; x <= 30; x++) for (let y = 26; y <= 34; y++) s.tiles[idx(x, y)] = T.fertile;
  const [h] = houses(s, 1, 28);
  h.level = 4;
  h.pop = Math.ceil(workers / 0.45);
  return s;
}

describe('workers', () => {
  it('fills buildings in turn and gives the last one whatever crew is left', () => {
    const s = withWorkers(10);
    const farm = beside(s, 'farm');
    const granary = beside(s, 'granary');
    const market = beside(s, 'market');
    stepStaffing(s);
    expect([farm.workers, granary.workers, market.workers]).toEqual([8, 2, 0]);
    expect([farm.staffed, granary.staffed, market.staffed]).toEqual([true, true, false]);
  });

  it('never hands out more workers than the town has', () => {
    const s = withWorkers(13);
    for (const k of ['farm', 'granary', 'market', 'forum', 'prefecture', 'shrine'] as const) beside(s, k);
    stepStaffing(s);
    expect(s.buildings.reduce((n, b) => n + b.workers, 0)).toBe(13);
    for (const b of s.buildings) expect(b.workers).toBeLessThanOrEqual(KINDS[b.kind].workers);
  });

  it('grows wheat at half speed on a farm with half its crew', () => {
    const s = withWorkers(4);
    const farm = beside(s, 'farm');
    stepStaffing(s);
    expect(farm.workers).toBe(4);
    for (let i = 0; i < FARM_GROW_TICKS / 2; i++) stepServices(s);
    expect(farm.food).toBeCloseTo(CART_LOAD / 4, 5);
  });

  it('pays wages only for the workers a building actually has', () => {
    const s = withWorkers(4);
    beside(s, 'farm');
    stepStaffing(s);
    s.tick = TICKS_PER_MONTH;
    const before = s.funds;
    stepMoney(s);
    expect(s.funds).toBe(before - KINDS.farm.wage / 2);
  });
});
