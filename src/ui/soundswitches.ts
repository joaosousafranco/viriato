import { saveSoundPrefs, type SoundPrefs, type PrefsStore } from '../audio/prefs';
import { S } from './strings';

/** The Sound section of the menu: two `.switch` buttons for the music and the sounds of the town. `prefs` is the one object the engine also plays by. Each click is remembered and told to `on`. */
export function soundSwitches(on: { music(v: boolean): void; city(v: boolean): void }, prefs: SoundPrefs, store?: PrefsStore | null): HTMLElement {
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
  const credit = document.createElement('p');
  credit.className = 'credit';
  credit.textContent = S.menuItems.musicCredit;
  box.append(head, list, credit);
  return box;
}
