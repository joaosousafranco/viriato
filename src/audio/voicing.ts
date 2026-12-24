import type { Layer } from './mix';

/**
 * How loud each part of the sound is. Pure, so it is tested.
 * Phone and laptop speakers play almost nothing under ~200 Hz, so the town sounds sit above that.
 */
export const MASTER_GAIN = 1.4;
export const MUSIC_LEVEL = 0.6;
export const CITY_LEVEL = 1;

/** Noise-bed levels at full mix (the filtered noise is quiet by itself). */
export const BED_GAINS: Partial<Record<Layer, number>> = { fire: 0.6, market: 0.6, water: 0.5, nature: 0.3 };
