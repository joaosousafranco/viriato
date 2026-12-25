import { saveSoundPrefs, VOLUME_KEYS, type SoundPrefs, type PrefsStore, type VolumeKey } from '../audio/prefs';
import { S } from './strings';

/** The Sound section of the menu: two `.switch` buttons for the music and the sounds of the town, then a volume slider for each sound. `prefs` is the one object the engine also plays by. Each change is remembered and told to `on`. */
export function soundSwitches(on: { music(v: boolean): void; city(v: boolean): void; volume(key: VolumeKey, v: number): void }, prefs: SoundPrefs, store?: PrefsStore | null): HTMLElement {
  const box = document.createElement('div');
  box.className = 'sound';
  const head = document.createElement('h3');
  head.textContent = S.menuItems.sound;
  const list = document.createElement('div');
  list.className = 'switches';
  for (const key of ['music', 'city'] as const) {
    const bt = document.createElement('button');
    bt.className = 'switch';
    bt.type = 'button';
    bt.setAttribute('role', 'switch');
    const what = document.createElement('span');
    what.className = 'what';
    what.textContent = S.menuItems[key];
    const state = document.createElement('span');
    state.className = 'state';
    const track = document.createElement('i');
    track.className = 'track';
    const show = (): void => {
      bt.setAttribute('aria-checked', String(prefs[key]));
      state.textContent = prefs[key] ? S.menuItems.on : S.menuItems.off;
    };
    bt.append(what, state, track);
    show();
    bt.addEventListener('click', () => {
      prefs[key] = !prefs[key];
      saveSoundPrefs(prefs, store);
      show();
      on[key](prefs[key]);
    });
    list.append(bt);
  }
  const mixer = document.createElement('div');
  mixer.className = 'volumes';
  const sub = document.createElement('h4');
  sub.textContent = S.menuItems.volume;
  mixer.append(sub);
  for (const key of VOLUME_KEYS) {
    const row = document.createElement('label');
    row.className = 'volume';
    const what = document.createElement('span');
    what.className = 'what';
    what.textContent = S.menuItems.volumes[key];
    const pct = document.createElement('span');
    pct.className = 'pct';
    const range = document.createElement('input');
    range.type = 'range';
    range.min = '0';
    range.max = '100';
    range.step = '5';
    range.setAttribute('aria-label', S.menuItems.volumeOf(S.menuItems.volumes[key]));
    const show = (): void => {
      const n = Math.round(prefs.volumes[key] * 100);
      range.value = String(n);
      pct.textContent = S.menuItems.percent(n);
      range.setAttribute('aria-valuetext', S.menuItems.percent(n));
    };
    show();
    // `input` fires all along a drag (touch, mouse, arrow keys), so the level follows the finger
    range.addEventListener('input', () => {
      const n = Number(range.value);
      prefs.volumes[key] = Number.isFinite(n) ? Math.max(0, Math.min(1, n / 100)) : prefs.volumes[key];
      saveSoundPrefs(prefs, store);
      show();
      on.volume(key, prefs.volumes[key]);
    });
    row.append(what, pct, range);
    mixer.append(row);
  }
  const credit = document.createElement('p');
  credit.className = 'credit';
  credit.textContent = S.menuItems.musicCredit;
  box.append(head, list, mixer, credit);
  return box;
}
