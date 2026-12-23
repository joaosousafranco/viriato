import { describe, expect, it, vi } from 'vitest';
import { loadGame, saveGame, Store } from '../../src/save/save';
import { buildingAt, demolish, place } from '../../src/sim/build';
import { ruin, stepFire } from '../../src/sim/economy';
import { INCOME, SPENDING, LedgerLine } from '../../src/sim/ledger';
import { createLevel, goalLines, levelById, levelOf } from '../../src/sim/levels';
import { cultureNow } from '../../src/sim/ratings';
import { GameState, Building, Good, TICKS_PER_MONTH, WORKS, WorkKind } from '../../src/sim/types';
import { canStartStage, startStage, stepWorks } from '../../src/sim/works';
import { HANDOVER_TICKS } from '../../src/sim/walkers';
import { lockOf, menuLock, onOffer, stepUnlocks } from '../../src/sim/availability';
import { canPlace } from '../../src/sim/build';
import { CivId, civById } from '../../src/sim/civs';
import { stepDefence } from '../../src/sim/defence';
import { LEVELS, createValley, offers } from '../../src/sim/levels';
import { partnerById } from '../../src/sim/partners';
import { createSandbox, NORSE_ONLY } from '../../src/sim/sandbox';
import { slotKey } from '../../src/save/save';
import { SICK_FROM_LEVEL } from '../../src/sim/sickness';
import { Kind, KINDS, MAX_FORTS } from '../../src/sim/types';
import { advisorTabs } from '../../src/ui/advisor';
import { S, textOf } from '../../src/ui/strings';
import { ROAD_Y, beside, offerEverything, run, settled, town } from './helpers';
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
    offerEverything(r.state);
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

