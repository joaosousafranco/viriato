// Picking soldiers while the town is under attack, and what a tap on the map then means.

import { Sent, attackWith, canCommand, sendMen, whyNot } from '../sim/battle';
import { GameState, Raider, Soldier, Troop } from '../sim/types';

export interface Selection {
  /** The picked men themselves: they have no id, and their place in the cohort changes when one falls. */
  readonly men: readonly Soldier[];
  toggle(m: Soldier): void;
  /** Every man of the cohort who can be ordered. */
  pickCohort(s: GameState, t: Troop): void;
  clear(): void;
  /** Let go of the fallen and the hurt, and of everyone once the attack is over. */
  prune(s: GameState): void;
}

export function createSelection(): Selection {
  let men: Soldier[] = [];
  return {
    get men() {
      return men;
    },
    toggle(m) {
      men = men.includes(m) ? men.filter((x) => x !== m) : [...men, m];
    },
    pickCohort(s, t) {
      men = [...men, ...t.men.filter((m) => !men.includes(m) && canCommand(s, m))];
    },
    clear() {
      men = [];
    },
    prune(s) {
      if (men.some((m) => !canCommand(s, m))) men = men.filter((m) => canCommand(s, m));
    },
  };
}

/** The point nearest (x, y) that lies within `reach` of it, by place in the list; -1 if none does. */
export function nearestFigure(points: readonly { x: number; y: number }[], x: number, y: number, reach: number): number {
  let best = -1;
  let near = reach;
  points.forEach((p, i) => {
    const d = Math.hypot(p.x - x, p.y - y);
    if (d <= near) {
      best = i;
      near = d;
    }
  });
  return best;
}

export type BattleTap =
  /** Nothing for the battle: the tap goes on to the cards. */
  | { type: 'pass' }
  | { type: 'picked' }
  | { type: 'sent' }
  | { type: 'refused'; why: Extract<Sent, { ok: false }>['why'] };

/** A tap during an attack: on a soldier, pick or drop him; with men picked, on a raider or a tile, send them. */
export function battleTap(s: GameState, selection: Selection, at: { man?: Soldier; raider?: Raider; tile: number | null }): BattleTap {
  if (!s.raiders.length) return { type: 'pass' };
  if (at.man) {
    if (!canCommand(s, at.man)) return { type: 'refused', why: whyNot(s, [at.man]) };
    selection.toggle(at.man);
    return { type: 'picked' };
  }
  if (!selection.men.length) return { type: 'pass' };
  if (!at.raider && at.tile === null) return { type: 'pass' };
  const r = at.raider ? attackWith(s, selection.men, at.raider) : sendMen(s, selection.men, at.tile!);
  if (!r.ok) return { type: 'refused', why: r.why };
  selection.clear();
  return { type: 'sent' };
}
