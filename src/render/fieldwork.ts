import { Building, GameState, KINDS, Kind, WalkerRole, hash, isWorkKind } from '../sim/types';

/** Someone drawn at work who is not one of the town's walkers. */
export interface Hand {
  id: number;
  role: HandRole; // which figure to draw
  x: number; // world position
  z: number;
  angle: number; // heading, as for walkers
  stride: number; // leg phase; 0 when standing
  lean: number; // how far bent over the work, in radians
}

export type HandRole = WalkerRole | 'peasant' | 'enslaved';

/** Who is seen at work outside each kind of building. Anything not listed gets a peasant. */
const TRADE: Partial<Record<Kind, HandRole>> = {
  prefecture: 'prefect', engineer: 'engineer', tower: 'soldier', fort: 'soldier', market: 'seller',
  shrine: 'priest', temple: 'priest', clinic: 'doctor', school: 'teacher', baths: 'attendant',
  theatre: 'actor', amphitheatre: 'gladiator', library: 'librarian', barber: 'barber',
  forum: 'taxman', curia: 'taxman', circus: 'charioteer',
  granary: 'porter', warehouse: 'porter', tradepost: 'porter', dock: 'porter', pottery: 'porter', oilpress: 'porter',
  winery: 'porter', carpenter: 'porter', smithy: 'porter', claypit: 'porter', fishrack: 'porter', lumberyard: 'porter', mine: 'porter',
  // once finished: attendants on the terrace, actors on the stage (while going up, see `handRole`)
  cryptoporticus: 'attendant', greattheatre: 'actor', jarlshall: 'attendant',
};

/** Who is drawn at work at a building: the builders of a great work under way carry for the site. */
const handRole = (b: Building): HandRole => (isWorkKind(b.kind) && b.build ? 'porter' : TRADE[b.kind] ?? 'peasant');

type P = [number, number];

/** A serpentine up the gaps between rows: from x0 to x1 and back, stepping in y. */
function rows(x0: number, x1: number, y0: number, dy: number, n: number): P[] {
  const out: P[] = [];
  for (let i = 0; i < n; i++) {
    const y = y0 + i * dy;
    out.push(i % 2 ? [x1, y] : [x0, y], i % 2 ? [x0, y] : [x1, y]);
  }
  return out;
}

/**
 * The way the hands walk through each farm, in the model's own plan (x right, y towards the back),
 * kept clear of the trees, stakes, huts and carts drawn by the art scripts.
 */
const ROUNDS: Partial<Record<Kind, P[]>> = {
  farm: rows(-1.25, 1.25, -1.2, 0.2, 7),
  vineyard: rows(-1.28, -0.22, -1.18, 0.2, 12),
  orchard: [[-0.71, -0.64], [-0.71, -0.02], [0.54, -0.02], [0.54, 0.61], [-0.71, 0.61]],
  olivegrove: [[-1.15, -0.76], [1.15, -0.76], [1.15, -0.16], [-1.15, -0.16]],
  // from the storehouse door down to the edge of the quay
  dock: [[0.14, -0.12], [0.02, 0.4], [0.02, 1.24]],
  // along the front of the site and back across it, inside the footing and clear of the middle
  cryptoporticus: [[-1.2, -1.15], [1.2, -1.15], [1.2, -0.3], [-1.2, -0.3]],
  greattheatre: [[-2.2, -2.15], [2.2, -2.15], [2.2, -1.3], [-2.2, -1.3]],
  jarlshall: [[-2.2, -2.15], [2.2, -2.15], [2.2, -1.3], [-2.2, -1.3]],
};

const MAX_HANDS = 3;
/** Ticks to take one pace forward and then work the spot. */
const BOUT = 40;
/** Ground gained each bout. */
const PACE = 0.3;
const STRIDE = 0.15;

