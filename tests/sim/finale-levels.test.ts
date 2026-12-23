import { describe, expect, it } from 'vitest';
import { canPlace } from '../../src/sim/build';
import { passable, spawnRaid } from '../../src/sim/defence';
import { LEVELS, createLevel, levelById, nextLevels, unlocked } from '../../src/sim/levels';
import { partnerById } from '../../src/sim/partners';
import { berthOf } from '../../src/sim/sea';
import { S } from '../../src/ui/strings';
import { GameState, LevelId, MAP_SIZE, T, TICKS_PER_MONTH } from '../../src/sim/types';

const LAST = ['aeminium', 'bracara', 'emerita'] as const;

/** A footprint of this size that is dry, buildable and has water on one side. */
function berths(s: GameState): number {
  let n = 0;
  const town: GameState = { ...s, level: 'valley', funds: 1e6, opened: levelById('valley').steps!.flatMap((x) => x.kinds), archesEarned: 9 };
  for (let y = 0; y < MAP_SIZE; y++)
    for (let x = 0; x < MAP_SIZE; x++) if (canPlace(town, 'dock', x, y) === null && berthOf(s, { x, y })) n++;
  return n;
}

describe.each(LAST)('%s', (id) => {
  const level = levelById(id);
  const s = createLevel(id);

  it('has a harbour a ship can reach for each town it trades with by sea', () => {
    const sea = level.partners.filter((p) => partnerById(p).sea);
    expect(sea.length).toBeGreaterThan(0);
    expect(berths(s)).toBeGreaterThan(8);
  });

  it('is farmable, with room to build and a way for raiders in from the edges it names', () => {
    expect(s.tiles.filter((t) => t === T.fertile).length).toBeGreaterThan(120);
    for (const side of level.raidFrom ?? ['north', 'south']) {
      const edge = Array.from({ length: MAP_SIZE }, (_, c) => (side === 'north' ? c : side === 'south' ? MAP_SIZE * (MAP_SIZE - 1) + c : side === 'west' ? c * MAP_SIZE : c * MAP_SIZE + MAP_SIZE - 1));
      expect(edge.filter((i) => passable(s, i)).length, side).toBeGreaterThan(20);
    }
  });
});

describe('the last rungs', () => {
  it('open after either level of the rung below, and Emerita after either of rung 6', () => {
    const open = (won: LevelId[]) => LEVELS.filter((l) => unlocked(l, won)).map((l) => l.id);
    expect(open(['valley', 'estuary', 'plain', 'mirobriga', 'balsa'])).toEqual(expect.arrayContaining(['aeminium', 'bracara']));
    expect(open(['valley', 'estuary', 'plain', 'mirobriga', 'balsa'])).not.toContain('emerita');
    expect(open(['valley', 'estuary', 'plain', 'mirobriga', 'vipasca'])).toEqual(expect.arrayContaining(['aeminium', 'bracara']));
    expect(open(['valley', 'estuary', 'plain', 'mirobriga', 'balsa', 'bracara'])).toContain('emerita');
    expect(open(['valley', 'estuary', 'plain', 'mirobriga', 'balsa', 'aeminium'])).toContain('emerita');
    expect(nextLevels('emerita')).toEqual([]);
  });

  it('ask more at every rung, start with the funds the plan gives and pay the rank of the rung', () => {
    expect(levelById('aeminium').funds).toBe(6000);
    expect(levelById('bracara').funds).toBe(6000);
    expect(levelById('emerita').funds).toBe(8000);
    expect(levelById('emerita').limit).toBe(25);
    expect(levelById('emerita').goal.people).toBe(900);
    expect(levelById('bracara').goal.years).toBe(12);
    expect(levelById('bracara').raidEvery).toBe(TICKS_PER_MONTH * 12);
    expect(levelById('emerita').raidEvery).toBe(TICKS_PER_MONTH * 15);
    expect(createLevel('emerita').salary).toBe(7);
    expect(createLevel('aeminium').salary).toBe(6);
  });

  it('give Emerita a river a bridge has to cross, with the farmland on the far bank', () => {
    const s = createLevel('emerita');
    // the whole row at y=30 from the west edge reaches the river before the far side
    const row = Array.from({ length: MAP_SIZE }, (_, x) => s.tiles[30 * MAP_SIZE + x]);
    const wet = row.map((t, x) => (t === T.water ? x : -1)).filter((x) => x >= 0);
    expect(wet.length).toBeGreaterThanOrEqual(6);
    const far = row.slice(Math.max(...wet) + 1).filter((t) => t === T.fertile).length;
    expect(far).toBeGreaterThan(5);
  });

  it("brings Emerita's raiders in on the town's own bank, west of the river, whatever the hash picks", () => {
    const base = createLevel('emerita');
    const wet = Array.from({ length: MAP_SIZE }, (_, x) => base.tiles[30 * MAP_SIZE + x]).map((t, x) => (t === T.water ? x : -1)).filter((x) => x >= 0);
    const river = Math.min(...wet);
    for (let n = 0; n < 60; n++) {
      const s = createLevel('emerita');
      s.raids = n;
      expect(spawnRaid(s, 1), `raid ${n}`).toBe(1);
      expect(s.raiders[0].x, `raid ${n} starts west of the river`).toBeLessThan(river);
    }
  });

  it('has step texts whose numbers still match the level', () => {
    const words: Record<string, number> = { ten: 10, twelve: 12, fifteen: 15, 'twenty-five': 25 };
    const num = (text: string, unit: string): number => words[text.match(new RegExp(`(${Object.keys(words).join('|')}) ${unit}`))![1]];
    const steps = (id: LevelId) => S.levels[id].steps.join(' ');
    expect(num(steps('bracara'), 'years'), 'bracara hold-out').toBe(levelById('bracara').goal.years);
    expect(num(steps('emerita'), 'months'), 'emerita raids').toBe(levelById('emerita').raidEvery / TICKS_PER_MONTH);
    expect(num(steps('emerita'), 'years'), 'emerita limit').toBe(levelById('emerita').limit);
  });
});
