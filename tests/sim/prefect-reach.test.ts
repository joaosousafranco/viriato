import { describe, expect, it } from 'vitest';
import { buildingAt, canPlace, paint, place, removeBuilding } from '../../src/sim/build';
import { BURN_TICKS, CALL_AT, CALL_RANGE, PREFECT_RANGE } from '../../src/sim/economy';
import { roadNear, roadNextTo, roadPath } from '../../src/sim/paths';
import { textOf } from '../../src/ui/strings';
import { Building, GameState } from '../../src/sim/types';
import { ROAD_Y, run, settled, town } from './helpers';

/**
 * A town whose road runs east along the valley floor, turns north, and comes back west along y = 22, so a building
 * on the north road is a long way by road but near as the crow flies. One staffed prefecture stands at the east
 * end; `granaryAt(n)` stands a granary `n` road tiles from it.
 */
function layout(): { s: GameState; post: Building; granaryAt: (tiles: number) => Building; adrift: (n: number) => Building[] } {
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
  /** `n` buildings no road leads to: no prefect can ever go to them. */
  const adrift = (n: number) => {
    const out: Building[] = [];
    for (let y = 8; y <= 14 && out.length < n; y++)
      for (let x = 6; x <= 26 && out.length < n; x += 3) {
        if (canPlace(s, 'house', x, y) !== null) continue;
        place(s, 'house', x, y);
        const h = buildingAt(s, x, y)!;
        if (roadNextTo(s, h) === null && roadNear(s, h) === null) out.push(h);
        else removeBuilding(s, h);
      }
    return out;
  };
  return { s, post, granaryAt, adrift };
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

  it('past the stated reach nothing is promised in the text, and the call-out still goes as far as CALL_RANGE', () => {
    expect(PREFECT_RANGE).toBeLessThan(CALL_RANGE);
    for (const text of [textOf('rome').help.prefecture, textOf('norse').help.prefecture]) {
      expect(text).toContain(`${PREFECT_RANGE} tiles`);
      expect(text).not.toContain(`${CALL_RANGE} tiles`);
    }
    const { s, granaryAt } = layout();
    const g = granaryAt(PREFECT_RANGE + 1);
    g.fire = CALL_AT + 5;
    run(s, 60, () => s.walkers.some((w) => w.role === 'prefect' && w.site === g.id));
    expect(s.walkers.some((w) => w.role === 'prefect' && w.site === g.id)).toBe(true);
  });

  it('a building at high fire risk within the reach is called on', () => {
    const { s, granaryAt } = layout();
    const g = granaryAt(PREFECT_RANGE);
    g.fire = CALL_AT + 5;
    run(s, 40, () => s.walkers.some((w) => w.role === 'prefect' && w.site === g.id));
    expect(s.walkers.some((w) => w.role === 'prefect' && w.site === g.id)).toBe(true);
  });

  it('six buildings at high risk that no road leads to do not keep the prefecture from one within its reach', () => {
    const { s, granaryAt, adrift } = layout();
    const near = granaryAt(PREFECT_RANGE);
    const lost = adrift(6);
    expect(lost.length).toBe(6);
    for (const g of lost) g.fire = 95;
    near.fire = CALL_AT + 5;
    run(s, 40, () => s.walkers.some((w) => w.role === 'prefect' && w.site === near.id));
    expect(s.walkers.some((w) => w.role === 'prefect' && w.site === near.id)).toBe(true);
  });
});
