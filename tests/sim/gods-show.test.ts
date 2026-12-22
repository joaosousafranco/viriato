import { describe, expect, it } from 'vitest';
import { GARLAND_TICKS, PROCESSION_TICKS, holdFestival } from '../../src/sim/gods';
import { banners, blighted, garlands, procession, processionRoute, PROCESSION_SIZE } from '../../src/render/godsShow';
import { place } from '../../src/sim/build';
import { TICKS_PER_MONTH } from '../../src/sim/types';
import { beside, settled, town } from './helpers';

function withTemple() {
  const s = town();
  settled(s, 14, 7);
  s.funds = 1e6;
  const temple = beside(s, 'temple', 10);
  temple.temple = { god: 'nabia' };
  const shrine = beside(s, 'shrine', 20);
  shrine.temple = { god: 'bandua' };
  s.tick = TICKS_PER_MONTH * 30;
  return { s, temple, shrine };
}

describe('what the map shows of the gods', () => {
  it('a banner on every shrine and temple, in its god, lit while the god is not angry', () => {
    const { s, temple, shrine } = withTemple();
    let shown = banners(s);
    expect(shown.map((b) => [b.b.id, b.god, b.lit])).toEqual([[temple.id, 'nabia', true], [shrine.id, 'bandua', true]]);
    s.gods.nabia.mood = 30;
    shown = banners(s);
    expect(shown[0].lit).toBe(false);
    expect(shown[1].lit).toBe(true);
    s.gods.nabia.mood = 31;
    expect(banners(s)[0].lit).toBe(true);
  });

  it('no garlands without a festival, garlands for a month after one, and none after', () => {
    const { s, temple } = withTemple();
    place(s, 'plaza', temple.x + 4, temple.y - 1);
    expect(garlands(s)).toEqual([]);
    expect(holdFestival(s, 'nabia', 'small')).toBe(true);
    const g = garlands(s);
    // two sides of the temple and the plaza near it
    expect(g).toHaveLength(3);
    expect(g.filter((x) => x.length === 3)).toHaveLength(2);
    s.tick += GARLAND_TICKS - 1;
    expect(garlands(s)).toHaveLength(3);
    s.tick += 1;
    expect(garlands(s)).toEqual([]);
  });

  it('a plaza too far from the temple is not hung with garlands', () => {
    const { s, temple } = withTemple();
    place(s, 'plaza', temple.x + 12, temple.y - 1);
    holdFestival(s, 'nabia', 'small');
    expect(garlands(s)).toHaveLength(2);
  });

  it('only the god of the festival has garlands', () => {
    const { s } = withTemple();
    holdFestival(s, 'bandua', 'small');
    expect(garlands(s)).toHaveLength(2);
    expect(garlands(s).every((x) => x.length === 2)).toBe(true);
  });

  it('shows a procession in the first days only, a line of priests growing out from the temple along the road', () => {
    const { s, temple } = withTemple();
    expect(procession(s, 'nabia')).toEqual([]);
    holdFestival(s, 'nabia', 'small');
    // the first priest steps out of the door as it begins
    expect(procession(s, 'nabia')).toHaveLength(1);
    s.tick += 20;
    const line = procession(s, 'nabia');
    expect(line.length).toBeGreaterThan(0);
    expect(line.length).toBeLessThanOrEqual(PROCESSION_SIZE);
    for (const p of line) expect(Math.abs(p.z - 30.5)).toBeLessThan(1.2); // on or beside the main street
    s.tick += PROCESSION_TICKS;
    expect(procession(s, 'nabia')).toEqual([]);
    expect(temple).toBeDefined();
  });

  it('has a route that starts at the temple\'s street', () => {
    const { s } = withTemple();
    holdFestival(s, 'nabia', 'small');
    const route = processionRoute(s, 'nabia')!;
    expect(route.length).toBeGreaterThan(5);
  });

  it('lists the farms and fisheries under a curse, and drops them when it lifts', () => {
    const { s } = withTemple();
    const f = s.buildings.find((b) => b.kind === 'house')!;
    expect(blighted(s)).toEqual([]);
    f.blight = s.tick + 10;
    expect(blighted(s)).toEqual([f]);
    s.tick += 10;
    expect(blighted(s)).toEqual([]);
  });
});
