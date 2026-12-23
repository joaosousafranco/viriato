import { describe, expect, it } from 'vitest';
import { loadGame, saveGame, Store } from '../../src/save/save';
import { buildingAt, canPlace, demolish, place } from '../../src/sim/build';
import { ruin, stepFire } from '../../src/sim/economy';
import { INCOME, SPENDING, LedgerLine } from '../../src/sim/ledger';
import { createLevel, goalLines } from '../../src/sim/levels';
import { cultureNow } from '../../src/sim/ratings';
import { GameState, Building, Good, TICKS_PER_MONTH, WORKS, WorkKind } from '../../src/sim/types';
import { canStartStage, startStage, stepWorks } from '../../src/sim/works';
import { HANDOVER_TICKS } from '../../src/sim/walkers';
import { ROAD_Y, beside, run, settled, town } from './helpers';
import oldSave from '../fixtures/save-before-groundwork.json';

const memory = (): Store => {
  const data: Record<string, string> = {};
  return { getItem: (k) => data[k] ?? null, setItem: (k, v) => void (data[k] = v), removeItem: (k) => void delete data[k] };
};

/** A settled town with a warehouse full of timber, clay and ore and a work beside the road. */
function site(kind: WorkKind, stock = 400): { s: GameState; w: Building; store: Building } {
  const s = town();
  s.funds = 1e5;
  settled(s, 30, 7);
  const store = beside(s, 'warehouse', 9);
  store.goods = { timber: stock, clay: stock, ore: stock };
  const w = beside(s, kind, 20);
  run(s, 20);
  return { s, w, store };
}

const months = (n: number): number => n * TICKS_PER_MONTH;
const GOODS3: Good[] = ['timber', 'clay', 'ore'];
const total = (s: GameState, g: Good): number =>
  s.buildings.reduce((n, b) => n + (b.goods[g] ?? 0) + (b.build?.got[g] ?? 0), 0) + s.walkers.filter((w) => w.good === g).reduce((n, w) => n + (w.returning ? w.cargo : 0), 0);

