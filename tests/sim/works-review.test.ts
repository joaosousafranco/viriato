import { describe, expect, it } from 'vitest';
import { stepStaffing, workerShare } from '../../src/sim/economy';
import { startStage } from '../../src/sim/works';
import { step } from '../../src/sim/step';
import { Building, GameState, KINDS, T, idx } from '../../src/sim/types';
import { beside, houses, meetAllNeeds, run, town } from './helpers';

/** Lived-in houses (kept up for the whole test) holding exactly `n` workers at the town's wage step. */
function labour(s: GameState, n: number): void {
  for (let left = Math.ceil(n / workerShare(s)); left > 0; ) {
    const [h] = houses(s, 1);
    [h.level, h.pop, h.food] = [3, Math.min(left, 15), 1e4];
    meetAllNeeds(h);
    left -= h.pop;
  }
  s.wonOnce = true;
}

/** The valley's road with woods and rock along its north side, so a timber yard and a mine can stand. */
function yards(): GameState {
  const s = town();
  for (let x = 7; x <= 30; x++) s.tiles[idx(x, 26)] = x < 19 ? T.forest : T.rock;
  s.funds = 1e5;
  return s;
}

const crewOf = (b: Building): number => b.workers;

describe('a great work with no crew still has its goods fetched', () => {
  it('sends porters for a started stage while no builders can be found, and takes in what they bring', () => {
    const s = town();
    s.funds = 1e5;
    const store = beside(s, 'warehouse', 9);
    store.goods = { timber: 400, clay: 400 };
    const w = beside(s, 'cryptoporticus', 20);
    run(s, 5);
    expect(startStage(s, w)).toBe(true);
    run(s, 400);
    expect(w.staffed).toBe(false);
    const got = (w.build!.got.timber ?? 0) + (w.build!.got.clay ?? 0);
    expect(got).toBeGreaterThan(0);
    // and, with no crew, no time has been put into the stage
    expect(w.build!.worked).toBe(0);
  });
});

describe('who gets the builders first when labour is short', () => {
  it('a stage under way takes what is left after the claypit, the lumberyard and the mine', () => {
    const s = yards();
    const work = beside(s, 'cryptoporticus', 7);
    const clay = beside(s, 'claypit', 7);
    const wood = beside(s, 'lumberyard', 7);
    const mine = beside(s, 'mine', 7);
    startStage(s, work);
    labour(s, KINDS.claypit.workers + KINDS.lumberyard.workers + KINDS.mine.workers + 1);
    stepStaffing(s);
    expect([clay, wood, mine].map(crewOf)).toEqual([KINDS.claypit.workers, KINDS.lumberyard.workers, KINDS.mine.workers]);
    expect(work.workers).toBe(1);
  });

  it('a finished work, whose crew only gives plays, comes after the baths, the clinic and the school', () => {
    const s = town();
    s.funds = 1e5;
    const theatre = beside(s, 'greattheatre', 7);
    delete theatre.build;
    const baths = beside(s, 'baths', 7);
    const clinic = beside(s, 'clinic', 7);
    const school = beside(s, 'school', 7);
    labour(s, KINDS.baths.workers + KINDS.clinic.workers + KINDS.school.workers + 1);
    stepStaffing(s);
    expect([baths, clinic, school].map(crewOf)).toEqual([KINDS.baths.workers, KINDS.clinic.workers, KINDS.school.workers]);
    expect(theatre.workers).toBe(1);
  });

  it('a labour-short town still finishes a stage: the work cannot starve the yards that feed it', () => {
    const s = yards();
    const work = beside(s, 'cryptoporticus', 7);
    beside(s, 'claypit', 7);
    beside(s, 'lumberyard', 7);
    beside(s, 'warehouse', 7);
    labour(s, KINDS.claypit.workers + KINDS.lumberyard.workers + 1);
    s.funds = 1e5;
    startStage(s, work);
    for (let t = 0; t < 12 * 40 * 20 && work.build!.stage === 0; t++) step(s);
    expect(work.build!.stage).toBeGreaterThan(0);
  });
});
