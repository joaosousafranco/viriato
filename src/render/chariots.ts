import { facing } from './models';
import { COLOURS, Colour, RACE_TICKS, racing } from '../sim/races';
import { GameState, KINDS } from '../sim/types';

/** Laps run in one race. */
export const LAPS = 7;
/** The straight the teams run round the spine, in the circus model's own tiles (see `art/batch3_civic.py`). */
const FROM = -1.0;
const TO = 0.55;

export interface Chariot {
  colour: Colour;
  x: number;
  z: number;
  /** Which way it runs, as a turn about the up axis; 0 faces +z. */
  angle: number;
}

/** Where on a lap `u` (0 to 1) a chariot is, running a lane `r` out from the spine. */
function onTrack(u: number, r: number): [number, number, number, number] {
  const straight = TO - FROM;
  const turn = Math.PI * r;
  let d = (((u % 1) + 1) % 1) * (2 * straight + 2 * turn);
  if (d < straight) return [FROM + d, r, 1, 0];
  d -= straight;
  if (d < turn) {
    const a = d / r;
    return [TO + Math.sin(a) * r, Math.cos(a) * r, Math.cos(a), -Math.sin(a)];
  }
  d -= turn;
  if (d < straight) return [TO - d, -r, -1, 0];
  const a = (d - straight) / r;
  return [FROM - Math.sin(a) * r, -Math.cos(a) * r, -Math.cos(a), Math.sin(a)];
}

/**
 * The four teams on the track of every crewed circus while a race is on, worked out from the clock alone.
 * The winner of the day is in front when the last lap ends.
 */
export function chariotsOf(s: GameState, alpha: number): Chariot[] {
  const out: Chariot[] = [];
  if (!racing(s)) return out;
  const t = Math.max(0, Math.min(1, (s.tick + alpha - s.raceDays.last) / RACE_TICKS));
  for (const b of s.buildings) {
    if (b.kind !== 'circus' || b.build || !b.staffed) continue;
    const half = KINDS.circus.size / 2;
    const turn = (facing(s, b) * Math.PI) / 2;
    const cos = Math.cos(turn);
    const sin = Math.sin(turn);
    COLOURS.forEach((colour, k) => {
      // they jostle for the lead: each surges and falls back on its own beat
      const u = t * LAPS + Math.sin(t * (9 + k * 2) + k * 1.7) * 0.03 - k * 0.012;
      const [x, z, dx, dz] = onTrack(u, 0.55 + k * 0.16);
      out.push({ colour, x: b.x + half + x * cos + z * sin, z: b.y + half - x * sin + z * cos, angle: Math.atan2(dx, dz) + turn });
    });
  }
  return out;
}
