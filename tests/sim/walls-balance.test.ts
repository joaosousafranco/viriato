import { describe, expect, it } from 'vitest';
import { LEVELS } from '../../src/sim/levels';
import { RAID_LEVELS } from './raid-golden';
import { walledYears, row } from './walled-run';

/** Ten simulated years of the looked-after town with a wall ring round it, with watchtowers and without (docs/scope/vikings-balance.md, "Walls hold"). */
describe('ten years of a walled town, level by level', { timeout: 300_000 }, () => {
  const runs = RAID_LEVELS.map((id) => ({ id, towers: walledYears(id, { towers: true }), bare: walledYears(id, { towers: false }) }));
  it('prints the table', () => {
    const lines = ['| level | defence | ring | raids | slain | sacked | houses lost | walls lost | gates lost | status |', '|---|---|---|---|---|---|---|---|---|---|'];
    for (const r of runs) lines.push(row(r.towers, 'two towers'), row(r.bare, 'no towers'));
    console.log(lines.join('\n'));
    expect(runs.length).toBeGreaterThan(10);
  });
  it('the ring closes the town in on every level but Vipasca, where rock and the map edge leave a way round', () => {
    for (const r of runs) expect(r.towers.closed, r.id).toBe(r.id !== 'vipasca');
  });

  /** Buildings sacked in the same two-tower run before walls held raiders (the table in docs/scope/vikings-balance.md, "Walls hold: before"). */
  const BEFORE: Record<string, number> = { valley: 9, estuary: 0, plain: 9, mountain: 9, mirobriga: 6, balsa: 11, aeminium: 12, bracara: 2, emerita: 9, fjord: 0, ribe: 0, kaupang: 0, hedeby: 0, birka: 0, dyflin: 9, jorvik: 5, tagus: 0, qabtil: 12 };
  /** And now (the same table, "Walls hold: after"): a guard against drift, since the run is deterministic. */
  const AFTER: Record<string, number> = { valley: 0, estuary: 0, plain: 0, mountain: 14, mirobriga: 9, balsa: 11, aeminium: 1, bracara: 1, emerita: 0, fjord: 0, ribe: 0, kaupang: 0, hedeby: 0, birka: 0, dyflin: 2, jorvik: 0, tagus: 0, qabtil: 17 };
  const closed = runs.filter((r) => r.id !== 'vipasca');

  it('with towers, a ring sacks fewer buildings in all than before, and no level more than a few above (mountain, mirobriga and qabtil are the three that lose more)', () => {
    let before = 0;
    let after = 0;
    for (const r of closed) {
      before += BEFORE[r.id];
      after += r.towers.sacked;
      expect(r.towers.sacked, `${r.id} sacked`).toBeLessThanOrEqual(AFTER[r.id]);
      if (!['mountain', 'mirobriga', 'qabtil'].includes(r.id)) expect(r.towers.sacked, `${r.id} against before`).toBeLessThanOrEqual(BEFORE[r.id]);
      else expect(r.towers.sacked - BEFORE[r.id], `${r.id} against before`).toBeLessThanOrEqual(5);
    }
    expect(after).toBeLessThan(before);
  });

  it('with no towers, a closed ring is always broken somewhere in ten years (a ring alone does not hold forever)', () => {
    for (const r of closed) expect(r.bare.wallLost + r.bare.gatesLost, r.id).toBeGreaterThan(0);
  });

  it("the walls change nothing about how big the bands are: each level's band bonus is as it was", () => {
    const bonus = (id: string): number | undefined => LEVELS.find((l) => l.id === id)?.bandBonus;
    expect([bonus('vipasca'), bonus('bracara'), bonus('hedeby'), bonus('jorvik'), bonus('qabtil')]).toEqual([4, 6, 5, 13, 2]);
  });
});
