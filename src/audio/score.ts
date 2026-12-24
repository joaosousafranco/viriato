import type { CivId } from '../sim/civs';
import { hash } from '../sim/types';

/** One note of a phrase: semitones above the tonic, when it starts and how long it lasts (in beats), and which voice plays it. */
export interface Note {
  pitch: number;
  time: number;
  length: number;
  voice: 'pluck' | 'drone' | 'drum';
}

/** The pitch classes (semitones above the tonic) each civilization plays in. */
export const MODES: Record<CivId, number[]> = {
  rome: [0, 2, 4, 7, 9], // bright, open
  italia: [0, 2, 4, 7, 9],
  norse: [0, 2, 3, 7, 10], // dark, hollow
  andalus: [0, 1, 4, 5, 7, 8, 11], // Phrygian dominant
};

export const BEATS_PER_BAR = 4;

/** Notes of one bar. The same civilization, seed and bar always give the same notes. */
export function phrase(civ: CivId, seed: number, bar: number): Note[] {
  const mode = MODES[civ];
  const out: Note[] = [];
  // a bar of drone on the tonic, then a few plucked notes picked from the mode
  out.push({ pitch: -12, time: 0, length: BEATS_PER_BAR, voice: 'drone' });
  const count = 3 + Math.floor(hash(seed, bar, 1) * 3);
  let at = 0;
  for (let i = 0; i < count && at < BEATS_PER_BAR; i++) {
    const deg = Math.floor(hash(seed, bar, 10 + i) * mode.length);
    const octave = hash(seed, bar, 30 + i) < 0.25 ? 12 : 0;
    const length = hash(seed, bar, 50 + i) < 0.5 ? 1 : 0.5;
    out.push({ pitch: mode[deg] + octave, time: at, length, voice: 'pluck' });
    at += length + Math.floor(hash(seed, bar, 70 + i) * 2) * 0.5 + 0.5;
  }
  if (hash(seed, bar, 90) < (civ === 'norse' ? 0.8 : 0.35)) out.push({ pitch: 0, time: 0, length: 0.5, voice: 'drum' });
  return out;
}
