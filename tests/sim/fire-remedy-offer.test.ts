import { describe, expect, it } from 'vitest';
import { levelById, offers } from '../../src/sim/levels';
import { S, textOf } from '../../src/ui/strings';

// The card of a tower or farm at high fire risk (hud.ts: red from 70%) must name the prefecture, and the prefecture must be on offer
// from the first day of the two Rome war levels, so a player is never told to build what the level withholds.
describe.each(['vipasca', 'bracara'] as const)('%s: the remedy for fire is named and on offer', (id) => {
  it('offers the prefecture and the engineer\'s post from the start, neither held back by the level', () => {
    const level = levelById(id);
    for (const kind of ['prefecture', 'engineer'] as const) {
      expect(offers(id, kind), kind).toBe(true);
      expect(level.lacks ?? [], kind).not.toContain(kind);
    }
  });

  it('the fire line and its high-risk warning both name the prefecture', () => {
    const t = textOf(levelById(id).civ);
    expect(S.availability.remedy.fire(t)).toMatch(/prefecture/i);
    expect(S.info.fireHigh(t)).toMatch(/prefecture/i);
  });
});
