import { describe, expect, it } from 'vitest';
import { loadGame, saveGame, Store } from '../../src/save/save';
import { buildingAt, canPlace, place } from '../../src/sim/build';
import { createLevel } from '../../src/sim/levels';
import { SICK_GUARANTEE, SICK_PER_TICK, SICK_TICKS, SICK_WARN, houseRisk, sickNow, stepSickness } from '../../src/sim/sickness';
import { step } from '../../src/sim/step';
import { Building, GameState, KINDS, T, TICKS_PER_MONTH } from '../../src/sim/types';
import oldSave from '../fixtures/save-before-groundwork.json';
import { beside, settled, town } from './helpers';

const MONTH = TICKS_PER_MONTH;
const YEAR = MONTH * 12;

const memory = (): Store => {
  const data: Record<string, string> = {};
  return { getItem: (k) => (k in data ? data[k] : null), setItem: (k, v) => void (data[k] = v), removeItem: (k) => void delete data[k] };
};

/** About two hundred people in level 3 houses, no doctor, past every grace. */
function ailing(n = 14): { s: GameState; hs: Building[] } {
  const s = town();
  const hs = settled(s, n, 7, 4);
  for (const h of hs) h.health = 0;
  s.tick = 10; // a multiple of the ten-tick beat
  return { s, hs };
}

/** Step the sickness rules alone. */
function rules(s: GameState, ticks: number): void {
  for (let t = 0; t < ticks; t++) {
    s.tick++;
    stepSickness(s);
  }
}

describe("Balsa's fever (S-5)", () => {
  it('builds exactly 1.5 times as fast as the same house in the dry Valley', () => {
    const { s, hs } = ailing();
    const valley = houseRisk(s, hs[0]);
    s.level = 'balsa';
    expect(houseRisk(s, hs[0])).toBeCloseTo(valley * 1.5, 9);
  });

  it('the rate alone is 2 months from 70 to 100 in the worst crowded, wet house: the rest of the warning is the chance of falling', () => {
    const { s, hs } = ailing();
    s.level = 'balsa';
    s.tiles[(hs[0].y - 2) * 60 + hs[0].x] = T.water;
    const perMonth = houseRisk(s, hs[0]) * MONTH;
    expect((100 - SICK_WARN) / perMonth).toBeCloseTo(2.0, 1);
  });

  it('by the rule, not by luck: no house in a crowded, wet Balsa street falls sick within three months of its 70% warning', () => {
    const { s, hs } = ailing();
    s.level = 'balsa';
    for (const h of hs) s.tiles[(h.y - 2) * 60 + h.x] = T.water;
    for (const h of hs) h.sick = { risk: SICK_WARN, until: 0 };
    const start = s.tick;
    const fell = new Map<number, number>();
    for (let t = 0; t < MONTH * 40; t++) {
      rules(s, 1);
      for (const h of hs) if (h.sick!.until > 0 && !fell.has(h.id)) fell.set(h.id, (s.tick - start) / MONTH);
    }
    expect(fell.size).toBeGreaterThan(0);
    expect(Math.min(...fell.values())).toBeGreaterThanOrEqual(SICK_GUARANTEE / MONTH);
  });

  it('in a quiet dry Balsa street the warning leaves more than four months and the whole climb over sixteen', () => {
    const { s, hs } = ailing();
    s.level = 'balsa';
    for (const h of hs) h.pop = 3;
    const perMonth = houseRisk(s, hs[0]) * MONTH;
    expect((100 - SICK_WARN) / perMonth).toBeGreaterThan(4);
    expect(100 / perMonth).toBeGreaterThan(16);
    expect(SICK_PER_TICK * MONTH * 30).toBeCloseTo(100, 6);
  });
});

describe('a clinic (S-8)', () => {
  it('halves the risk within 8 tiles when staffed, and does nothing when unstaffed', () => {
    const { s, hs } = ailing();
    const base = houseRisk(s, hs[0]);
    const c = beside(s, 'clinic', 9);
    c.staffed = false;
    expect(houseRisk(s, hs[0])).toBeCloseTo(base, 12);
    c.staffed = true;
    expect(Math.max(Math.abs(c.x - hs[0].x), Math.abs(c.y - hs[0].y))).toBeLessThanOrEqual(8);
    expect(houseRisk(s, hs[0])).toBeCloseTo(base / 2, 12);
  });
});

describe('a sick house, observed through the real step (S-3)', () => {
  it('cannot evolve for the six months even when every need is met', () => {
    const s = town();
    const [h] = settled(s, 1, 7, 3, { needs: 'all' });
    h.pop = 15;
    h.sick = { risk: 0, until: s.tick + SICK_TICKS };
    const till = h.sick.until;
    for (let t = 0; t < SICK_TICKS - 1; t++) {
      step(s);
      expect(sickNow(s, h)).toBe(true);
      expect(h.level).toBe(3);
    }
    expect(s.tick).toBeLessThan(till);
  });

  it('half the people leave, rounding up of those who go, and the rest stay', () => {
    const { s, hs } = ailing();
    const h = hs[0];
    h.sick = { risk: 100, until: 0 };
    for (let t = 0; t < MONTH * 120 && h.sick.until === 0; t++) rules(s, 1);
    expect(h.sick.until).toBeGreaterThan(0);
    expect(h.pop).toBe(7);
  });
});