/** The point `d` along a polyline, and the heading there. */
function along(line: P[], d: number): { x: number; y: number; dx: number; dy: number } {
  for (let i = 0; i + 1 < line.length; i++) {
    const [ax, ay] = line[i];
    const [bx, by] = line[i + 1];
    const len = Math.hypot(bx - ax, by - ay);
    if (d <= len || i + 2 === line.length) {
      const k = Math.min(1, d / len);
      return { x: ax + (bx - ax) * k, y: ay + (by - ay) * k, dx: (bx - ax) / len, dy: (by - ay) / len };
    }
    d -= len;
  }
  return { x: line[0][0], y: line[0][1], dx: 1, dy: 0 };
}

/**
 * The people out working the fields at time `t` (in ticks). They are scenery: the farm's real
 * output comes from its crew count. `turnsOf` says how many quarter turns each farm is drawn at.
 */
export function fieldWorkers(s: GameState, t: number, turnsOf: (b: Building) => number): Hand[] {
  const out: Hand[] = [];
  for (const b of s.buildings) {
    const def = KINDS[b.kind];
    if (!def.workers || !b.staffed || b.workers <= 0 || b.burn > 0) continue;
    // a fort whose cohort has marched out keeps one soldier on watch, not a full yard
    let watch = false;
    if (b.kind === 'fort') {
      const men = s.troops.find((t) => t.fort === b.id)?.men ?? [];
      watch = men.length > 0 && men.every((m) => m.state !== 'home');
    }
    // in the fields where there are fields; otherwise to and fro along the front of the building
    const half = def.size / 2;
    const reach = def.size === 1 ? 0.2 : half - 0.3;
    const line = ROUNDS[b.kind] ?? [[-reach, 0.07 - half], [reach, 0.07 - half]];
    const most = ROUNDS[b.kind] ? MAX_HANDS : def.size === 1 ? 1 : 2;
    const count = watch ? 1 : Math.max(1, Math.min(most, Math.round((b.workers / def.workers) * most)));
    let length = 0;
    for (let i = 0; i + 1 < line.length; i++) length += Math.hypot(line[i + 1][0] - line[i][0], line[i + 1][1] - line[i][1]);
    const a = (turnsOf(b) * Math.PI) / 2;
    const cos = Math.cos(a);
    const sin = Math.sin(a);
    // the enslaved among them are drawn in their own plain cloth, in the same share as in the crew
    const bonded = b.enslaved ? Math.max(1, Math.min(count, Math.round((count * b.enslaved) / b.workers))) : 0;
    for (let n = 0; n < count; n++) {
      // a pace forward, then stay bent over the spot
      const u = (t + hash(b.id, n, 41) * BOUT) / BOUT + (n * length) / (count * PACE);
      const part = u - Math.floor(u);
      const walking = part < 0.3;
      const d = (Math.floor(u) + Math.min(1, part / 0.3)) * PACE;
      // out along the line and back again
      const lap = d % (2 * length);
      const back = lap > length;
      const at = along(line, back ? 2 * length - lap : lap);
      const dir = back ? -1 : 1;
      // the model's plan to the map: its y runs towards the back, which is -z before turning
      const lx = at.x;
      const lz = -at.y;
      const hx = at.dx * dir;
      const hz = -at.dy * dir;
      out.push({
        id: b.id * 8 + n,
        role: n < bonded ? 'enslaved' : handRole(b),
        x: b.x + def.size / 2 + lx * cos + lz * sin,
        z: b.y + def.size / 2 - lx * sin + lz * cos,
        angle: Math.atan2(hx * cos + hz * sin, -hx * sin + hz * cos),
        stride: walking ? (d / STRIDE) * Math.PI * 2 : 0,
        // field work is back-breaking; at a door or a stall people only stoop a little
        lean: walking ? 0.08 : (0.45 + Math.sin((part - 0.3) * 30 + n) * 0.3) * (handRole(b) !== 'peasant' ? 0.35 : 1),
      });
    }
  }
  return out;
}
