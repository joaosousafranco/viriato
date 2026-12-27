import { nextBand } from '../sim/defence';
import { exposure, gateWatchers, unwatchedGates, wallWatched, warningTile } from '../sim/exposure';
import { GameState, MAP_SIZE, WALL } from '../sim/types';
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
  const loose = unwatchedGates(s);
  if (loose.length) return S.advisorLines.raidGateUnwatched(compass(s, loose[0]), t.tools.gate, t.tools.tower, loose.length - 1, gateWatchers(s, loose[0]));
  if (wallWatched(s)) return null;
  // nothing is exposed: either no wall stands yet (the first-day line), or it stands and no tower has it in range
  return s.occ.includes(WALL) || s.gates.length ? S.advisorLines.raidUnwatched(t.tools.tower) : S.advisorLines.raidStanding(t.tools.wall, t.tools.tower);
}

/** Which way a tile lies from the middle of the ring (the box round its walls and gates, so outlying buildings do not skew it): the larger of the two distances decides. */
function compass(s: GameState, tile: number): keyof typeof S.compass {
  let [cx, cy] = [MAP_SIZE / 2, MAP_SIZE / 2];
  const ring = [...s.gates];
  for (let i = 0; i < s.occ.length; i++) if (s.occ[i] === WALL) ring.push(i);
  if (ring.length) {
    const xs = ring.map((i) => i % MAP_SIZE);
    const ys = ring.map((i) => Math.floor(i / MAP_SIZE));
    cx = (Math.min(...xs) + Math.max(...xs)) / 2;
    cy = (Math.min(...ys) + Math.max(...ys)) / 2;
  }
  const dx = (tile % MAP_SIZE) - cx;
  const dy = Math.floor(tile / MAP_SIZE) - cy;
  return Math.abs(dx) >= Math.abs(dy) ? (dx >= 0 ? 'east' : 'west') : dy >= 0 ? 'south' : 'north';
}

/** The line for raiders gathering or arrived, naming the remedy in the civilization's own words. Null when none is called for. */
export function raidTip(s: GameState, gathering: boolean): string | null {
  const t = textOf(s.civ);
  if (s.raiders.length) return withMix(s, S.advisorLines.raidNow, s.raiders.some((r) => r.arm === 'bow'), s.raiders.some((r) => r.arm === 'horse'));
  if (!gathering) return null;
  const band = nextBand(s);
  return withMix(s, S.advisorLines.raidSoon(t.tools.wall, t.tools.tower), band.bow > 0, band.horse > 0);
}

/** Who else is in the band, and what answers them. */
function withMix(s: GameState, line: string, bow: boolean, horse: boolean): string {
  if (!bow && !horse) return line;
  const t = textOf(s.civ);
  const mix = s.troops.length ? S.advisorLines.raidMix(bow, horse, t.orders.shields, t.orders.spears) : S.advisorLines.raidMixNoFort(bow, horse, t.tools.fort);
  return `${line} ${mix}`;
}

let onShowGap: ((tile: number) => void) | null = null;
/** The game says what to do when the player taps the warning: bring the open tile into view. */
export function whenGapShown(fn: (tile: number) => void): void {
  onShowGap = fn;
}
/** The open tile the warning points at, for the line to offer a tap; null when nothing lies open. */
export function gapOf(s: GameState): number | null {
  return warningTile(s);
}
export function showGap(tile: number): void {
  onShowGap?.(tile);
}
