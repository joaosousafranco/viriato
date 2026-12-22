import { describe, expect, it } from 'vitest';
import { civById, relation } from '../../src/sim/civs';
import { raidersOf, spawnRaid } from '../../src/sim/defence';
import { LEVELS, Level, createLevel, levelById, nextLevels, offers, rankOf, unlocked } from '../../src/sim/levels';
import { partnerById } from '../../src/sim/partners';
import { GameState, LevelId, WALL, idx } from '../../src/sim/types';
import { regionOf, SITES } from '../../src/ui/worldmap';
import { raidTip, raidWarning } from '../../src/ui/raidwarn';
import { textOf } from '../../src/ui/strings';

/** The same town with one tile of wall and one tower, the tower manned or not. */
function wallAndTower(s: GameState, staffed: boolean): GameState {
  const t = createLevel(s.level);
  t.occ[idx(20, 20)] = WALL;
  t.buildings.push({ kind: 'tower', staffed } as never);
  return t;
}

const COAST: LevelId[] = ['tagus', 'qabtil'];
const WEST_PARTNERS = ['ishbiliya', 'ushbuna', 'qadis', 'qurtuba'];

describe('slice 7b: the Norse levels on the Lusitanian coast', () => {
  it('are two Norse levels on rung 6, qabtil being the war one', () => {
    for (const id of COAST) {
      const l = levelById(id);
      expect(l.id, id).toBe(id);
      expect(l.civ).toBe('norse');
      expect(l.step).toBe(6);
      expect(l.region).toBe('lusitania');
      expect(l.land.coast).toBeTruthy();
      expect([...l.partners].sort()).toEqual([...WEST_PARTNERS].sort());
    }
    expect(levelById('tagus').war).toBeFalsy();
    expect(levelById('qabtil').war).toBe(true);
    expect(levelById('qabtil').raiders).toEqual(['andalus']);
  });

  it('trade with al-Andalus is allowed by the civilizations’ own spans', () => {
    for (const id of COAST)
      for (const p of levelById(id).partners) {
        expect(partnerById(p).civ).toBe('andalus');
        expect(relation(civById('norse'), civById('andalus'))?.trade).toBe(true);
      }
  });

  it('send al-Andalus raiders on qabtil, marked as theirs, from the hash and never Math.random', () => {
    expect(raidersOf(levelById('qabtil'))).toEqual(['andalus']);
    const s = createLevel('qabtil');
    spawnRaid(s, 3);
    expect(s.raiders).toHaveLength(3);
    for (const r of s.raiders) expect(r.civ).toBe('andalus');
    const t = createLevel('qabtil');
    spawnRaid(t, 3);
    expect(t.raiders).toEqual(s.raiders);
  });

  it('have a name, a line, a heading, steps and a win text in the Norse tongue', () => {
    for (const id of COAST) {
      const t = textOf('norse').levels[id];
      expect(t.name, id).toBeTruthy();
      expect(t.line).toBeTruthy();
      expect(t.heading).toBeTruthy();
      expect(t.steps.length).toBeGreaterThan(3);
      expect(t.wonTitle).toBeTruthy();
      expect(t.wonText).toBeTruthy();
    }
  });

  it('stand on the Lusitanian map, inside it, near their rivers', () => {
    for (const id of COAST) {
      expect(regionOf(id)).toBe('lusitania');
      const [lon, lat] = SITES[id];
      expect(lat).toBeLessThan(42);
      expect(lon).toBeGreaterThan(-10);
      expect(lon).toBeLessThan(-4);
    }
    // the Tagus mouth, and the lower Guadalquivir
    expect(SITES.tagus[0]).toBeLessThan(-8.5);
    expect(SITES.qabtil[0]).toBeGreaterThan(-6.6);
  });

  it('offer the remedy for raids on qabtil, and a warning that names it before the danger', () => {
    for (const k of ['wall', 'gate', 'tower', 'fort'] as const) expect(offers('qabtil', k), k).toBe(true);
    const s = createLevel('qabtil');
    const t = textOf('norse');
    const early = raidWarning(s);
    expect(early, 'a warning from the first day').toBeTruthy();
    expect(early).toContain(t.tools.wall.toLowerCase());
    expect(early).toContain(t.tools.tower.toLowerCase());
    // once a wall stands and a tower is manned, the standing warning is gone
    expect(raidWarning(wallAndTower(s, true))).toBeNull();
  });
});

