import { PURSUE_TICKS, forget, inReach, pursuit, releaseMen } from './battle';
import { byId } from './build';
import { tell } from './economy';
import { passableToFriends, seek } from './ground';
import { distanceTo } from './paths';
import { hasSlavery } from './slavery';
import { Building, GameState, MAP_SIZE, Order, Raider, RaiderArm, Soldier, T, TICKS_PER_MONTH, Troop, idx } from './types';

export type { Order };
export const ORDERS: readonly Order[] = ['line', 'shields', 'spears', 'horns'];

/** A cohort is its fort's crew and one man more for each four arms in store, but never more than this. */
export const COHORT_MAX = 12;
/** How far from its fort a standard may be set, in tiles. */
export const STANDARD_RANGE = 20;
export const SOLDIER_HP = 20;
/** A soldier hurt below this walks home to heal. */
export const WOUNDED_BELOW = 8;
export const SOLDIER_SPEED = 0.12;
/** The reach of a soldier's blow, in tiles, and its force each volley; a raider's blow back. */
export const MELEE_RANGE = 2;
export const MELEE_HIT = 3;
export const RAIDER_BLOW = 2;
/** The reach of an archer's bow, in tiles, its force each volley, and a rider's blow. */
export const ARCHER_RANGE = 4;
export const ARROW_HIT = 2;
export const RIDER_BLOW = 3;
/** How much of each arm's blow gets through, by order. */
const TAKEN: Record<Order, Record<'foot' | RaiderArm, number>> = {
  line: { foot: 1, bow: 1, horse: 1 },
  shields: { foot: 0.5, bow: 0.25, horse: 1 },
  spears: { foot: 1, bow: 1.5, horse: 0.5 },
  horns: { foot: 1, bow: 1.25, horse: 1.5 },
};
/** Shields up, a man marches slower. */
export const SHIELD_PACE = 0.6;
const VOLLEY = 10;
/** Ticks for a soldier at home to recover one hit point. */
const HEAL_TICKS = 10;
/** A fort sends out one man every few ticks, so the cohort marches in file. */
const FILE_TICKS = 4;
/** A man who finds no way home waits this long before he looks again. */
const RETRY_TICKS = 20;

export type StandardRefusal = 'far' | 'water' | 'rock' | 'blocked' | 'cut off' | 'unmanned';
export type CanSet = { ok: true } | { ok: false; why: StandardRefusal };

export const troopOf = (s: GameState, fort: number): Troop | undefined => s.troops.find((t) => t.fort === fort);

export const cohortSize = (b: Building): number => Math.min(COHORT_MAX, (b.workers ?? 0) + Math.floor((b.goods.arms ?? 0) / 4));

export const tileOf = (x: number, y: number): number => idx(Math.round(x), Math.round(y));