describe('building availability in Rome (QA)', () => {
  const ROME = LEVELS.filter((l) => l.civ === 'rome');
  const NORSE = LEVELS.filter((l) => l.civ === 'norse');
  const ROMAN_KINDS = civById('rome').kinds as Kind[];
  const REMEDIES: Kind[] = ['prefecture', 'engineer', 'forum', 'wall', 'gate', 'tower'];

  /** The Valley as a new game sees it, with eight lived-in houses and every step still to open. */
  const closedValley = (): GameState => {
    const s = town();
    settled(s, 8);
    s.opened = [];
    s.archesEarned = 0;
    s.funds = 1e6;
    return s;
  };

  describe('remedies are on offer at tick 0', () => {
    it('every Roman level offers the prefecture, engineer, forum, wall, gate and tower on its first tick, and lets them be placed', () => {
      expect(ROME.length).toBeGreaterThan(1);
      for (const l of ROME) {
        const s = createLevel(l.id);
        expect(s.tick, l.id).toBe(0);
        for (const k of REMEDIES) {
          expect(onOffer(s, k), `${l.id} ${k}`).toBeNull();
          expect(lockOf(s, k), `${l.id} ${k}`).toBeNull();
        }
      }
    });
    it('a Roman level never holds a remedy back in a step', () => {
      for (const l of ROME) for (const st of l.steps ?? []) for (const k of REMEDIES) expect(st.kinds, `${l.id} ${k}`).not.toContain(k);
    });
  });

  describe('no risk turns red while its remedy is locked (ten simulated years, steps starting closed)', () => {
    it('no building reaches 70% fire, collapse or sickness unless its remedy is on offer at that moment', () => {
      const s = closedValley();
      const bad: string[] = [];
      let firePast70 = false;
      for (let i = 0; i < TICKS_PER_MONTH * 120 && s.status === 'playing'; i++) {
        run(s, 1);
        if (i % 10) continue;
        for (const b of s.buildings) {
          if (b.fire >= 70) {
            firePast70 = true;
            if (onOffer(s, 'prefecture')) bad.push(`t${s.tick} fire ${b.kind}#${b.id}`);
          }
          if (b.wear >= 70) {
            if (onOffer(s, 'engineer')) bad.push(`t${s.tick} collapse ${b.kind}#${b.id}`);
          }
          if (b.kind === 'house' && (b.sick?.risk ?? 0) >= 70 && onOffer(s, 'clinic') && onOffer(s, 'baths')) bad.push(`t${s.tick} sickness house#${b.id}`);
        }
      }
      expect(bad.slice(0, 5)).toEqual([]);
      expect(firePast70, 'the run was long enough for a fire risk to reach 70, so the check was not vacuous').toBe(true);
    });
    it('with the steps held shut for the whole run, fire and collapse still have their remedy on offer', () => {
      const s = closedValley();
      for (let i = 0; i < TICKS_PER_MONTH * 120 && s.status === 'playing'; i++) {
        s.opened = [];
        run(s, 1);
        if (i % 50) continue;
        expect(onOffer(s, 'prefecture')).toBeNull();
        expect(onOffer(s, 'engineer')).toBeNull();
      }
    });
    it('sickness cannot begin before the clinic and baths open: houses of level 3 and up only, and both open by 80 people', () => {
      expect(SICK_FROM_LEVEL).toBeGreaterThanOrEqual(3);
      const s = createLevel('valley');
      expect(opensAtPeople(s, 'clinic')).toBeLessThanOrEqual(80);
      expect(opensAtPeople(s, 'baths')).toBeLessThanOrEqual(80);
    });
  });

  describe('risk lines name their remedy while it is locked, in both civilizations\' words', () => {
    it('Rome: a locked clinic and baths are still named under the sickness line', () => {
      const s = createLevel('valley');
      expect(onOffer(s, 'clinic')).toBe('later');
      expect(onOffer(s, 'baths')).toBe('later');
      const t = textOf(s.civ);
      expect(S.availability.remedy.sickness(t)).toContain(t.tools.clinic.toLowerCase());
      expect(S.availability.remedy.sickness(t)).toContain(t.tools.baths.toLowerCase());
      expect(S.availability.remedy.fire(t).toLowerCase()).toContain(t.posts.prefecture.toLowerCase());
      expect(S.availability.remedy.wear(t).toLowerCase()).toContain(t.posts.engineer.toLowerCase());
    });
    it('Norse: each line names the Norse remedy and none of Rome\'s words', () => {
      const n = textOf('norse');
      const r = textOf('rome');
      const lines = { fire: S.availability.remedy.fire(n), wear: S.availability.remedy.wear(n), sickness: S.availability.remedy.sickness(n) };
      expect(lines.fire.toLowerCase()).toContain(n.posts.prefecture.toLowerCase());
      expect(lines.wear.toLowerCase()).toContain(n.posts.engineer.toLowerCase());
      expect(lines.sickness.toLowerCase()).toContain(n.tools.clinic.toLowerCase());
      expect(lines.sickness.toLowerCase()).toContain(n.tools.baths.toLowerCase());
      for (const w of [r.posts.prefecture, r.posts.engineer]) if (w.toLowerCase() !== n.posts.prefecture.toLowerCase() && w.toLowerCase() !== n.posts.engineer.toLowerCase()) for (const l of Object.values(lines)) expect(l.toLowerCase()).not.toContain(w.toLowerCase());
    });
    it('a risk line is never empty for any civilization', () => {
      for (const c of ['rome', 'norse'] as const) for (const k of ['fire', 'wear', 'sickness'] as const) expect(S.availability.remedy[k](textOf(c)).length, `${c} ${k}`).toBeGreaterThan(10);
    });
  });

  describe('what a town already has limits what it may build', () => {
    const open = (): GameState => {
      const s = town();
      s.opened = (levelById('valley').steps ?? []).flatMap((st) => st.kinds);
      s.funds = 1e6;
      return s;
    };
    it('a curia is refused without a forum, allowed with one, and a second curia is refused', () => {
      const s = open();
      expect(canPlace(s, 'curia', ...freeSpot(s, 'curia'))).toBe('needs');
      beside(s, 'forum');
      const c = beside(s, 'curia');
      expect(c.kind).toBe('curia');
      expect(lockOf(s, 'curia')).toBe('oneCuria');
      expect(canPlace(s, 'curia', ...freeSpot(s, 'curia'))).toBe('oneCuria');
    });
    it('demolishing the only forum does not lift the curia\'s need back to allowed for a second curia', () => {
      const s = open();
      beside(s, 'forum');
      beside(s, 'curia');
      s.buildings = s.buildings.filter((b) => b.kind !== 'forum');
      expect(lockOf(s, 'curia')).toBe('oneCuria');
    });
    it('forts are placed up to the limit and the next is refused', () => {
      const s = open();
      for (let i = 0; i < MAX_FORTS; i++) {
        expect(lockOf(s, 'fort'), `fort ${i}`).toBeNull();
        beside(s, 'fort');
      }
      expect(s.buildings.filter((b) => b.kind === 'fort')).toHaveLength(MAX_FORTS);
      expect(lockOf(s, 'fort')).toBe('limit');
      expect(canPlace(s, 'fort', ...freeSpot(s, 'fort'))).toBe('limit');
    });
    it('an arch is refused until a raid band has been driven off, then one is allowed, and only one per victory', () => {
      const s = open();
      s.archesEarned = 0;
      const [ax, ay] = freeSpot(s, 'arch');
      expect(canPlace(s, 'arch', ax, ay)).toBe('earned');
      expect(place(s, 'arch', ax, ay)).toBe(false);
      s.raiders = [{ hp: 0 } as never]; // a band cut down to the last man
      stepDefence(s);
      expect(s.archesEarned).toBe(1);
      expect(canPlace(s, 'arch', ax, ay)).toBeNull();
      expect(place(s, 'arch', ax, ay)).toBe(true);
      expect(canPlace(s, 'arch', ...freeSpot(s, 'arch'))).toBe('earned');
    });
    it('a band still fighting earns nothing', () => {
      const s = open();
      s.archesEarned = 0;
      s.raiders = [{ hp: 0 } as never, { hp: 5, x: 1, y: 1, path: [], prey: -1, work: 0 } as never];
      stepDefence(s);
      expect(s.archesEarned).toBe(0);
      expect(canPlace(s, 'arch', ...freeSpot(s, 'arch'))).toBe('earned');
    });
  });

  describe('the Valley intro and the advisor never name a locked building', () => {
    const wordsOf = (k: Kind, civ: CivId): string => textOf(civ).tools[k].toLowerCase();
    it('the Valley intro names only buildings on offer at the start', () => {
      const s = createLevel('valley');
      const text = textOf('rome').levels.valley.steps.join(' ').toLowerCase();
      const locked = ROMAN_KINDS.filter((k) => onOffer(s, k) !== null && !['house', 'road'].includes(k));
      expect(locked.length).toBeGreaterThan(10);
      for (const k of locked) expect(text, k).not.toMatch(new RegExp(`\\b${wordsOf(k, 'rome').replace(/[^a-z ]/g, '')}s?\\b`));
    });
    it('every level intro names no building its own level does not offer', () => {
      for (const l of LEVELS) {
        const s = createLevel(l.id);
        const text = textOf(l.civ).levels[l.id].steps.join(' ').toLowerCase();
        for (const k of Object.keys(KINDS) as Kind[]) {
          if (['house', 'road', 'well', 'farm', 'market', 'shrine'].includes(k) || onOffer(s, k) === null) continue;
          const w = wordsOf(k, l.civ).replace(/[^a-z ]/g, '');
          if (w.length > 3) expect(text, `${l.id} ${k}`).not.toMatch(new RegExp(`\\b${w}s?\\b`));
        }
      }
    });

    class Node {
      children: Node[] = [];
      className = '';
      textContent = '';
      dataset: Record<string, string> = {};
      classList = { add: () => undefined };
      constructor(readonly tag: string) {}
      append(...c: Node[]): void {
        this.children.push(...c);
      }
      setAttribute(): void {}
      addEventListener(): void {}
      text(): string {
        return `${this.textContent} ${this.children.map((c) => c.text()).join(' ')}`;
      }
    }
    const tips = (s: GameState): string => {
      vi.stubGlobal('document', { createElement: (tag: string) => new Node(tag) });
      try {
        const body = new Node('div');
        advisorTabs()[0].render(s, body as never, () => {});
        return body.text();
      } finally {
        vi.unstubAllGlobals();
      }
    };
    it('a hungry-for-goods or sickly new Valley town is not told to build a clinic, baths, a warehouse or a forum until they are on offer', () => {
      const s = closedValley();
      s.opened = [];
      for (const h of s.buildings) if (h.kind === 'house') h.sick = { risk: 95, until: 0 } as never;
      const text = tips(s).toLowerCase();
      expect(onOffer(s, 'clinic')).toBe('later');
      expect(text).not.toContain('clinic');
      expect(text).not.toContain('baths');
      expect(text).not.toContain('warehouse');
    });
    it('once the clinic and baths open, the sickness tip names them', () => {
      const s = closedValley();
      s.opened = ['clinic', 'baths', 'warehouse'];
      for (const h of s.buildings) if (h.kind === 'house') h.sick = { risk: 95, until: 0 } as never;
      expect(tips(s).toLowerCase()).toContain('clinic or baths');
    });
  });

  describe('the demo Valley and the sandbox offer every Roman building', () => {
    it('the demo Valley (createValley) has every Roman kind on offer, and only the unearned arch is shown locked', () => {
      const s = createValley();
      for (const k of ROMAN_KINDS) expect(onOffer(s, k), k).toBeNull();
      for (const k of ROMAN_KINDS) expect(menuLock(s, k), k).toBe(k === 'arch' ? 'earned' : null);
    });
    it('?sandbox has every Roman kind on offer and unlocked, and no Norse-only kind', () => {
      const s = createSandbox();
      for (const k of ROMAN_KINDS) expect(menuLock(s, k), k).toBeNull();
      for (const k of NORSE_ONLY) expect(offers(s.level, k), k).toBe(false);
    });
    it('the real Valley, a new game, is not the demo: it starts with steps closed', () => {
      const s = createLevel('valley');
      expect(s.opened).toEqual([]);
      expect(ROMAN_KINDS.filter((k) => onOffer(s, k) !== null).length).toBeGreaterThan(20);
    });
  });

  describe('Norse levels offer what they always did, and Norse-only kinds never appear in Rome', () => {
    /** The rule as it stood before steps and level lists. */
    const before = (id: string, kind: Kind): boolean => {
      const level = levelById(id as never);
      const civ = civById(level.civ);
      if (!civ.kinds.includes(kind)) return false;
      if (kind === 'dock') return level.partners.some((p) => partnerById(p).sea);
      const material = civ.uses[kind];
      if (material && !Object.values(civ.makes).includes(material) && !level.partners.some((p) => partnerById(p).sells[material])) return false;
      return !level.lacks?.includes(kind);
    };
    it('every Norse level has no level list and no steps, and offers exactly the old rule\'s kinds, all open at tick 0', () => {
      expect(NORSE.length).toBeGreaterThan(3);
      for (const l of NORSE) {
        expect(l.builds, l.id).toBeUndefined();
        expect(l.steps, l.id).toBeUndefined();
        const s = createLevel(l.id);
        expect(s.opened, l.id).toEqual([]);
        for (const k of Object.keys(KINDS) as Kind[]) {
          expect(offers(l.id, k), `${l.id} ${k}`).toBe(before(l.id, k));
          expect(onOffer(s, k) === null, `${l.id} ${k}`).toBe(before(l.id, k));
        }
      }
    });
    it('the Norse kinds (fishrack, boatshed, jarlshall) are offered on no Roman level and the Roman player cannot place them', () => {
      for (const l of ROME) for (const k of NORSE_ONLY) expect(offers(l.id, k), `${l.id} ${k}`).toBe(false);
      const s = town();
      for (const k of NORSE_ONLY) expect(lockOf(s, k), k).toBe('level');
    });
    it('Norse levels do not limit the curia, forts, circus or arch', () => {
      const v = town();
      v.opened = (levelById('valley').steps ?? []).flatMap((st) => st.kinds);
      v.funds = 1e6;
      beside(v, 'forum');
      const made: Partial<Record<Kind, Building>> = {};
      const template = (k: Kind): Building => (made[k] ??= beside(v, k));
      for (const l of NORSE) {
        const s = createLevel(l.id);
        s.funds = 1e6;
        for (const k of ['curia', 'fort', 'circus', 'arch'] as Kind[]) {
          if (offers(l.id, k)) expect(lockOf(s, k), `${l.id} ${k}`).toBeNull();
        }
        s.archesEarned = 0;
        if (offers(l.id, 'arch')) expect(canPlace(s, 'arch', 3, 3), `${l.id} arch`).not.toBe('earned');
        if (offers(l.id, 'curia')) {
          s.buildings.push({ ...template('curia'), id: 9001 } as Building);
          expect(lockOf(s, 'curia'), `${l.id} second curia`).toBeNull();
        }
        if (offers(l.id, 'fort')) {
          for (let i = 0; i <= MAX_FORTS; i++) s.buildings.push({ ...template('fort'), id: 9100 + i } as Building);
          expect(lockOf(s, 'fort'), `${l.id} forts`).toBeNull();
        }
      }
      expect(NORSE.some((l) => offers(l.id, 'curia') || offers(l.id, 'fort'))).toBe(true);
    });
    it('the circus is not one per town in Rome', () => {
      const s = town();
      s.opened = (levelById('valley').steps ?? []).flatMap((st) => st.kinds);
      s.funds = 1e6;
      beside(s, 'circus');
      expect(lockOf(s, 'circus')).toBeNull();
    });
  });

  describe('old saves load with sensible defaults', () => {
    const memory = (): Store => {
      const data: Record<string, string> = {};
      return { getItem: (k) => data[k] ?? null, setItem: (k, v) => void (data[k] = v), removeItem: (k) => void delete data[k] };
    };
    const without = (s: GameState, ...fields: string[]): Store => {
      const store = memory();
      const old = JSON.parse(JSON.stringify(s));
      for (const f of fields) delete old[f];
      store.setItem(slotKey(s.level), JSON.stringify(old));
      return store;
    };
    it('a Valley save without opened or archesEarned opens every step it has and counts the arches it should', () => {
      const s = town();
      s.archesEarned = 1;
      beside(s, 'arch');
      s.archesEarned = 0;
      s.raids = 2;
      const r = loadGame('valley', without(s, 'opened', 'archesEarned'));
      expect(r.ok).toBe(true);
      if (!r.ok) return;
      expect(r.state.opened).toEqual(expect.arrayContaining((levelById('valley').steps ?? []).flatMap((st) => st.kinds)));
      expect(r.state.archesEarned).toBe(3);
    });
    it('every level, Roman and Norse, loads from a save without the new fields, with a number for archesEarned and an array for opened', () => {
      for (const l of LEVELS) {
        const r = loadGame(l.id, without(createLevel(l.id), 'opened', 'archesEarned'));
        expect(r.ok, l.id).toBe(true);
        if (r.ok) {
          expect(Array.isArray(r.state.opened), l.id).toBe(true);
          expect(r.state.archesEarned, l.id).toBe(0);
        }
      }
    });
    it('an old save keeps every building its level offers in the menu, and a closed Valley save keeps what it had opened', () => {
      const s = createLevel('valley');
      s.opened = ['clinic'];
      const store = memory();
      saveGame(s, store);
      const r = loadGame('valley', store);
      expect(r.ok && r.state.opened).toEqual(['clinic']);
    });
    it('junk in opened or archesEarned is replaced by safe values', () => {
      const s = createLevel('valley');
      const old = JSON.parse(JSON.stringify(s));
      old.opened = 'forum';
      old.archesEarned = 'many';
      const store = memory();
      store.setItem(slotKey('valley'), JSON.stringify(old));
      const r = loadGame('valley', store);
      expect(r.ok).toBe(true);
      if (r.ok) {
        expect(Array.isArray(r.state.opened)).toBe(true);
        expect(Number.isFinite(r.state.archesEarned)).toBe(true);
      }
    });
  });

  describe('determinism', () => {
    it('two closed Valleys run for three years give identical states, opened lists included', () => {
      const play = (): GameState => {
        const s = closedValley();
        run(s, TICKS_PER_MONTH * 36);
        return s;
      };
      const a = play();
      const b = play();
      expect(a.opened.length).toBeGreaterThan(0);
      expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    });
    it('stepUnlocks is idempotent: a second call opens nothing and adds no news', () => {
      const s = closedValley();
      stepUnlocks(s);
      const once = JSON.stringify(s);
      stepUnlocks(s);
      expect(JSON.stringify(s)).toBe(once);
    });
  });
});

/** The first spot where the site itself is fine for the kind, so that what refuses it is a rule and not the ground. */
function freeSpot(s: GameState, kind: Kind): [number, number] {
  const ground = ['terrain', 'bounds', 'occupied', 'standard', 'needsRoad', 'needsFertile', 'needsWater', 'needsForest', 'needsRock', 'needsSea'];
  for (let y = 2; y < 54; y++) for (let x = 2; x < 54; x++) if (!ground.includes(canPlace(s, kind, x, y) ?? '')) return [x, y];
  throw new Error(`no free ground for ${kind}`);
}

function opensAtPeople(s: GameState, k: Kind): number {
  return (levelOf(s).steps ?? []).find((st) => st.kinds.includes(k))?.when.people ?? 0;
}
