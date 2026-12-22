import { describe, expect, it } from 'vitest';
import { canStartStage, stageNeeds, startStage, stepWorks } from '../../src/sim/works';
import { WORKS, TICKS_PER_MONTH, GameState, Building, WorkKind } from '../../src/sim/types';
import { beside, run, settled, town } from './helpers';

/** A settled, well-off town with a work beside the road and a warehouse holding `goods`. */
function site(kind: WorkKind, goods: Building['goods'] = { timber: 400, clay: 400, ore: 400 }): { s: GameState; w: Building; store: Building } {
  const s = town();
  s.funds = 1e5;
  settled(s, 30, 7);
  const store = beside(s, 'warehouse', 9);
  store.goods = { ...goods };
  const w = beside(s, kind, 20);
  run(s, 20);
  return { s, w, store };
}

const months = (n: number): number => n * TICKS_PER_MONTH;

describe('starting a stage (W-1)', () => {
  it('pays the stage money when it starts and books it as building', () => {
    const { s, w } = site('cryptoporticus');
    const before = s.funds;
    const paid = s.ledger.now.building;
    expect(canStartStage(s, w)).toBeNull();
    expect(startStage(s, w)).toBe(true);
    expect(s.funds).toBe(before - WORKS.cryptoporticus[0].money);
    expect(s.ledger.now.building - paid).toBe(WORKS.cryptoporticus[0].money);
    expect(w.build!.started).toBe(true);
  });

  it('is refused for want of money, and nothing is begun', () => {
    const { s, w } = site('cryptoporticus');
    s.funds = WORKS.cryptoporticus[0].money - 1;
    expect(canStartStage(s, w)).toBe('funds');
    expect(startStage(s, w)).toBe(false);
    expect(w.build!.started).toBe(false);
    expect(s.funds).toBe(WORKS.cryptoporticus[0].money - 1);
  });

  it('cannot be started while a stage is running, nor on a finished work', () => {
    const { s, w } = site('cryptoporticus');
    startStage(s, w);
    expect(canStartStage(s, w)).toBe('running');
    expect(startStage(s, w)).toBe(false);
    delete w.build;
    expect(canStartStage(s, w)).toBe('done');
  });

  it('a started stage is crewed and its crew paid; a stage not started is neither', () => {
    const { s, w } = site('cryptoporticus');
    run(s, 20);
    expect(w.staffed).toBe(false);
    startStage(s, w);
    run(s, 20);
    expect(w.staffed).toBe(true);
    expect(w.workers).toBeGreaterThan(0);
  });
});

describe('a stage completes (W-1, W-2)', () => {
  it('goods are carried from the warehouse, and the stage completes when they are in and its time has passed', () => {
    const { s, w, store } = site('cryptoporticus');
    startStage(s, w);
    const stage = WORKS.cryptoporticus[0];
    run(s, months(stage.months) - 50);
    expect(w.build!.stage).toBe(0); // its time is not up
    run(s, months(1));
    expect(w.build!.stage).toBe(1);
    expect(w.build!.started).toBe(false);
    expect(w.build!.got).toEqual({});
    // the goods left the warehouse, none were made out of nothing
    expect(400 - (store.goods.timber ?? 0) - (w.goods.timber ?? 0)).toBeGreaterThanOrEqual(stage.goods.timber!);
  });

  it('with 10 timber short, it does not complete however long the build time is left to pass, and the card data shows what is missing', () => {
    const stage = WORKS.cryptoporticus[0];
    const { s, w } = site('cryptoporticus', { timber: stage.goods.timber! - 10, clay: 400, ore: 400 });
    startStage(s, w);
    run(s, months(stage.months * 3));
    expect(w.build!.stage).toBe(0);
    expect(w.build!.started).toBe(true);
    const timber = stageNeeds(w).find((n) => n.good === 'timber')!;
    expect(timber.need - timber.have).toBe(10);
    expect(stageNeeds(w).find((n) => n.good === 'clay')!.have).toBe(stage.goods.clay);
  });

  it('the stage after the last leaves a finished work: no build record', () => {
    const { s, w } = site('cryptoporticus');
    for (let i = 0; i < 4; i++) {
      s.funds = 1e5;
      expect(startStage(s, w), `stage ${i + 1}`).toBe(true);
      run(s, months(WORKS.cryptoporticus[i].months * 3), () => w.build === undefined || !w.build.started);
    }
    expect(w.build).toBeUndefined();
  });

  it('too few workers slow the work in proportion to the crew the stage asks for', () => {
    const { s, w } = site('cryptoporticus');
    startStage(s, w);
    const crew = WORKS.cryptoporticus[0].crew;
    w.staffed = true;
    w.workers = crew / 2;
    stepWorks(s);
    expect(w.build!.worked).toBeCloseTo(0.5);
    w.workers = crew * 2;
    stepWorks(s);
    expect(w.build!.worked).toBeCloseTo(1.5); // more than a full crew adds no speed
  });

  it('time passes only while someone is working', () => {
    const { s, w } = site('cryptoporticus');
    startStage(s, w);
    w.staffed = false;
    w.workers = 0;
    stepWorks(s);
    expect(w.build!.worked).toBe(0);
  });
});
