import { describe, expect, it } from 'vitest';
import { LEVELS as EVERY_LEVEL, createLevel, levelById, nextLevels, rankOf, unlocked } from '../../src/sim/levels';
import { LevelId } from '../../src/sim/types';

const FINALE: LevelId = 'emerita';
/** Rome's ladder: the Norse have their own, which is tested on its own. */
const LEVELS = EVERY_LEVEL.filter((l) => l.civ === 'rome');
const RUNGS = Math.max(...LEVELS.map((l) => l.step));
const byRung = (n: number) => LEVELS.filter((l) => l.step === n).map((l) => l.id);
const open = (won: LevelId[]) => LEVELS.filter((l) => unlocked(l, won)).map((l) => l.id);

/** Every route a player can take from the first rung to the last: one level per rung, each reached from the one before. */
function routes(from: LevelId[] = byRung(1), upTo: LevelId[] = []): LevelId[][] {
  return from.flatMap((id) => {
    const path = [...upTo, id];
    const next = nextLevels(id).map((l) => l.id);
    return next.length ? routes(next, path) : [path];
  });
}

describe('the ten-level campaign ladder', () => {
  it('has ten levels on seven rungs, a lone level on every rung but the three with a peace and a war branch', () => {
    expect(LEVELS).toHaveLength(10);
    expect(RUNGS).toBe(7);
    expect([1, 2, 3, 4, 5, 6, 7].map((n) => byRung(n).length)).toEqual([1, 1, 2, 1, 2, 2, 1]);
    expect(byRung(7)).toEqual([FINALE]);
  });

  it('marks exactly one level of every two-level rung as the war branch, and the lone rungs as peaceful', () => {
    for (let n = 1; n <= RUNGS; n++) {
      const rung = LEVELS.filter((l) => l.step === n);
      expect(rung.filter((l) => l.war).length, `rung ${n}`).toBe(rung.length === 2 ? 1 : 0);
    }
    expect(LEVELS.filter((l) => l.war).map((l) => l.id)).toEqual(['mountain', 'vipasca', 'bracara']);
  });

  it('opens only the Valley to a newcomer, and each rung only once a level of the one below is won', () => {
    expect(open([])).toEqual(['valley']);
    for (const l of LEVELS.filter((x) => x.step > 1))
      for (const below of LEVELS.filter((x) => x.step === l.step - 1)) {
        expect(unlocked(l, []), `${l.id} cold`).toBe(false);
        expect(unlocked(l, [below.id]), `${l.id} after ${below.id}`).toBe(true);
      }
  });

  it('does not open a rung by winning a level two rungs below, or one on the same rung', () => {
    for (const l of LEVELS.filter((x) => x.step > 2))
      for (const far of LEVELS.filter((x) => x.step < l.step - 1)) expect(unlocked(l, [far.id]), `${l.id} after ${far.id}`).toBe(false);
    expect(unlocked(levelById('vipasca'), ['balsa'])).toBe(false);
    expect(unlocked(levelById('bracara'), ['aeminium'])).toBe(false);
  });

  it('offers a peace and a war choice on rungs 3, 5 and 6 once the rung below is won', () => {
    expect(open(['valley', 'estuary'])).toEqual(expect.arrayContaining(['plain', 'mountain']));
    expect(open(['valley', 'estuary', 'plain', 'mirobriga'])).toEqual(expect.arrayContaining(['balsa', 'vipasca']));
    expect(open(['valley', 'estuary', 'plain', 'mirobriga', 'vipasca'])).toEqual(expect.arrayContaining(['aeminium', 'bracara']));
    expect(open(['valley', 'estuary', 'plain', 'mirobriga', 'vipasca'])).not.toContain('emerita');
  });

  it('has exactly eight routes (2 x 2 x 2), each of seven levels, each ending in the finale', () => {
    const all = routes();
    expect(all).toHaveLength(8);
    for (const r of all) {
      expect(r, r.join('>')).toHaveLength(7);
      expect(r[0]).toBe('valley');
      expect(r[6]).toBe(FINALE);
    }
    // the routes differ by their three choices and are all distinct
    expect(new Set(all.map((r) => r.join('>'))).size).toBe(8);
  });

  it('reaches the finale by playing along any route, winning one level at a time', () => {
    for (const r of routes()) {
      const won: LevelId[] = [];
      for (const id of r) {
        expect(unlocked(levelById(id), won), `${id} on ${r.join('>')}`).toBe(true);
        expect(open(won), `${id} is on offer`).toContain(id);
        won.push(id);
      }
      expect(rankOf(won, 'rome')).toBe(7);
    }
  });

  it('holds back every level of a route when its predecessor was not won, even with the rest of the route won', () => {
    for (const r of routes())
      for (let k = 1; k < r.length; k++) {
        const won = r.slice(0, r.length - 1).filter((_, i) => i !== k - 1);
        expect(unlocked(levelById(r[k]), won), `${r[k]} without ${r[k - 1]} on ${r.join('>')}`).toBe(false);
      }
  });

  it('opens the finale from either rung-6 level alone, since the level below is what counts', () => {
    expect(unlocked(levelById(FINALE), ['aeminium'])).toBe(true);
    expect(unlocked(levelById(FINALE), ['bracara'])).toBe(true);
    expect(unlocked(levelById(FINALE), ['aeminium', 'bracara'])).toBe(true);
    expect(unlocked(levelById(FINALE), ['balsa', 'vipasca'])).toBe(false);
  });

  it('knows what comes next at every level, and nothing after the finale', () => {
    expect(nextLevels('valley').map((l) => l.id)).toEqual(['estuary']);
    expect(nextLevels('estuary').map((l) => l.id)).toEqual(['plain', 'mountain']);
    expect(nextLevels('plain').map((l) => l.id)).toEqual(['mirobriga']);
    expect(nextLevels('mountain').map((l) => l.id)).toEqual(['mirobriga']);
    expect(nextLevels('mirobriga').map((l) => l.id)).toEqual(['balsa', 'vipasca']);
    expect(nextLevels('balsa').map((l) => l.id)).toEqual(['aeminium', 'bracara']);
    expect(nextLevels('vipasca').map((l) => l.id)).toEqual(['aeminium', 'bracara']);
    expect(nextLevels('aeminium').map((l) => l.id)).toEqual([FINALE]);
    expect(nextLevels('bracara').map((l) => l.id)).toEqual([FINALE]);
    expect(nextLevels(FINALE)).toEqual([]);
  });

  it('has unique level ids, each a real level a new town can be made on, with its own id in the state', () => {
    const ids = LEVELS.map((l) => l.id);
    expect(new Set(ids).size).toBe(10);
    for (const id of ids) expect(createLevel(id).level).toBe(id);
  });

  it('keeps the ladder rungs aligned with rank: step n is rank n', () => {
    for (const l of LEVELS) expect(rankOf([l.id], 'rome'), l.id).toBe(l.step);
  });
});
