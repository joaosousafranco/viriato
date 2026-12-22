import { describe, expect, it } from 'vitest';
import { LEVELS } from '../../src/sim/levels';
import { tenYears as run } from './ladder-run';

const memo = new Map<string, ReturnType<typeof run>>();
const tenYears = (id: Parameters<typeof run>[0]): ReturnType<typeof run> => memo.get(id) ?? (memo.set(id, run(id)), memo.get(id)!);

/** Ten simulated years of the same looked-after town on each rung, against the Valley's (docs/scope/vikings-implementation-plan.md, slice 7). */
describe('ten years of a looked-after town on each Norse rung, against the Valley', { timeout: 30_000 }, () => {
  const valley = tenYears('valley');
  const rungs = LEVELS.filter((l) => l.civ === 'norse' && l.step <= 5);
  it('the Valley loses its houses to raiders and to nothing else', () => {
    expect(valley.lost.fire + valley.lost.collapse).toBe(0);
  });
  it.each(rungs.map((l) => [l.id] as const))('%s: the ground takes the whole ring of houses, and fire and collapse take none of them', (id) => {
    const t = tenYears(id);
    expect(t.houses).toBe(20);
    expect(t.lost.fire + t.lost.collapse).toBe(0);
    expect(t.status).toBe('playing');
    // raiders cost a defended peace town no more than the Valley's cost it; a war rung (larger bands, `bandBonus`) may cost a few houses more
    const war = !!LEVELS.find((l) => l.id === id)!.war;
    expect(t.housesLost).toBeLessThanOrEqual(valley.housesLost + (war ? 6 : 0));
  });
  // What the raiders did over ten years to the defended town, rung by rung (measured; the run is deterministic, so a range is a guard against drift)
  const PINS: Record<string, { raids: [number, number]; slain: [number, number]; housesLost: [number, number] }> = {
    fjord: { raids: [5, 7], slain: [20, 45], housesLost: [0, 2] },
    ribe: { raids: [3, 5], slain: [8, 20], housesLost: [0, 2] },
    kaupang: { raids: [5, 7], slain: [20, 45], housesLost: [8, 18] },
    hedeby: { raids: [8, 12], slain: [75, 135], housesLost: [11, 20] },
    birka: { raids: [5, 7], slain: [20, 45], housesLost: [0, 3] },
    dyflin: { raids: [4, 6], slain: [15, 35], housesLost: [5, 13] },
    jorvik: { raids: [7, 11], slain: [120, 210], housesLost: [8, 17] },
  };
  it.each(rungs.map((l) => [l.id] as const))('%s: raids, raiders slain and houses lost stay within the measured range', (id) => {
    const t = tenYears(id);
    const pin = PINS[id];
    expect(pin, `a pin for ${id}`).toBeDefined();
    expect(t.raids).toBeGreaterThanOrEqual(pin.raids[0]);
    expect(t.raids).toBeLessThanOrEqual(pin.raids[1]);
    expect(t.slain).toBeGreaterThanOrEqual(pin.slain[0]);
    expect(t.slain).toBeLessThanOrEqual(pin.slain[1]);
    expect(t.housesLost).toBeGreaterThanOrEqual(pin.housesLost[0]);
    expect(t.housesLost).toBeLessThanOrEqual(pin.housesLost[1]);
  });
  it('the war rungs are met with more raids and more raiders than their peace twins', () => {
    for (const [war, peace] of [['hedeby', 'kaupang'], ['jorvik', 'dyflin']] as const) {
      expect(tenYears(war).raids, `${war} raids`).toBeGreaterThan(tenYears(peace).raids);
      expect(tenYears(war).slain, `${war} slain`).toBeGreaterThan(tenYears(peace).slain);
    }
  });
  it('is the same every time', () => {
    expect(run('ribe')).toEqual(tenYears('ribe'));
  });
});
