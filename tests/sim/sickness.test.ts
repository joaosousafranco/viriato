import { describe, expect, it } from 'vitest';
import { loadGame, Store } from '../../src/save/save';
import { createLevel } from '../../src/sim/levels';
import { S } from '../../src/ui/strings';
import { CROWD_FULL, SICK_WARN, SICK_FROM_LEVEL, SICK_PER_TICK, SICK_TICKS, houseRisk, onVisit, sickCounts, sickNow, stepSickness } from '../../src/sim/sickness';
import { atRiskHomes } from '../../src/render/godsShow';
import { WRATH_MONTHS, stepGods } from '../../src/sim/gods';
import { PRESSURE_MIN_POP, T, TICKS_PER_MONTH, GameState, Building } from '../../src/sim/types';
import { population } from '../../src/sim/economy';
import { SHRINE_TICKS } from '../../src/sim/walkers';
import oldSave from '../fixtures/save-before-groundwork.json';
import { stepImmigration } from '../../src/sim/houses';
import { beside, run, settled, town } from './helpers';

/** A town of about two hundred people, none of it reached by a doctor, with the clock past its grace. */
function ailing(n = 14): { s: GameState; hs: Building[] } {
  const s = town();
  const hs = settled(s, n, 7, 4);
  for (const h of hs) h.health = 0;
  s.tick = 10; // a multiple of the ten-tick beat
  return { s, hs };
}

/** Step the sickness rules alone, for months. */
function months(s: GameState, n: number): void {
  for (let t = 0; t < TICKS_PER_MONTH * n; t++) {
    s.tick++;
    stepSickness(s);
  }
}

describe('sickness risk builds like fire risk', () => {
  it('rises in a house of level 3 or more with no doctor, in a town above 150 people', () => {
    const { s, hs } = ailing();
    expect(population(s)).toBeGreaterThan(PRESSURE_MIN_POP);
    months(s, 2);
    expect(hs[0].sick?.risk ?? 0).toBeGreaterThan(0);
  });

  it('does not rise in a house below level 3, nor while a doctor has been', () => {
    const { s, hs } = ailing();
    hs[0].level = SICK_FROM_LEVEL - 1;
    hs[1].health = SHRINE_TICKS * 1000;
    months(s, 2);
    expect(hs[0].sick?.risk ?? 0).toBe(0);
    expect(hs[1].sick?.risk ?? 0).toBe(0);
    expect(hs[2].sick?.risk ?? 0).toBeGreaterThan(0);
  });

  it('S-1: a town of 120 people never falls sick, however long it goes without doctors', () => {
    const { s, hs } = ailing(8);
    expect(population(s)).toBeLessThan(PRESSURE_MIN_POP);
    months(s, 60);
    for (const h of hs) expect(h.sick?.risk ?? 0).toBe(0);
    expect(hs.every((h) => h.pop === 15)).toBe(true);
  });

  it('nothing is felt before the grace is over', () => {
    const { s, hs } = ailing();
    s.sickFrom = s.tick + TICKS_PER_MONTH * 12;
    months(s, 6);
    for (const h of hs) expect(h.sick?.risk ?? 0).toBe(0);
    months(s, 8);
    expect(hs[0].sick?.risk ?? 0).toBeGreaterThan(0);
  });

  it('builds faster with more people close by, near still water, and in a fevered land', () => {
    const { s, hs } = ailing();
    const base = houseRisk(s, hs[0]);
    const near = hs.filter((h) => Math.max(Math.abs(h.x - hs[0].x), Math.abs(h.y - hs[0].y)) <= 3).reduce((n, h) => n + h.pop, 0);
    expect(base).toBeCloseTo(SICK_PER_TICK * (1 + Math.min(1, near / CROWD_FULL)), 6);
    const crowded = houseRisk(s, hs[6]);
    expect(crowded).toBeGreaterThan(houseRisk(s, hs[0]) - 1e-9);
    for (const h of hs) h.pop = 3;
    const sparse = houseRisk(s, hs[6]);
    for (const h of hs) h.pop = 15;
    expect(sparse).toBeLessThan(houseRisk(s, hs[6]));
    // a pool of still water beside it
    const wet = houseRisk(s, hs[0]);
    s.tiles[(hs[0].y - 2) * 60 + hs[0].x] = T.water;
    expect(houseRisk(s, hs[0])).toBeGreaterThan(wet);
    s.tiles[(hs[0].y - 2) * 60 + hs[0].x] = T.grass;
    // the wet north
    const dry = houseRisk(s, hs[0]);
    s.level = 'bracara';
    expect(houseRisk(s, hs[0])).toBeGreaterThan(dry);
    s.level = 'balsa';
    expect(houseRisk(s, hs[0])).toBeGreaterThan(dry);
  });

  it('builds slower within reach of a staffed clinic', () => {
    const { s, hs } = ailing();
    const before = houseRisk(s, hs[0]);
    const c = beside(s, 'clinic', 9);
    c.staffed = true;
    expect(houseRisk(s, hs[0])).toBeLessThan(before);
  });
});

