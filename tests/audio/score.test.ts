import { describe, expect, it } from 'vitest';
import { MODES, phrase } from '../../src/audio/score';

describe('score', () => {
  it('gives the same phrase for the same seed', () => {
    expect(phrase('rome', 7, 3)).toEqual(phrase('rome', 7, 3));
  });
  it('keeps every pitch inside the civilization mode', () => {
    for (const civ of Object.keys(MODES) as (keyof typeof MODES)[])
      for (let bar = 0; bar < 40; bar++)
        for (const n of phrase(civ, 11, bar)) {
          expect(MODES[civ]).toContain(((n.pitch % 12) + 12) % 12);
          expect(n.time).toBeGreaterThanOrEqual(0);
          expect(n.length).toBeGreaterThan(0);
        }
  });
  it('sounds different for Rome and the Norse', () => {
    const all = (c: 'rome' | 'norse') => JSON.stringify([...Array(8).keys()].map((b) => phrase(c, 5, b)));
    expect(all('rome')).not.toEqual(all('norse'));
  });
  it('moves on from bar to bar', () => {
    expect(JSON.stringify(phrase('rome', 5, 0))).not.toEqual(JSON.stringify(phrase('rome', 5, 1)));
  });
});
