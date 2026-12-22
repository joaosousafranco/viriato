import { book } from './ledger';
import { buildingAt } from './build';
import { distanceTo } from './paths';
import { SHRINE_TICKS } from './walkers';
import { GameState, Building, Good, Kind, Stage, Stock, TICKS_PER_MONTH, WORKS, isWorkKind } from './types';

/** The stage a great work is at, if it is still going up: the next to be built, or the one under way. */
export function stageOf(b: Building): Stage | null {
  if (!b.build || !isWorkKind(b.kind)) return null;
  return WORKS[b.kind][b.build.stage] ?? null;
}

/** Each good the stage needs, what has arrived for it and what is yet to come. */
export function stageNeeds(b: Building): { good: Good; have: number; need: number }[] {
  const stage = stageOf(b);
  if (!stage || !b.build) return [];
  return (Object.entries(stage.goods) as [Good, number][]).map(([good, need]) => ({ good, need, have: Math.min(need, b.build!.got[good] ?? 0) }));
}

/** Goods still to be carried to the work: what the stage needs less what has arrived and what a porter is bringing. */
export function stillToFetch(s: GameState, b: Building, good: Good): number {
  const need = stageNeeds(b).find((n) => n.good === good);
  if (!need) return 0;
  const onTheWay = s.walkers.reduce((n, w) => (w.home === b.id && w.role === 'porter' && w.good === good ? n + (w.returning ? w.cargo : 8) : n), 0);
  return need.need - need.have - (b.goods[good] ?? 0) - onTheWay;
}

/** Why the next stage cannot begin, or null when it can. */
export function canStartStage(s: GameState, b: Building): 'done' | 'running' | 'funds' | null {
  const stage = stageOf(b);
  if (!stage || !b.build) return 'done';
  if (b.build.started) return 'running';
  return s.funds < stage.money ? 'funds' : null;
}

/** Pay for the next stage and put the crew to it. */
export function startStage(s: GameState, b: Building): boolean {
  if (canStartStage(s, b)) return false;
  const stage = stageOf(b)!;
  s.funds -= stage.money;
  book(s, 'building', stage.money);
  b.build!.started = true;
  b.build!.worked = 0;
  b.build!.got = {};
  return true;
}

/** What a finished stage turns the work into; returns whether the whole work is done. */
function complete(b: Building): boolean {
  const build = b.build!;
  // goods carried beyond what the stage asked for stay in the yard for the next one
  build.stage++;
  build.started = false;
  build.worked = 0;
  build.got = {};
  if (build.stage < 4) return false;
  delete b.build;
  return true;
}

/** How far a finished Great Theatre's plays reach, in tiles: well beyond any actors' round. */
export const THEATRE_REACH = 12;
/** How far the feasts of a finished Jarl's Hall reach: a little less than the theatre's plays. */
export const HALL_REACH = 10;
const ENTERTAINS: Partial<Record<Kind, number>> = { greattheatre: THEATRE_REACH, jarlshall: HALL_REACH };

/** A finished, crewed Great Theatre or Jarl's Hall keeps every lived-in house in reach entertained. */
function entertain(s: GameState): void {
  if (s.tick % 20 !== 0) return;
  for (const t of s.buildings) {
    const reach = ENTERTAINS[t.kind];
    if (!reach || t.build || !t.staffed) continue;
    for (const h of s.buildings) if (h.kind === 'house' && h.level >= 1 && distanceTo(t, h.x, h.y) <= reach) h.fun = Math.max(h.fun, SHRINE_TICKS);
  }
}

/** Every tick: take in the goods the porters bring, put the crew's time into the stage, and finish it when all is in. */
export function stepWorks(s: GameState): void {
  entertain(s);
  for (const b of s.buildings) {
    const stage = stageOf(b);
    if (!stage || !b.build?.started) continue;
    const got: Stock = b.build.got;
    for (const [good, need] of Object.entries(stage.goods) as [Good, number][]) {
      const take = Math.min(b.goods[good] ?? 0, need - (got[good] ?? 0));
      if (take <= 0) continue;
      got[good] = (got[good] ?? 0) + take;
      b.goods[good] = (b.goods[good] ?? 0) - take;
    }
    if (b.staffed) b.build.worked += Math.min(1, b.workers / stage.crew);
    const goodsIn = (Object.entries(stage.goods) as [Good, number][]).every(([good, need]) => (got[good] ?? 0) >= need);
    if (goodsIn && b.build.worked >= stage.months * TICKS_PER_MONTH) {
      const done = complete(b);
      // a finished stage is never dropped for want of room: the oldest line makes way
      while (s.news.length >= 12) s.news.shift();
      s.news.push(done ? 'workDone' : 'stageDone');
    }
  }
}

/** What pulling down these tiles would throw away: a work part built, a finished one, or no work at all. */
export function lossAt(s: GameState, tiles: { x: number; y: number }[]): 'part' | 'finished' | null {
  const work = tiles.map((p) => buildingAt(s, p.x, p.y)).find((b) => b && isWorkKind(b.kind));
  return work ? (work.build ? 'part' : 'finished') : null;
}