/** The open tile beside the fort nearest to `to`, where its men step out. */
export function gate(s: GameState, fort: Building, to: number): number | null {
  let best: number | null = null;
  let bestD = Infinity;
  const size = 3;
  const tx = to % MAP_SIZE;
  const ty = Math.floor(to / MAP_SIZE);
  for (let dy = -1; dy <= size; dy++)
    for (let dx = -1; dx <= size; dx++) {
      if (dx >= 0 && dx < size && dy >= 0 && dy < size) continue;
      const x = fort.x + dx;
      const y = fort.y + dy;
      if (x < 0 || y < 0 || x >= MAP_SIZE || y >= MAP_SIZE) continue;
      const i = idx(x, y);
      if (!passableToFriends(s, i)) continue;
      const d = Math.abs(x - tx) + Math.abs(y - ty);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
  return best;
}

export const wayTo = (s: GameState, from: number, to: number): number[] | null => (from === to ? [] : seek(s, from, (i) => i === to, passableToFriends));

/** May the fort's standard stand on this tile? Open ground within reach, with a way to it. */
export function canSetStandard(s: GameState, fortId: number, tile: number): CanSet {
  const fort = byId(s, fortId);
  if (!fort) return { ok: false, why: 'blocked' };
  if (!fort.staffed) return { ok: false, why: 'unmanned' };
  const x = tile % MAP_SIZE;
  const y = Math.floor(tile / MAP_SIZE);
  if (x < 0 || y < 0 || x >= MAP_SIZE || y >= MAP_SIZE) return { ok: false, why: 'far' };
  if (distanceTo(fort, x, y) > STANDARD_RANGE) return { ok: false, why: 'far' };
  if (s.tiles[tile] === T.water) return { ok: false, why: 'water' };
  if (s.tiles[tile] === T.rock) return { ok: false, why: 'rock' };
  if (!passableToFriends(s, tile)) return { ok: false, why: 'blocked' };
  const start = gate(s, fort, tile);
  if (start === null || !wayTo(s, start, tile)) return { ok: false, why: 'cut off' };
  return { ok: true };
}

/** Raise the fort's cohort if it has none yet: the whole of it, at home. Later losses are made good a man a month. */
export function muster(s: GameState): void {
  for (const b of s.buildings) {
    if (b.kind !== 'fort' || !b.staffed) continue;
    let t = troopOf(s, b.id);
    const size = cohortSize(b);
    if (!t) {
      t = { fort: b.id, men: [], standard: null };
      s.troops.push(t);
      while (t.men.length < size) t.men.push(recruit(b));
    } else if (t.men.length < size && s.tick % TICKS_PER_MONTH === 0) t.men.push(recruit(b));
  }
}

const recruit = (b: Building): Soldier => ({ x: b.x + 1, y: b.y + 1, hp: SOLDIER_HP, path: [], state: 'home' });

/** Plant the standard; the cohort marches. Refused with a reason when it cannot stand there. */
export function setStandard(s: GameState, fortId: number, tile: number): CanSet {
  const ok = canSetStandard(s, fortId, tile);
  if (!ok.ok) return ok;
  muster(s);
  const t = troopOf(s, fortId);
  if (!t) return { ok: false, why: 'blocked' };
  t.standard = tile;
  // men already out turn for the new place
  t.men.forEach(forget);
  for (const m of t.men) if (m.state === 'out') m.path = wayTo(s, tileOf(m.x, m.y), tile) ?? [];
  return { ok: true };
}

/** Bring the cohort home. */
export function recall(s: GameState, fortId: number): void {
  const t = troopOf(s, fortId);
  const fort = byId(s, fortId);
  if (!t || !fort) return;
  t.standard = null;
  for (const m of t.men) {
    forget(m);
    if (m.state === 'out') headHome(s, fort, m);
  }
}

export function headHome(s: GameState, fort: Building, m: Soldier): void {
  const from = tileOf(m.x, m.y);
  const home = gate(s, fort, from);
  const way = home === null ? null : wayTo(s, from, home);
  m.path = way ?? [];
  // no way: stand where he is and look again later, not on every tick
  m.retry = way ? undefined : s.tick + RETRY_TICKS;
}

/** Where in the camp each man stands: round the standard, a tile off at most. */
const RING: [number, number][] = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]];

/** Behind shields: a tight block, three by four, a place for each of a full cohort. The first four are round the standard. */
const BLOCK: [number, number][] = [[0, 0], [1, 0], [0, 1], [1, 1], [-1, 0], [-1, 1], [0, -1], [1, -1], [0, 2], [1, 2], [-1, -1], [-1, 2]];
/** The other shapes, as [steps ahead, steps across], ahead being away from the fort: two ranks of spears, and horns in a U. */
const RANKS: [number, number][] = [[1, 0], [1, 1], [1, -1], [0, 0], [0, 1], [0, -1], [1, 2], [1, -2], [0, 2], [0, -2]];
const HORNS: [number, number][] = [[-1, 0], [-1, 1], [-1, -1], [0, 2], [0, -2], [1, 2], [1, -2], [2, 2], [2, -2], [-1, 2], [-1, -2]];

/** The places of an order about the standard, as offsets on the map. */
function shape(order: Order, fort: Building, sx: number, sy: number): [number, number][] {
  if (order === 'line') return RING;
  if (order === 'shields') return BLOCK;
  const dx = sx - (fort.x + 1);
  const dy = sy - (fort.y + 1);
  const [ax, ay] = Math.abs(dx) > Math.abs(dy) ? [Math.sign(dx), 0] : [0, Math.sign(dy) || 1];
  return (order === 'spears' ? RANKS : HORNS).map(([ahead, across]) => [ax * ahead + ay * across, ay * ahead + ax * across]);
}

