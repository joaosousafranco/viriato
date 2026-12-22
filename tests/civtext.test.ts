import { describe, expect, it } from 'vitest';
import { S, textOf } from '../src/ui/strings';

describe('the words a civilization owns', () => {
  it("Rome's are exactly the game's own tables, with its money word and patron", () => {
    const t = textOf('rome');
    expect(t.tools).toBe(S.tools);
    expect(t.goods).toBe(S.goods);
    expect(t.levels).toBe(S.levels);
    expect(t.places).toBe(S.world.places);
    expect(t.ranks).toBe(S.ranks);
    expect(t.currency).toBe('Denarii');
    expect(t.patron).toBe('Viriato');
  });
  it('an unknown civilization falls back to Rome', () => {
    expect(textOf('nobody' as 'rome')).toBe(textOf('rome'));
  });
});
