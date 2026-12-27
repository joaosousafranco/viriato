import { describe, expect, it } from 'vitest';
import { ARCHER_RANGE, RAIDER_HP, RAIDER_SPEED, RIDER_SPEED, nextBand, spawnRaid, stepDefence } from '../../src/sim/defence';
import { levelOf } from '../../src/sim/levels';
import { COHORT_MAX, ORDERS, Order, SOLDIER_HP, SOLDIER_SPEED, muster, setOrder, setStandard, stepTroops, troopOf } from '../../src/sim/troops';
import { GameState, MAP_SIZE, Raider, TICKS_PER_MONTH, idx } from '../../src/sim/types';
import { Store, loadGame, saveGame } from '../../src/save/save';
import { beside, settled, town } from './helpers';

/** The town as it comes back from its slot. */
function reload(s: GameState): GameState {
  const box = new Map<string, string>();
  const store = { getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => void box.set(k, v), removeItem: (k: string) => void box.delete(k) } as Store;
  saveGame(s, store);
  const r = loadGame(s.level, store);
  if (!r.ok) throw new Error(r.reason);
  return r.state;
}

function withFort() {
  const s = town();
  settled(s, 8, 14);
  const fort = beside(s, 'fort', 8);
  fort.staffed = true;
  fort.workers = 8;
  muster(s);
  return { s, fort, t: troopOf(s, fort.id)! };
}

const foe = (s: GameState, x: number, y: number, arm?: Raider['arm']): Raider => {
  const r: Raider = { id: s.nextId++, x, y, path: [], hp: RAIDER_HP, prey: -1, work: -1e9, fleeing: false, ...(arm ? { arm } : {}) };
  s.raiders.push(r);
  return r;
};

/** One volley: the cohort's men stand at the given places, the foes where they are. */
function volley(s: GameState): void {
  s.tick = 1000;
  stepTroops(s);
}

function setup(order: Order, places: [number, number][]) {
  const { s, fort, t } = withFort();
  t.men = places.map(([x, y]) => ({ x, y, hp: SOLDIER_HP, path: [], state: 'out' as const }));
  t.standard = idx(20, 20);
  setOrder(s, fort.id, order);
  return { s, t };
}

const lost = (men: { hp: number }[], n: number): number => n * SOLDIER_HP - men.reduce((a, m) => a + m.hp, 0);

describe('what each order is good and bad against', () => {
  const taken = (order: Order, arm: Raider['arm'], at = 1): number => {
    const { s, t } = setup(order, [[20, 20]]);
    foe(s, 20 + at, 20, arm);
    volley(s);
    return lost(t.men, 1);
  };
  const dealt = (order: Order, arm: Raider['arm']): number => {
    const { s } = setup(order, [[20, 20]]);
    const r = foe(s, 21, 20, arm);
    volley(s);
    return RAIDER_HP - r.hp;
  };

  it('keeps the old duel for the line: three given, two taken', () => {
    expect(dealt('line', undefined)).toBe(3);
    expect(taken('line', undefined)).toBe(2);
  });
  it('turns arrows on shields and halves the foot’s blow, at half the damage given', () => {
    expect(taken('shields', 'bow', 3)).toBeCloseTo(0.5);
    expect(taken('line', 'bow', 3)).toBe(2);
    expect(taken('shields', undefined)).toBe(1);
    expect(taken('shields', 'horse')).toBe(taken('line', 'horse'));
    expect(dealt('shields', undefined)).toBe(1.5);
  });
  it('stops riders on spears and is open to arrows', () => {
    expect(taken('line', 'horse')).toBe(3);
    expect(taken('spears', 'horse')).toBe(1.5);
    expect(dealt('spears', 'horse')).toBe(6);
    expect(dealt('spears', undefined)).toBe(3);
    expect(taken('spears', 'bow', 3)).toBe(3);
  });
  it('pays horns only on a foe with men on two opposite sides, and leaves them open to riders and arrows', () => {
    const one = setup('horns', [[19, 20]]);
    const a = foe(one.s, 20, 20);
    volley(one.s);
    expect(RAIDER_HP - a.hp).toBe(3);
    const two = setup('horns', [[19, 20], [21, 20]]);
    const b = foe(two.s, 20, 20);
    volley(two.s);
    expect(RAIDER_HP - b.hp).toBe(12);
    expect(taken('horns', 'horse')).toBe(4.5);
    expect(taken('horns', 'bow', 3)).toBe(2.5);
  });
  it('lets the archer shoot from four tiles, at one man, and not beyond', () => {
    const near = setup('line', [[20, 20], [20, 21]]);
    foe(near.s, 20 + ARCHER_RANGE, 20, 'bow');
    volley(near.s);
    expect(lost(near.t.men, 2)).toBe(2);
    const far = setup('line', [[20, 20]]);
    foe(far.s, 20 + ARCHER_RANGE + 1, 20, 'bow');
    volley(far.s);
    expect(lost(far.t.men, 1)).toBe(0);
  });
});

