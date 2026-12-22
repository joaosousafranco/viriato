import { describe, expect, it } from 'vitest';
import { Store, loadGame, saveGame } from '../../src/save/save';
import { place } from '../../src/sim/build';
import { civById } from '../../src/sim/civs';
import { LEVELS, goalLines, offers } from '../../src/sim/levels';
import { partnerById } from '../../src/sim/partners';
import { distanceTo } from '../../src/sim/paths';
import { Building, GameState, Good, Kind, TICKS_PER_MONTH, WORKS } from '../../src/sim/types';
import { THEATRE_REACH, canStartStage, startStage } from '../../src/sim/works';
import { beside, run, settled, town } from './helpers';
import oldRomeSave from '../fixtures/save-before-groundwork.json';

const memory = (): Store => {
  const data: Record<string, string> = {};
  return { getItem: (k) => data[k] ?? null, setItem: (k, v) => void (data[k] = v), removeItem: (k) => void delete data[k] };
};

/** All the goods the four stages ask for, summed. */
const NEED: Partial<Record<Good, number>> = {};
for (const st of WORKS.jarlshall) for (const [g, n] of Object.entries(st.goods) as [Good, number][]) NEED[g] = (NEED[g] ?? 0) + n;

/** A settled Norse town with two stocked warehouses (just what the whole hall takes, split between them) and the hall's site. */
function norseTown(): { s: GameState; hall: Building } {
  const s = town();
  s.level = 'fjord';
  s.civ = 'norse';
  s.funds = 1e5;
  settled(s, 30, 7);
  const a = beside(s, 'warehouse', 9);
  const b = beside(s, 'warehouse', 14);
  for (const [g, n] of Object.entries(NEED) as [Good, number][]) {
    a.goods[g] = Math.ceil(n / 2);
    b.goods[g] = n - Math.ceil(n / 2);
  }
  const hall = beside(s, 'jarlshall', 20);
  return { s, hall };
}

/** Play like a player who only starts each stage as soon as it can be paid: every other thing is the simulation's. */
function build(s: GameState, hall: Building, limit: number, watch: () => unknown): number {
  let ticks = 0;
  while (hall.build && ticks < limit) {
    if (!hall.build.started && canStartStage(s, hall) === null) startStage(s, hall);
    run(s, 1);
    watch();
    ticks++;
  }
  return ticks;
}

describe("a Norse town builds the Jarl's Hall by itself", () => {
  it('porters, stage money and months take it through all four stages, with no edited save', () => {
    const { s, hall } = norseTown();
    run(s, 20);
    const funds = s.funds;
    let done = false;
    const ticks = build(s, hall, 100 * TICKS_PER_MONTH, () => {
      // the game's screen takes the news as it comes; a headless run must do the same or the list fills
      done ||= s.news.includes('workDone');
      s.news.length = 0;
    });
    expect(hall.build).toBeUndefined();
    expect(s.buildings).toContain(hall);
    const months = WORKS.jarlshall.reduce((n, st) => n + st.months, 0);
    const money = WORKS.jarlshall.reduce((n, st) => n + st.money, 0);
    expect(ticks).toBeGreaterThanOrEqual(months * TICKS_PER_MONTH);
    expect(ticks).toBeLessThan(2 * months * TICKS_PER_MONTH);
    expect(funds - s.funds).toBeGreaterThanOrEqual(money);
    expect(done).toBe(true);
    expect(s.status).toBe('playing');
  });
});

describe("a level whose goal is the Jarl's Hall", () => {
  it('shows 0 of 4, then 4 of 4, and is won only when the hall stands finished', () => {
    const level = LEVELS.find((l) => l.id === 'fjord')!;
    const old = level.goal;
    level.goal = { people: 150, work: 'jarlshall' };
    try {
      const { s, hall } = norseTown();
      s.wonOnce = false;
      const line = () => goalLines(s).find((g) => g.id === 'work')!;
      expect(line()).toMatchObject({ have: 0, need: 4, kind: 'jarlshall' });
      let best = 0;
      let wonEarly = false;
      let guard = 0;
      while (s.status === 'playing' && guard++ < 100 * TICKS_PER_MONTH) {
        // the test town has no farms: keep the larders full so the goal waits only on the hall
        if (s.tick % 100 === 0) for (const b of s.buildings) if (b.kind === 'house') b.food = 400;
        if (hall.build && !hall.build.started && canStartStage(s, hall) === null) startStage(s, hall);
        run(s, 1);
        const have = line().have;
        expect(have).toBeGreaterThanOrEqual(best); // never goes back while the hall is built
        best = have;
        if ((s.status as string) === 'won' && hall.build) wonEarly = true;
        if (have < best || s.tick % 2000 === 0) console.log(s.tick, s.status, have, hall.build?.stage, s.buildings.includes(hall), s.ruins.length, s.funds, s.wonOnce);
      }
      expect(wonEarly).toBe(false);
      expect(s.status).toBe('won');
      expect(hall.build).toBeUndefined();
      expect(line()).toMatchObject({ have: 4, need: 4 });
    } finally {
      level.goal = old;
    }
  });
});