/** The tile in the camp for the man in this place: round the standard, on the map and open to friends. */
function campSpot(s: GameState, fort: Building, order: Order, standard: number, place: number): number {
  const sx = standard % MAP_SIZE;
  const sy = Math.floor(standard / MAP_SIZE);
  const usable = (list: [number, number][]) => list.map(([dx, dy]) => [sx + dx, sy + dy]).filter(([x, y]) => x >= 0 && y >= 0 && x < MAP_SIZE && y < MAP_SIZE && passableToFriends(s, idx(x, y)));
  let open = usable(shape(order, fort, sx, sy));
  if (!open.length) open = usable(RING);
  const [x, y] = open[place % open.length];
  return idx(x, y);
}

/** The lowest place in the camp no man of the cohort holds. */
function freeSlot(t: Troop): number {
  const held = new Set(t.men.map((m) => m.slot));
  let n = 0;
  while (held.has(n)) n++;
  return n;
}

/** Choose how the cohort stands. It may change at any time. */
export function setOrder(s: GameState, fortId: number, order: Order): void {
  const t = troopOf(s, fortId);
  if (!t) return;
  if (order === 'line') delete t.order;
  else t.order = order;
}

function walk(m: Soldier, speed: number): void {
  const tx = m.path[0] % MAP_SIZE;
  const ty = Math.floor(m.path[0] / MAP_SIZE);
  const dx = tx - m.x;
  const dy = ty - m.y;
  if (Math.abs(dx) + Math.abs(dy) <= speed) {
    m.x = tx;
    m.y = ty;
    m.path.shift();
  } else {
    m.x += Math.sign(dx) * Math.min(Math.abs(dx), speed);
    m.y += Math.sign(dy) * Math.min(Math.abs(dy), speed);
  }
}

/** True when the man is at the fort's own gate and may go in. */
const atFort = (fort: Building, m: Soldier): boolean => distanceTo(fort, Math.round(m.x), Math.round(m.y)) <= 1;

/** Men of the cohort within reach on two opposite sides of the foe: the horns have closed round him. */
function closedOn(t: Troop, r: Raider): boolean {
  const near = t.men.filter((m) => m.state === 'out' && Math.max(Math.abs(r.x - m.x), Math.abs(r.y - m.y)) <= MELEE_RANGE);
  return near.some((a) => near.some((b) => (a.x - r.x) * (b.x - r.x) + (a.y - r.y) * (b.y - r.y) < 0));
}

function dealt(t: Troop, r: Raider): number {
  if (t.order === 'shields') return MELEE_HIT * 0.5;
  if (t.order === 'spears' && r.arm === 'horse') return MELEE_HIT * 2;
  if (t.order === 'horns' && closedOn(t, r)) return MELEE_HIT * 2;
  return MELEE_HIT;
}

const nearest = <T extends { x: number; y: number }>(from: { x: number; y: number }, list: readonly T[], range: number): T | null => {
  let mark: T | null = null;
  let best = Infinity;
  for (const o of list) {
    const d = Math.max(Math.abs(o.x - from.x), Math.abs(o.y - from.y));
    if (d <= range && d < best) {
      best = d;
      mark = o;
    }
  }
  return mark;
};

/** The soldier in the field an archer shoots at, if any is in range of his bow. */
export function arrowTarget(s: GameState, r: Raider): { man: Soldier; troop: Troop } | null {
  if (r.arm !== 'bow' || r.hp <= 0 || r.fleeing) return null;
  const field = s.troops.flatMap((troop) => troop.men.filter((m) => m.state === 'out' && m.hp > 0).map((man) => ({ man, troop, x: man.x, y: man.y })));
  return nearest(r, field, ARCHER_RANGE);
}

function fight(s: GameState, t: Troop): void {
  if (s.tick % VOLLEY !== 0 || !s.raiders.length) return;
  for (const m of t.men) {
    if (m.state !== 'out') continue;
    const living = s.raiders.filter((r) => r.hp > 0);
    // the one he was sent after when he can reach them, and otherwise whoever is nearest
    const foe = m.foe === undefined ? undefined : living.find((r) => r.id === m.foe);
    const mark = foe && inReach(m, foe.x, foe.y) ? foe : nearest(m, living, MELEE_RANGE);
    if (!mark) continue;
    const was = mark.hp;
    mark.hp -= dealt(t, mark);
    if (was > 0 && mark.hp <= 0 && hasSlavery(s)) s.enslaved.cohortKills++;
    // the raider strikes back; an archer has no blow but his arrows
    if (mark.arm !== 'bow') m.hp -= (mark.arm === 'horse' ? RIDER_BLOW : RAIDER_BLOW) * TAKEN[t.order ?? 'line'][mark.arm ?? 'foot'];
  }
}

