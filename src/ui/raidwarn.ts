import { exposure, wallWatched } from '../sim/exposure';
import { GameState, WALL } from '../sim/types';
import { isBarrier, wallStage } from '../sim/walls';
import { S, textOf } from './strings';

/**
 * The standing warning, on every level: it names the remedy (the wall, the gate and the watchtower, in the words of the
 * level's civilization) from the first day, so the player is told before any danger turns red. It stays until no building
 * can be reached from where raiders come in and a manned tower or fort has a wall or gate tile in range, and it gives way
 * to the raid lines once a band is on the way.
 */
export function raidWarning(s: GameState): string | null {
  const t = textOf(s.civ);
  const { exposed } = exposure(s);
  if (exposed > 0) return S.advisorLines.raidOpen(exposed, t.tools.wall, t.tools.gate, t.tools.tower);
  // closed in, but hurt: it holds only while it is mended
  const hurt = Object.keys(s.wallDamage).filter((k) => isBarrier(s, Number(k)) && wallStage(s, Number(k)) >= 1).length;
  if (hurt > 0) return S.advisorLines.raidDamaged(hurt, `${t.tools.engineer}s`);
  if (wallWatched(s)) return null;
  // nothing is exposed: either no wall stands yet (the first-day line), or it stands and no tower has it in range
  return s.occ.includes(WALL) || s.gates.length ? S.advisorLines.raidUnwatched(t.tools.tower) : S.advisorLines.raidStanding(t.tools.wall, t.tools.tower);
}

/** The line for raiders gathering or arrived, naming the remedy in the civilization's own words. Null when none is called for. */
export function raidTip(s: GameState, gathering: boolean): string | null {
  if (s.raiders.length) return S.advisorLines.raidNow;
  if (!gathering) return null;
  const t = textOf(s.civ);
  return S.advisorLines.raidSoon(t.tools.wall, t.tools.tower);
}

let onShowGap: ((tile: number) => void) | null = null;
/** The game says what to do when the player taps the warning: bring the open tile into view. */
export function whenGapShown(fn: (tile: number) => void): void {
  onShowGap = fn;
}
/** The open tile the warning points at, for the line to offer a tap; null when nothing lies open. */
export function gapOf(s: GameState): number | null {
  return exposure(s).gap;
}
export function showGap(tile: number): void {
  onShowGap?.(tile);
}
