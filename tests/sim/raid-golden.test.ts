import { readFileSync, writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { GAP_LEVELS, RAID_LEVELS, gapGolden, raidGolden } from './raid-golden';

const FILE = new URL('./fixtures/raid-golden.json', import.meta.url);

/** `UPDATE_GOLDEN=1 pnpm vitest run raid-golden` writes the record again; do that only on purpose, and say why. */
describe('a town with no walls plays tick for tick as it did before walls held raiders', { timeout: 120_000 }, () => {
  const now: Record<string, unknown> = {};
  for (const id of RAID_LEVELS) now[id] = raidGolden(id);
  for (const id of GAP_LEVELS) now[`gap-${id}`] = gapGolden(id);
  it('the record is written on request', () => {
    if (process.env.UPDATE_GOLDEN) writeFileSync(FILE, JSON.stringify(now, null, 1) + '\n');
  });
  it.each(RAID_LEVELS.map((id) => [id] as const))('%s: raids, kills, ruins and purse are exactly the record', (id) => {
    const then = JSON.parse(readFileSync(FILE, 'utf8')) as Record<string, unknown>;
    expect(now[id]).toEqual(then[id]);
  });
});

describe('a ring with one tile left out lets raiders through, as it always did', { timeout: 120_000 }, () => {
  it.each(GAP_LEVELS.map((id) => [id] as const))('%s: the same raids, the same ruins, and no wall tile broken', (id) => {
    const then = JSON.parse(readFileSync(FILE, 'utf8')) as Record<string, { walls: number }>;
    const g = gapGolden(id) as { walls: number };
    expect(g).toEqual(then[`gap-${id}`]);
  });
});
