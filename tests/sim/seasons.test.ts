import { describe, expect, it } from 'vitest';
import { SAILING_MONTHS, monthOfYear, nextSpring, sailing } from '../../src/sim/seasons';
import { TICKS_PER_MONTH } from '../../src/sim/types';

const month = (n: number): number => n * TICKS_PER_MONTH;

describe('the seasons', () => {
  it('every level begins in spring: month 0 is March', () => {
    expect(monthOfYear(0)).toBe(0);
    expect(monthOfYear(month(11) + 5)).toBe(11);
    expect(monthOfYear(month(12))).toBe(0);
    expect(monthOfYear(month(25))).toBe(1);
  });
  it('ships sail from March to October and are hauled out from November to February', () => {
    expect(SAILING_MONTHS).toBe(8);
    for (let m = 0; m < 12; m++) expect(sailing(month(m) + 3), `month ${m}`).toBe(m < 8);
    expect(sailing(month(12))).toBe(true);
    expect(sailing(month(19) + 1)).toBe(true);
    expect(sailing(month(20) + 1)).toBe(false);
    expect(sailing(month(8))).toBe(false);
  });
  it('the next spring is the first tick of the next March', () => {
    expect(nextSpring(0)).toBe(month(12));
    expect(nextSpring(month(9))).toBe(month(12));
    expect(nextSpring(month(11) + 7)).toBe(month(12));
    expect(nextSpring(month(12) + 4)).toBe(month(24));
    expect(nextSpring(month(23))).toBe(month(24));
  });
});
