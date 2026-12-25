import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { defaultVolumes, loadSoundPrefs, VOLUME_KEYS, type PrefsStore } from '../src/audio/prefs';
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
    const root = soundSwitches({ music() {}, city() {}, volume() {} }, { music: false, city: true, volumes: defaultVolumes() }) as unknown as Fake;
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
    const prefs = { music: true, city: true, volumes: defaultVolumes() };
    const told: string[] = [];
    const root = soundSwitches({ music: (v) => told.push(`music ${v}`), city: (v) => told.push(`city ${v}`), volume: () => {} }, prefs, store) as unknown as Fake;
    const [music, city] = switches(root);
    music.click();
    expect(music.attrs['aria-checked']).toBe('false');
    city.click();
    city.click();
    expect(told).toEqual(['music false', 'city false', 'city true']);
    expect(loadSoundPrefs(store)).toEqual({ music: false, city: true, volumes: defaultVolumes() });
  });
  it('shows the prefs it is given, even when storage is blocked and cannot hold them', () => {
    const blocked: PrefsStore = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); } };
    const prefs = { music: false, city: false, volumes: defaultVolumes() };
    const [music, city] = switches(soundSwitches({ music() {}, city() {}, volume() {} }, prefs, blocked) as unknown as Fake);
    expect(music.attrs['aria-checked']).toBe('false');
    expect(city.attrs['aria-checked']).toBe('false');
    city.click();
    expect(prefs.city).toBe(true);
    expect(city.attrs['aria-checked']).toBe('true');
  });
  it('credits the recorded music under the switches', () => {
    const root = soundSwitches({ music() {}, city() {}, volume() {} }, { music: true, city: true, volumes: defaultVolumes() }) as unknown as Fake;
    const credit = root.all().find((n) => n.className === 'credit');
    expect(credit).toBeDefined();
    const text = credit!.all().map((n) => n.textContent).join(' ');
    expect(text).toContain(S.menuItems.musicCredit);
    expect(text).toContain('RandomMind');
  });
  describe('volume sliders', () => {
    const sliders = (root: Fake): Fake[] => root.all().filter((n) => n.type === 'range');
    it('has one for the music and one for each town sound, named in plain words, and the switches stay', () => {
      const root = soundSwitches({ music() {}, city() {}, volume() {} }, { music: true, city: true, volumes: defaultVolumes() }) as unknown as Fake;
      expect(sliders(root)).toHaveLength(VOLUME_KEYS.length);
      expect(switches(root)).toHaveLength(2);
      const labels = root.all().filter((n) => n.className === 'what').map((n) => n.textContent);
      for (const key of VOLUME_KEYS) expect(labels).toContain(S.menuItems.volumes[key]);
      for (const key of ['water', 'nature', 'fire', 'market', 'building'] as const) expect(VOLUME_KEYS).toContain(key);
    });
    it('shows the stored volumes, from silent to full', () => {
      const volumes = { ...defaultVolumes(), water: 0.4, fire: 0 };
      const root = soundSwitches({ music() {}, city() {}, volume() {} }, { music: true, city: true, volumes }) as unknown as Fake;
      const at = (i: number): Fake => sliders(root)[i];
      expect(at(VOLUME_KEYS.indexOf('water')).value).toBe('40');
      expect(at(VOLUME_KEYS.indexOf('fire')).value).toBe('0');
      expect(at(VOLUME_KEYS.indexOf('music')).value).toBe('100');
    });
    it('tells the engine at once while dragging, and remembers it', () => {
      const store = mem();
      const prefs = { music: true, city: true, volumes: defaultVolumes() };
      const told: [string, number][] = [];
      const root = soundSwitches({ music() {}, city() {}, volume: (k, v) => told.push([k, v]) }, prefs, store) as unknown as Fake;
      const water = sliders(root)[VOLUME_KEYS.indexOf('water')];
      water.value = '35';
      water.fire('input');
      water.value = '0';
      water.fire('input');
      expect(told).toEqual([['water', 0.35], ['water', 0]]);
      expect(prefs.volumes.water).toBe(0);
      expect(loadSoundPrefs(store).volumes.water).toBe(0);
      expect(loadSoundPrefs(store).volumes.fire).toBe(1);
    });
    it('keeps a stray value inside 0..1', () => {
      const prefs = { music: true, city: true, volumes: defaultVolumes() };
      const root = soundSwitches({ music() {}, city() {}, volume() {} }, prefs, mem()) as unknown as Fake;
      const fire = sliders(root)[VOLUME_KEYS.indexOf('fire')];
      fire.value = '400';
      fire.fire('input');
      expect(prefs.volumes.fire).toBe(1);
      fire.value = 'x';
      fire.fire('input');
      expect(prefs.volumes.fire).toBe(1);
    });
  });
});
