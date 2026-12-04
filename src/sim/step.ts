import { population, stepFire, stepMoney, stepServices, stepStaffing } from './economy';
import { attractive, houseCapacity, needs, stepHouses, stepImmigration } from './houses';
import { stepWalkers } from './walkers';
import { DAYS_PER_MONTH, GameState, KINDS, TICKS_PER_DAY, TICKS_PER_MONTH } from './types';
import { WORKER_SHARE } from './economy';

export { population };

/** Advance the simulation by exactly one tick. Does nothing once the game is won or lost. */
export function step(s: GameState): void {
  if (s.status !== 'playing') return;
  s.tick++;
  if (s.tick % 10 === 0) stepStaffing(s);
  stepImmigration(s);
  stepServices(s);
  stepWalkers(s);
  stepHouses(s);
  stepFire(s);
  stepMoney(s);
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
  needs: { water: number; food: number; shrine: number; road: number };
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
    hungry: !attractive(s),
    needs: { water: 0, food: 0, shrine: 0, road: 0 },
  };
  r.workers = Math.floor(r.pop * WORKER_SHARE);
  for (const b of s.buildings) {
    r.jobs += KINDS[b.kind].workers;
    if (b.staffed) r.wages += KINDS[b.kind].wage;
    if (b.kind === 'granary' || b.kind === 'market') r.foodStored += b.food;
    if (b.kind !== 'house') continue;
    r.housingFree += houseCapacity(b) - b.pop;
    const n = needs(s, b);
    if (!n.road) r.needs.road++;
    if (b.level < 1) continue;
    if (!n.water) r.needs.water++;
    if (!n.food) r.needs.food++;
    if (!n.shrine) r.needs.shrine++;
  }
  r.foodStored = Math.round(r.foodStored);
  return r;
}
