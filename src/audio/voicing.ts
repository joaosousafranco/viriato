import type { CivId } from '../sim/civs';
import type { Layer } from './mix';
import type { Note } from './score';

/**
 * What each music voice sounds like: the frequencies and levels. Pure, so it is tested.
 * Phone and laptop speakers play almost nothing under ~200 Hz, so every voice that carries the tune sits above that;
 * the only lower partials are marked `sub` and only support.
 */
export const TONIC = 220; // A3
export const MIN_PITCHED_HZ = 200;
export const MASTER_GAIN = 1.4;
export const MUSIC_LEVEL = 0.8;
export const CITY_LEVEL = 1;

export const hz = (semi: number): number => TONIC * Math.pow(2, semi / 12);

/** Noise-bed levels at full mix (the filtered noise is quiet by itself). */
export const BED_GAINS: Partial<Record<Layer, number>> = { fire: 0.6, market: 0.6, water: 0.5, nature: 0.3 };

export interface VoicePart {
  freq: number;
  vol: number;
  /** seconds */
  length: number;
  type: OscillatorType;
  /** a deliberate low layer that only supports */
  sub?: boolean;
}

/** The sounds that make one note. Rome is bright (strong upper harmonics), the Norse dark (mostly the fundamental). */
export function noteVoicing(civ: CivId, n: Note): VoicePart[] {
  const beat = 60 / 72;
  const len = n.length * beat;
  const bright = civ === 'norse' ? 0.35 : 1;
  if (n.voice === 'drone') {
    // the tonic and its fifth, held, with the octave below as a supporting layer
    const f = hz(Math.max(n.pitch + 12, 0));
    return [
      { freq: f, vol: 0.14, length: len, type: 'triangle' },
      { freq: f * 1.5, vol: 0.06, length: len, type: 'sine' },
      { freq: f / 2, vol: 0.06, length: len, type: 'sine', sub: true },
    ];
  }
  if (n.voice === 'drum') {
    return [
      { freq: 260, vol: 0.4, length: 0.12, type: 'triangle' },
      { freq: 90, vol: 0.3, length: 0.3, type: 'sine', sub: true },
    ];
  }
  const f = hz(n.pitch);
  const l = Math.max(len, 0.6);
  return [
    { freq: f, vol: 0.28, length: l, type: 'triangle' },
    { freq: f * 2, vol: 0.12 * bright, length: 0.35, type: 'sine' },
    { freq: f * 3, vol: 0.05 * bright, length: 0.2, type: 'sine' },
  ];
}
