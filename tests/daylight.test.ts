import { describe, expect, it } from 'vitest';
import { MS_PER_TICK, SPEED_RATE } from '../src/loop';
import { DAY_TICKS, daylight, hourOf } from '../src/render/daylight';

describe('day and night', () => {
  it('takes ten real minutes at 1× for a full day', () => {
    const ticksPerSecond = (1000 * SPEED_RATE[1]) / MS_PER_TICK;
    expect(DAY_TICKS / ticksPerSecond).toBeCloseTo(600, 5);
  });

  it('starts a new town in the morning and comes round to the same hour a day later', () => {
    expect(hourOf(0)).toBeCloseTo(8, 5);
    expect(hourOf(DAY_TICKS / 2)).toBeCloseTo(20, 5);
    expect(hourOf(DAY_TICKS)).toBeCloseTo(8, 5);
  });

  it('has a high, strong sun at noon', () => {
    const d = daylight(12);
    expect(d.light.y).toBeGreaterThan(0.8);
    expect(d.intensity).toBeGreaterThan(2.8);
    expect(d.night).toBe(0);
  });

  it('rises in the east and sets in the west', () => {
    expect(daylight(8).sun.x).toBeLessThan(-0.3);
    expect(daylight(16).sun.x).toBeGreaterThan(0.3);
    expect(daylight(8).sun.y).toBeGreaterThan(0);
    expect(daylight(22).sun.y).toBeLessThan(0);
  });

  it('is dim and blue under the moon at midnight, lit from above', () => {
    const d = daylight(0);
    expect(d.night).toBe(1);
    expect(d.intensity).toBeLessThan(0.7);
    expect(d.intensity).toBeGreaterThan(0.1);
    expect(d.light.y).toBeGreaterThan(0.3);
    expect(d.lightColor.b).toBeGreaterThan(d.lightColor.r);
  });

  it('turns the low sun warm at dawn and dusk', () => {
    for (const h of [6.8, 17.2]) {
      const c = daylight(h).lightColor;
      expect(c.r - c.b).toBeGreaterThan(daylight(12).lightColor.r - daylight(12).lightColor.b + 0.1);
    }
  });

  it('never lets shadows stretch to the horizon or the light jump', () => {
    let prev = daylight(0);
    for (let h = 0.02; h <= 24; h += 0.02) {
      const d = daylight(h);
      expect(d.light.y).toBeGreaterThan(0.2);
      expect(Math.abs(d.intensity - prev.intensity)).toBeLessThan(0.2);
      // the light may only swap between sun and moon while it is nearly out
      const turn = Math.hypot(d.light.x - prev.light.x, d.light.y - prev.light.y, d.light.z - prev.light.z);
      if (turn > 0.05) expect(Math.max(d.intensity, prev.intensity)).toBeLessThan(0.12);
      prev = d;
    }
  });
});

describe('night lamp', () => {
  it('lights the town at night as well as an overcast day, and changes nothing at noon', () => {
    const dark = daylight(0);
    const lit = daylight(0, true);
    expect(lit.ambient).toBeGreaterThan(dark.ambient + 0.6);
    expect(lit.ambient + lit.intensity).toBeGreaterThan(2);
    expect(daylight(12, true)).toEqual(daylight(12));
  });
});
