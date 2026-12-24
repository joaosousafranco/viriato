import { describe, expect, it } from 'vitest';
import { BED_GAINS, CITY_LEVEL, MASTER_GAIN, MUSIC_LEVEL } from '../../src/audio/voicing';

describe('voicing', () => {
  it('has levels above an audible floor', () => {
    expect(MASTER_GAIN).toBeGreaterThanOrEqual(0.8);
    expect(MUSIC_LEVEL).toBeGreaterThanOrEqual(0.5);
    expect(CITY_LEVEL).toBeGreaterThanOrEqual(0.5);
    for (const g of Object.values(BED_GAINS)) expect(g).toBeGreaterThanOrEqual(0.2);
  });
  it('keeps the music under the sounds of the town, so a fire or a market is heard over it', () => {
    expect(MUSIC_LEVEL).toBeLessThanOrEqual(CITY_LEVEL);
  });
});
