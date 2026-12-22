import { describe, expect, it } from 'vitest';
import { appealScan } from '../../src/sim/houses';
import { cultureNow, CRYPTO_CULTURE } from '../../src/sim/ratings';
import { S, textOf } from '../../src/ui/strings';
import { stepStaffing, workerShare } from '../../src/sim/economy';
import { lossAt, startStage } from '../../src/sim/works';
import { step } from '../../src/sim/step';
import { APPEAL, Building, GameState, KINDS, T, idx } from '../../src/sim/types';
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

describe('what a finished work gives without a crew, and what it does not', () => {
  it('its appeal belongs to the building and lifts the quarter with no crew; its culture needs the crew', () => {
    const s = town();
    s.funds = 1e5;
    const [h] = houses(s, 1);
    h.pop = 10;
    const w = beside(s, 'cryptoporticus', 7);
    delete w.build;
    w.staffed = false;
    w.workers = 0;
    expect(appealScan(s, h)).toBe(APPEAL.cryptoporticus!.value);
    const bare = cultureNow(s);
    w.staffed = true;
    expect(cultureNow(s)).toBe(Math.min(100, bare + CRYPTO_CULTURE));
  });
});

describe('the card sentences of a work', () => {
  it('are built in strings: the shortfall, the terms and the start label', () => {
    expect(S.works.missing([{ good: 'ore', n: 8 }, { good: 'clay', n: 4 }], textOf('rome').goods)).toBe('Waiting for 8 iron ore, 4 clay. Fill a warehouse with it, or trade for it.');
    expect(S.works.terms(textOf('rome'), 100, [['timber', 16], ['clay', 16]], textOf('rome').goods)).toBe('100 denarii, paid when it starts. Timber 16, Clay 16.');
    expect(S.works.startLabel(textOf('rome'), 2, 150)).toBe('Start stage 2 · 150 denarii');
    expect(S.works.noCrew(true)).toContain('goods');
    expect(S.works.noCrew(false)).not.toContain('goods');
  });
});

describe('what pulling a drag down would lose', () => {
  it('names a work part built, a finished one, or nothing; any tile of the work counts', () => {
    const s = town();
    s.funds = 1e5;
    const w = beside(s, 'cryptoporticus', 7);
    const house = beside(s, 'house', 12);
    expect(lossAt(s, [{ x: house.x, y: house.y }])).toBeNull();
    expect(lossAt(s, [])).toBeNull();
    expect(lossAt(s, [{ x: house.x, y: house.y }, { x: w.x + 2, y: w.y + 2 }])).toBe('part');
    delete w.build;
    expect(lossAt(s, [{ x: w.x, y: w.y }])).toBe('finished');
  });
});
