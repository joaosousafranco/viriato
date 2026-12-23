import { describe, expect, it } from 'vitest';
import { buildingAt, canPlace, paint, place, removeBuilding } from '../../src/sim/build';
import { BURN_TICKS, CALL_AT, PREFECT_RANGE } from '../../src/sim/economy';
import { roadNextTo, roadPath } from '../../src/sim/paths';
import { Building, GameState } from '../../src/sim/types';
import { ROAD_Y, run, settled, town } from './helpers';

/**
 * A town whose road runs east along the valley floor, turns north and comes back west along y = 22, so a building
 * on the north road is a long way by road but near as the crow flies. One staffed prefecture stands at the east
 * end; `granaryAt(n)` stands a granary `n` road tiles from it.
 */
function layout(): { s: GameState; post: Building; granaryAt: (tiles: number) => Building; beyond: (n: number) => Building[] } {
  const s = town();
  const loop = [];
  for (let y = 22; y < ROAD_Y; y++) loop.push({ x: 30, y });
  for (let x = 2; x < 30; x++) loop.push({ x, y: 22 });
  paint(s, 'road', loop);
  settled(s, 4);
  place(s, 'prefecture', 26, ROAD_Y + 1);
  const post = buildingAt(s, 26, ROAD_Y + 1)!;
  run(s, 30);
  expect(post.staffed).toBe(true);
  const from = roadNextTo(s, post)!;
  const granaryAt = (tiles: number) => {
    for (let x = 2; x <= 27; x++) {
      if (canPlace(s, 'granary', x, 23) !== null) continue;
      place(s, 'granary', x, 23);
      const g = buildingAt(s, x, 23)!;
      if (roadPath(s, from, roadNextTo(s, g)!)?.length === tiles) return g;
      removeBuilding(s, g);
    }
    throw new Error(`no granary spot ${tiles} tiles away`);
  };
  /** `n` lived-in houses further from the prefecture than its reach, on both sides of the north road. */
  const beyond = (n: number) => {
    const out: Building[] = [];
    for (const y of [23, 21]) {
      for (let x = 2; x <= 27 && out.length < n; x++) {
        if (canPlace(s, 'house', x, y) !== null) continue;
        place(s, 'house', x, y);
        const h = buildingAt(s, x, y)!;
        if ((roadPath(s, from, roadNextTo(s, h)!)?.length ?? 0) > PREFECT_RANGE) {
          h.level = 3;
          h.pop = 15;
          out.push(h);
        } else removeBuilding(s, h);
      }
    }
    return out;
  };
  return { s, post, granaryAt, beyond };
}

describe('a prefect can be relied on within the stated reach', () => {
  it('the reach leaves a clear margin under the time a building burns', () => {
    expect(PREFECT_RANGE).toBeGreaterThan(10);
    expect(PREFECT_RANGE / 0.125).toBeLessThan(BURN_TICKS - 40);
  });

  it('a fire at the far edge of the reach is put out before the building falls', () => {
    const { s, granaryAt } = layout();
    const g = granaryAt(PREFECT_RANGE);
    g.burn = BURN_TICKS;
    run(s, BURN_TICKS, () => g.burn === 0 || !s.buildings.includes(g));
    expect(s.buildings.includes(g)).toBe(true);
    expect(g.burn).toBe(0);
    expect(s.news).toContain('doused');
  });

  it('a fire that breaks out at any point of the cycle, with prefects already out on patrol, is put out', () => {
    for (const wait of [0, 7, 61, 133, 290]) {
      const { s, granaryAt } = layout();
      const g = granaryAt(PREFECT_RANGE);
      run(s, wait);
      g.fire = 0;
      g.burn = BURN_TICKS;
      run(s, BURN_TICKS, () => g.burn === 0 || !s.buildings.includes(g));
      expect(s.buildings.includes(g), `after ${wait}`).toBe(true);
      expect(g.burn, `after ${wait}`).toBe(0);
    }
  });

  it('a building at high fire risk just beyond the reach is not called on', () => {
    const { s, granaryAt } = layout();
    const g = granaryAt(PREFECT_RANGE + 1);
    g.fire = CALL_AT + 5;
    run(s, 400);
    expect(s.walkers.some((w) => w.role === 'prefect' && w.site === g.id)).toBe(false);
  });

  it('a building at high fire risk within the reach is called on', () => {
    const { s, granaryAt } = layout();
    const g = granaryAt(PREFECT_RANGE);
    g.fire = CALL_AT + 5;
    run(s, 40, () => s.walkers.some((w) => w.role === 'prefect' && w.site === g.id));
    expect(s.walkers.some((w) => w.role === 'prefect' && w.site === g.id)).toBe(true);
  });

  it('six houses at high risk beyond the reach do not keep the prefecture from one within it', () => {
    const { s, granaryAt, beyond } = layout();
    const near = granaryAt(PREFECT_RANGE);
    const far = beyond(6);
    expect(far.length).toBe(6);
    for (const g of far) g.fire = 95;
    near.fire = CALL_AT + 5;
    run(s, 40, () => s.walkers.some((w) => w.role === 'prefect' && w.site === near.id));
    expect(s.walkers.some((w) => w.role === 'prefect' && w.site === near.id)).toBe(true);
  });
});