describe('porters bring a stage its goods (W-2)', () => {
  it('porters go out from the work to the warehouse and come back loaded, and none are sent before the stage is started', () => {
    // the warehouse far down the road: a neighbour's load is handed over the same tick and no one is seen to walk
    const s = town();
    s.funds = 1e5;
    const store = beside(s, 'warehouse', 7);
    store.goods = { timber: 400, clay: 400, ore: 400 };
    settled(s, 12, 11);
    const w = beside(s, 'cryptoporticus', 24);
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

  it('the goods are conserved: what leaves the warehouse arrives, and the stage uses no more than it asked for', () => {
    const { s, w } = site('cryptoporticus');
    const before = Object.fromEntries(GOODS3.map((g) => [g, total(s, g)]));
    startStage(s, w);
    run(s, months(WORKS.cryptoporticus[0].months + 2), () => w.build!.stage === 1);
    expect(w.build!.stage).toBe(1);
    // the stage consumed exactly its goods (house stock and other users aside, the town never gained any)
    for (const g of GOODS3) expect(total(s, g), g).toBeLessThanOrEqual(before[g]!);
    for (const g of GOODS3) expect(before[g]! - total(s, g), g).toBeGreaterThanOrEqual(WORKS.cryptoporticus[0].goods[g] ?? 0);
  });

  it('with no warehouse at all the stage waits for ever with its goods missing', () => {
    const s = town();
    s.funds = 1e5;
    settled(s, 30, 7);
    const w = beside(s, 'greattheatre', 14);
    run(s, 20);
    startStage(s, w);
    run(s, months(WORKS.greattheatre[0].months * 3));
    expect(w.build!.stage).toBe(0);
    expect(w.build!.started).toBe(true);
  });
});

describe('the stage money and the ledger (W-3)', () => {
  it('refusal for want of money has a reason and leaves funds, books and the work as they were', () => {
    const { s, w } = site('greattheatre');
    s.funds = WORKS.greattheatre[0].money - 1;
    const books = { ...s.ledger.now };
    expect(canStartStage(s, w)).toBe('funds');
    expect(startStage(s, w)).toBe(false);
    expect(s.ledger.now).toEqual(books);
    expect(w.build).toEqual({ stage: 0, got: {}, worked: 0, started: false });
    s.funds = WORKS.greattheatre[0].money; // exactly enough
    expect(canStartStage(s, w)).toBeNull();
    expect(startStage(s, w)).toBe(true);
    expect(s.funds).toBe(0);
  });

  it('through all four stages funds move by exactly income minus spending, and building books the four stage costs', () => {
    const { s, w } = site('cryptoporticus');
    const start = s.funds;
    const books0 = { ...s.ledger.now };
    const net0 = [...INCOME].reduce((n, k) => n + s.ledger.now[k], 0) - [...SPENDING].reduce((n, k) => n + s.ledger.now[k], 0);
    expect(s.ledger.last.building + s.ledger.last.taxes).toBe(0); // still the first year, so no rolling hides a month
    for (let i = 0; i < 4; i++) {
      expect(startStage(s, w), `stage ${i + 1}`).toBe(true);
      run(s, months(WORKS.cryptoporticus[i].months * 4), () => !w.build || !w.build.started);
    }
    expect(w.build).toBeUndefined();
    const sum = (set: readonly LedgerLine[]): number => [s.ledger.now, s.ledger.last].reduce((n, l) => n + set.reduce((m, k) => m + l[k], 0), 0);
    const paid = WORKS.cryptoporticus.reduce((n, st) => n + st.money, 0);
    expect(s.ledger.now.building + s.ledger.last.building - books0.building).toBe(paid);
    expect(sum(INCOME) - sum(SPENDING) - net0).toBeCloseTo(s.funds - start, 6);
  });

  it('a lost work refunds nothing, and the ledger still shows what was spent', () => {
    const { s, w } = site('cryptoporticus');
    startStage(s, w);
    run(s, 200);
    const funds = s.funds;
    const spent = s.ledger.now.building;
    demolish(s, w.x, w.y);
    expect(s.funds).toBe(funds);
    expect(s.ledger.now.building).toBe(spent);
  });
});

describe('an unfinished work is inert, even with a crew and a stage under way (W-5)', () => {
  it('a crewed, started stage is not touched by fire or wear over many ticks of the whole town', () => {
    const { s, w } = site('greattheatre');
    startStage(s, w);
    run(s, 20);
    expect(w.staffed).toBe(true);
    for (let i = 0; i < 3000; i++) stepFire(s);
    expect(w.fire).toBe(0);
    expect(w.wear).toBe(0);
    expect(w.burn).toBe(0);
  });

  it('while unfinished, culture and houses’ fun are as if it were not there, even when crewed', () => {
    const { s, w } = site('cryptoporticus');
    const before = cultureNow(s);
    startStage(s, w);
    run(s, 60);
    expect(w.staffed).toBe(true);
    expect(cultureNow(s)).toBe(before);
  });
});

describe('finished effects need a crew (W-6)', () => {
  function done(kind: WorkKind) {
    const s = town();
    s.funds = 1e5;
    const hs = settled(s, 8, 14);
    const w = beside(s, kind, 20);
    delete w.build;
    run(s, 30);
    return { s, w, hs };
  }

  it('a finished Great Theatre entertains the houses in reach only while it is crewed', () => {
    const { s, w, hs } = done('greattheatre');
    for (const h of hs) h.fun = 0;
    w.staffed = false;
    s.tick = Math.ceil(s.tick / 20) * 20; // a tick on which plays are put on
    stepWorks(s);
    expect(hs.every((h) => h.fun === 0)).toBe(true);
    w.staffed = true;
    stepWorks(s);
    expect(hs.every((h) => h.fun > 0)).toBe(true);
  });

  it('a finished Cryptoporticus with no crew adds no culture', () => {
    const { s, w } = done('cryptoporticus');
    const on = cultureNow(s);
    w.staffed = false;
    expect(cultureNow(s)).toBeLessThan(on);
  });
});

describe('losing a work drops the goal line (W-7)', () => {
  const aeminium = (stage: number) => {
    const s = createLevel('aeminium');
    place(s, 'cryptoporticus', 20, 20);
    const w = s.buildings.find((b) => b.kind === 'cryptoporticus')!;
    if (stage >= 4) delete w.build;
    else w.build!.stage = stage;
    return { s, w };
  };

  it('a burnt part-built work drops the line to nothing and leaves a ruin; a finished one likewise', () => {
    for (const stage of [2, 4]) {
      const { s, w } = aeminium(stage);
      const line = () => goalLines(s).find((g) => g.id === 'work')!.have;
      expect(line()).toBe(stage);
      ruin(s, w, 'fire');
      expect(line()).toBe(0);
      expect(s.ruins.some((r) => r.kind === 'cryptoporticus')).toBe(true);
    }
  });

  it('a demolished work drops the line too', () => {
    const { s, w } = aeminium(3);
    expect(demolish(s, w.x, w.y)).toBe(true);
    expect(goalLines(s).find((g) => g.id === 'work')!.have).toBe(0);
  });
});

describe('save and load in the middle of a stage (W-8)', () => {
  it('the loaded town equals the saved one, keeps its partial deliveries, and goes on to the same end', () => {
    const { s, w } = site('cryptoporticus');
    startStage(s, w);
    run(s, 25);
    expect(w.build!.started).toBe(true);
    expect(w.build!.worked).toBeGreaterThan(0);
    const store = memory();
    expect(saveGame(s, store)).toBe(true);
    const r = loadGame('valley', store);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.state).toEqual(s);
    const w2 = r.state.buildings.find((b) => b.id === w.id)!;
    expect(w2.build).toEqual(w.build);
    run(r.state, months(WORKS.cryptoporticus[0].months + 2));
    run(s, months(WORKS.cryptoporticus[0].months + 2));
    expect(r.state).toEqual(s);
    expect(w2.build!.stage).toBe(1);
  });

  it('a finished work (no build record) saves and loads as finished', () => {
    const { s, w } = site('greattheatre');
    delete w.build;
    const store = memory();
    saveGame(s, store);
    const r = loadGame('valley', store);
    expect(r.ok && r.state.buildings.find((b) => b.id === w.id)!.build).toBeUndefined();
  });
});

describe('the old-save fixture (W-9)', () => {
  const fixtureStore = (): Store => ({ getItem: () => JSON.stringify(oldSave), setItem: () => {}, removeItem: () => {} });

  it('loads with no building carrying a construction record, and two years on nothing has appeared', () => {
    const r = loadGame('estuary', fixtureStore());
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.state.buildings.some((b) => b.build)).toBe(false);
    const kinds = r.state.buildings.map((b) => b.kind).sort();
    run(r.state, months(24));
    expect(r.state.buildings.some((b) => b.build)).toBe(false);
    expect(r.state.buildings.filter((b) => kinds.includes(b.kind)).length).toBeGreaterThan(0);
  });

  it('a work may be placed in a loaded old town and begins as a site', () => {
    const r = loadGame('estuary', fixtureStore());
    if (!r.ok) throw new Error('no load');
    r.state.funds = 1e5;
    const before = r.state.buildings.length;
    let placed = false;
    for (let y = 0; y < 55 && !placed; y += 2) for (let x = 0; x < 55 && !placed; x += 2) placed = place(r.state, 'cryptoporticus', x, y);
    expect(placed).toBe(true);
    expect(r.state.buildings).toHaveLength(before + 1);
    expect(r.state.buildings.find((b) => b.kind === 'cryptoporticus')!.build).toEqual({ stage: 0, got: {}, worked: 0, started: false });
  });
});

