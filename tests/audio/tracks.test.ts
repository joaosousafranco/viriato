import { describe, expect, it } from 'vitest';
import { MUSIC_TRACKS, trackFor, trackUrl } from '../../src/audio/tracks';
import type { CivId } from '../../src/sim/civs';

const shipped = import.meta.glob('/public/audio/*.mp3', { query: '?url' });
const civs: CivId[] = ['rome', 'italia', 'norse', 'andalus'];

describe('music tracks', () => {
  it('gives every civilization a track, and the file is shipped in public/audio', () => {
    for (const c of civs) {
      expect(MUSIC_TRACKS[c]).toMatch(/\.mp3$/);
      expect(Object.keys(shipped)).toContain(`/public/audio/${MUSIC_TRACKS[c]}`);
    }
  });
  it('picks the track of the civilization', () => {
    expect(trackFor('rome')).toBe(MUSIC_TRACKS.rome);
    expect(trackFor('norse')).toBe(MUSIC_TRACKS.norse);
  });
  it('builds the address under the base path, with or without its closing slash', () => {
    expect(trackUrl('rome', '/viriato/')).toBe(`/viriato/audio/${MUSIC_TRACKS.rome}`);
    expect(trackUrl('rome', '/viriato')).toBe(`/viriato/audio/${MUSIC_TRACKS.rome}`);
    expect(trackUrl('rome', './')).toBe(`./audio/${MUSIC_TRACKS.rome}`);
  });
});
