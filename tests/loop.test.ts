import { describe, expect, it } from 'vitest';
import { ticksFor } from '../src/loop';

describe('ticksFor', () => {
  it('runs 10 ticks per second at 1x and scales with speed', () => {
    expect(ticksFor(100, 1, 0).ticks).toBe(1);
    expect(ticksFor(100, 3, 0).ticks).toBe(3);
    expect(ticksFor(100, 0, 0)).toEqual({ ticks: 0, carryMs: 0 });
  });
  it('carries leftover time to the next frame', () => {
    const a = ticksFor(60, 1, 0);
    expect(a.ticks).toBe(0);
    expect(ticksFor(60, 1, a.carryMs).ticks).toBe(1);
  });
  it('does not fast-forward after the tab was hidden', () => {
    expect(ticksFor(600000, 1, 0).ticks).toBeLessThanOrEqual(30);
    expect(ticksFor(600000, 3, 0).ticks).toBeLessThanOrEqual(30);
    expect(ticksFor(600000, 3, 0).carryMs).toBeLessThan(100);
  });
});
