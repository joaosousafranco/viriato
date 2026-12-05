import { describe, expect, it } from 'vitest';
import { BURN_TICKS } from '../../src/sim/economy';
import { beside, run, settled, town } from './helpers';

describe('fires and repairs take time and people', () => {
  it('a building at full risk catches light, burns for a while and then falls', () => {
    const s = town();
    const g = beside(s, 'granary', 12);
    g.fire = 100;
    run(s, 3000, () => g.burn > 0);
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

  it('houses grow shabby too but never fall down for it', () => {
    const s = town();
    const [h] = settled(s, 1);
    run(s, 100);
    expect(h.wear).toBeGreaterThan(0);
    h.wear = 100;
    run(s, 3000);
    expect(s.buildings.includes(h)).toBe(true);
  });
});
