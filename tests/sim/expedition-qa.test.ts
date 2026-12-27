import { describe, expect, it } from 'vitest';
import { RAIDER_HP, stepDefence } from '../../src/sim/defence';
import { canPact, canStorm, pact, stepHillforts, storm } from '../../src/sim/hillforts';
import { levelById } from '../../src/sim/levels';
import { holdRace } from '../../src/sim/races';
import { ORDERS, Order, SOLDIER_HP, muster, setOrder, stepTroops, troopOf } from '../../src/sim/troops';
import { Raider, hash, idx } from '../../src/sim/types';
import { beside, settled, town } from './helpers';

// ---- battle orders, fought to the end

const MEN = 10;
const FOES = 8;

/** A camped cohort and a band of one arm coming at it from where the seed says; what the cohort has lost when the band is gone. */
function fight(order: Order, arm: Raider['arm'], seed: number): number {
  const s = town();
  settled(s, 8, 14);
  const fort = beside(s, 'fort', 8);
  fort.staffed = true;
  fort.workers = MEN;
  muster(s);
  s.nextRaid = 1e12;
  const t = troopOf(s, fort.id)!;
  setOrder(s, fort.id, order);
  t.standard = idx(20, 40);
  t.men = Array.from({ length: MEN }, () => ({ x: fort.x + 1, y: fort.y + 1, hp: SOLDIER_HP, path: [], state: 'home' as const }));
  for (let i = 0; i < 1500; i++) {
    s.tick++;
    stepTroops(s);
  }
  expect(t.men.every((m) => m.state === 'out' && !m.path.length), `${order} is in camp`).toBe(true);
  const camped = t.men.reduce((a, m) => a + m.hp, 0);
  const side = Math.floor(hash(seed, 1) * 4);
  for (let k = 0; k < FOES; k++) {
    const along = Math.floor(hash(seed, 2, k) * 7) - 3;
    const far = 6 + Math.floor(hash(seed, 3, k) * 3);
    const [dx, dy] = [[along, far], [far, along], [along, -far], [-far, along]][side];
    const x = 20 + dx;
    const y = 40 + dy;
    const path = Array.from({ length: far }, (_, j) => idx(Math.round(x - (dx * (j + 1)) / far), Math.round(y - (dy * (j + 1)) / far)));
    s.raiders.push({ id: s.nextId++, x, y, path, hp: RAIDER_HP, prey: -1, work: 0, fleeing: false, ...(arm ? { arm } : {}) });
  }
  for (let i = 0; i < 600 && s.raiders.length; i++) {
    s.tick++;
    stepDefence(s);
    stepTroops(s);
  }
  return camped - t.men.reduce((a, m) => a + m.hp, 0);
}

const total = (order: Order, arm: Raider['arm']): number => Array.from({ length: 20 }, (_, seed) => fight(order, arm, seed)).reduce((a, b) => a + b, 0);

describe('choosing the order matters over a whole fight (20 bands of each arm)', { timeout: 120_000 }, () => {
  it.each([
    ['bow', 'shields', 'spears'],
    ['horse', 'spears', 'shields'],
  ] as const)('against %s, %s loses fewer than the line and %s more', (arm, right, wrong) => {
    const line = total('line', arm);
    const all = Object.fromEntries(ORDERS.map((o) => [o, total(o, arm)]));
    expect(all[right], JSON.stringify(all)).toBeLessThan(line);
    expect(all[wrong], JSON.stringify(all)).toBeGreaterThan(line);
  });
});

// ---- what must be refused

function war(men = 10) {
  const s = town();
  s.level = 'bracara';
  settled(s, 8, 14);
  const store = beside(s, 'warehouse', 20);
  const fort = beside(s, 'fort', 8);
  fort.staffed = true;
  fort.workers = men;
  muster(s);
  return { s, fort, store, ids: levelById('bracara').hillforts! };
}
const home = (s: ReturnType<typeof war>['s'], fort: number): number => troopOf(s, fort)!.men.filter((m) => m.state === 'home').length;

describe('hill towns refuse what they should', () => {
  it('cannot be allied or marched on from another town’s level, and nothing is spent', () => {
    const { s, fort, store } = war();
    const far = levelById('emerita').hillforts![0];
    store.goods.arms = store.goods.oil = store.goods.pots = store.goods.wine = 99;
    const had = { ...store.goods };
    expect(canPact(s, far)).toBe('known');
    expect(pact(s, far)).toBe(false);
    expect(canStorm(s, fort.id, far)).toBe('known');
    expect(storm(s, fort.id, far)).toBe(false);
    expect(store.goods).toEqual(had);
    expect(s.campaigns).toEqual([]);
    expect(home(s, fort.id)).toBe(10);
  });

  it('cannot be marched on twice, nor allied while men are on the way', () => {
    const { s, fort, store, ids } = war();
    const other = beside(s, 'fort', 26);
    other.staffed = true;
    other.workers = 8;
    muster(s);
    store.goods.pots = store.goods.oil = store.goods.wine = store.goods.arms = 99;
    expect(storm(s, fort.id, ids[0])).toBe(true);
    expect(canStorm(s, other.id, ids[0])).toBe('campaign');
    expect(storm(s, other.id, ids[0])).toBe(false);
    expect(canPact(s, ids[0])).toBe('campaign');
    expect(pact(s, ids[0])).toBe(false);
    expect(home(s, other.id)).toBe(8);
  });

  it('cannot be marched on from a building that is not a fort’s cohort', () => {
    const { s, store, ids } = war();
    store.staffed = true;
    expect(storm(s, store.id, ids[0])).toBe(false);
    expect(storm(s, 999_999, ids[0])).toBe(false);
    expect(s.campaigns).toEqual([]);
  });

  it('gives up the march when the only fort falls while the men are away', () => {
    const { s, fort, ids } = war();
    storm(s, fort.id, ids[0]);
    s.buildings = s.buildings.filter((b) => b.id !== fort.id);
    s.tick++;
    stepTroops(s);
    expect(s.campaigns).toEqual([]);
    expect(s.troops).toEqual([]);
    expect(s.news).toContain('cohortScattered');
    stepHillforts(s);
    expect(s.hillforts).toEqual({});
  });

  it('brings each of two cohorts home at its own time and price when their forts become one', () => {
    const { s, fort, ids } = war(10);
    const other = beside(s, 'fort', 26);
    other.staffed = true;
    other.workers = 10;
    muster(s);
    storm(s, fort.id, ids[0]);
    storm(s, other.id, ids[1]);
    const [first, second] = s.campaigns;
    Object.assign(first, { won: false, fell: 5, back: s.tick + 100 });
    Object.assign(second, { won: false, fell: 5, back: s.tick + 200 });
    s.buildings = s.buildings.filter((b) => b.id !== fort.id);
    s.tick++;
    stepTroops(s);
    const men = () => troopOf(s, other.id)!.men;
    s.tick = first.back;
    stepHillforts(s);
    expect(men().filter((m) => m.state === 'away'), 'the second cohort is still on the road').toHaveLength(10);
    s.tick = second.back;
    stepHillforts(s);
    expect(men().filter((m) => m.state === 'away')).toHaveLength(0);
    expect(men()).toHaveLength(10);
  });
});

describe('a finished game holds no race', () => {
  it.each(['won', 'lost'] as const)('once it is %s', (status) => {
    const s = town();
    beside(s, 'circus', 20).staffed = true;
    s.funds = 1000;
    s.status = status;
    expect(holdRace(s)).toBe(false);
    expect(s.funds).toBe(1000);
  });
});
