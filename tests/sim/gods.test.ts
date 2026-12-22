import { describe, expect, it } from 'vitest';
import { place, buildingAt } from '../../src/sim/build';
import { godOf, GOD_STEP } from '../../src/sim/gods';
import { createLevel } from '../../src/sim/levels';
import { GODS, God, TICKS_PER_MONTH } from '../../src/sim/types';
import { beside, run, settled, town } from './helpers';

/** A town of about two hundred people with a shrine to each god named, one per entry. */
function withShrines(gods: God[]) {
  const s = town();
  settled(s, 14, 7);
  s.funds = 1e6;
  const shrines = gods.map((god) => {
    const b = beside(s, 'shrine', 7);
    b.temple = { god };
    return b;
  });
  return { s, shrines };
}

describe('a god is a dedication on a shrine or temple', () => {
  it('a new town has every god at 50 and nothing held for them', () => {
    const s = createLevel('valley');
    for (const g of GODS) expect(s.gods[g]).toMatchObject({ mood: 50, lastFestival: 0, low: 0, lastBlessing: 0, until: 0, glow: 0, warned: false, ward: false });
    expect(s.lastGod).toBe('ataegina');
  });

  it('place dedicates to the god asked for, and remembers the choice for next time', () => {
    const s = town();
    s.funds = 1e6;
    expect(place(s, 'shrine', 8, 28, { god: 'bandua' })).toBe(true);
    expect(buildingAt(s, 8, 28)!.temple).toEqual({ god: 'bandua' });
    expect(s.lastGod).toBe('bandua');
    place(s, 'temple', 12, 26);
    expect(buildingAt(s, 12, 26)!.temple).toEqual({ god: 'bandua' });
  });

  it('other buildings carry no dedication, and a house placed does not change the last choice', () => {
    const s = town();
    s.funds = 1e6;
    place(s, 'house', 8, 28, { god: 'nabia' });
    expect(buildingAt(s, 8, 28)!.temple).toBeUndefined();
    expect(s.lastGod).toBe('ataegina');
  });

  it('a building with no dedication is read as dedicated by its id', () => {
    const s = town();
    s.funds = 1e6;
    for (const x of [8, 11, 14, 17]) place(s, 'shrine', x, 28);
    const bs = [8, 11, 14, 17].map((x) => buildingAt(s, x, 28)!);
    for (const b of bs) delete b.temple;
    for (const b of bs) expect(godOf(b)).toBe(GODS[b.id % 4]);
  });
});

describe('each god\'s mood follows how many houses its priests visit (G-1)', () => {
  it('two shrines to Nabia lift her mood and let the other three fall', () => {
    const { s } = withShrines(['nabia', 'nabia']);
    run(s, TICKS_PER_MONTH * 6);
    expect(s.gods.nabia.mood).toBeGreaterThan(50);
    for (const g of ['ataegina', 'bandua', 'endovelicus'] as const) expect(s.gods[g].mood).toBeLessThan(50);
  });

  it('moods move by at most one step a month', () => {
    const { s } = withShrines([]);
    run(s, TICKS_PER_MONTH * 3);
    expect(s.gods.bandua.mood).toBe(50 - 3 * GOD_STEP);
  });

  it('a god with no priest at all runs down to nothing, not below', () => {
    const { s } = withShrines(['nabia']);
    run(s, TICKS_PER_MONTH * 20);
    expect(s.gods.bandua.mood).toBe(0);
  });

  it('every god served keeps a settled town\'s houses at their level (no one devolves)', () => {
    const { s } = withShrines([...GODS]);
    const levels = s.buildings.filter((b) => b.kind === 'house').map((b) => b.level);
    run(s, TICKS_PER_MONTH * 12);
    const now = s.buildings.filter((b) => b.kind === 'house').map((b) => b.level);
    expect(now.every((l, i) => l >= levels[i])).toBe(true);
  });

  it('no god feeds the town mood: dropping them all to 0 changes no settler band', async () => {
    const { townMood } = await import('../../src/sim/mood');
    const { s } = withShrines([]);
    const before = townMood(s);
    for (const g of GODS) s.gods[g].mood = 0;
    expect(townMood(s)).toBe(before);
  });
});
