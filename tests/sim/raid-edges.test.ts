import { describe, expect, it } from 'vitest';
import { coreOf, createLevel, LEVELS } from '../../src/sim/levels';
import { spawnRaid } from '../../src/sim/defence';
import { CORE_SIZE } from '../../src/sim/types';

describe('where a band comes onto the larger map', () => {
  for (const level of LEVELS.filter((l) => l.raidFrom)) {
    it(`${level.id}: abreast of the town's own land, not off to one side of it`, () => {
      const s = createLevel(level.id, 'normal');
      const core = coreOf(level);
      for (let k = 0; k < 24; k++) {
        s.raids = k;
        s.raiders = [];
        if (!spawnRaid(s, 1)) continue;
        const { x, y } = s.raiders[0];
        // on a north or south edge the place along it is x, on an east or west edge it is y
        const alongX = y === 0 || y === 89;
        const along = alongX ? x - core.x : y - core.y;
        expect(along, `raid ${k} at ${x},${y}`).toBeGreaterThanOrEqual(0);
        expect(along, `raid ${k} at ${x},${y}`).toBeLessThan(CORE_SIZE);
      }
    });
  }
});
