import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { loadSoundPrefs, type PrefsStore } from '../src/audio/prefs';
import { S } from '../src/ui/strings';
import { soundSwitches } from '../src/ui/soundswitches';
import { Fake, installDom } from './fakeDom';

let restore = (): void => {};
beforeEach(() => void (restore = installDom()));
afterEach(() => restore());

const mem = (init?: string): PrefsStore => {
  const data: Record<string, string> = init ? { 'viriato.sound': init } : {};
  return { getItem: (k) => data[k] ?? null, setItem: (k, v) => void (data[k] = v) };
};
const switches = (root: Fake): Fake[] => root.all().filter((n) => n.className === 'switch');

describe('Sound section of the menu', () => {
  it('shows two switches that match the stored choice', () => {
    const root = soundSwitches({ music() {}, city() {} }, { music: false, city: true }) as unknown as Fake;
    const [music, city] = switches(root);
    expect(music.attrs['aria-checked']).toBe('false');
    expect(city.attrs['aria-checked']).toBe('true');
    expect(music.attrs.role).toBe('switch');
    expect(root.all().some((n) => n.textContent === S.menuItems.sound)).toBe(true);
    expect(music.all().some((n) => n.className === 'what' && n.textContent === S.menuItems.music)).toBe(true);
    expect(music.all().some((n) => n.className === 'state' && n.textContent === S.menuItems.off)).toBe(true);
  });
  it('flips, tells the engine and remembers on a click', () => {
    const store = mem();
    const prefs = { music: true, city: true };
    const told: string[] = [];
    const root = soundSwitches({ music: (v) => told.push(`music ${v}`), city: (v) => told.push(`city ${v}`) }, prefs, store) as unknown as Fake;
    const [music, city] = switches(root);
    music.click();
    expect(music.attrs['aria-checked']).toBe('false');
    city.click();
    city.click();
    expect(told).toEqual(['music false', 'city false', 'city true']);
    expect(loadSoundPrefs(store)).toEqual({ music: false, city: true });
  });
  it('shows the prefs it is given, even when storage is blocked and cannot hold them', () => {
    const blocked: PrefsStore = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); } };
    const prefs = { music: false, city: false };
    const [music, city] = switches(soundSwitches({ music() {}, city() {} }, prefs, blocked) as unknown as Fake);
    expect(music.attrs['aria-checked']).toBe('false');
    expect(city.attrs['aria-checked']).toBe('false');
    city.click();
    expect(prefs.city).toBe(true);
    expect(city.attrs['aria-checked']).toBe('true');
  });
  it('credits the recorded music under the switches', () => {
    const root = soundSwitches({ music() {}, city() {} }, { music: true, city: true }) as unknown as Fake;
    const credit = root.all().find((n) => n.className === 'credit');
    expect(credit).toBeDefined();
    const text = credit!.all().map((n) => n.textContent).join(' ');
    expect(text).toContain(S.menuItems.musicCredit);
    expect(text).toContain('RandomMind');
  });
});
