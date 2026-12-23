import { describe, expect, it } from 'vitest';
import { civById, playableCivs, relation } from '../../src/sim/civs';
import { LEVELS, TOP_RANK, levelById, nextLevels, rankOf, topRank, unlocked } from '../../src/sim/levels';
import { ENSLAVED_WORK } from '../../src/sim/slavery';
import { festivalDrink } from '../../src/sim/gods';
import type { LevelId } from '../../src/sim/types';

const rome = civById('rome');
const italia = civById('italia');

describe('Italia, the kin of Rome', () => {
  it('is played, starts on the Palatine and opens once the Valley is won', () => {
    expect(playableCivs().map((c) => c.id)).toContain('italia');
    expect(italia.first).toBe('palatium');
    expect(italia.opensAfter).toBe('valley');
    expect(italia.kin).toBe('rome');
  });
  it('trades with Rome and neither raids the other', () => {
    expect(relation(rome, italia)).toEqual({ trade: true, raids: false, favourPerRoute: 0 });
    expect(relation(italia, rome)).toEqual({ trade: true, raids: false, favourPerRoute: 0 });
  });
  it('still treats the Norse as foreigners', () => {
    expect(relation(civById('norse'), italia)).toBeNull(); // never lived at the same time
    expect(relation(civById('andalus'), italia)).toBeNull();
  });
  it('makes, uses and builds what Rome does, and keeps its slaves and wine', () => {
    expect(italia.kinds).toEqual(rome.kinds);
    expect(italia.makes).toEqual(rome.makes);
    expect(italia.goods).toEqual(rome.goods);
    expect(ENSLAVED_WORK.italia).toEqual(ENSLAVED_WORK.rome);
    expect(festivalDrink('italia')).toBe('wine');
  });
});

describe('the Italia ladder', () => {
  const ids = (civ: string) => LEVELS.filter((l) => l.civ === civ).map((l) => l.id);
  it('has ten levels on seven rungs', () => {
    expect(ids('italia')).toEqual(['palatium', 'tusculum', 'veii', 'capua', 'bovianum', 'tarentum', 'syracusae', 'canusium', 'aquileia', 'roma']);
    expect(topRank('italia')).toBe(TOP_RANK);
    expect(Math.max(...LEVELS.filter((l) => l.civ === 'italia').map((l) => l.step))).toBe(7);
  });
  it('is closed until the Valley is won, then opens rung by rung', () => {
    const pal = levelById('palatium');
    expect(unlocked(pal, [])).toBe(false);
    expect(unlocked(pal, ['valley'])).toBe(true);
    expect(unlocked(levelById('tusculum'), ['valley'])).toBe(false);
    expect(unlocked(levelById('tusculum'), ['valley', 'palatium'])).toBe(true);
    expect(unlocked(levelById('veii'), ['palatium'])).toBe(true);
    expect(nextLevels('palatium').map((l) => l.id)).toEqual(['tusculum', 'veii']);
  });
  it('ranks Italia apart from Lusitania', () => {
    expect(rankOf(['valley'], 'italia')).toBe(0);
    expect(rankOf(['valley', 'palatium', 'tusculum'], 'italia')).toBe(2);
    expect(rankOf(['valley', 'palatium'], 'rome')).toBe(1);
  });
  it('leaves the Valley the only way in for a new game', () => {
    const starts = LEVELS.filter((l) => l.step === 1 && unlocked(l, [])).map((l) => l.id);
    expect(starts.sort()).toEqual(['fjord', 'valley'] as LevelId[]);
  });
});
