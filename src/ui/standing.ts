import type { CivId } from '../sim/civs';
import { LEVELS, rankOf, type Level } from '../sim/levels';
import type { LevelId } from '../sim/types';
import { S, textOf } from './strings';

/** The front page line with the rank in one civilization's campaign, the purse and the ladder. */
export function standingLine(won: LevelId[], civ: CivId, savings: number, roster: readonly Level[] = LEVELS): string {
  return [S.home.rank(textOf(civ).ranks[rankOf(won, civ, roster)]), savings ? S.home.purse(textOf(civ), savings) : '', S.home.ladder(textOf(civ))].filter(Boolean).join(' ');
}
