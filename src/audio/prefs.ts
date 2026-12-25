/** One volume per sound the player can set: the music, and each sound of the town they hear. */
export const VOLUME_KEYS = ['music', 'water', 'nature', 'fire', 'market', 'work', 'building'] as const;
export type VolumeKey = (typeof VOLUME_KEYS)[number];
export type Volumes = Record<VolumeKey, number>;

/** What the player has chosen to hear. Stored on its own key: no save field, so old saves are untouched. */
export interface SoundPrefs {
  music: boolean;
  city: boolean;
  /** 0 (silent) to 1 (full) for each sound, on top of the two switches. */
  volumes: Volumes;
}
export interface PrefsStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export const SOUND_KEY = 'viriato.sound';

export const defaultVolumes = (): Volumes => Object.fromEntries(VOLUME_KEYS.map((k) => [k, 1])) as Volumes;

const defaultStore = (): PrefsStore | null => {
  try {
    return localStorage;
  } catch {
    return null;
  }
};

export function loadSoundPrefs(store: PrefsStore | null = defaultStore()): SoundPrefs {
  const prefs: SoundPrefs = { music: true, city: true, volumes: defaultVolumes() };
  try {
    const raw = store?.getItem(SOUND_KEY);
    if (!raw) return prefs;
    const v = JSON.parse(raw) as Record<string, unknown> | null;
    if (!v) return prefs;
    if (typeof v.music === 'boolean') prefs.music = v.music;
    if (typeof v.city === 'boolean') prefs.city = v.city;
    const vols = v.volumes;
    if (vols && typeof vols === 'object' && !Array.isArray(vols)) {
      for (const k of VOLUME_KEYS) {
        const n = (vols as Record<string, unknown>)[k];
        if (typeof n === 'number' && Number.isFinite(n)) prefs.volumes[k] = Math.max(0, Math.min(1, n));
      }
    }
  } catch {
    // broken or blocked: everything on, every volume full
  }
  return prefs;
}

export function saveSoundPrefs(prefs: SoundPrefs, store: PrefsStore | null = defaultStore()): void {
  try {
    store?.setItem(SOUND_KEY, JSON.stringify({ music: prefs.music, city: prefs.city, volumes: prefs.volumes }));
  } catch {
    // not remembered, still works
  }
}