/** Every archer in range looses one arrow a volley. */
function shoot(s: GameState): void {
  if (s.tick % VOLLEY !== 0) return;
  for (const r of s.raiders) {
    const at = arrowTarget(s, r);
    if (at) at.man.hp -= ARROW_HIT * TAKEN[at.troop.order ?? 'line'].bow;
  }
}

/** A fort is gone and its men are not: they go to the nearest other fort that is manned, or scatter. */
function orphan(s: GameState, lost: Troop): void {
  if (!lost.men.length) return;
  let heir: Building | undefined;
  let best = Infinity;
  const at = lost.men[0];
  for (const b of s.buildings) {
    if (b.kind !== 'fort' || !b.staffed) continue;
    const d = distanceTo(b, Math.round(at.x), Math.round(at.y));
    if (d < best) {
      best = d;
      heir = b;
    }
  }
  if (!heir) {
    tell(s, 'cohortScattered');
    s.campaigns = s.campaigns.filter((c) => c.fort !== lost.fort);
    return;
  }
  let t = troopOf(s, heir.id);
  if (!t) {
    t = { fort: heir.id, men: [], standard: null };
    s.troops.push(t);
  }
  for (const m of lost.men) {
    forget(m);
    // those away on a march stay away; those inside when the fort fell come out to the open ground where it stood
    m.state = m.state === 'home' ? 'out' : m.state;
    if (m.state === 'away') Object.assign(m, { x: heir.x + 1, y: heir.y + 1, path: [] });
    else if (t.standard !== null) m.path = wayTo(s, tileOf(m.x, m.y), t.standard) ?? [];
    else headHome(s, heir, m);
    t.men.push(m);
  }
  lost.men = [];
  for (const c of s.campaigns) if (c.fort === lost.fort) c.fort = heir.id;
}

/** A man at home with an order leaves by the gate nearest to where he is going. Says whether he did. */
function stepOut(s: GameState, fort: Building, m: Soldier): boolean {
  const foe = s.raiders.find((r) => r.id === m.foe);
  const goal = m.post ?? (foe ? tileOf(foe.x, foe.y) : undefined);
  const out = goal === undefined ? null : gate(s, fort, goal);
  const way = out === null ? null : foe ? seek(s, out, (i) => inReach({ x: i % MAP_SIZE, y: Math.floor(i / MAP_SIZE) }, Math.round(foe.x), Math.round(foe.y)), passableToFriends) : wayTo(s, out, goal!);
  if (out === null || !way) {
    forget(m);
    return false;
  }
  m.state = 'out';
  m.x = out % MAP_SIZE;
  m.y = Math.floor(out / MAP_SIZE);
  m.path = [...way];
  return true;
}

/** One tick of a man in the field who has his own order. A search that finds nothing floods the map: never one a tick. */
function obey(s: GameState, m: Soldier, speed: number): void {
  if (m.foe !== undefined) {
    const foe = s.raiders.find((r) => r.id === m.foe && r.hp > 0);
    if (!foe) {
      // they are dead or gone: hold the ground he stands on
      delete m.foe;
      m.post = tileOf(m.x, m.y);
      m.path = m.path.slice(0, 1);
    } else if (inReach(m, foe.x, foe.y)) m.path = m.path.slice(0, 1);
    else if (s.tick >= (m.retry ?? 0) && (!m.path.length || s.tick % PURSUE_TICKS === 0)) {
      const way = pursuit(s, m, foe);
      // already on a tile near enough, but not yet standing on it: finish the step
      m.path = way ? (way.length ? way : [tileOf(m.x, m.y)]) : [];
      // the raider may come out again: keep after him, but look later
      m.retry = way ? undefined : s.tick + RETRY_TICKS;
    }
  } else if (!passableToFriends(s, m.post!)) {
    // built over: the order is gone
    releaseMen(s, [m]);
    return;
  } else if (!m.path.length && tileOf(m.x, m.y) !== m.post) {
    const way = wayTo(s, tileOf(m.x, m.y), m.post!);
    // cut off: the order is gone too
    if (!way) return void releaseMen(s, [m]);
    m.path = way;
  }
  if (m.path.length) walk(m, speed);
}