describe('save and load of a sick house (S-6)', () => {
  it('the risk, the date it ends and the grace survive, and the next months play the same', () => {
    const { s, hs } = ailing();
    hs[0].sick = { risk: 42.5, until: s.tick + 777 };
    hs[1].sick = { risk: 100, until: 0 };
    s.sickFrom = 5;
    const store = memory();
    expect(saveGame(s, store)).toBe(true);
    const r = loadGame(s.level, store);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const back = r.state;
    expect(back.sickFrom).toBe(5);
    expect(back.buildings.find((b) => b.id === hs[0].id)!.sick).toEqual({ risk: 42.5, until: s.tick + 777 });
    expect(sickNow(back, back.buildings.find((b) => b.id === hs[0].id)!)).toBe(true);
    expect(back.buildings.find((b) => b.id === hs[1].id)!.sick).toEqual({ risk: 100, until: 0 });
    rules(s, MONTH * 3);
    rules(back, MONTH * 3);
    expect(back.buildings.map((b) => [b.id, b.pop, b.sick])).toEqual(s.buildings.map((b) => [b.id, b.pop, b.sick]));
  });

  it('the old-save fixture gets twelve months of grace, no sick houses, and none fall in that year', () => {
    expect(oldSave).not.toHaveProperty('sickFrom');
    const store: Store = { getItem: () => JSON.stringify(oldSave), setItem: () => {}, removeItem: () => {} };
    const r = loadGame('estuary', store);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.state.sickFrom).toBe(r.state.tick + YEAR);
    expect(r.state.buildings.filter((b) => b.sick)).toEqual([]);
    for (let t = 0; t < YEAR - 1; t++) {
      step(r.state);
      expect(r.state.news.splice(0)).not.toContain('fellSick');
    }
    expect(r.state.buildings.every((b) => !b.sick || b.sick.risk === 0)).toBe(true);
  });
});

/** The real Balsa level: lay a street, 14 houses along it (a town of 210), and optionally a clinic. */
function balsaTown(withClinic: boolean): GameState {
  const s = createLevel('balsa');
  s.funds = 1e7;
  s.nextRaid = 1e12;
  let best = { y: 0, x0: 0, len: 0 };
  for (let y = 20; y < 55; y++) {
    let run = 0;
    for (let x = 6; x <= 45; x++) {
      run = canPlace(s, 'road', x, y) === null ? run + 1 : 0;
      if (run > best.len) best = { y, x0: x - run + 1, len: run };
    }
  }
  expect(best.len, 'a street on Balsa').toBeGreaterThanOrEqual(20);
  for (let x = best.x0; x < best.x0 + best.len; x++) place(s, 'road', x, best.y);
  const put = (kind: 'house' | 'clinic'): Building => {
    const size = KINDS[kind].size;
    for (let x = best.x0; x <= best.x0 + best.len - size; x++)
      for (const y of [best.y - size, best.y + 1])
        if (canPlace(s, kind, x, y) === null) {
          place(s, kind, x, y);
          return buildingAt(s, x, y)!;
        }
    throw new Error(`no room for ${kind}`);
  };
  for (let i = 0; i < 14; i++) put('house');
  if (withClinic) put('clinic');
  return s;
}

/** Ten years of the real step. Between months every house is held at level 3 and fed, and refilled to 15 people unless it is sick, so only sickness is measured. */
function tenYears(withClinic: boolean) {
  const s = balsaTown(withClinic);
  let falls = 0;
  const trace: number[] = [];
  for (let t = 0; t < YEAR * 10; t++) {
    if (t % MONTH === 0)
      for (const b of s.buildings) {
        b.wear = 0;
        b.fire = 0;
        b.burn = 0;
        if (b.kind !== 'house') continue;
        b.level = 3;
        if (!sickNow(s, b)) b.pop = 15;
        b.food = 400;
        b.water = 1e6;
        b.shrine = 1e6;
      }
    s.favour = 100; // Viriato's warriors are not what is measured here: unfed, his anger razes the street from month 84
    step(s);
    s.status = 'playing';
    for (const n of s.news.splice(0))
      if (n === 'fellSick') {
        falls++;
        trace.push(t);
      }
  }
  return { s, falls, trace };
}

describe('ten years on the real Balsa level (S-7)', { timeout: 30_000 }, () => {
  const without = tenYears(false);
  const withClinic = tenYears(true);

  it('the town is still standing after ten years in both runs', () => {
    expect(without.s.buildings.filter((b) => b.kind === 'house')).toHaveLength(14);
    expect(withClinic.s.buildings.filter((b) => b.kind === 'house')).toHaveLength(14);
  });

  it('a clinic stands, is staffed, and its doctor calls on the street', () => {
    const c = withClinic.s.buildings.find((b) => b.kind === 'clinic')!;
    expect(c).toBeDefined();
    expect(c.staffed).toBe(true);
    expect(withClinic.s.buildings.filter((b) => b.kind === 'house' && b.health > 0).length).toBeGreaterThan(0);
    expect(without.s.buildings.some((b) => b.kind === 'clinic')).toBe(false);
  });

  it('without a doctor houses fall sick; with a clinic far fewer do', () => {
    console.log(`Balsa, ten years, 14 houses: falls without a clinic ${without.falls}, with a clinic ${withClinic.falls}`);
    expect(without.falls).toBeGreaterThan(0);
    expect(withClinic.falls).toBeLessThan(without.falls);
  });

  it('is deterministic: the same run twice gives the same falls at the same ticks', () => {
    const again = tenYears(false);
    expect(again.falls).toBe(without.falls);
    expect(again.trace).toEqual(without.trace);
  });
});
