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

  describe('hostile or damaged stored values', () => {
    const volumesOf = (json: string) => loadSoundPrefs(store(json)).volumes;
    it('reset each bad volume to the default of 100%, and keep the good ones beside it', () => {
      for (const bad of ['"0.5"', '"loud"', 'null', 'true', '[]', '{}', '1e999', '-1e999']) {
        expect(volumesOf(`{"volumes":{"water":${bad},"fire":0.3}}`), bad).toEqual({ ...defaultVolumes(), water: 1, fire: 0.3 });
      }
    });
    it('clamp numbers below 0 to silent and above 1 (including a percent such as 80) to full', () => {
      expect(volumesOf('{"volumes":{"water":-0.0001,"fire":-50,"market":1.0001,"nature":80,"work":100,"building":1e300}}')).toEqual({
        ...defaultVolumes(), water: 0, fire: 0, market: 1, nature: 1, work: 1, building: 1,
      });
    });
    it('hold the edges exactly: 0 stays silent and 1 stays full', () => {
      expect(volumesOf('{"volumes":{"water":0,"fire":1}}')).toEqual({ ...defaultVolumes(), water: 0 });
    });
    it('reset everything but keep nothing half-read for broken JSON, an empty string and a bare value', () => {
      for (const raw of ['', '{', '{"volumes":{"water":0.2', 'undefined', 'NaN', '5', '"text"', 'true', '[]', '[0.2]']) {
        expect(loadSoundPrefs(store(raw)), raw).toEqual(fresh);
      }
    });
    it('ignore keys it does not know and never let them reach the prefs', () => {
      const got = loadSoundPrefs(store('{"volumes":{"__proto__":0,"constructor":0,"rain":0,"water":0.5}}'));
      expect(Object.keys(got.volumes).sort()).toEqual([...VOLUME_KEYS].sort());
      expect(got.volumes.water).toBe(0.5);
      expect(({} as Record<string, unknown>).rain).toBeUndefined();
    });
    it('treat a value stored for the old switches only as the old behaviour: volumes full, switches kept', () => {
      expect(loadSoundPrefs(store('{"music":true,"city":false}'))).toEqual({ music: true, city: false, volumes: defaultVolumes() });
      expect(loadSoundPrefs(store('{}'))).toEqual(fresh);
    });
  });
  describe('save then load', () => {
    it('keeps every one of the seven volumes, each at its own value, with both switches', () => {
      const s = store();
      const volumes = { music: 0.15, water: 0.3, nature: 0.45, fire: 0.6, market: 0.75, work: 0.9, building: 0 };
      saveSoundPrefs({ music: false, city: false, volumes }, s);
      expect(loadSoundPrefs(s)).toEqual({ music: false, city: false, volumes });
    });
    it('writes one key, holding the switches and the volumes, and nothing else', () => {
      const s = store();
      saveSoundPrefs(fresh, s);
      expect(Object.keys(s.data)).toEqual(['viriato.sound']);
      expect(Object.keys(JSON.parse(s.data['viriato.sound'])).sort()).toEqual(['city', 'music', 'volumes']);
    });
    it('keeps a later change: save, change one slider, save again, load', () => {
      const s = store();
      const prefs = loadSoundPrefs(s);
      saveSoundPrefs(prefs, s);
      prefs.volumes.fire = 0.2;
      saveSoundPrefs(prefs, s);
      expect(loadSoundPrefs(s).volumes).toEqual({ ...defaultVolumes(), fire: 0.2 });
    });
  });
});
