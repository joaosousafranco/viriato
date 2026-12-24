/** What the player has chosen to hear. Stored on its own key: no save field, so old saves are untouched. */
export interface SoundPrefs {
  music: boolean;
  city: boolean;
}
export interface PrefsStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export const SOUND_KEY = 'viriato.sound';

const defaultStore = (): PrefsStore | null => {
  try {
    return localStorage;
  } catch {
    return null;
  }
};

export function loadSoundPrefs(store: PrefsStore | null = defaultStore()): SoundPrefs {
  const prefs = { music: true, city: true };
  try {
    const raw = store?.getItem(SOUND_KEY);
    if (!raw) return prefs;
    const v = JSON.parse(raw) as Record<string, unknown> | null;
    if (v && typeof v.music === 'boolean') prefs.music = v.music;
    if (v && typeof v.city === 'boolean') prefs.city = v.city;
  } catch {
    // broken or blocked: everything on
  }
  return prefs;
}

export function saveSoundPrefs(prefs: SoundPrefs, store: PrefsStore | null = defaultStore()): void {
  try {
    store?.setItem(SOUND_KEY, JSON.stringify({ music: prefs.music, city: prefs.city }));
  } catch {
    // not remembered, still works
  }
}
