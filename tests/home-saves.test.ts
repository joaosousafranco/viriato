import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { SavedGame } from '../src/save/save';
import { createLevel } from '../src/sim/levels';
import { LevelId } from '../src/sim/types';
import { createHome } from '../src/ui/home';
import { S } from '../src/ui/strings';
import { Fake, installDom } from './fakeDom';

const saved = (level: LevelId, at: number | null): SavedGame => ({ level, result: { ok: true, state: createLevel(level) }, at });
const towns = (): SavedGame[] => [saved('estuary', Date.UTC(2026, 11, 28, 12)), saved('fjord', Date.UTC(2026, 11, 27, 12)), saved('valley', null)];

describe('saved games on the front page', () => {
  let restore = (): void => {};
  let resumed: LevelId[] = [];
  let started: LevelId[] = [];
  beforeEach(() => {
    restore = installDom();
    resumed = [];
    started = [];
  });
  afterEach(() => restore());

  const open = (games: SavedGame[] | null = towns()) => {
    const root = new Fake('div');
    const home = createHome(root as never, { onResume: (l) => void resumed.push(l), onNew: (l) => void started.push(l) });
    home.show(games, ['valley'], 'normal', 0);
    return { root, home };
  };
  const rows = (root: Fake) => root.all().filter((e) => e.className === 'save');
  const titles = (root: Fake) => rows(root).map((r) => r.all().find((e) => e.tag === 'h3')!.textContent);
  const nav = (root: Fake) => root.all().find((e) => e.tag === 'nav')!.all().filter((e) => e.tag === 'button');
  const headings = (root: Fake) => root.all().filter((e) => e.tag === 'h2').map((e) => e.textContent);
  const escape = () => (window as unknown as Fake).fire('keydown', { key: 'Escape' });

  it('shows only the newest town of each civilization on the home page, each naming its civilization', () => {
    const { root } = open();
    expect(headings(root)).toEqual([S.home.latest, S.home.campaign]);
    expect(titles(root)).toEqual(['Level 2: Salacia', 'Level 1: The Fjord']);
    const civs = rows(root).map((r) => r.all().find((e) => e.className === 'of')!.textContent);
    expect(civs).toEqual([S.civs.rome.name, S.civs.norse.name]);
  });

  it('has a menu with Play and the number of saved games, and marks the page shown', () => {
    const { root } = open();
    expect(nav(root).map((b) => b.textContent)).toEqual([S.home.play, S.home.savedCount(3)]);
    expect(nav(root)[0].attrs['aria-current']).toBe('page');
    nav(root)[1].click();
    expect(nav(root)[1].attrs['aria-current']).toBe('page');
    expect(nav(root)[0].attrs['aria-current']).toBeUndefined();
  });

  it('lists every town on its own page, grouped by civilization, newest first, with the date where it is known', () => {
    const { root } = open();
    nav(root)[1].click();
    expect(headings(root)).toEqual([S.home.saved]);
    expect(Fake.focused?.textContent).toBe(S.home.saved);
    expect(root.all().filter((e) => e.className === 'by-civ').map((g) => g.all().find((e) => e.tag === 'h3')!.textContent)).toEqual([S.civs.rome.name, S.civs.norse.name]);
    expect(rows(root)).toHaveLength(3);
    expect(rows(root).map((r) => r.all().filter((e) => e.className === 'date').length)).toEqual([1, 0, 1]);
    expect(rows(root)[0].all().find((e) => e.className === 'date')!.textContent).toBe(S.home.savedOn(new Date(Date.UTC(2026, 11, 28, 12)).toLocaleDateString()));
    rows(root)[1].all().find((e) => e.tag === 'button')!.click();
    expect(resumed).toEqual(['valley']);
  });

  it('goes back with Back and with Escape, and always opens on Play', () => {
    const { root, home } = open();
    nav(root)[1].click();
    root.all().find((e) => e.tag === 'button' && e.textContent === S.home.back)!.click();
    expect(headings(root)).toContain(S.home.campaign);
    nav(root)[1].click();
    escape();
    expect(headings(root)).toContain(S.home.campaign);
    nav(root)[1].click();
    home.show(towns(), ['valley'], 'normal', 0);
    expect(headings(root)).toContain(S.home.campaign);
  });

  it('still asks before replacing a town that the home page does not show, and Escape withdraws that first', () => {
    const { root } = open();
    // the Valley is saved, but the newer Salacia stands for Rome on the home page
    expect(titles(root)).not.toContain('Level 1: The Valley');
    const button = root.all().find((e) => e.tag === 'button' && e.attrs['aria-label'] === `${S.home.start}: Level 1: The Valley`)!;
    button.click();
    expect(started).toEqual([]);
    expect(button.textContent).toBe(S.home.replace);
    escape();
    expect(button.textContent).toBe(S.home.start);
    button.click();
    button.click();
    expect(started).toEqual(['valley']);
  });

  it('keeps a town that cannot be read on the saved games page, with no way to continue it', () => {
    const broken: SavedGame = { level: 'valley', result: { ok: false, reason: 'corrupt' }, at: null };
    const { root } = open([saved('estuary', 2), broken]);
    expect(titles(root)).toEqual(['Level 2: Salacia']);
    nav(root)[1].click();
    const row = rows(root)[1];
    expect(row.all().some((e) => e.className === 'bad' && e.textContent === S.home.unreadable)).toBe(true);
    expect(row.all().filter((e) => e.tag === 'button' && e.textContent === S.home.resume)).toEqual([]);
  });

  it('ignores Escape once the front page is put away', () => {
    const { root, home } = open();
    nav(root)[1].click();
    home.hide();
    escape();
    expect(root.children).toEqual([]);
  });

  it('keeps the plain words when there is nothing saved or storage cannot be read', () => {
    expect(open([]).root.all().some((e) => e.className === 'empty' && e.textContent.startsWith('No saved games yet'))).toBe(true);
    const { root } = open(null);
    expect(root.all().some((e) => e.textContent === S.home.noStorage)).toBe(true);
    expect(nav(root)[1].textContent).toBe(S.home.savedCount(0));
  });
});