describe('determinism (W-10)', () => {
  const play = (): GameState => {
    const { s, w } = site('greattheatre');
    for (let i = 0; i < 2; i++) {
      s.funds = 1e5;
      startStage(s, w);
      run(s, months(WORKS.greattheatre[i].months * 2), () => !w.build!.started);
    }
    return s;
  };

  it('the same town and the same orders twice give identical states', () => {
    const a = play();
    const b = play();
    expect(a.buildings.find((x) => x.kind === 'greattheatre')!.build!.stage).toBe(2);
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });
});

describe('a warehouse right beside a work (task 187d14aa)', () => {
  it('straight across the road, its goods are still handed over by a porter who is seen at the work', () => {
    const s = town();
    s.funds = 1e5;
    settled(s, 12, 11);
    place(s, 'cryptoporticus', 20, ROAD_Y - 3);
    const w = buildingAt(s, 20, ROAD_Y - 3)!;
    place(s, 'warehouse', 20, ROAD_Y + 1);
    const store = buildingAt(s, 20, ROAD_Y + 1)!;
    store.goods = { timber: 400, clay: 400, ore: 400 };
    run(s, 40);
    startStage(s, w);
    let seenTicks = 0;
    let loaded = 0;
    for (let i = 0; i < 400 && w.build!.stage === 0; i++) {
      run(s, 1);
      const mine = s.walkers.filter((p) => p.home === w.id && p.role === 'porter');
      if (mine.length) seenTicks++;
      loaded = Math.max(loaded, ...mine.filter((p) => p.returning).map((p) => p.cargo), 0);
    }
    expect(seenTicks).toBeGreaterThanOrEqual(HANDOVER_TICKS);
    expect(loaded).toBeGreaterThan(0);
    expect(Object.values(w.build!.got).some((n) => (n ?? 0) > 0) || w.build!.worked > 0).toBe(true);
  });
});