describe('visits', () => {
  it('S-2: a doctor\'s visit resets the risk to 0, and baths halve it', () => {
    const { hs } = ailing();
    hs[0].sick = { risk: 80, until: 0 };
    onVisit(hs[0], 'attendant');
    expect(hs[0].sick!.risk).toBe(40);
    onVisit(hs[0], 'doctor');
    expect(hs[0].sick!.risk).toBe(0);
    onVisit(hs[1], 'doctor'); // a house that never had risk takes no record
    expect(hs[1].sick).toBeUndefined();
  });

  it('a real doctor walking past clears a house\'s risk', () => {
    const { s, hs } = ailing();
    s.funds = 1e6;
    const c = beside(s, 'clinic', 24);
    hs[0].sick = { risk: 90, until: 0 };
    run(s, 4000, () => hs[0].health > 0 && !!c);
    expect(hs[0].health).toBeGreaterThan(0);
    expect(hs[0].sick?.risk ?? 0).toBeLessThan(90);
  });
});

describe('falling sick', () => {
  it('S-3: at 100 a house falls sick: half its people leave and it cannot evolve for six months', () => {
    const { s, hs } = ailing();
    const h = hs[0];
    h.sick = { risk: 100, until: 0 };
    const before = h.pop;
    for (let t = 0; t < TICKS_PER_MONTH * 120 && h.sick.until === 0; t++) {
      s.tick++;
      stepSickness(s);
    }
    expect(h.sick.until).toBeGreaterThan(s.tick);
    expect(h.sick.until - s.tick).toBeLessThanOrEqual(SICK_TICKS);
    expect(h.pop).toBe(before - Math.ceil(before / 2));
    expect(h.sick.risk).toBe(0);
    expect(s.news).toContain('fellSick');
    expect(sickNow(s, h)).toBe(true);
    s.tick = h.sick.until;
    expect(sickNow(s, h)).toBe(false);
  });

  it('does not fall at once: a district at 100 falls over months, not on one tick', () => {
    const { s, hs } = ailing();
    for (const h of hs) h.sick = { risk: 100, until: 0 };
    months(s, 1);
    expect(hs.filter((h) => h.sick!.until > 0).length).toBeLessThan(hs.length);
  });

  it('a sick house does not evolve', () => {
    const s = town();
    const [h] = settled(s, 1, 7, 3, { needs: 'all' });
    h.sick = { risk: 0, until: s.tick + 100000 };
    h.pop = 15;
    h.progress = 0;
    run(s, 600);
    expect(h.level).toBe(3);
    expect(h.progress).toBeLessThanOrEqual(0);
  });

  it('S-4: Endovelicus\'s wrath sets a house\'s risk to 100', () => {
    const { s, hs } = ailing();
    for (const h of hs) h.health = SHRINE_TICKS;
    s.tick = TICKS_PER_MONTH * 60;
    for (let m = 0; m < WRATH_MONTHS; m++) {
      s.gods.endovelicus.mood = 0;
      s.gods.endovelicus.low = m;
      s.gods.endovelicus.glow = 0;
      s.tick += TICKS_PER_MONTH;
      stepGods(s);
    }
    const struck = hs.filter((h) => h.health === 0);
    expect(struck).toHaveLength(1);
    expect(struck[0].sick?.risk).toBe(100);
  });
});

describe('old saves', () => {
  it('load with no risk and twelve months before sickness bites', () => {
    const store: Store = { getItem: () => JSON.stringify(oldSave), setItem: () => {}, removeItem: () => {} };
    const r = loadGame('estuary', store);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.state.sickFrom).toBeGreaterThanOrEqual(r.state.tick + TICKS_PER_MONTH * 12);
    expect(r.state.buildings.every((b) => !b.sick || b.sick.risk === 0)).toBe(true);
  });

  it('a new game has no grace of its own', () => {
    expect(createLevel('valley').sickFrom).toBe(0);
  });
});

describe('what the advisor counts', () => {
  it('houses near 70% risk and houses sick now, apart', () => {
    const { s, hs } = ailing();
    hs[0].sick = { risk: 75, until: 0 };
    hs[1].sick = { risk: 20, until: 0 };
    hs[2].sick = { risk: 0, until: s.tick + 100 };
    expect(sickCounts(s)).toEqual({ atRisk: 1, sick: 1 });
  });
});