describe('riders are fast', () => {
  it('covers more ground in a tick than a man on foot', () => {
    const { s } = withFort();
    const walk = foe(s, 2, 2);
    const ride = foe(s, 2, 5, 'horse');
    for (const r of [walk, ride]) {
      r.work = 0;
      r.path = [idx(r.x + 10, r.y)];
    }
    s.nextRaid = 1e12;
    stepDefence(s);
    expect(walk.x - 2).toBeCloseTo(RAIDER_SPEED);
    expect(ride.x - 2).toBeCloseTo(RIDER_SPEED);
  });
});

describe('the cohort’s places by order', () => {
  const camp = (order: Order) => {
    const { s, fort, t } = withFort();
    setOrder(s, fort.id, order);
    const at = idx(fort.x + 1, fort.y + 9);
    setStandard(s, fort.id, at);
    for (let i = 0; i < 2000; i++) {
      s.tick++;
      stepTroops(s);
    }
    return t.men.map((m) => [Math.round(m.x) - (at % MAP_SIZE), Math.round(m.y) - Math.floor(at / MAP_SIZE)]);
  };
  const distinct = (p: number[][]) => new Set(p.map(String)).size;

  it('stands each order in its own shape', () => {
    const shapes = ORDERS.map((o) => String([...new Set(camp(o).map(String))].sort()));
    expect(new Set(shapes).size).toBe(ORDERS.length);
  });
  it('packs a full cohort behind shields into a block three wide and four deep, a place to each man', () => {
    const { s, fort, t } = withFort();
    fort.goods.arms = 16;
    s.tick = TICKS_PER_MONTH;
    for (let i = 0; i < COHORT_MAX; i++, s.tick += TICKS_PER_MONTH) muster(s);
    expect(t.men).toHaveLength(COHORT_MAX);
    setOrder(s, fort.id, 'shields');
    const at = idx(fort.x + 1, fort.y + 9);
    setStandard(s, fort.id, at);
    for (let i = 0; i < 3000; i++) {
      s.tick++;
      stepTroops(s);
    }
    const p = t.men.map((m) => [Math.round(m.x) - (at % MAP_SIZE), Math.round(m.y) - Math.floor(at / MAP_SIZE)]);
    expect(distinct(p)).toBe(COHORT_MAX);
    const span = (k: number): number => Math.max(...p.map((q) => q[k])) - Math.min(...p.map((q) => q[k])) + 1;
    expect([span(0), span(1)]).toEqual([3, 4]);
  });
  it('opens the horns away from the fort', () => {
    // the standard is south of the fort: the arms reach further south than the middle
    const p = camp('horns');
    const tips = p.filter(([x]) => Math.abs(x) === 2);
    const middle = p.filter(([x]) => x === 0);
    expect(Math.max(...tips.map(([, y]) => y))).toBeGreaterThan(Math.max(...middle.map(([, y]) => y)));
  });
  it('marches slower behind shields', () => {
    const { s, fort, t } = withFort();
    setOrder(s, fort.id, 'shields');
    t.men = [{ x: 10, y: 10, hp: SOLDIER_HP, state: 'out', path: [idx(15, 10)] }];
    t.standard = idx(15, 10);
    s.tick = 1;
    stepTroops(s);
    expect(t.men[0].x - 10).toBeCloseTo(SOLDIER_SPEED * 0.6);
  });
});

describe('who is in a band', () => {
  it('is all on foot where the level does not mix its bands, and before the raid it names', () => {
    const { s } = withFort();
    expect(levelOf(s).mixed).toBeUndefined();
    s.raids = 9;
    expect(nextBand(s)).toMatchObject({ bow: 0, horse: 0 });
  });
  it('brings archers and riders to a war level from the third raid, as foretold', () => {
    const s = town();
    s.level = 'bracara';
    const mixed = levelOf(s).mixed!;
    expect(mixed).toBeDefined();
    s.raids = mixed.from - 1;
    expect(nextBand(s)).toMatchObject({ bow: 0, horse: 0 });
    let bows = 0;
    let horses = 0;
    for (let n = mixed.from; n < mixed.from + 20; n++) {
      s.raids = n;
      s.raiders = [];
      const told = nextBand(s);
      spawnRaid(s, told.n);
      expect(s.raiders.filter((r) => r.arm === 'bow')).toHaveLength(told.bow);
      expect(s.raiders.filter((r) => r.arm === 'horse')).toHaveLength(told.horse);
      bows += told.bow;
      horses += told.horse;
    }
    expect(bows).toBeGreaterThan(0);
    expect(horses).toBeGreaterThan(0);
  });
  it('keeps the bands Viriato sends on foot', () => {
    const s = town();
    s.level = 'bracara';
    s.raids = 9;
    spawnRaid(s, 8, true);
    expect(s.raiders.some((r) => r.arm)).toBe(false);
  });
});

describe('orders and arms in a saved town', () => {
  it('loads a save without them, and drops ones it does not know', () => {
    const { s, t } = withFort();
    foe(s, 3, 3);
    expect(reload(s).troops[0].order).toBeUndefined();
    (t as { order?: string }).order = 'testudo';
    (s.raiders[0] as { arm?: string }).arm = 'elephant';
    const back = reload(s);
    expect(back.troops[0].order).toBeUndefined();
    expect(back.raiders[0].arm).toBeUndefined();
  });
});
