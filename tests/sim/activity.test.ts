import { describe, expect, it } from 'vitest';
import { paint } from '../../src/sim/build';
import { BURN_TICKS } from '../../src/sim/economy';
import { beside, run, settled, town } from './helpers';

describe('fires and repairs take time and people', () => {
  it('a building at full risk catches light, burns for a while and then falls', () => {
    const s = town();
    const g = beside(s, 'granary', 12);
    g.fire = 100;
    run(s, 40000, () => g.burn > 0);
    expect(g.burn).toBeGreaterThan(0);
    expect(s.news).toContain('ablaze');
    expect(s.buildings.includes(g)).toBe(true);
    run(s, BURN_TICKS + 1);
    expect(s.buildings.includes(g)).toBe(false);
    expect(s.rubble.length).toBe(9);
    expect(s.news).toContain('fire');
  });

  it('a prefect runs to a fire, stands dousing it and saves the building', () => {
    const s = town();
    settled(s, 4);
    beside(s, 'prefecture', 12);
    const g = beside(s, 'granary', 20);
    run(s, 20);
    g.burn = BURN_TICKS;
    run(s, BURN_TICKS, () => s.walkers.some((w) => w.role === 'prefect' && w.site === g.id && (w.work ?? 0) > 0));
    const prefect = s.walkers.find((w) => w.site === g.id && (w.work ?? 0) > 0)!;
    expect(prefect).toBeDefined();
    expect(g.burn).toBeGreaterThan(0);
    const { x, y } = prefect;
    run(s, 5);
    expect([prefect.x, prefect.y]).toEqual([x, y]);
    run(s, BURN_TICKS, () => g.burn === 0);
    expect(s.buildings.includes(g)).toBe(true);
    expect(g.burn).toBe(0);
    expect(g.fire).toBeLessThan(1);
    expect(s.news).toContain('doused');
  });

  it('an engineer stops beside a badly worn building and mends it', () => {
    const s = town();
    settled(s, 4);
    const g = beside(s, 'granary', 12);
    beside(s, 'engineer', 16);
    g.wear = 80;
    run(s, 600, () => s.walkers.some((w) => w.role === 'engineer' && w.site === g.id && (w.work ?? 0) > 0));
    expect(s.walkers.some((w) => w.role === 'engineer' && w.site === g.id && (w.work ?? 0) > 0)).toBe(true);
    expect(g.wear).toBeGreaterThanOrEqual(80);
    run(s, 100, () => g.wear < 1);
    expect(g.wear).toBeLessThan(1);
  });

  it('a street of shabby houses does not keep the engineer from the buildings that could fall', () => {
    const s = town();
    const hs = settled(s, 14);
    beside(s, 'engineer', 7);
    const g = beside(s, 'granary', 7);
    for (const h of hs) h.wear = 90;
    g.wear = 90;
    let stops = 0;
    let was = false;
    const took = run(s, 1500, () => {
      const now = s.walkers.some((w) => w.role === 'engineer' && !!w.work);
      if (now && !was) stops++;
      was = now;
      return g.wear < 10;
    });
    expect(took).toBeLessThan(600);
    // one stop mends everything in reach: no standing about house by house
    expect(stops).toBeLessThanOrEqual(6);
    run(s, 1500);
    expect(hs.filter((h) => h.wear < 30).length).toBeGreaterThan(hs.length / 2);
  });

  it('sends the engineer straight to a building close to falling, and the prefect to one close to catching fire', () => {
    const s = town();
    settled(s, 6);
    beside(s, 'engineer', 7);
    beside(s, 'prefecture', 7);
    // a maze of side streets by the posts, to lose a wandering patrol in
    const maze = [];
    for (let x = 8; x <= 16; x++) for (let y = 14; y <= 26; y++) if (x % 2 === 0 || y % 2 === 0) maze.push({ x, y });
    paint(s, 'road', maze);
    const far = beside(s, 'granary', 26);
    far.wear = 95;
    far.fire = 95;
    run(s, 500, () => far.wear < 10 && far.fire < 10);
    expect(far.wear).toBeLessThan(10);
    expect(far.fire).toBeLessThan(10);
  });

  it('on the way to a call and on the way home they see to what they pass', () => {
    const s = town();
    settled(s, 6);
    beside(s, 'engineer', 7);
    beside(s, 'prefecture', 7);
    const mid = beside(s, 'granary', 16);
    const far = beside(s, 'granary', 26);
    mid.wear = mid.fire = 50; // not bad enough to be called to
    far.wear = far.fire = 95;
    run(s, 400, () => far.wear < 10 && far.fire < 10);
    expect(mid.wear).toBeLessThan(10);
    expect(mid.fire).toBeLessThan(10);
  });

  it('a building at full risk does not go at once: there is time to answer the warning', () => {
    const s = town();
    const all = [beside(s, 'granary', 8), beside(s, 'granary', 12), beside(s, 'granary', 16), beside(s, 'granary', 20), beside(s, 'granary', 24)];
    for (const g of all) g.wear = 100;
    run(s, 400);
    expect(all.filter((g) => s.buildings.includes(g)).length).toBeGreaterThanOrEqual(4);
  });

  it('every building wears and can fall, houses and small posts included', () => {
    const s = town();
    const [h] = settled(s, 1);
    const shrine = beside(s, 'shrine', 12);
    run(s, 100);
    expect(h.wear).toBeGreaterThan(0);
    expect(shrine.wear).toBeGreaterThan(0);
    h.wear = shrine.wear = 100;
    run(s, 30000, () => !s.buildings.includes(h) && !s.buildings.includes(shrine));
    expect(s.buildings.includes(h)).toBe(false);
    expect(s.buildings.includes(shrine)).toBe(false);
    expect(s.ruins.map((r) => r.cause)).toEqual(['collapse', 'collapse']);
  });
});
