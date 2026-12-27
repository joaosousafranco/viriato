import { describe, expect, it } from 'vitest';
import { SPEED_RATE, alarmSpeed, newestRaider, ticksFor } from '../src/loop';
import { WALK_SPEED } from '../src/sim/walkers';

describe('ticksFor', () => {
  it('runs people at a walking pace on the first speed and ten times that on the last', () => {
    let ticks = 0;
    let carry = 0;
    for (let i = 0; i < 600; i++) {
      const r = ticksFor(1000 / 60, 1, carry);
      ticks += r.ticks;
      carry = r.carryMs;
    }
    // ten seconds of play: tiles walked per second stays between a stroll and a brisk walk
    const tilesPerSecond = (ticks * WALK_SPEED) / 10;
    expect(tilesPerSecond).toBeGreaterThan(0.12);
    expect(tilesPerSecond).toBeLessThan(0.22);
    expect(SPEED_RATE[3] / SPEED_RATE[1]).toBeCloseTo(10, 5);
    expect(ticksFor(100, 3, 0).ticks).toBe(1);
    expect(ticksFor(100, 0, 0)).toEqual({ ticks: 0, carryMs: 0 });
  });
  it('carries leftover time to the next frame', () => {
    const a = ticksFor(60, 3, 0);
    expect(a.ticks).toBe(0);
    expect(ticksFor(60, 3, a.carryMs).ticks).toBe(1);
  });
  it('does not fast-forward after the tab was hidden', () => {
    expect(ticksFor(600000, 1, 0).ticks).toBeLessThanOrEqual(30);
    expect(ticksFor(600000, 3, 0).ticks).toBeLessThanOrEqual(30);
    expect(ticksFor(600000, 3, 0).carryMs).toBeLessThan(100);
  });
});

describe('the alarm', () => {
  const raider = (id: number) => ({ id }) as never;
  const town = (...ids: number[]) => ({ raiders: ids.map(raider) });
  it('brings a fast game down to 1× as a band arrives, and leaves 1× and a pause as they are', () => {
    const quiet = newestRaider(town());
    expect(quiet).toBe(0);
    expect(alarmSpeed(quiet, newestRaider(town(4, 5)), 3)).toBe(1);
    expect(alarmSpeed(quiet, 5, 2)).toBe(1);
    expect(alarmSpeed(quiet, 5, 1)).toBe(1);
    expect(alarmSpeed(quiet, 5, 0)).toBe(0);
  });
  it('leaves a speed raised again during the same attack, and lowers it for a second band', () => {
    expect(alarmSpeed(newestRaider(town(4, 5)), newestRaider(town(5)), 3)).toBe(3);
    expect(alarmSpeed(newestRaider(town(5)), newestRaider(town()), 3)).toBe(3);
    expect(alarmSpeed(newestRaider(town(5)), newestRaider(town(5, 9)), 3)).toBe(1);
  });
});