describe('the ladder hook', () => {
  // two stand-ins for the rung 5 levels another branch adds
  const stub = (id: string, extra: Partial<Level> = {}): Level => ({ ...levelById('fjord'), id: id as LevelId, step: 5, ...extra });
  const roster = [...LEVELS, stub('dyflin'), stub('jorvik', { war: true }), stub('birka', { step: 4 })];

  it('opens tagus and qabtil to the winner of dyflin or jorvik, and to no one else', () => {
    for (const id of COAST) {
      const l = levelById(id);
      expect(unlocked(l, [], roster)).toBe(false);
      expect(unlocked(l, ['fjord'], roster)).toBe(false);
      expect(unlocked(l, ['birka' as LevelId], roster)).toBe(false);
      expect(unlocked(l, ['dyflin' as LevelId], roster)).toBe(true);
      expect(unlocked(l, ['jorvik' as LevelId], roster)).toBe(true);
    }
    expect(nextLevels('dyflin' as LevelId, roster).map((l) => l.id).sort()).toEqual(['qabtil', 'tagus']);
  });

  it('is shut to Rome: no Rome win opens them, and they open no Rome level', () => {
    const rome = LEVELS.filter((l) => l.civ === 'rome').map((l) => l.id);
    for (const id of COAST) expect(unlocked(levelById(id), rome, roster), id).toBe(false);
    expect(rankOf(rome, 'norse', roster)).toBe(0);
    for (const l of LEVELS.filter((x) => x.civ === 'rome')) expect(unlocked(l, COAST, roster) && l.step > 1, l.id).toBe(false);
    for (const l of LEVELS.filter((x) => x.civ === 'rome')) expect(nextLevels(l.id).some((n) => COAST.includes(n.id))).toBe(false);
  });
});

describe('the one raid warning, on every raided level', () => {
  it.each(LEVELS.map((l) => l.id))('%s names its own wall and tower from the first day', (id) => {
    const s = createLevel(id);
    const t = textOf(s.civ);
    const line = raidWarning(s);
    expect(line, id).toBeTruthy();
    expect(line).toContain(t.tools.wall.toLowerCase());
    expect(line).toContain(t.tools.tower.toLowerCase());
  });

  it('says palisade for the Norse and wall for Rome', () => {
    expect(raidWarning(createLevel('fjord'))).toContain('palisade');
    expect(raidWarning(createLevel('valley'))).toContain('wall');
  });

  it('is silenced only by some wall and a staffed tower', () => {
    const s = createLevel('qabtil');
    expect(raidWarning(wallAndTower(s, false)), 'an unmanned tower is not enough').toBeTruthy();
    const noWall = createLevel('qabtil');
    noWall.buildings.push({ kind: 'tower', staffed: true } as never);
    expect(raidWarning(noWall), 'a tower without a wall is not enough').toBeTruthy();
    const wallOnly = createLevel('qabtil');
    wallOnly.occ[idx(20, 20)] = WALL;
    expect(raidWarning(wallOnly)).toBeTruthy();
    expect(raidWarning(wallAndTower(s, true))).toBeNull();
  });

  it('names the wall and the tower again when a band is gathering, and says nothing when none is', () => {
    for (const id of ['fjord', 'valley', 'qabtil'] as LevelId[]) {
      const s = createLevel(id);
      const t = textOf(s.civ);
      expect(raidTip(s, false)).toBeNull();
      const soon = raidTip(s, true)!;
      expect(soon, id).toContain(t.tools.wall.toLowerCase());
      expect(soon).toContain(t.tools.tower.toLowerCase());
    }
  });

  // the coast levels wait for the rungs 2-5 of the ladder branch; until a real rung-5 Norse level exists, this stays skipped
  const rung5 = LEVELS.filter((l) => l.civ === 'norse' && l.step === 5 && (l.id as string) === 'dyflin');
  it.skipIf(!rung5.length)('a won rung 5 Norse level (dyflin) opens tagus and qabtil', () => {
    for (const id of COAST) expect(unlocked(levelById(id), ['dyflin' as LevelId])).toBe(true);
  });
});
