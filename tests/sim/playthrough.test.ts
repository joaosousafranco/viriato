import { describe, expect, it } from 'vitest';
import { canPlace, demolish, paint, place } from '../../src/sim/build';
import { createValley } from '../../src/sim/levels';
import { roadNextTo } from '../../src/sim/paths';
import { population } from '../../src/sim/economy';
import { report, step } from '../../src/sim/step';
import { GameState, KINDS } from '../../src/sim/types';

const row = (y: number, x0: number, x1: number) => Array.from({ length: x1 - x0 + 1 }, (_, i) => ({ x: x0 + i, y }));
const col = (x: number, y0: number, y1: number) => Array.from({ length: y1 - y0 + 1 }, (_, i) => ({ x, y: y0 + i }));

/** The scripted town from the plan: 40 plots, 3 wells, services, and optionally farms. */
function buildTown(withFarms: boolean): GameState {
  const s = createValley();
  paint(s, 'road', [...row(30, 6, 31), ...row(26, 6, 20), ...col(6, 27, 29), ...col(20, 27, 29), ...col(28, 20, 29), ...col(28, 31, 40)]);
  paint(s, 'house', [...row(29, 8, 19), ...row(31, 8, 19), ...row(27, 8, 15), ...row(25, 8, 15)]);
  for (const [x, y] of [[9, 28], [13, 28], [16, 28]]) expect(place(s, 'well', x, y)).toBe(true);
  expect(place(s, 'prefecture', 21, 29)).toBe(true);
  expect(place(s, 'market', 22, 28)).toBe(true);
  expect(place(s, 'granary', 24, 27)).toBe(true);
  expect(place(s, 'market', 16, 24)).toBe(true);
  expect(place(s, 'shrine', 18, 24)).toBe(true);
  expect(place(s, 'prefecture', 16, 27)).toBe(true);
  expect(place(s, 'forum', 17, 27)).toBe(true);
  expect(place(s, 'shrine', 21, 31)).toBe(true);
  if (withFarms) {
    let farms = 0;
    for (let y = 18; y < 42 && farms < 3; y++)
      for (let x = 22; x < 36 && farms < 3; x++) {
        if (canPlace(s, 'farm', x, y) !== null) continue;
        place(s, 'farm', x, y);
        const b = s.buildings[s.buildings.length - 1];
        if (roadNextTo(s, b) === null) {
          demolish(s, x, y);
          s.funds += KINDS.farm.cost;
        } else farms++;
      }
    expect(farms).toBe(3);
  }
  expect(s.buildings.filter((b) => b.kind === 'house').length).toBe(40);
  expect(s.funds).toBeGreaterThan(0);
  return s;
}

describe('level 1 play-through', { timeout: 30_000 }, () => {
  it('wins with the full food chain and never goes broke', () => {
    const s = buildTown(true);
    let lowest = s.funds;
    for (let i = 0; i < 40000 && s.status === 'playing'; i++) {
      step(s);
      lowest = Math.min(lowest, s.funds);
    }
    expect(s.status).toBe('won');
    expect(lowest).toBeGreaterThan(-500);
    expect(s.tick).toBeLessThan(40000);
  });

  it('cannot win without farms: settlers keep coming but the town stays hungry', () => {
    const s = buildTown(false);
    for (let i = 0; i < 12000 && s.status === 'playing'; i++) step(s);
    const hs = s.buildings.filter((b) => b.kind === 'house');
    expect(Math.max(...hs.map((h) => h.level))).toBeLessThanOrEqual(2);
    expect(population(s)).toBeGreaterThanOrEqual(150);
    expect(s.status).toBe('playing');
    expect(report(s).hungry).toBe(true);
  });
});
