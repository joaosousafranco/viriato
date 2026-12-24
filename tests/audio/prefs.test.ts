import { describe, expect, it } from 'vitest';
import { loadSoundPrefs, saveSoundPrefs, type PrefsStore } from '../../src/audio/prefs';

const store = (init?: string): PrefsStore & { data: Record<string, string> } => {
  const data: Record<string, string> = init === undefined ? {} : { 'viriato.sound': init };
  return { data, getItem: (k) => data[k] ?? null, setItem: (k, v) => void (data[k] = v) };
};
const throwing: PrefsStore = {
  getItem: () => {
    throw new Error('blocked');
  },
  setItem: () => {
    throw new Error('blocked');
  },
};

describe('sound preferences', () => {
  it('start with everything on', () => {
    expect(loadSoundPrefs(store())).toEqual({ music: true, city: true });
  });
  it('round-trip', () => {
    const s = store();
    saveSoundPrefs({ music: false, city: true }, s);
    expect(loadSoundPrefs(s)).toEqual({ music: false, city: true });
  });
  it('fall back to on for broken data', () => {
    expect(loadSoundPrefs(store('{nope'))).toEqual({ music: true, city: true });
    expect(loadSoundPrefs(store('{"music":"no","city":false}'))).toEqual({ music: true, city: false });
  });
  it('survive storage that throws or is missing', () => {
    expect(loadSoundPrefs(throwing)).toEqual({ music: true, city: true });
    expect(() => saveSoundPrefs({ music: false, city: false }, throwing)).not.toThrow();
    expect(loadSoundPrefs(null)).toEqual({ music: true, city: true });
  });
});
