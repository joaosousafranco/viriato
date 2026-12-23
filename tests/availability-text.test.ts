import { describe, expect, it } from 'vitest';
import { S, textOf } from '../src/ui/strings';

describe('risk lines name their remedy, even while its building is locked', () => {
  it('Rome: fire, collapse and sickness each name the building that answers them', () => {
    const t = textOf('rome');
    expect(S.availability.remedy.fire(t)).toBe('A prefecture nearby lowers it.');
    expect(S.availability.remedy.wear(t)).toBe("An engineer's post nearby lowers it.");
    expect(S.availability.remedy.sickness(t)).toMatch(/clinic/i);
    expect(S.availability.remedy.sickness(t)).toMatch(/baths/i);
  });
  it('the Norse card says it in the Norse words, with no Roman building in it', () => {
    const t = textOf('norse');
    expect(S.availability.remedy.fire(t)).toMatch(/watch/i);
    expect(S.availability.remedy.wear(t)).toMatch(/wright/i);
    for (const line of [S.availability.remedy.fire(t), S.availability.remedy.wear(t), S.availability.remedy.sickness(t)]) expect(line).not.toMatch(/prefect|engineer|clinic|baths\b/i);
  });
});
