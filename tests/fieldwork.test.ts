import { describe, expect, it } from 'vitest';
import { fieldWorkers } from '../src/render/fieldwork';
import { place, buildingAt } from '../src/sim/build';
import { createValley } from '../src/sim/levels';
import { KINDS, T, idx } from '../src/sim/types';

function farmTown() {
  const s = createValley();
  for (let y = 20; y < 23; y++) for (let x = 20; x < 23; x++) s.tiles[idx(x, y)] = T.fertile;
  place(s, 'farm', 20, 20);
  const farm = buildingAt(s, 20, 20)!;
  return { s, farm };
}

describe('workers in the fields', () => {
  it('nobody is out when the farm has no hands', () => {
    const { s } = farmTown();
    expect(fieldWorkers(s, 0, () => 0)).toEqual([]);
  });

  it('more hands on the farm put more people in the field, up to three', () => {
    const { s, farm } = farmTown();
    farm.staffed = true;
    farm.workers = 1;
    expect(fieldWorkers(s, 0, () => 0).length).toBe(1);
    farm.workers = KINDS.farm.workers;
    expect(fieldWorkers(s, 0, () => 0).length).toBe(3);
  });

  it('they keep inside the farm whichever way it faces, and they move', () => {
    const { s, farm } = farmTown();
    farm.staffed = true;
    farm.workers = KINDS.farm.workers;
    for (const turns of [0, 1, 2, 3]) {
      const seen = new Set<string>();
      for (let t = 0; t < 4000; t += 7) {
        for (const w of fieldWorkers(s, t, () => turns)) {
          expect(w.x).toBeGreaterThan(20);
          expect(w.x).toBeLessThan(23);
          expect(w.z).toBeGreaterThan(20);
          expect(w.z).toBeLessThan(23);
          seen.add(`${w.id}:${w.x.toFixed(1)}:${w.z.toFixed(1)}`);
        }
      }
      expect(seen.size).toBeGreaterThan(30);
    }
  });

  it('any staffed building has someone of its trade busy at the front, and an idle one has nobody', () => {
    const { s } = farmTown();
    place(s, 'pottery', 30, 20);
    place(s, 'prefecture', 34, 20);
    const pottery = buildingAt(s, 30, 20)!;
    const prefecture = buildingAt(s, 34, 20)!;
    expect(fieldWorkers(s, 0, () => 0)).toEqual([]);
    pottery.staffed = prefecture.staffed = true;
    pottery.workers = KINDS.pottery.workers;
    prefecture.workers = KINDS.prefecture.workers;
    for (const turns of [0, 1, 2, 3])
      for (let t = 0; t < 2000; t += 13) {
        const hands = fieldWorkers(s, t, () => turns);
        expect(hands.map((h) => h.role).sort()).toEqual(['porter', 'porter', 'prefect']);
        for (const h of hands.filter((x) => x.role === 'porter')) {
          expect(h.x).toBeGreaterThan(30);
          expect(h.x).toBeLessThan(32);
          expect(h.z).toBeGreaterThan(20);
          expect(h.z).toBeLessThan(22);
        }
      }
  });

  it('a burning farm sends its people out of the field', () => {
    const { s, farm } = farmTown();
    farm.staffed = true;
    farm.workers = 3;
    farm.burn = 100;
    expect(fieldWorkers(s, 0, () => 0)).toEqual([]);
  });
});

describe('porters at a dock', () => {
  it('carry between the storehouse and the quay, without stepping off it into the water', () => {
    const s = createValley();
    for (let x = 0; x < 60; x++) s.tiles[idx(x, 19)] = T.water;
    for (let y = 20; y < 23; y++) for (let x = 20; x < 23; x++) s.tiles[idx(x, y)] = T.grass;
    place(s, 'dock', 20, 20);
    const dock = buildingAt(s, 20, 20)!;
    dock.staffed = true;
    dock.workers = KINDS.dock.workers;
    let nearest = Infinity;
    for (let t = 0; t < 4000; t += 7)
      for (const w of fieldWorkers(s, t, () => 0)) {
        expect(w.role).toBe('porter');
        expect(w.z).toBeGreaterThan(20);
        nearest = Math.min(nearest, w.z);
      }
    // the water is to the north, so some of them get close to that edge
    expect(nearest).toBeLessThan(20.5);
  });
});

describe('a fort whose cohort is out', () => {
  function fortTown() {
    const s = createValley();
    place(s, 'fort', 20, 20);
    const fort = buildingAt(s, 20, 20)!;
    fort.staffed = true;
    fort.workers = 10;
    s.troops.push({ fort: fort.id, standard: 5, men: [{ x: 1, y: 1, hp: 20, path: [], state: 'home' }, { x: 1, y: 1, hp: 20, path: [], state: 'home' }] });
    return { s, fort };
  }

  it('shows men in its yard while any are at home', () => {
    const { s } = fortTown();
    expect(fieldWorkers(s, 0, () => 0).length).toBeGreaterThan(0);
    s.troops[0].men[0].state = 'out';
    expect(fieldWorkers(s, 0, () => 0).length).toBeGreaterThan(0);
  });

  it('shows a single soldier on watch, not an empty yard, once every man is out or hurt', () => {
    const { s } = fortTown();
    const full = fieldWorkers(s, 0, () => 0).length;
    s.troops[0].men[0].state = 'out';
    s.troops[0].men[1].state = 'wounded';
    const watch = fieldWorkers(s, 0, () => 0);
    expect(watch).toHaveLength(1);
    expect(full).toBeGreaterThan(1);
  });
});

describe('the crews of the great works', () => {
  it('builders carry and stoop inside the site while it goes up; a finished work has its own people', () => {
    for (const [kind, size, finished] of [['cryptoporticus', 3, 'attendant'], ['greattheatre', 5, 'actor']] as const) {
      const s = createValley();
      place(s, kind, 20, 20);
      const w = buildingAt(s, 20, 20)!;
      w.staffed = true;
      w.workers = KINDS[kind].workers;
      w.build!.started = true;
      for (const turns of [0, 1, 2, 3])
        for (let t = 0; t < 3000; t += 11) {
          const hands = fieldWorkers(s, t, () => turns);
          expect(hands.length).toBe(3);
          for (const h of hands) {
            expect(h.role).toBe('porter');
            expect(h.x).toBeGreaterThan(20);
            expect(h.x).toBeLessThan(20 + size);
            expect(h.z).toBeGreaterThan(20);
            expect(h.z).toBeLessThan(20 + size);
          }
        }
      delete w.build;
      expect(fieldWorkers(s, 0, () => 0).every((h) => h.role === finished)).toBe(true);
    }
  });
});
