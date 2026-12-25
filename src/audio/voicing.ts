import type { Layer } from './mix';

/**
 * How loud each part of the sound is, and what each bed is made of. Pure, so it is tested.
 * Phone and laptop speakers play almost nothing under ~200 Hz, so the town sounds sit above that;
 * and nothing sits high, so the town is a quiet backdrop to the valley and never a hiss.
 */
export const MASTER_GAIN = 1.4;
export const MUSIC_LEVEL = 0.6;
export const CITY_LEVEL = 1;

/**
 * A noise bed: dark (pink or brown) noise, kept between `low` and `high` Hz by a high-pass and a low-pass,
 * with its loudness slowly rising and falling (`swell`: `rate` in Hz, `depth` the share of the level) and its
 * upper edge slowly drifting (`drift`: a share of `high`), so it never sits still like static.
 * `gain` is the level at full mix (the filtered noise is quiet by itself).
 */
export interface BedVoice {
  noise: 'pink' | 'brown';
  low: number;
  high: number;
  gain: number;
  swell: { rate: number; depth: number };
  drift: { rate: number; depth: number };
}
export const BED_VOICES: Partial<Record<Layer, BedVoice>> = {
  // a stream: pink noise, a soft burble that drifts up and down
  water: { noise: 'pink', low: 260, high: 1300, gain: 0.3, swell: { rate: 0.17, depth: 0.3 }, drift: { rate: 0.11, depth: 0.25 } },
  // wind in the trees: gusts, slow and dark; the birds are separate chirps
  nature: { noise: 'brown', low: 220, high: 900, gain: 0.3, swell: { rate: 0.07, depth: 0.5 }, drift: { rate: 0.05, depth: 0.3 } },
  // a hearth: a low warm roar that flickers
  fire: { noise: 'brown', low: 240, high: 1100, gain: 0.3, swell: { rate: 0.6, depth: 0.25 }, drift: { rate: 0.4, depth: 0.2 } },
  // a murmur of people far off
  market: { noise: 'pink', low: 300, high: 1000, gain: 0.3, swell: { rate: 0.25, depth: 0.25 }, drift: { rate: 0.15, depth: 0.15 } },
};

/**
 * From a slider position (0..1) to a gain. The ear hears loudness on a curve, so a straight slider
 * is too loud for too long: squaring it gives an even feel. 0 is silent, 1 is full.
 */
export function volumeGain(v: number): number {
  if (!Number.isFinite(v)) return 0;
  const c = Math.max(0, Math.min(1, v));
  return c * c;
}
