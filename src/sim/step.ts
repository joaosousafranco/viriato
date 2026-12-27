import { population, stepFire, stepMoney, stepServices, stepStaffing } from './economy';
import { levelNeeds, Service, wellFed, houseCapacity, needs, stepHouses, stepImmigration } from './houses';

const GOODS_NEEDED: Service[] = [...HOUSE_SLOTS];
import { rollLedger } from './ledger';
import { stepDefence } from './defence';
import { stepUnlocks } from './availability';
import { stepTroops } from './troops';
import { stepHillforts } from './hillforts';
import { stepRaces } from './races';
import { stepFavour } from './favour';
import { stepMarket } from './market';
import { stepGods } from './gods';
import { stepLeaving } from './mood';
import { stepPurse } from './purse';
import { stepRatings } from './ratings';
import { stepSickness } from './sickness';
import { stepSlavery } from './slavery';
import { stepShips } from './ships';
import { stepVoyages } from './voyages';
import { stepWalkers } from './walkers';
import { stepWorks } from './works';
import { DAYS_PER_MONTH, GameState, HOUSE_SLOTS, KINDS, TICKS_PER_DAY, TICKS_PER_MONTH } from './types';
import { Sector, sectorOf, wageBill, workerShare } from './economy';

export { population };

/** Advance the simulation by exactly one tick. Does nothing once the game is won or lost. */
export function step(s: GameState): void {
  if (s.status !== 'playing') return;
  s.tick++;
  rollLedger(s); // the year's first tick already belongs to the new year
  if (s.tick % 10 === 0) stepStaffing(s);
  if (s.tick % 10 === 0) stepUnlocks(s);
  stepImmigration(s);
  stepServices(s);
  stepWorks(s);
  stepWalkers(s);
  stepShips(s);
  stepVoyages(s);
  stepDefence(s);
  stepTroops(s);
  stepHillforts(s);
  stepRaces(s);
  stepHouses(s);
  stepFire(s);
  stepSlavery(s);
  stepSickness(s);
  stepRatings(s);
  stepFavour(s);
  stepPurse(s);
  stepGods(s);
  stepMarket(s);
  stepMoney(s);
  stepLeaving(s);
}

export function date(s: GameState): { day: number; month: number; year: number } {
  return {
    day: (Math.floor(s.tick / TICKS_PER_DAY) % DAYS_PER_MONTH) + 1,
    month: Math.floor(s.tick / TICKS_PER_MONTH) % 12,
    year: Math.floor(s.tick / (TICKS_PER_MONTH * 12)),
  };
}

export interface Report {
  pop: number;
  housingFree: number;
  foodStored: number;
  jobs: number;
  workers: number;
  wages: number;
  taxCollected: number;
  /** Settlers have stopped coming because the town lacks food. */
  hungry: boolean;
  /** People at work, by sector. */
  labour: Record<Sector, number>;
  /** Houses lacking each thing they need to hold their level. */
  needs: { water: number; food: number; shrine: number; road: number; comforts: number; goods: number };
}

export function report(s: GameState): Report {
  const r: Report = {
    pop: population(s),
    housingFree: 0,
    foodStored: 0,
    jobs: 0,
    workers: 0,
    wages: 0,
    taxCollected: s.taxCollected,
    hungry: !wellFed(s),
    needs: { water: 0, food: 0, shrine: 0, road: 0, comforts: 0, goods: 0 },
    labour: { food: 0, industry: 0, city: 0, trade: 0, defence: 0 },
  };
  r.workers = Math.floor(r.pop * workerShare(s));
  for (const b of s.buildings) {
    r.jobs += KINDS[b.kind].workers;
    if (b.staffed) r.wages += wageBill(s, b);
    r.labour[sectorOf(b.kind)] += b.workers ?? 0;
    if (b.kind === 'granary' || b.kind === 'market') r.foodStored += b.food;
    if (b.kind !== 'house') continue;
    r.housingFree += houseCapacity(b) - b.pop;
    const n = needs(s, b);
    if (!n.road) r.needs.road++;
    if (b.level < 1) continue;
    if (!n.water) r.needs.water++;
    if (!n.food) r.needs.food++;
    if (!n.shrine) r.needs.shrine++;
    const held: Service[] = [];
    for (let l = 5; l <= b.level; l++) held.push(...levelNeeds(s.civ, l));
    if (held.some((k) => GOODS_NEEDED.includes(k) && !n[k])) r.needs.goods++;
    if (held.some((k) => !GOODS_NEEDED.includes(k) && !n[k])) r.needs.comforts++;
  }
  r.foodStored = Math.round(r.foodStored);
  return r;
}