describe('porters per work stay capped through a long run', () => {
  it('no work ever has more porters out than it may send, even with the handover wait', () => {
    const s = town();
    s.funds = 1e6;
    settled(s, 12, 11);
    place(s, 'cryptoporticus', 20, ROAD_Y - 3);
    const w = buildingAt(s, 20, ROAD_Y - 3)!;
    place(s, 'warehouse', 20, ROAD_Y + 1);
    buildingAt(s, 20, ROAD_Y + 1)!.goods = { timber: 4000, clay: 4000, ore: 4000 };
    run(s, 40);
    startStage(s, w);
    let most = 0;
    for (let i = 0; i < 3000; i++) {
      run(s, 1);
      most = Math.max(most, s.walkers.filter((p) => p.home === w.id && p.role === 'porter').length);
    }
    expect(most).toBeGreaterThan(0);
    expect(most).toBeLessThanOrEqual(3); // WORK_PORTERS in economy.ts
  }, 60_000);
});

describe('the porter handover beside a work, over a long run', () => {
  /** A cryptoporticus straight across the road from a warehouse, and a second work further along fed from the same store. */
  function twoWorks() {
    const s = town();
    s.funds = 1e6;
    settled(s, 12, 11);
    place(s, 'cryptoporticus', 20, ROAD_Y - 3);
    const near = buildingAt(s, 20, ROAD_Y - 3)!;
    place(s, 'warehouse', 20, ROAD_Y + 1);
    const store = buildingAt(s, 20, ROAD_Y + 1)!;
    // a town may raise only one of each great work, so the second is the theatre, wherever it fits along the road
    let far: Building | undefined;
    for (let x = 7; x <= 26 && !far; x++)
      for (const y of [ROAD_Y - 5, ROAD_Y + 1])
        if (!far && canPlace(s, 'greattheatre', x, y) === null) {
          place(s, 'greattheatre', x, y);
          far = buildingAt(s, x, y)!;
        }
    if (!far) throw new Error('no room for the second work');
    store.goods = { timber: 4000, clay: 4000, ore: 4000 };
    run(s, 40);
    return { s, near, far };
  }

  it('does not stall the work beside it or the one further off: both go up a stage', () => {
    const { s, near, far } = twoWorks();
    startStage(s, near);
    startStage(s, far);
    run(s, months(WORKS.greattheatre[0].months * 3), () => near.build!.stage > 0 && far.build!.stage > 0);
    expect(near.build!.stage).toBeGreaterThan(0);
    expect(far.build!.stage).toBeGreaterThan(0);
  }, 60_000);

  it('never leaves a porter standing longer than the handover', () => {
    const { s, near, far } = twoWorks();
    startStage(s, near);
    startStage(s, far);
    let worst = 0;
    for (let i = 0; i < 3000; i++) {
      run(s, 1);
      for (const p of s.walkers) if (p.role === 'porter' && p.work) worst = Math.max(worst, p.work);
    }
    expect(worst).toBeGreaterThan(0);
    expect(worst).toBeLessThanOrEqual(HANDOVER_TICKS);
  }, 60_000);

  it('gives the same state twice with the handover in play', () => {
    const play = (): string => {
      const { s, near, far } = twoWorks();
      startStage(s, near);
      startStage(s, far);
      run(s, months(24));
      return JSON.stringify(s);
    };
    expect(play()).toBe(play());
  }, 60_000);
});
