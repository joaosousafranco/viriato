import { describe, expect, it } from 'vitest';
import type { Level } from '../src/sim/levels';
import { LEVELS } from '../src/sim/levels';
import type { CivId } from '../src/sim/civs';
import { CIVS } from '../src/sim/civs';
import { TOP_RANK, rankOf, topRank } from '../src/sim/levels';
import { S, textOf } from '../src/ui/strings';
import { standingLine } from '../src/ui/standing';

describe('the front page standing line', () => {
  const rome = LEVELS[0].civ;
  const other = 'other' as CivId;
  const first = LEVELS.find((l) => l.civ === rome && l.step === 1)!;
  const roster = [...LEVELS, { ...first, id: 'other-1' as Level['id'], civ: other, step: 1 }, { ...first, id: 'other-2' as Level['id'], civ: other, step: 2 }] as Level[];
  const won = [first.id, 'other-1', 'other-2'] as Level['id'][];

  it('is unchanged for Rome: rank, purse and ladder', () => {
    expect(standingLine([], rome, 0)).toBe(`${S.home.rank(S.ranks[0])} ${S.home.ladder(textOf(rome))}`);
    expect(standingLine([first.id], rome, 40)).toBe(`${S.home.rank(S.ranks[1])} ${S.home.purse(textOf(rome), 40)} ${S.home.ladder(textOf(rome))}`);
  });

  it('takes the rank from the chosen civilization, keeping purse and ladder', () => {
    const a = standingLine(won, rome, 40, roster);
    const b = standingLine(won, other, 40, roster);
    expect(a).toContain(S.ranks[1]);
    expect(b).toContain(S.ranks[2]);
    expect(b).toContain(S.home.purse(textOf(other), 40));
    expect(b).toContain(S.home.ladder(textOf(other)));
  });

  it('has a rank name for every rung of every civilization, up to the top', () => {
    for (const civ of CIVS) for (let r = 0; r <= topRank(civ.id); r++) expect(textOf(civ.id).ranks[r], `${civ.id} rung ${r}`).toBeTruthy();
    const top = LEVELS.filter((l) => l.civ === rome).map((l) => ({ ...l, step: TOP_RANK })) as Level[];
    expect(standingLine([top[0].id], rome, 0, top)).toContain('Heir of Viriato');
  });

  it('has a top rung for each civilization, and winning its last level reaches it: the Norse six, Rome seven', () => {
    expect(topRank('norse')).toBe(6);
    expect(topRank('rome')).toBe(TOP_RANK);
    for (const civ of ['rome', 'norse'] as const) {
      const all = LEVELS.filter((l) => l.civ === civ);
      expect(Math.max(...all.map((l) => l.step)), civ).toBe(topRank(civ));
      expect(rankOf(all.map((l) => l.id), civ), civ).toBe(topRank(civ));
      expect(standingLine(all.map((l) => l.id), civ, 0)).toContain(textOf(civ).ranks[topRank(civ)]);
    }
  });
});
