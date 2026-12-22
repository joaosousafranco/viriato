import { GameState } from '../sim/types';
import { levelOf } from '../sim/levels';
import { S, textOf } from './strings';

/**
 * The standing warning for a level raided from al-Andalus: it names the remedy (palisade, watchtower, in the words of the
 * level's civilization) from the first day, while the town has neither, so the player is told before any danger turns red.
 * Null on every other level, and once both stand.
 */
export function raidWarning(s: GameState): string | null {
  if (!levelOf(s).raiders?.includes('andalus')) return null;
  if (s.buildings.some((b) => b.kind === 'tower') && s.buildings.some((b) => b.kind === 'wall')) return null;
  const t = textOf(s.civ);
  return S.advisorLines.andalusRaid.standing(t.tools.wall, t.tools.tower);
}

/** The line for raiders gathering or arrived: from al-Andalus, it names the remedy; otherwise the plain line. Null when none is called for. */
export function raidTip(s: GameState, gathering: boolean): string | null {
  const andalus = levelOf(s).raiders?.includes('andalus');
  if (s.raiders.length) return andalus ? S.advisorLines.andalusRaid.now : S.advisorLines.raidNow;
  if (!gathering) return null;
  const t = textOf(s.civ);
  return andalus ? S.advisorLines.andalusRaid.soon(t.tools.wall, t.tools.tower) : S.advisorLines.raidSoon;
}
