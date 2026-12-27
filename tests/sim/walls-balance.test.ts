import { describe, expect, it } from 'vitest';
import { LEVELS } from '../../src/sim/levels';
import { RAID_LEVELS } from './raid-golden';
import { walledYears, row } from './walled-run';
import { GATE_HP, WALL_HP } from '../../src/sim/walls';

/** Ten simulated years of the looked-after town with a wall ring round it, with watchtowers and without (docs/scope/vikings-balance.md, "Walls hold"). */
describe('ten years of a walled town, level by level', { timeout: 900_000 }, () => {
  /** towers: the town's two watchtowers in the centre, as the table was first taken. bare: none. two: the two, and two towers at each end of the road where the gate stands. heeded: no centre towers, two at each gate (what the warning literally asks). */
  // the levels that existed before walls held raiders have a baseline to be measured against: Italia's came later
  const runs = RAID_LEVELS.filter((id) => !LEVELS.some((l) => l.id === id && (l.civ === 'italia' || l.id === 'brattahlid'))).map((id) => ({
    id,
    towers: walledYears(id, { towers: true }),
    bare: walledYears(id, { towers: false }),
    two: walledYears(id, { towers: true, heed: 2 }),
    heeded: walledYears(id, { towers: false, heed: 2 }),
  }));
  it('prints the table', () => {
    const lines = ['| level | defence | ring | raids | slain | sacked | houses lost | walls lost | gates lost | status |', '|---|---|---|---|---|---|---|---|---|---|'];
    for (const r of runs) lines.push(row(r.towers, 'two towers'), row(r.bare, 'no towers'), row(r.two, 'two + two a gate'), row(r.heeded, 'two a gate'));
    console.log(lines.join('\n'));
    expect(runs.length).toBeGreaterThan(10);
  });
  it('the ring closes the town in on every level but Vipasca, where rock and the map edge leave a way round', () => {
    for (const r of runs) expect(r.towers.closed, r.id).toBe(r.id !== 'vipasca');
  });

  /** Buildings sacked in the same two-tower run before walls held raiders (the table in docs/scope/vikings-balance.md, "Walls hold: before"). */
  const BEFORE: Record<string, number> = { valley: 9, estuary: 0, plain: 9, mountain: 9, mirobriga: 6, balsa: 11, aeminium: 12, bracara: 2, emerita: 9, fjord: 0, ribe: 0, kaupang: 0, hedeby: 0, birka: 0, dyflin: 9, jorvik: 5, tagus: 0, qabtil: 12 };
  const closed = runs.filter((r) => r.id !== 'vipasca');

  /** The three levels that still lose more behind a ring than before (the first breach lands out of reach of the towers); how many more is the most the owner has accepted so far. */
  const LOSE_MORE = ['mountain', 'mirobriga', 'qabtil'];
  const MOST_MORE = 5;

  it('with towers, a ring sacks fewer buildings in all than before, and no level more than a few above (mountain, mirobriga and qabtil are the three that lose more)', () => {
    // one place to read the whole of it: every level that breaks the limit, with its numbers, in one message
    const over = closed
      .filter((r) => r.towers.sacked > BEFORE[r.id] + (LOSE_MORE.includes(r.id) ? MOST_MORE : 0))
      .map((r) => `${r.id}: sacked ${r.towers.sacked}, before ${BEFORE[r.id]}, may be ${LOSE_MORE.includes(r.id) ? `${MOST_MORE} more` : 'no more'}`);
    expect(over, `levels that lose more behind the ring than the walls balance note allows (WALL_HP ${WALL_HP}, GATE_HP ${GATE_HP}):\n${over.join('\n')}`).toEqual([]);
    const before = closed.reduce((n, r) => n + BEFORE[r.id], 0);
    const after = closed.reduce((n, r) => n + r.towers.sacked, 0);
    expect(after, `all levels together: sacked ${after}, before ${before}`).toBeLessThan(before);
  });

  /**
   * The one level that still loses more than before behind a ring the warning is satisfied with, and by how many buildings in the
   * run measured 2026-12-23 (heeded 8 against 5; with the two centre towers too, 6 against 5). Jorvik has the largest bands (band
   * bonus 13): in years 7 to 9 they break a wall tile near the east end and raze the houses and the two towers there. Two towers
   * at a gate do not stop a band that size once a wall tile falls; everywhere else the ring is no worse than before.
   */
  const HEEDED_MORE: Record<string, number> = { jorvik: 3 };
  const TWO_PLUS_MORE: Record<string, number> = { jorvik: 1 };

  it('the warning is quiet in the heeded town (two manned towers in reach of every gate): the ring is closed, and only Jorvik sacks more than before', () => {
    for (const r of closed) {
      expect(r.heeded.unwatched, `${r.id} gates unwatched`).toBe(0);
      expect(r.heeded.closed, `${r.id} closed`).toBe(true);
      expect(r.heeded.sacked - BEFORE[r.id], `${r.id} against before`).toBeLessThanOrEqual(HEEDED_MORE[r.id] ?? 0);
    }
  });

  it('the two centre towers and two at each gate also leave the warning quiet and sack no more than before (Jorvik one more)', () => {
    for (const r of closed) {
      expect(r.two.unwatched, `${r.id} gates unwatched`).toBe(0);
      expect(r.two.sacked - BEFORE[r.id], `${r.id} against before`).toBeLessThanOrEqual(TWO_PLUS_MORE[r.id] ?? 0);
    }
  });

  it('the town with two towers in the centre leaves a gate unwatched on every closed level, which is what the warning says', () => {
    for (const r of closed) expect(r.towers.unwatched, r.id).toBeGreaterThan(0);
  });

  it('with no towers, a closed ring is always broken somewhere in ten years (a ring alone does not hold forever)', () => {
    for (const r of closed) expect(r.bare.wallLost + r.bare.gatesLost, r.id).toBeGreaterThan(0);
  });

  it("the walls change nothing about how big the bands are: each level's band bonus is as it was", () => {
    const bonus = (id: string): number | undefined => LEVELS.find((l) => l.id === id)?.bandBonus;
    expect([bonus('vipasca'), bonus('bracara'), bonus('hedeby'), bonus('jorvik'), bonus('qabtil')]).toEqual([4, 6, 5, 13, 2]);
  });
});