/** Troops each tick, after the defence: raise cohorts, march, camp, fight, heal, come home. */
export function stepTroops(s: GameState): void {
  if (s.tick % 10 === 0) muster(s);
  if (!s.troops.length) return;
  for (const t of s.troops) if (!byId(s, t.fort)) orphan(s, t);
  s.troops = s.troops.filter((t) => byId(s, t.fort));
  for (const t of s.troops) {
    // a standard built over or walled in has nowhere to stand: bring the men home and say so
    if (t.standard !== null && !passableToFriends(s, t.standard)) {
      recall(s, t.fort);
      tell(s, 'standardLost');
    }
  }
  // the attack is over: every man goes back to the standard or the fort
  if (!s.raiders.length) for (const t of s.troops) releaseMen(s, t.men);
  for (const t of s.troops) if (!byId(s, t.fort)!.staffed) releaseMen(s, t.men);
  for (const t of s.troops) {
    // a fort that has lost its crew cannot keep a cohort in the field: bring the men home and say how to mend it
    const fort0 = byId(s, t.fort)!;
    if (!fort0.staffed && t.standard !== null) {
      recall(s, t.fort);
      tell(s, 'cohortUnstaffed');
    }
  }
  // the cohorts strike first, then the archers loose: a man struck down before the volley is shot at no more
  for (const t of s.troops) fight(s, t);
  shoot(s);
  for (const t of s.troops) {
    const fort = byId(s, t.fort)!;
    t.men = t.men.filter((m) => m.hp > 0);
    let sent = false;
    // one search per file tick for the whole cohort, not one for every man at home
    let leave: { out: number; way: number[] } | null | undefined;
    for (const m of t.men) {
      if (m.state === 'away') continue;
      if (m.state === 'home') {
        if (s.tick % HEAL_TICKS === 0 && m.hp < SOLDIER_HP) m.hp = Math.min(SOLDIER_HP, m.hp + 1);
        if ((m.post !== undefined || m.foe !== undefined) && !sent && s.tick % FILE_TICKS === 0) sent = stepOut(s, fort, m);
        else if (t.standard !== null && m.post === undefined && m.foe === undefined && !sent && s.tick % FILE_TICKS === 0 && m.hp >= SOLDIER_HP - 2) {
          if (leave === undefined) {
            const out = gate(s, fort, t.standard);
            const way = out === null ? null : wayTo(s, out, t.standard);
            leave = out !== null && way ? { out, way } : null;
          }
          if (leave) {
            sent = true;
            m.state = 'out';
            m.x = leave.out % MAP_SIZE;
            m.y = Math.floor(leave.out / MAP_SIZE);
            m.path = [...leave.way];
          }
        }
        continue;
      }
      if (m.state === 'out' && m.hp < WOUNDED_BELOW) {
        m.state = 'wounded';
        forget(m);
        headHome(s, fort, m);
      }
      if (m.state === 'out' && (m.post !== undefined || m.foe !== undefined)) {
        obey(s, m, t.order === 'shields' ? SOLDIER_SPEED * SHIELD_PACE : SOLDIER_SPEED);
        continue;
      }
      if (m.path.length) walk(m, t.order === 'shields' ? SOLDIER_SPEED * SHIELD_PACE : SOLDIER_SPEED);
      else if (m.state === 'wounded' || t.standard === null) {
        // home, or as near as the road lets him get
        if (atFort(fort, m)) {
          m.state = 'home';
          m.x = fort.x + 1;
          m.y = fort.y + 1;
        } else if (s.tick >= (m.retry ?? 0)) headHome(s, fort, m);
      } else {
        // in camp: take a place about the standard
        if (m.slot === undefined) m.slot = freeSlot(t);
        const spot = campSpot(s, fort, t.order ?? 'line', t.standard, m.slot);
        const tx = spot % MAP_SIZE;
        const ty = Math.floor(spot / MAP_SIZE);
        m.path = Math.abs(m.x - tx) + Math.abs(m.y - ty) > 0.01 ? [spot] : [];
      }
    }
  }
}
