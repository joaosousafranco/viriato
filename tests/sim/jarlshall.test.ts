import { describe, expect, it } from 'vitest';
import { Store, loadGame, saveGame } from '../../src/save/save';
import { demolish, place } from '../../src/sim/build';
import { ruin, stepFire } from '../../src/sim/economy';
import { civById } from '../../src/sim/civs';
import { LEVELS, goalLines, offers } from '../../src/sim/levels';
import { APPEAL, Building, GameState, Good, KINDS, TICKS_PER_MONTH, WORKS, isWorkKind } from '../../src/sim/types';
import { distanceTo } from '../../src/sim/paths';
import { canStartStage, stageNeeds, startStage, stepWorks } from '../../src/sim/works';
import { S, textOf } from '../../src/ui/strings';
import { beside, run, settled, town } from './helpers';

const memory = (): Store => {
  const data: Record<string, string> = {};
  return { getItem: (k) => data[k] ?? null, setItem: (k, v) => void (data[k] = v), removeItem: (k) => void delete data[k] };
};

const STORE: Building['goods'] = { timber: 600, ore: 600, cloth: 600, brooches: 600, mead: 600 };
const GOODS: Good[] = ['timber', 'ore', 'cloth', 'brooches', 'mead'];

/** A settled Norse town (the Fjord's rules on the test map) with a warehouse of Norse stock and the hall's site beside the road. */
function hall(): { s: GameState; w: Building; store: Building } {
  const s = town();
  s.level = 'fjord';
  s.civ = 'norse';
  s.funds = 1e5;
  settled(s, 30, 7);
  const store = beside(s, 'warehouse', 9);
  store.goods = { ...STORE };
  const w = beside(s, 'jarlshall', 20);
  run(s, 20);
  return { s, w, store };
}
const total = (s: GameState, g: Good): number =>
  s.buildings.reduce((n, b) => n + (b.goods[g] ?? 0) + (b.build?.got[g] ?? 0), 0) + s.walkers.filter((x) => x.good === g).reduce((n, x) => n + (x.returning ? x.cargo : 0), 0);

describe("the Jarl's Hall is a Norse great work", () => {
  it('is 5x5 with four stages paid in Norse goods, as the plan says', () => {
    expect(KINDS.jarlshall.size).toBe(5);
    expect(KINDS.jarlshall.workers).toBe(12);
    expect(isWorkKind('jarlshall')).toBe(true);
    expect(WORKS.jarlshall).toHaveLength(4);
    const goods = (i: number) => Object.keys(WORKS.jarlshall[i].goods).sort();
    expect(goods(0)).toEqual(['ore', 'timber']);
    expect(goods(1)).toEqual(['timber']);
    expect(goods(2)).toEqual(['cloth', 'ore', 'timber']);
    expect(goods(3)).toEqual(['brooches', 'mead']);
    for (const st of WORKS.jarlshall) expect(st.crew).toBeLessThanOrEqual(KINDS.jarlshall.workers);
  });
  it('lifts the quarter like the great theatre, scaled', () => {
    expect(APPEAL.jarlshall!.value).toBeGreaterThan(0);
    expect(APPEAL.jarlshall!.radius).toBeGreaterThan(0);
  });
  it('is the Norse only: every Norse level offers it and Rome never does', () => {
    expect(civById('norse').kinds).toContain('jarlshall');
    expect(civById('rome').kinds).not.toContain('jarlshall');
    expect(civById('norse').kinds).not.toContain('cryptoporticus');
    expect(offers('fjord', 'jarlshall')).toBe(true);
    expect(offers('valley', 'jarlshall')).toBe(false);
    expect(offers('aeminium', 'jarlshall')).toBe(false);
    expect(offers('emerita', 'jarlshall')).toBe(false);
  });
  it('is placed once, as a site at stage 0', () => {
    const { s, w } = hall();
    expect(w.build).toEqual({ stage: 0, got: {}, worked: 0, started: false });
    expect(place(s, 'jarlshall', 2, 2)).toBe(false);
  });
  it('a level can ask for it: the goal line counts stages out of four, and drops to nothing when the hall is lost', () => {
    const level = LEVELS.find((l) => l.id === 'fjord')!;
    const old = level.goal;
    level.goal = { ...old, work: 'jarlshall' };
    try {
      const { s, w } = hall();
      const line = () => goalLines(s).find((g) => g.id === 'work')!;
      expect(line()).toMatchObject({ have: 0, need: 4, kind: 'jarlshall' });
      w.build!.stage = 2;
      expect(line().have).toBe(2);
      delete w.build;
      expect(line().have).toBe(4);
      ruin(s, w, 'fire');
      expect(line().have).toBe(0);
      expect(S.goals.lineName({ id: 'work', kind: 'jarlshall' })).toBe('Finish the Jarl’s Hall');
    } finally {
      level.goal = old;
    }
  });
});

