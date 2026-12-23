import { book } from './ledger';
import { spawnRaid } from './defence';
import { population, tell } from './economy';
import { DIFFICULTIES, levelOf } from './levels';
import { roadNextTo, roadPath } from './paths';
import { townStock } from './trade';
import { goodsOf, makesIn } from './civs';
import { Building, GameState, Good, TICKS_PER_MONTH, Want, hash, idx } from './types';
import { spawn } from './walkers';

/** Favour lost each year a town has yet to win, and again for a year that ends in debt. */
export const FAVOUR_YEARLY = 2;
export const FAVOUR_DEBT = 5;
/** Months to send what is asked, and to send it late. */
export const REQUEST_MONTHS = 12;
export const GRACE_MONTHS = 6;
/** Months left at which the player is reminded. */
export const REMIND_MONTHS = 4;
export const REQUEST_REWARD = 10;
export const REQUEST_LATE_REWARD = 5;
export const REQUEST_MISSED = 5;
export const REQUEST_IGNORED = 10;
/** Smaller places are left alone. */
export const REQUEST_MIN_POP = 40;
export const DISPLEASED_AT = 20;
/** At this favour or less his warriors set out, arriving this many months later. */
export const WRATH_AT = 10;
export const WRATH_MONTHS = 12;
export const WARBAND_BEATEN = 10;
/** Warriors in the first band he sends, and how many more each time after. */
const WARBAND = 6;
const WARBAND_MORE = 4;

const months = (n: number): number => TICKS_PER_MONTH * n;

export function shiftFavour(s: GameState, by: number): void {
  const had = s.favour;
  s.favour = Math.max(0, Math.min(100, s.favour + by));
  if (had > DISPLEASED_AT && s.favour <= DISPLEASED_AT) tell(s, 'displeased');
}

/** How much of what is asked the town has to send. */
export function holding(s: GameState, want: Want): number {
  if (want === 'money') return Math.max(0, Math.floor(s.funds));
  if (want !== 'food') return Math.floor(townStock(s, want));
  return Math.floor(s.buildings.reduce((n, b) => (b.kind === 'granary' ? n + b.food : n), 0));
}

/** The way out of a building for a cart: the road it touches, and the road to the edge of the map. Null when there is none. */
function wayOut(s: GameState, from: Building): { road: number; path: number[] } | null {
  const road = roadNextTo(s, from);
  const path = road === null ? null : roadPath(s, road, idx(s.entry.x, s.entry.y));
  return road !== null && path?.length ? { road, path } : null;
}

/** Whether a cart could set out from this building for the edge of the map. */
export const canLeave = (s: GameState, from: Building): boolean => wayOut(s, from) !== null;

const keeps = (want: Want, b: Building): boolean =>
  want === 'money' ? b.kind === 'curia' || b.kind === 'forum' : want === 'food' ? b.kind === 'granary' : b.kind === 'warehouse' || b.kind === 'tradepost' || b.kind === 'dock';

/** How much of a good lies in stores a cart can leave; this is all that can be sent. */
export function leavingStock(s: GameState, good: Good): number {
  let n = 0;
  for (const b of s.buildings) if (keeps(good, b) && canLeave(s, b)) n += b.goods[good] ?? 0;
  return n;
}

/** How much of what is asked can actually go out: stock in stores with a road to the edge, food likewise, money if its hall can send a cart. */
export function sendable(s: GameState, want: Want): number {
  if (want === 'money') {
    const halls = s.buildings.filter((b) => keeps('money', b));
    return halls.length && !halls.some((h) => canLeave(s, h)) ? 0 : holding(s, 'money');
  }
  if (want !== 'food') return Math.floor(leavingStock(s, want));
  return Math.floor(s.buildings.reduce((n, b) => (keeps('food', b) && canLeave(s, b) ? n + b.food : n), 0));
}

export const canSend = (s: GameState): boolean => !!s.request && sendable(s, s.request.want) >= s.request.amount;

/** The town holds enough of what is asked, but no road leads from it to the edge of the map, so it cannot be sent. */
export const noRoad = (s: GameState): boolean => !!s.request && holding(s, s.request.want) >= s.request.amount && !canSend(s);

