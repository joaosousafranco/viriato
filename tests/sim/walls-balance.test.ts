import { writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { RAID_LEVELS } from './raid-golden';
import { walledYears, row } from './walled-run';

/** Ten simulated years of the looked-after town with a wall ring round it, with watchtowers and without (docs/scope/vikings-balance.md, "Walls hold"). */
describe('ten years of a walled town, level by level', { timeout: 300_000 }, () => {
  const runs = RAID_LEVELS.map((id) => ({ id, towers: walledYears(id, { towers: true }), bare: walledYears(id, { towers: false }) }));
  it('prints the table', () => {
    const lines = ['| level | defence | ring | raids | slain | sacked | houses lost | walls lost | gates lost | status |', '|---|---|---|---|---|---|---|---|---|---|'];
    for (const r of runs) lines.push(row(r.towers, 'two towers'), row(r.bare, 'no towers'));
    if (process.env.WALLS_TABLE) writeFileSync(process.env.WALLS_TABLE, lines.join('\n') + '\n');
    expect(runs.length).toBeGreaterThan(10);
  });
  it('the ring closes the town in on every level but Vipasca, where rock and the map edge leave a way round', () => {
    for (const r of runs) expect(r.towers.closed, r.id).toBe(r.id !== 'vipasca');
  });
});
