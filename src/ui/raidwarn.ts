import { GameState, WALL } from '../sim/types';
import { S, textOf } from './strings';

/** A tile of wall stands (walls are laid tile by tile, not built as buildings) and at least one watchtower has its watch posted. */
export function defended(s: GameState): boolean {
  return s.occ.includes(WALL) && s.buildings.some((b) => b.kind === 'tower' && b.staffed);
}

/**
 * The standing warning, on every level: it names the remedy (the wall and the watchtower, in the words of the level's
 * civilization) from the first day, so the player is told before any danger turns red. It stays until a wall stands and
 * at least one tower is manned, and gives way to the raid lines once a band is on the way.
 */
export function raidWarning(s: GameState): string | null {
  if (defended(s)) return null;
  const t = textOf(s.civ);
  return S.advisorLines.raidStanding(t.tools.wall, t.tools.tower);
}

/** The line for raiders gathering or arrived, naming the remedy in the civilization's own words. Null when none is called for. */
export function raidTip(s: GameState, gathering: boolean): string | null {
  if (s.raiders.length) return S.advisorLines.raidNow;
  if (!gathering) return null;
  const t = textOf(s.civ);
  return S.advisorLines.raidSoon(t.tools.wall, t.tools.tower);
}
