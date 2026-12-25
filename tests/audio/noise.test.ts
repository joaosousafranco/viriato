import { describe, expect, it } from 'vitest';
import { fillBrown, fillPink, fillWhite } from '../../src/audio/noise';

/** A small seeded generator, so the tests are repeatable. */
const seeded = (seed: number) => (): number => {
  seed = (seed * 1664525 + 1013904223) % 4294967296;
  return seed / 4294967296;
};
const rms = (d: Float32Array): number => Math.sqrt(d.reduce((a, v) => a + v * v, 0) / d.length);
/** How much of the sound is fast wiggle: the size of the sample-to-sample change, against the size of the sound. Higher means brighter. */
const brightness = (d: Float32Array): number => {
  let diff = 0;
  for (let i = 1; i < d.length; i++) diff += (d[i] - d[i - 1]) ** 2;
  return Math.sqrt(diff / d.length) / rms(d);
};
const make = (fill: (d: Float32Array, r: () => number, level: number) => void): Float32Array => {
  const d = new Float32Array(48000);
  fill(d, seeded(7), 0.25);
  return d;
};

describe('noise beds', () => {
  it('are all the same loudness, whatever the colour', () => {
    for (const fill of [fillWhite, fillPink, fillBrown]) expect(rms(make(fill))).toBeCloseTo(0.25, 2);
  });
  it('get darker from white to pink to brown', () => {
    const [w, p, b] = [fillWhite, fillPink, fillBrown].map((f) => brightness(make(f)));
    expect(p).toBeLessThan(w * 0.7);
    expect(b).toBeLessThan(p * 0.5);
  });
  it('never go past full scale, and loop with no jump at the seam', () => {
    for (const fill of [fillPink, fillBrown]) {
      const d = make(fill);
      expect(Math.max(...d.map(Math.abs))).toBeLessThanOrEqual(1);
      expect(Math.abs(d[0] - d[d.length - 1])).toBeLessThan(0.15);
    }
  });
  it('are the same for the same random source', () => {
    expect(make(fillPink)).toEqual(make(fillPink));
  });
});