describe('a save from before the hall existed', () => {
  it('loads in a Norse town, plays on, and can still raise the hall', () => {
    const s = town();
    s.level = 'fjord';
    s.civ = 'norse';
    s.funds = 1e5;
    settled(s, 10, 7);
    beside(s, 'warehouse', 9);
    run(s, 300);
    expect(s.buildings.some((b) => b.kind === 'jarlshall')).toBe(false);
    const store = memory();
    saveGame(s, store);
    const r = loadGame('fjord', store);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.state.civ).toBe('norse');
    expect(r.state).toEqual(s);
    run(r.state, 300);
    expect(r.state.status).toBe('playing');
    beside(r.state, 'jarlshall', 12);
    expect(r.state.buildings.find((b) => b.kind === 'jarlshall')!.build).toEqual({ stage: 0, got: {}, worked: 0, started: false });
  });
  it('loads in a Rome town (the repository fixture) and the hall is still not for Rome', () => {
    const r = loadGame('estuary', { getItem: () => JSON.stringify(oldRomeSave), setItem: () => {}, removeItem: () => {} });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.state.civ).toBe('rome');
    run(r.state, 300);
    r.state.funds = 1e5;
    expect(place(r.state, 'jarlshall', 20, 20)).toBe(false);
    expect(r.state.buildings.some((b) => b.kind === 'jarlshall')).toBe(false);
  });
});

describe('Rome never sees the hall, and the Great Theatre is as it was', () => {
  it('no Roman level offers the hall; every Norse one does', () => {
    for (const l of LEVELS) expect(offers(l.id, 'jarlshall'), l.id).toBe(l.civ === 'norse');
    expect(civById('rome').kinds).not.toContain('jarlshall');
  });
  it('a finished Great Theatre entertains houses 12 tiles away and not 13', () => {
    expect(THEATRE_REACH).toBe(12);
    const s = town();
    s.funds = 1e5;
    const hs = settled(s, 2, 7);
    const t = beside(s, 'greattheatre', 14);
    delete t.build;
    // set the two houses at 12 and 13 tiles from the theatre's edge, by moving them in the sim's own grid
    const far = [12, 13];
    hs.forEach((h, i) => {
      h.x = t.x + 5 - 1 + far[i];
      h.y = t.y;
      h.fun = 0;
    });
    expect(hs.map((h) => distanceTo(t, h.x, h.y))).toEqual(far);
    t.staffed = true;
    s.tick = 19;
    run(s, 1);
    expect(t.staffed).toBe(true);
    expect(hs[0].fun).toBeGreaterThan(0);
    expect(hs[1].fun).toBe(0);
  });
});

describe("the hall's goods can all be got in a Norse town", () => {
  const norse = civById('norse');
  const obtainable = (levelId: string, g: Good): boolean => {
    const l = LEVELS.find((x) => x.id === levelId)!;
    if (l.partners.some((p) => partnerById(p).sells[g])) return true;
    return Object.entries(norse.makes).some(([k, made]) => {
      if (made !== g || !offers(l.id, k as Kind)) return false;
      const material = norse.uses[k as Kind];
      return material === undefined || obtainable(levelId, material);
    });
  };
  it('timber, ore, cloth, brooches and mead are each made or bought on every Norse level that offers the hall', () => {
    const goods = new Set(WORKS.jarlshall.flatMap((st) => Object.keys(st.goods) as Good[]));
    expect([...goods].sort()).toEqual(['brooches', 'cloth', 'mead', 'ore', 'timber']);
    for (const l of LEVELS.filter((x) => x.civ === 'norse' && offers(x.id, 'jarlshall')))
      for (const g of goods) expect(obtainable(l.id, g), `${l.id} cannot get ${g}`).toBe(true);
  });
  it('the Norse goods list includes what the hall needs', () => {
    for (const g of ['brooches', 'mead', 'cloth']) expect(norse.goods).toContain(g);
  });
});
