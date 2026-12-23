import { byId } from '../sim/build';
import { BOARD_TICKS, LAND_TICKS } from '../sim/voyages';
import { GameState, KINDS } from '../sim/types';

/** The most of a crew drawn walking: twelve or twenty-four small figures would crowd the quay. */
export const SHOWN = 6;

export interface CrewFigure {
  id: number;
  /** Tile coordinates, as a walker's are. */
  x: number;
  y: number;
  /** Which way they face, from `Math.atan2(dx, dz)`. */
  heading: number;
  walking: true;
}

const clamp = (n: number): number => Math.max(0, Math.min(1, n));

/**
 * The crew on foot between a boat shed and its ship: out to her before she sails, back from her once she has
 * docked. Worked out from the voyage alone, so the same tick always shows the same walk. `alpha` is the part of a tick
 * already gone.
 */
export function crewShow(s: GameState, alpha: number): CrewFigure[] {
  const out: CrewFigure[] = [];
  const now = s.tick + alpha;
  for (const v of s.voyages) {
    const boarding = v.phase === 'boarding';
    if (!boarding && v.phase !== 'landing') continue;
    const shed = byId(s, v.shed);
    if (!shed) continue;
    const half = KINDS.boatshed.size / 2 - 0.5;
    const cx = shed.x + half;
    const cy = shed.y + half;
    // they come out of the shed's door, a little way from its middle, and meet the ship at her quay tile
    const d = Math.hypot(v.x - cx, v.y - cy) || 1;
    const ax = cx + ((v.x - cx) / d) * 0.4;
    const ay = cy + ((v.y - cy) / d) * 0.4;
    const t = (now - (boarding ? v.sailed : (v.landed ?? s.tick))) / (boarding ? BOARD_TICKS : LAND_TICKS);
    const n = Math.min(v.crew, SHOWN);
    for (let k = 0; k < n; k++) {
      // each sets off a little after the one before, and all are there when the time is up
      const f = clamp((t * 1.5 - (k / n) * 0.5) / 1);
      const u = boarding ? f : 1 - f;
      // spread a little across the way so they do not walk through one another
      const side = (k - (n - 1) / 2) * 0.08;
      const px = (-(v.y - cy) / d) * side;
      const py = ((v.x - cx) / d) * side;
      out.push({
        id: -500000 - v.id * 16 - k,
        x: ax + (v.x - ax) * u + px,
        y: ay + (v.y - ay) * u + py,
        heading: Math.atan2((boarding ? 1 : -1) * (v.x - ax), (boarding ? 1 : -1) * (v.y - ay)),
        walking: true,
      });
    }
  }
  return out;
}
