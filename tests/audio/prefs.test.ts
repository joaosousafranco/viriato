import { describe, expect, it } from 'vitest';
import { VOLUME_KEYS, defaultVolumes, loadSoundPrefs, saveSoundPrefs, type PrefsStore } from '../../src/audio/prefs';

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
const fresh = { music: true, city: true, volumes: defaultVolumes() };

describe('sound preferences', () => {
  it('have a volume for the music and one for each sound the player hears', () => {
    expect([...VOLUME_KEYS].sort()).toEqual(['building', 'fire', 'market', 'music', 'nature', 'water', 'work']);
  });
  it('start with everything on, every volume full', () => {
    expect(loadSoundPrefs(store())).toEqual(fresh);
    for (const k of VOLUME_KEYS) expect(fresh.volumes[k]).toBe(1);
  });
  it('round-trip', () => {
    const s = store();
    const volumes = { ...defaultVolumes(), water: 0.25, music: 0 };
    saveSoundPrefs({ music: false, city: true, volumes }, s);
    expect(loadSoundPrefs(s)).toEqual({ music: false, city: true, volumes });
  });
  it('still load a stored value that has only music and city, with the volumes at their defaults', () => {
    expect(loadSoundPrefs(store('{"music":false,"city":true}'))).toEqual({ music: false, city: true, volumes: defaultVolumes() });
  });
  it('fall back to on for broken data', () => {
    expect(loadSoundPrefs(store('{nope'))).toEqual(fresh);
    expect(loadSoundPrefs(store('null'))).toEqual(fresh);
    expect(loadSoundPrefs(store('{"music":"no","city":false}'))).toEqual({ ...fresh, city: false });
  });
  it('keep good volumes, clamp those out of range and default those that are not numbers', () => {
    const got = loadSoundPrefs(store('{"volumes":{"water":0.4,"fire":7,"market":-1,"nature":"loud","work":null,"building":true,"music":0}}'));
    expect(got.volumes).toEqual({ ...defaultVolumes(), water: 0.4, fire: 1, market: 0, music: 0 });
    expect(loadSoundPrefs(store('{"volumes":[1,2]}')).volumes).toEqual(defaultVolumes());
    expect(loadSoundPrefs(store('{"volumes":"x"}')).volumes).toEqual(defaultVolumes());
  });
  it('survive storage that throws or is missing', () => {
    expect(loadSoundPrefs(throwing)).toEqual(fresh);
    expect(() => saveSoundPrefs({ ...fresh, music: false }, throwing)).not.toThrow();
    expect(loadSoundPrefs(null)).toEqual(fresh);
  });
  it('give each load its own volumes object', () => {
    const a = loadSoundPrefs(store());
    a.volumes.water = 0;
    expect(loadSoundPrefs(store()).volumes.water).toBe(1);
  });
});