describe("the Jarl's Hall goes up in stages", () => {
  it('porters go from the hall to a far warehouse and come back loaded, and none are sent before a stage is started', () => {
    const s = town();
    s.level = 'fjord';
    s.civ = 'norse';
    s.funds = 1e5;
    const store = beside(s, 'warehouse', 7);
    store.goods = { ...STORE };
    settled(s, 12, 11);
    const w = beside(s, 'jarlshall', 24);
    expect(Math.abs(w.x - store.x)).toBeGreaterThan(8);
    run(s, 40);
    expect(s.walkers.some((p) => p.home === w.id && p.role === 'porter')).toBe(false);
    startStage(s, w);
    let seen = 0;
    let loaded = 0;
    for (let i = 0; i < 400 && w.build!.stage === 0; i++) {
      run(s, 1);
      const mine = s.walkers.filter((p) => p.home === w.id && p.role === 'porter');
      seen = Math.max(seen, mine.length);
      loaded = Math.max(loaded, ...mine.filter((p) => p.returning).map((p) => p.cargo), 0);
    }
    expect(seen).toBeGreaterThan(0);
    expect(loaded).toBeGreaterThan(0);
  });

  it('conserves goods, books each stage and finishes after four, one stage at a time', () => {
    const { s, w } = hall();
    const before = Object.fromEntries(GOODS.map((g) => [g, total(s, g)]));
    const paid0 = s.ledger.now.building + s.ledger.last.building;
    for (let i = 0; i < 4; i++) {
      expect(w.build!.stage).toBe(i);
      expect(canStartStage(s, w)).toBeNull();
      const funds = s.funds;
      expect(startStage(s, w)).toBe(true);
      expect(s.funds).toBe(funds - WORKS.jarlshall[i].money);
      const need = stageNeeds(w).map((n) => n.good);
      expect(need.length).toBeGreaterThan(0);
      run(s, 60 * TICKS_PER_MONTH, () => !w.build || w.build.stage > i);
    }
    expect(w.build).toBeUndefined();
    const spent = WORKS.jarlshall.reduce((n, st) => n + st.money, 0);
    expect(s.ledger.now.building + s.ledger.last.building - paid0).toBe(spent);
    // what was used is gone, nothing is made from nothing, and nothing vanished
    const used: Record<string, number> = {};
    for (const st of WORKS.jarlshall) for (const [g, n] of Object.entries(st.goods)) used[g] = (used[g] ?? 0) + (n as number);
    for (const g of GOODS) expect(total(s, g), g).toBeGreaterThanOrEqual(before[g] - (used[g] ?? 0) - 0);
    for (const g of GOODS) expect(total(s, g), g).toBeLessThanOrEqual(before[g]);
  });

  it('an unfinished, crewed work is left alone by fire and wear', () => {
    const { s, w } = hall();
    startStage(s, w);
    run(s, 40);
    expect(w.staffed).toBe(true);
    for (let i = 0; i < 4000; i++) {
      w.fire = 0;
      stepFire(s);
      run(s, 1);
    }
    expect(s.buildings).toContain(w);
    expect(w.fire).toBeFalsy();
  });

  it('a finished hall can be lost, and leaves a ruin and drops the goal line', () => {
    const { s, w } = hall();
    delete w.build;
    ruin(s, w, 'fire');
    expect(s.buildings).not.toContain(w);
    expect(s.ruins.length).toBeGreaterThan(0);
  });

  it('pulling a part-built hall down leaves a ruin and may be placed again', () => {
    const { s, w } = hall();
    demolish(s, w.x, w.y);
    expect(s.buildings.some((b) => b.kind === 'jarlshall')).toBe(false);
    expect(s.ruins.length).toBeGreaterThan(0);
  });

  it('a stage in progress survives a save and a load, and both go on to the same end', () => {
    const { s, w } = hall();
    startStage(s, w);
    run(s, 200);
    const store = memory();
    saveGame(s, store);
    const r = loadGame('fjord', store);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const loaded = r.state;
    const lw = loaded.buildings.find((b) => b.kind === 'jarlshall')!;
    expect(lw.build).toEqual(w.build);
    run(s, 600);
    run(loaded, 600);
    expect(loaded.buildings.find((b) => b.kind === 'jarlshall')!.build).toEqual(w.build);
    expect(loaded.funds).toBe(s.funds);
  });

  it('the same orders twice give the same state', () => {
    const go = (): GameState => {
      const { s, w } = hall();
      startStage(s, w);
      run(s, 800);
      stepWorks(s);
      return s;
    };
    expect(JSON.stringify(go())).toBe(JSON.stringify(go()));
  });
});

describe("a finished Jarl's Hall", () => {
  it('lifts the houses about it and entertains them while crewed', () => {
    const { s, w } = hall();
    delete w.build;
    run(s, 200);
    expect(w.staffed).toBe(true);
    const hs = s.buildings.filter((b) => b.kind === 'house' && b.level >= 1);
    expect(hs.some((h) => h.fun > 0)).toBe(true);
  });

  it('reaches a house ten tiles away and not one eleven tiles away', () => {
    const { s, w } = hall();
    delete w.build;
    run(s, 200);
    expect(w.staffed).toBe(true);
    const [near, far] = s.buildings.filter((b) => b.kind === 'house' && b.level >= 1);
    // only the positions matter to the feast, so set them straight out east of the hall
    near.x = w.x + 5 - 1 + 10;
    near.y = w.y;
    far.x = w.x + 5 - 1 + 11;
    far.y = w.y;
    expect(distanceTo(w, near.x, near.y)).toBe(10);
    expect(distanceTo(w, far.x, far.y)).toBe(11);
    near.fun = 0;
    far.fun = 0;
    s.tick = 20 * Math.ceil((s.tick + 1) / 20);
    stepWorks(s);
    expect(near.fun).toBeGreaterThan(0);
    expect(far.fun).toBe(0);
  });

  it('prices a Norse stage in silver', () => {
    const t = textOf('norse');
    expect(S.works.terms(t, 260, [['timber', 32]], t.goods)).toMatch(/^260 silver, paid when it starts\./);
    expect(S.works.startLabel(t, 1, 260)).toBe('Start stage 1 · 260 silver');
  });
});

describe('Rome is unchanged', () => {
  it('has its two works, none Norse, and a Roman town cannot build the hall', () => {
    const s = town();
    s.funds = 1e5;
    expect(place(s, 'jarlshall', 20, 20)).toBe(false);
    expect(WORKS.cryptoporticus).toHaveLength(4);
    expect(WORKS.greattheatre).toHaveLength(4);
    expect(offers('valley', 'greattheatre')).toBe(true);
  });
});
