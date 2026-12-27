import { byId } from '../sim/build';
import { roadNextTo, roadPath } from '../sim/paths';
import { GameState, MAP_SIZE, ROAD, idx } from '../sim/types';

/** Ticks the column is seen on the road, going out and coming home. */
export const MARCH_TICKS = 80;
/** The most of a cohort drawn in the column. */
export const SHOWN = 8;
/** Tiles between one man and the next. */
const GAP = 0.45;

export interface Marcher {
  id: number;
  x: number;
  y: number;
  heading: number;
  /** The first of the column carries the standard. */
  bearer: boolean;
}

/**
 * A cohort on the road: from its fort out by the entry road when it marches on a hillfort, and back the same way.
 * Worked out from the campaign alone, so the same tick always shows the same column.
 */
export function marchShow(s: GameState, alpha: number): Marcher[] {
  const out: Marcher[] = [];
  const now = s.tick + alpha;
  for (const c of s.campaigns) {
    const leaving = now - c.sailed < MARCH_TICKS;
    if (!leaving && c.back - now >= MARCH_TICKS) continue;
    const fort = byId(s, c.fort);
    if (!fort) continue;
    const gate = roadNextTo(s, fort);
    const entry = idx(s.entry.x, s.entry.y);
    const road = gate !== null && s.occ[entry] === ROAD ? roadPath(s, gate, entry) : null;
    const way = road && gate !== null ? [gate, ...road] : [idx(fort.x, fort.y), entry];
    const points = way.map((t) => ({ x: t % MAP_SIZE, y: Math.floor(t / MAP_SIZE) }));
    const lengths = points.slice(1).map((p, i) => Math.hypot(p.x - points[i].x, p.y - points[i].y));
    const total = lengths.reduce((a, b) => a + b, 0);
    const n = Math.min(c.men - (leaving ? 0 : c.fell), SHOWN);
    // how far along the way the head of the column is, from the fort going out and from the entry coming home
    const t = leaving ? (now - c.sailed) / MARCH_TICKS : 1 - (c.back - now) / MARCH_TICKS;
    for (let k = 0; k < n; k++) {
      const gone = t * (total + n * GAP) - k * GAP;
      if (gone < 0 || gone > total) continue;
      let left = leaving ? gone : total - gone;
      let i = 0;
      while (i < lengths.length - 1 && left > lengths[i]) left -= lengths[i++];
      const [a, b] = [points[i], points[i + 1] ?? points[i]];
      const f = lengths[i] ? Math.min(1, left / lengths[i]) : 0;
      const dir = leaving ? 1 : -1;
      out.push({ id: -700000 - c.fort * 16 - k, x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, heading: Math.atan2(dir * (b.x - a.x), dir * (b.y - a.y)), bearer: k === 0 });
    }
  }
  return out;
}
