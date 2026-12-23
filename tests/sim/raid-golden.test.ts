import { describe, expect, it } from 'vitest';
import golden from './fixtures/raid-golden.json';
import { GAP_LEVELS, RAID_LEVELS, gapGolden, raidGolden } from './raid-golden';

/** `pnpm vitest run raid-golden -u` writes the record again; do that only on purpose, and say why in the commit. */
describe('a town with no walls plays tick for tick as it did before walls held raiders', { timeout: 120_000 }, () => {
  const now: Record<string, unknown> = {};
  for (const id of RAID_LEVELS) now[id] = raidGolden(id);
  for (const id of GAP_LEVELS) now[`gap-${id}`] = gapGolden(id);
  const record = golden as Record<string, unknown>;
  it.each(RAID_LEVELS.map((id) => [id] as const))('%s: raids, kills, ruins and purse are exactly the record', (id) => {
    expect(now[id]).toEqual(record[id]);
  });
  it.each(GAP_LEVELS.map((id) => [id] as const))('%s: a ring with one tile left out lets raiders through as it always did', (id) => {
    expect(now[`gap-${id}`]).toEqual(record[`gap-${id}`]);
  });
  it('the record file is up to date with every level it names', async () => {
    await expect(JSON.stringify(now, null, 1) + '\n').toMatchFileSnapshot('./fixtures/raid-golden.json');
  });
});