/** A cart setting out from a building for the edge of the map; the caller has seen that there is a road all the way. */
export function convoy(s: GameState, from: Building, good: Good | undefined, load: number): void {
  const way = wayOut(s, from);
  if (way) spawn(s, 'envoy', from, way.road, { path: way.path, cargo: load, good, returning: true });
}

export function sendRequest(s: GameState): boolean {
  const r = s.request;
  if (!r || !canSend(s)) return false;
  if (r.want === 'money') {
    s.funds -= r.amount;
    book(s, 'requests', r.amount);
    const hall = s.buildings.find((b) => keeps('money', b) && canLeave(s, b));
    if (hall) convoy(s, hall, undefined, r.amount);
  } else {
    const want = r.want;
    let left = r.amount;
    for (const b of s.buildings) {
      if (left <= 0) break;
      if (!keeps(want, b) || !canLeave(s, b)) continue;
      const had = want === 'food' ? b.food : (b.goods[want] ?? 0);
      const take = Math.min(had, left);
      if (take <= 0) continue;
      if (want === 'food') b.food -= take;
      else b.goods[want] = had - take;
      left -= take;
      convoy(s, b, want === 'food' ? undefined : want, take);
    }
  }
  shiftFavour(s, r.late ? REQUEST_LATE_REWARD : REQUEST_REWARD);
  close(s);
  tell(s, 'requestSent');
  return true;
}

function close(s: GameState): void {
  s.request = null;
  s.nextRequest = s.tick + months(levelOf(s).requests.every);
}

/** What he asks for next: something the town makes or holds, food if it has a granary, or money. */
function ask(s: GameState): void {
  const made = goodsOf(s).filter((g) => townStock(s, g) > 0 || s.buildings.some((b) => makesIn(s.civ, b.kind) === g));
  const food = s.buildings.some((b) => b.kind === 'granary') && s.buildings.some((b) => makesIn(s.civ, b.kind) === 'food');
  const pool: Want[] = [...made, ...(food ? (['food'] as const) : []), 'money'];
  const want = pool[Math.floor(hash(s.requests, levelOf(s).step, 41) * pool.length)];
  // each request is a little larger than the last, up to a point
  const size = Math.min(3, s.requests);
  const share = DIFFICULTIES[s.difficulty].ask;
  const amount =
    want === 'money' ? Math.round((200 + 100 * size) * share)
    : want === 'food' ? Math.round((4 + 2 * size) * share) * 100
    : Math.round((2 + size) * share) * 8;
  s.request = { want, amount, due: s.tick + months(REQUEST_MONTHS), late: false };
  s.requests++;
  tell(s, 'request');
}

function stepRequest(s: GameState): void {
  const r = s.request;
  if (!r) {
    if (s.tick < s.nextRequest) return;
    if (population(s) >= REQUEST_MIN_POP) ask(s);
    else s.nextRequest = s.tick + months(1);
  } else if (s.tick >= r.due) {
    if (!r.late) {
      r.late = true;
      r.due = s.tick + months(GRACE_MONTHS);
      shiftFavour(s, -REQUEST_MISSED);
      tell(s, 'requestLate');
    } else {
      shiftFavour(s, -REQUEST_IGNORED);
      close(s);
      tell(s, 'requestLost');
    }
  } else if (!r.late && r.due - s.tick === months(REMIND_MONTHS)) tell(s, 'requestSoon');
}

/** Very low favour starts a countdown to warriors at the gates; mending it calls them off. */
function stepWrath(s: GameState): void {
  if (s.favour > WRATH_AT) {
    if (!s.anger) return;
    s.anger = 0;
    tell(s, 'calmed');
  } else if (!s.anger) {
    if (!population(s)) return;
    s.anger = s.tick + months(WRATH_MONTHS);
    tell(s, 'wrath');
  } else if (s.tick >= s.anger) {
    const n = Math.max(1, Math.round((WARBAND + WARBAND_MORE * Math.min(3, s.warbands)) * DIFFICULTIES[s.difficulty].raiders));
    s.anger = 0;
    s.warbands++;
    s.warband = spawnRaid(s, n, true);
  }
}

export function stepFavour(s: GameState): void {
  if (s.tick % months(12) === 0) {
    if (!s.wonOnce) shiftFavour(s, -FAVOUR_YEARLY);
    if (s.funds < 0) shiftFavour(s, -FAVOUR_DEBT);
  }
  stepRequest(s);
  stepWrath(s);
}
