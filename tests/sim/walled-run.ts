import { exposure } from '../../src/sim/exposure';
import { LevelId } from '../../src/sim/types';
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
}

export function walledYears(id: LevelId, opts: { towers: boolean }, years = 10): Walled {
  const { s, hs } = startTown(id, opts.towers);
  const ring = ringTown(s);
  const closed = exposure(s).exposed === 0;
  liveOn(s, hs, years, opts.towers);
  const lost = { fire: 0, collapse: 0, raid: 0 };
  let housesLost = 0;
  let sacked = 0;
  let wallLost = 0;
  for (const r of s.ruins)
    if (r.cause !== 'demolished') {
      lost[r.cause]++;
      if (r.kind === 'house') housesLost++;
      if (r.cause === 'raid') r.kind === 'wall' ? wallLost++ : sacked++;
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
  };
}

/** One line per level, for the balance note. */
export function row(w: Walled, label: string): string {
  return `| ${w.level} | ${label} | ${w.closed ? 'closed' : 'OPEN'} | ${w.raids} | ${w.slain} | ${w.sacked} | ${w.housesLost} | ${w.wallLost} | ${w.gatesLost} | ${w.status} |`;
}
