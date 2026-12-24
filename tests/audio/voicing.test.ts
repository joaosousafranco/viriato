import { describe, expect, it } from 'vitest';
import { MODES, phrase } from '../../src/audio/score';
import { BED_GAINS, CITY_LEVEL, MASTER_GAIN, MIN_PITCHED_HZ, MUSIC_LEVEL, noteVoicing } from '../../src/audio/voicing';
import type { CivId } from '../../src/sim/civs';

const civs = Object.keys(MODES) as CivId[];

describe('voicing', () => {
  it('keeps every music partial that is not a marked sub-layer above what small speakers can play', () => {
    for (const civ of civs)
      for (let bar = 0; bar < 40; bar++)
        for (const n of phrase(civ, 3, bar))
          for (const p of noteVoicing(civ, n)) if (!p.sub) expect(p.freq).toBeGreaterThanOrEqual(MIN_PITCHED_HZ);
  });
  it('puts most of the music energy above 200 Hz', () => {
    for (const civ of civs) {
      let low = 0;
      let all = 0;
      for (let bar = 0; bar < 60; bar++)
        for (const n of phrase(civ, 3, bar))
          for (const p of noteVoicing(civ, n)) {
            const e = p.vol * p.vol * Math.min(p.length, 1);
            all += e;
            if (p.freq < 200) low += e;
          }
      expect(low / all).toBeLessThan(0.3);
    }
  });
  it('keeps the sub-layer supporting only: quieter than the main voice of its note', () => {
    for (const n of phrase('rome', 1, 0)) {
      const ps = noteVoicing('rome', n);
      const main = Math.max(...ps.filter((p) => !p.sub).map((p) => p.vol));
      for (const p of ps.filter((p) => p.sub)) expect(p.vol).toBeLessThanOrEqual(main);
    }
  });
  it('has levels above an audible floor', () => {
    expect(MASTER_GAIN).toBeGreaterThanOrEqual(0.8);
    expect(MUSIC_LEVEL).toBeGreaterThanOrEqual(0.5);
    expect(CITY_LEVEL).toBeGreaterThanOrEqual(0.5);
    for (const g of Object.values(BED_GAINS)) expect(g).toBeGreaterThanOrEqual(0.2);
    for (const civ of civs)
      for (const n of phrase(civ, 1, 2)) for (const p of noteVoicing(civ, n)) if (!p.sub) expect(p.vol).toBeGreaterThanOrEqual(0.01);
  });
  it('keeps Rome brighter than the Norse', () => {
    const bright = (c: CivId) => {
      let hi = 0;
      let tot = 0;
      for (const n of phrase(c, 1, 0).filter((n) => n.voice === 'pluck'))
        for (const p of noteVoicing(c, n)) {
          tot += p.vol;
          if (p.freq > 500) hi += p.vol;
        }
      return hi / tot;
    };
    expect(bright('rome')).toBeGreaterThan(bright('norse'));
  });
});
