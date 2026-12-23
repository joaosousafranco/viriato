import { describe, expect, it } from 'vitest';
import { governed, years } from './governor';
import { LevelId } from '../../src/sim/types';

/** Ten years of the same well-run ring of 36 houses, the clock not stopping at the win. */
function decade(id: LevelId) {
  const { s } = governed(id, 36);
  s.wonOnce = true;
  const r = years(s, 10);
  return { ...r, lost: Object.values(r.ruins).reduce((a, b) => a + b, 0), raided: r.ruins.raid ?? 0 };
}

describe('ten years on the coast', { timeout: 120_000 }, () => {
  const tagus = decade('tagus');
  const qabtil = decade('qabtil');

  it('tagus is a mild peace: few raids, few buildings lost', () => {
    expect(tagus.raids).toBeGreaterThanOrEqual(3);
    expect(tagus.raids).toBeLessThanOrEqual(6);
    expect(tagus.lost).toBeGreaterThanOrEqual(1);
    expect(tagus.lost).toBeLessThanOrEqual(6);
  });

  it('qabtil is the war level: more raids and clearly more buildings lost than tagus, yet the town stands', () => {
    expect(qabtil.raids).toBeGreaterThanOrEqual(9);
    expect(qabtil.raids).toBeLessThanOrEqual(13);
    // above about ten buildings lost the same town no longer holds its peace and cannot win: see coast-goals
    expect(qabtil.lost).toBeGreaterThanOrEqual(5);
    expect(qabtil.lost).toBeLessThanOrEqual(9);
    // what the raiders took: a market out of the prefectures' reach may burn in either town, and that is not the war
    expect(qabtil.raided).toBeGreaterThanOrEqual(tagus.raided * 2);
    expect(qabtil.houses).toBeGreaterThan(20);
  });
});
