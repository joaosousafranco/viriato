import { describe, expect, it } from 'vitest';
import { NORSE_ONLY, createSandbox } from '../../src/sim/sandbox';
import { step } from '../../src/sim/step';
import { KINDS, Kind } from '../../src/sim/types';

describe('sandbox town', () => {
  it('has one of every building, all with a crew after a moment', () => {
    const s = createSandbox();
    for (let i = 0; i < 20; i++) step(s);
    const skip: string[] = ['road', 'roadblock', 'aqueduct', 'bridge', 'wall', 'gate', ...NORSE_ONLY];
    for (const kind of (Object.keys(KINDS) as Kind[]).filter((k) => !skip.includes(k))) {
      const b = s.buildings.find((o) => o.kind === kind);
      expect(b, kind).toBeDefined();
      // a great work stands as a site until a stage is begun
      if (KINDS[kind].workers && !b!.build) expect(b!.staffed, kind).toBe(true);
    }
  });
});
