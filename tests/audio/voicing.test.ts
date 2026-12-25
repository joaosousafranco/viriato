import { describe, expect, it } from 'vitest';
import { BED_VOICES, CITY_LEVEL, MASTER_GAIN, MUSIC_LEVEL, volumeGain } from '../../src/audio/voicing';

describe('voicing', () => {
  it('has levels above an audible floor', () => {
    expect(MASTER_GAIN).toBeGreaterThanOrEqual(0.8);
    expect(MUSIC_LEVEL).toBeGreaterThanOrEqual(0.5);
    expect(CITY_LEVEL).toBeGreaterThanOrEqual(0.5);
    for (const v of Object.values(BED_VOICES)) expect(v.gain).toBeGreaterThanOrEqual(0.1);
  });
  it('keeps the music under the sounds of the town, so a fire or a market is heard over it', () => {
    expect(MUSIC_LEVEL).toBeLessThanOrEqual(CITY_LEVEL);
  });
  it('keeps every bed soft: dark noise, nothing bright, nothing the small speakers drop entirely', () => {
    expect(Object.keys(BED_VOICES).sort()).toEqual(['fire', 'market', 'nature', 'water']);
    for (const v of Object.values(BED_VOICES)) {
      expect(['pink', 'brown']).toContain(v.noise);
      expect(v.low).toBeGreaterThanOrEqual(200); // phone speakers play nothing under ~200 Hz
      expect(v.high).toBeLessThanOrEqual(2000); // no steady hiss
      expect(v.high).toBeGreaterThan(v.low);
      expect(v.swell.depth).toBeGreaterThan(0); // it moves slowly, so it never sits still like static
      expect(v.swell.depth).toBeLessThan(1);
      expect(v.swell.rate).toBeLessThanOrEqual(1);
    }
  });
  it('makes the water quieter than the old white-noise bed (0.5)', () => {
    expect(BED_VOICES.water!.gain).toBeLessThan(0.5);
  });
});

describe('volumeGain', () => {
  it('is silent at 0 and full at 1', () => {
    expect(volumeGain(0)).toBe(0);
    expect(volumeGain(1)).toBe(1);
  });
  it('rises smoothly and drops faster than the slider at the low end, as the ear hears loudness', () => {
    expect(volumeGain(0.5)).toBeCloseTo(0.25);
    expect(volumeGain(0.3)).toBeLessThan(volumeGain(0.4));
  });
  it('holds to 0..1 for stray values', () => {
    expect(volumeGain(-3)).toBe(0);
    expect(volumeGain(9)).toBe(1);
    expect(volumeGain(NaN)).toBe(0);
  });
});