describe('houses too small to fall sick are never counted or marked', () => {
  it('sickCounts and atRiskHomes ignore a house below the sickness level, even one at 100 risk', () => {
    const { s, hs } = ailing(3);
    for (const h of hs) h.sick = { risk: 100, until: 0 };
    hs[0].level = SICK_FROM_LEVEL - 1;
    hs[1].sick = { risk: 100, until: s.tick + 100 };
    hs[1].level = SICK_FROM_LEVEL - 1;
    expect(sickCounts(s)).toEqual({ atRisk: 1, sick: 0 });
    expect(atRiskHomes(s).map((h) => h.id).sort()).toEqual([hs[2].id]);
  });
});

describe('the warning mark is written once', () => {
  it('the advisor line names the same percentage the rules use', () => {
    expect(S.coverage.atRisk(2, SICK_WARN)).toContain(`${SICK_WARN}%`);
  });
});

describe('a sick house is closed to settlers', () => {
  it('takes no new people while it is sick, and does again once it has recovered', () => {
    const s = town();
    const [h] = settled(s, 1, 7, 4);
    h.pop = 3;
    s.tick = 20; // a multiple of the settler interval
    h.sick = { risk: 0, until: s.tick + SICK_TICKS };
    stepImmigration(s);
    expect(s.walkers.filter((w) => w.role === 'settler')).toHaveLength(0);
    expect(h.incoming).toBe(0);
    s.tick = h.sick.until;
    stepImmigration(s);
    expect(s.walkers.filter((w) => w.role === 'settler')).toHaveLength(1);
  });
});

describe('the warning is a guaranteed three months', () => {
  const GUARANTEE = TICKS_PER_MONTH * 3;

  it('a house at 100 risk that was only just warned cannot fall sick until three months have passed', () => {
    const { s, hs } = ailing();
    const h = hs[0];
    h.sick = { risk: 100, until: 0 };
    const warned = s.tick;
    let fell = -1;
    for (let t = 0; t < TICKS_PER_MONTH * 120 && fell < 0; t++) {
      s.tick++;
      stepSickness(s);
      if (h.sick.until > 0) fell = s.tick - warned;
    }
    expect(fell).toBeGreaterThanOrEqual(GUARANTEE);
  });

  it('holds in the worst Balsa street: crowded, wet, no clinic, every house warned together', () => {
    const { s, hs } = ailing();
    s.level = 'balsa';
    for (const h of hs) {
      s.tiles[(h.y - 2) * 60 + h.x] = T.water;
      h.sick = { risk: SICK_WARN, until: 0 };
    }
    const start = s.tick;
    let first = Infinity;
    for (let t = 0; t < TICKS_PER_MONTH * 60; t++) {
      s.tick++;
      stepSickness(s);
      if (hs.some((h) => h.sick!.until > 0)) {
        first = s.tick - start;
        break;
      }
    }
    expect(first).toBeLessThan(Infinity);
    expect(first).toBeGreaterThanOrEqual(GUARANTEE);
  });

  it('the clock is recorded when risk first reaches the warning, and cleared when it drops below', () => {
    const { s, hs } = ailing();
    const h = hs[0];
    h.sick = { risk: SICK_WARN - 0.001, until: 0 };
    s.tick = 10;
    stepSickness(s);
    expect(h.sick.warnAt).toBe(10);
    s.tick = 20;
    stepSickness(s);
    expect(h.sick.warnAt).toBe(10);
    onVisit(h, 'doctor');
    expect(h.sick.warnAt).toBeUndefined();
    h.sick.risk = SICK_WARN - 0.001;
    s.tick = 30;
    stepSickness(s);
    expect(h.sick.warnAt).toBe(30);
  });

  it('a bath attendant halving the risk below the warning restarts the three months', () => {
    const { hs } = ailing();
    const h = hs[0];
    h.sick = { risk: 90, until: 0, warnAt: 0 };
    onVisit(h, 'attendant');
    expect(h.sick.risk).toBe(45);
    expect(h.sick.warnAt).toBeUndefined();
  });

  it('an old save with houses already at the warning gets the three months from the load', () => {
    const { s, hs } = ailing();
    s.tick = 5000;
    hs[0].sick = { risk: 100, until: 0 }; // as an old save holds it: no warnAt
    s.tick -= s.tick % 10;
    const loaded = s.tick;
    stepSickness(s);
    expect(hs[0].sick.warnAt).toBe(loaded);
  });
});
