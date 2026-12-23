import { GameState } from '../sim/types';
import { isBarrier, strengthOf, underAttack, wallStage } from '../sim/walls';
import { S, textOf } from './strings';

/** Strength at or below which the card shows red. */
export const WALL_RED = 1 / 3;

/** What the card of a wall or gate tile says, in the words of the town's civilization. */
export function wallCard(s: GameState, i: number): { title: string; strength: string; stage: string; remedy: string; attack: string | null; red: boolean } {
  const t = textOf(s.civ);
  const f = strengthOf(s, i);
  const stages = s.civ === 'norse' ? S.info.wallStagesNorse : S.info.wallStages;
  return {
    title: s.gates.includes(i) ? t.tools.gate : t.tools.wall,
    strength: `${Math.round(f * 100)}%`,
    stage: stages[wallStage(s, i)],
    remedy: S.info.wallRemedy(`${t.tools.engineer}s`),
    attack: underAttack(s, i) ? S.info.wallAttack : null,
    red: f <= WALL_RED,
  };
}

/** Is this tile a wall or a gate? */
export const isWallTile = (s: GameState, i: number): boolean => isBarrier(s, i);
