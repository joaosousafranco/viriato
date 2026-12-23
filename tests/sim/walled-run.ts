import { canPlace, place } from '../../src/sim/build';
import { exposure, unwatchedGates } from '../../src/sim/exposure';
import { GameState, KINDS, LevelId, MAP_SIZE, TICKS_PER_MONTH } from '../../src/sim/types';
import { Ten, liveOn, startTown } from './ladder-run';
import { ringTown } from './ring';

/** What ten years of the looked-after town of `ladder-run.ts` came to with a wall ring round it. */
export interface Walled extends Ten {
  /** Buildings (not wall tiles) the raiders sacked. */
  sacked: number;
  /** Wall tiles and gates raiders broke down. */
  wallLost: number;
  gatesLost: number;
  /** Did the ring close the town in (nothing raiders could walk up to) when it was built? */
  closed: boolean;
  walls: number;
  gates: number;
  /** Towers set for the warning, beyond the town's two. */
  gateTowers: number;
  /** What was sacked and where, for reading a run: kind at x,y in the year it fell. */
  sackedList: string[];
  /** The ring's gates, by tile, and the towers' corners. */
  layout: string;
  /** Gates no manned tower covered when the ring was built. */
  unwatched: number;
}

/**
 * What a player does who heeds "the east gate is unwatched": the ring is drawn round a watchtower set on the road at each end
 * of the town, so the gate that crosses the road there has a manned tower in reach (a tower left outside the ring would itself
 * be open to raiders, and the warning would say so). Returns the towers' corner tiles; none where nothing fits.
 */
function towersAtEnds(s: GameState, perEnd: number): { x: number; y: number }[] {
  const size = KINDS.tower.size;
  const bx = s.buildings.map((b) => b.x);
  const ex = s.buildings.map((b) => b.x + KINDS[b.kind].size - 1);
  const sites: { x: number; y: number }[] = [];
  for (const end of [Math.min(...bx) - size, Math.max(...ex) + 1]) {
    let put = 0;
    for (let away = 0; away < 8 && put < perEnd; away++) {
      const x = end + (end < bx[0] ? -away : away);
      for (const y of [30 - size, 31])
        if (put < perEnd && x > 0 && x + size < MAP_SIZE && canPlace(s, 'tower', x, y) === null && place(s, 'tower', x, y)) {
          sites.push({ x, y });
          put++;
        }
    }
  }
  return sites;
}

export function walledYears(id: LevelId, opts: { towers: boolean; heed?: number }, years = 10): Walled {
  const { s, hs } = startTown(id, opts.towers);
  const extra = opts.heed ? towersAtEnds(s, opts.heed) : [];
  const ring = ringTown(s);
  for (const b of s.buildings) if (b.kind === 'tower') b.staffed = true; // the monthly staffing will man them within a few ticks
  const unwatched = unwatchedGates(s).length; // after the towers the player set, if any
  const closed = exposure(s).exposed === 0;
  // the player keeps the gate towers up: a lost one is raised again where it stood
  const rebuild = (): void => {
    for (const at of extra) if (!s.buildings.some((b) => b.kind === 'tower' && b.x === at.x && b.y === at.y) && canPlace(s, 'tower', at.x, at.y) === null) place(s, 'tower', at.x, at.y);
  };
  liveOn(s, hs, years, opts.towers, rebuild);
  const lost = { fire: 0, collapse: 0, raid: 0 };
  let housesLost = 0;
  let sacked = 0;
  const sackedList: string[] = [];
  let wallLost = 0;
  for (const r of s.ruins)
    if (r.cause !== 'demolished') {
      lost[r.cause]++;
      if (r.kind === 'house') housesLost++;
      if (r.cause === 'raid') {
        if (r.kind === 'wall') wallLost++;
        else {
          sacked++;
          sackedList.push(`${r.kind}@${r.x},${r.y} y${Math.floor(r.tick / TICKS_PER_MONTH / 12)}`);
        }
      }
    }
  return {
    level: id,
    houses: hs.length,
    pop: hs.reduce((n, h) => n + (s.buildings.find((x) => x.id === h.id)?.pop ?? 0), 0),
    lost,
    housesLost,
    raids: s.raids,
    slain: s.raidersSlain,
    status: s.status,
    sacked,
    wallLost,
    gatesLost: ring.gates.filter((g) => !s.gates.includes(g)).length,
    closed,
    walls: ring.walls.length,
    gates: ring.gates.length,
    gateTowers: extra.length,
    sackedList,
    layout: `gates ${ring.gates.map((g) => `${g % MAP_SIZE},${Math.floor(g / MAP_SIZE)}`).join(' ')}; towers ${s.buildings.filter((b) => b.kind === 'tower').map((b) => `${b.x},${b.y}${b.staffed ? '+' : '-'}`).join(' ')}`,
    unwatched,
  };
}

/** One line per level, for the balance note. */
export function row(w: Walled, label: string): string {
  return `| ${w.level} | ${label} | ${w.closed ? 'closed' : 'OPEN'} | ${w.raids} | ${w.slain} | ${w.sacked} | ${w.housesLost} | ${w.wallLost} | ${w.gatesLost} | ${w.status} |`;
}
