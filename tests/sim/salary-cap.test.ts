import { describe, expect, it } from 'vitest';
import { loadGame, saveGame, Store } from '../../src/save/save';
import { LEVELS, createLevel } from '../../src/sim/levels';
import { SALARY, maxSalary } from '../../src/sim/purse';

function memory(): Store {
  const data: Record<string, string> = {};
  return { getItem: (k) => (k in data ? data[k] : null), setItem: (k, v) => void (data[k] = v), removeItem: (k) => void delete data[k] };
}

describe('the highest pay the council offers', () => {
  it('stays at 20 a month (index 4) in the Valley and every town that existed before the ladder grew', () => {
    for (const id of ['valley', 'estuary', 'plain', 'mountain'] as const) {
      expect(SALARY[maxSalary(createLevel(id))], id).toBe(20);
    }
    expect(maxSalary(createLevel('valley'))).toBe(4);
  });

  it('opens higher pay only with the rung: the rung of the level once it passes 4, never past the table', () => {
    for (const l of LEVELS) {
      const s = createLevel(l.id);
      expect(maxSalary(s), l.id).toBe(Math.min(SALARY.length - 1, Math.max(4, l.step)));
    }
  });
});

describe('a loaded salary', () => {
  it.each([[-3, 0], [99, SALARY.length - 1], [2.7, 2], [3, 3]])('clamps %s to %s', (given, want) => {
    const store = memory();
    const s = createLevel('valley');
    s.salary = given;
    saveGame(s, store);
    const r = loadGame('valley', store);
    expect(r.ok && r.state.salary).toBe(want);
  });
});
