// Orders given to single soldiers while raiders are on the map: go and stand on a tile, or go after one raider.
// The cohort's standard and battle order stay as they are; a man goes back to them when the attack is over.

import { byId } from './build';
import { passableToFriends, seek } from './ground';
import { neighbours } from './paths';
import { MELEE_RANGE, SOLDIER_HP, StandardRefusal, gate, headHome, tileOf, wayTo } from './troops';
import { Building, GameState, MAP_SIZE, Raider, Soldier, T, Troop } from './types';

/** How often a man after a raider looks for the way to him again, in ticks. */
export const PURSUE_TICKS = 10;

export type Sent = { ok: true; sent: number } | { ok: false; why: StandardRefusal | 'hurt' | 'over' };

const troopWith = (s: GameState, m: Soldier): Troop | undefined => s.troops.find((t) => t.men.includes(m));

const fit = (m: Soldier): boolean => m.state === 'out' || (m.state === 'home' && m.hp >= SOLDIER_HP - 2);

/** May this man be given an order now? Only during an attack, from a manned fort, and not while hurt or away. */
export function canCommand(s: GameState, m: Soldier): boolean {
  const t = troopWith(s, m);
  return s.raiders.length > 0 && !!t && !!byId(s, t.fort)?.staffed && fit(m);
}

export const inReach = (m: { x: number; y: number }, x: number, y: number): boolean => Math.max(Math.abs(m.x - x), Math.abs(m.y - y)) <= MELEE_RANGE;

/** The way from where a man is, or would step out of his fort, to the first tile that will do. */
function route(s: GameState, m: Soldier, toward: number, found: (i: number) => boolean): number[] | null {
  const t = troopWith(s, m)!;
  const from = m.state === 'home' ? gate(s, byId(s, t.fort)!, toward) : tileOf(m.x, m.y);
  return from === null ? null : seek(s, from, found, passableToFriends);
}

/** The way to within reach of a raider. */
export function pursuit(s: GameState, m: Soldier, r: Raider): number[] | null {
  const x = Math.round(r.x);
  const y = Math.round(r.y);
  return route(s, m, tileOf(r.x, r.y), (i) => inReach({ x: i % MAP_SIZE, y: Math.floor(i / MAP_SIZE) }, x, y));
}

/** The open tiles nearest a chosen one, that one first: a place for every man sent there. */
function places(s: GameState, tile: number, count: number): number[] {
  const found = [tile];
  const seen = new Set(found);
  for (let h = 0; h < found.length && found.length < count; h++)
    for (const n of neighbours(found[h])) {
      if (seen.has(n) || !passableToFriends(s, n)) continue;
      seen.add(n);
      found.push(n);
    }
  return found;
}

/** Why none of these men can be ordered. */
export function whyNot(s: GameState, men: readonly Soldier[]): 'over' | 'hurt' | 'unmanned' {
  if (!s.raiders.length) return 'over';
  return men.some((m) => !fit(m)) ? 'hurt' : 'unmanned';
}

const nobody = (s: GameState, men: readonly Soldier[]): Sent => ({ ok: false, why: whyNot(s, men) });

/** A man at home keeps his order and steps out in his turn; one in the field turns at once. */
function take(m: Soldier, way: number[]): void {
  delete m.retry;
  if (m.state === 'out') m.path = way;
}

/** Send men to stand on a tile, or as near to it as there is room. */
export function sendMen(s: GameState, men: readonly Soldier[], tile: number): Sent {
  const able = men.filter((m) => canCommand(s, m));
  if (!able.length) return nobody(s, men);
  if (s.tiles[tile] === T.water) return { ok: false, why: 'water' };
  if (s.tiles[tile] === T.rock) return { ok: false, why: 'rock' };
  if (!passableToFriends(s, tile)) return { ok: false, why: 'blocked' };
  const spots = places(s, tile, able.length);
  let sent = 0;
  for (const m of able) {
    const spot = spots[sent % spots.length];
    const way = route(s, m, spot, (i) => i === spot);
    if (!way) continue;
    delete m.foe;
    m.post = spot;
    take(m, way);
    sent++;
  }
  return sent ? { ok: true, sent } : { ok: false, why: 'cut off' };
}

/** Send men after one raider. */
export function attackWith(s: GameState, men: readonly Soldier[], raider: Raider): Sent {
  if (raider.hp <= 0 || !s.raiders.includes(raider)) return { ok: false, why: 'over' };
  const able = men.filter((m) => canCommand(s, m));
  if (!able.length) return nobody(s, men);
  let sent = 0;
  for (const m of able) {
    const way = pursuit(s, m, raider);
    if (!way) continue;
    delete m.post;
    m.foe = raider.id;
    take(m, way);
    sent++;
  }
  return sent ? { ok: true, sent } : { ok: false, why: 'cut off' };
}

/** Forget a man's order, leaving where he walks to whoever asked. */
export function forget(m: Soldier): boolean {
  const had = m.post !== undefined || m.foe !== undefined;
  delete m.post;
  delete m.foe;
  return had;
}

/** Take the order back: he walks to the standard if there is one, and otherwise home. */
export function releaseMen(s: GameState, men: readonly Soldier[]): void {
  for (const m of men) {
    const t = troopWith(s, m);
    if (!forget(m) || !t || m.state !== 'out') continue;
    const fort: Building | undefined = byId(s, t.fort);
    // by a way found on the ground: the camp's own single step would take him through walls from far off
    const way = t.standard === null ? null : wayTo(s, tileOf(m.x, m.y), t.standard);
    if (way) m.path = way;
    else if (fort) headHome(s, fort, m);
  }
}
