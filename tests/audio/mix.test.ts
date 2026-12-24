import { describe, expect, it } from 'vitest';
import { cityMix, LAYERS } from '../../src/audio/mix';
import { beside, run, settled, town } from '../sim/helpers';

const view = { x: 14, z: 30, radius: 20 };
const far = { x: 14, z: 30, radius: 1 };

describe('city mix', () => {
  it('hears a fire in view and not one outside it', () => {
    const s = town();
    const b = beside(s, 'house', 7);
    b.burn = 100;
    expect(cityMix(s, { x: b.x, z: b.y, radius: 20 }, false).fire).toBeGreaterThan(0);
    expect(cityMix(s, { x: b.x + 200, z: b.y, radius: 20 }, false).fire).toBe(0);
  });
  it('hears a staffed workshop and not an idle one', () => {
    const s = town();
    settled(s, 6);
    const w = beside(s, 'pottery', 7);
    run(s, 400, () => w.staffed);
    expect(w.staffed).toBe(true);
    const at = { x: w.x, z: w.y, radius: 20 };
    expect(cityMix(s, at, false).work).toBeGreaterThan(0);
    w.staffed = false;
    w.workers = 0;
    expect(cityMix(s, at, false).work).toBe(0);
  });
  it('hears a building under repair', () => {
    const s = town();
    const b = beside(s, 'house', 7);
    s.walkers.push({ id: 999, role: 'engineer', home: b.id, target: b.id, x: b.x, y: b.y, path: [], cargo: 0, steps: 0, prev: 0, returning: false, work: 5, site: b.id });
    expect(cityMix(s, { x: b.x, z: b.y, radius: 20 }, false).building).toBeGreaterThan(0);
  });
  it('is all nature on empty valley land', () => {
    const s = town();
    const m = cityMix(s, { x: 40, z: 10, radius: 15 }, false);
    expect(m.nature).toBeGreaterThan(0.5);
    expect(m.crowd).toBe(0);
  });
  it('keeps every town layer silent while paused', () => {
    const s = town();
    const b = beside(s, 'house', 7);
    b.burn = 100;
    const m = cityMix(s, { x: b.x, z: b.y, radius: 20 }, true);
    for (const l of LAYERS) expect(m[l]).toBe(0);
  });
  it('is deterministic and stays between 0 and 1', () => {
    const s = town();
    settled(s, 8);
    run(s, 200);
    const a = cityMix(s, view, false);
    expect(cityMix(s, view, false)).toEqual(a);
    for (const l of LAYERS) expect(a[l]).toBeGreaterThanOrEqual(0), expect(a[l]).toBeLessThanOrEqual(1);
    expect(cityMix(s, far, false)).toBeDefined();
  });
});
