import { describe, expect, it } from 'vitest';
import { goalLines, levelById } from '../../src/sim/levels';
import { sendRequest } from '../../src/sim/favour';
import { step } from '../../src/sim/step';
import { TICKS_PER_MONTH, LevelId } from '../../src/sim/types';
import { meetAllNeeds } from './helpers';
import { governed } from './governor';

/** A well-run ring of lived-in houses with every need met wins each coast level, inside its time. */
describe.each(['tagus', 'qabtil'] as LevelId[])('the goals of %s can be met', { timeout: 60_000 }, (id) => {
  it('is won by a steady town, and not before its years are out', () => {
    const level = levelById(id);
    const { s } = governed(id, 36);
    let months = 0;
    while (s.status === 'playing' && s.tick < TICKS_PER_MONTH * 12 * (level.limit ?? 20)) {
      step(s);
      if (s.tick % TICKS_PER_MONTH === 0) {
        months++;
        for (const b of s.buildings) if (b.kind === 'house') meetAllNeeds(b, s.civ);
        sendRequest(s);
      }
    }
    const lines = goalLines(s).map((g) => `${g.id} ${g.have}/${g.need}`).join(', ');
    expect(s.status, lines).toBe('won');
    if (level.goal.years) expect(months).toBeGreaterThanOrEqual(level.goal.years * 12);
  });
});
