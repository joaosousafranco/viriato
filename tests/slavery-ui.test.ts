import { describe, expect, it } from 'vitest';
import { fieldWorkers } from '../src/render/fieldwork';
import { buildingAt, place } from '../src/sim/build';
import { createLevel, createValley } from '../src/sim/levels';
import { UNREST_WARN } from '../src/sim/slavery';
import { T, idx } from '../src/sim/types';
import { advisorTabs } from '../src/ui/advisor';
import '../src/ui/labour';
import { noticeText } from '../src/ui/notice';
import { S, textOf } from '../src/ui/strings';

const words = (...parts: string[]): string => parts.join(' ');

describe('what the town is told of the enslaved', () => {
  const rome = textOf('rome');
  it('names the remedy, the prefecture and the granary, in the risk line', () => {
    expect(S.slavery.remedy(rome)).toContain(rome.posts.prefecture);
    expect(S.slavery.remedy(rome)).toContain('granaries');
    expect(S.slavery.remedyHigh(rome)).not.toContain('granarys');
    expect(S.slavery.remedy(rome)).toMatch(/free some/);
    expect(S.slavery.remedyHigh(rome)).toContain(rome.posts.prefecture);
  });
  it('warns, in the news, with the remedy', () => {
    const s = createValley();
    expect(noticeText(s, 'enslavedWarn')).toContain(rome.posts.prefecture);
    for (const n of ['captives', 'revolt', 'flight'] as const) expect(noticeText(s, n).length).toBeGreaterThan(10);
  });
  it('is plain: no punishment, no chains, no reward words', () => {
    const text = JSON.stringify(S.slavery) + words(...(['enslavedWarn', 'captives', 'revolt', 'flight'] as const).map((n) => noticeText(createValley(), n)));
    expect(text).not.toMatch(/punish|whip|lash|chain|shackle|reward|bonus|cheap|bargain|!|haha/i);
  });
  it('the line turns red from 70, as the card rows do', () => {
    expect(UNREST_WARN).toBe(70);
  });
});

describe('the Labour tab', () => {
  it('is one of the advisor tabs, shown where the game has slavery', () => {
    const tab = advisorTabs().find((t) => t.id === 'labour')!;
    expect(tab).toBeDefined();
    expect(tab.label).toBe(S.slavery.tab);
    expect(tab.shown!(createValley())).toBe(true);
    expect(tab.shown!(createLevel('fjord'))).toBe(true); // the Norse keep thralls
  });
});

describe('the enslaved at work are seen, in their own cloth', () => {
  it('some of the hands in a field are drawn as enslaved, in the share of the crew', () => {
    const s = createValley();
    for (let y = 20; y < 23; y++) for (let x = 20; x < 23; x++) s.tiles[idx(x, y)] = T.fertile;
    place(s, 'farm', 20, 20);
    const farm = buildingAt(s, 20, 20)!;
    farm.staffed = true;
    farm.workers = 8;
    expect(fieldWorkers(s, 0, () => 0).every((h) => h.role === 'peasant')).toBe(true);
    farm.enslaved = 4;
    const roles = fieldWorkers(s, 0, () => 0).map((h) => h.role);
    expect(roles.filter((r) => r === 'enslaved').length).toBe(2);
    expect(roles.filter((r) => r === 'peasant').length).toBe(1);
    farm.enslaved = 8;
    expect(fieldWorkers(s, 0, () => 0).every((h) => h.role === 'enslaved')).toBe(true);
  });
});
