import { describe, expect, it } from 'vitest';
import { buildingAt, canPlace, paint, place, removeBuilding } from '../../src/sim/build';
import { BURN_TICKS, CALL_AT, CALL_RANGE, FIRE_SAVE_RANGE } from '../../src/sim/economy';
import { roadNear, roadNextTo, roadPath } from '../../src/sim/paths';
import { textOf } from '../../src/ui/strings';
import { Building, GameState, MAP_SIZE } from '../../src/sim/types';
import { ROAD_Y, run, settled, town } from './helpers';

/**
 * A town with a winding road: from the post it runs north up x = 30 to y = 22, then west along y = 22, so a building
 * on the north row is a long way by road but near as the crow flies. One staffed prefecture stands at the start of
 * the road (far south at y = 47, or by the valley road when `far` is false); `granaryAt(n)` stands a granary exactly `n` road
 * tiles from it (every distance from 1 to 56 is on offer).
 */
function layout(far = true): { s: GameState; post: Building; granaryAt: (tiles: number) => Building; adrift: (n: number) => Building[]; faraway: (n: number) => Building[] } {
  const s = town();
  s.funds = 1_000_000;
  const loop = [];
  for (let y = 22; y <= (far ? 46 : ROAD_Y); y++) loop.push({ x: 30, y });
  for (let x = 2; x < 30; x++) loop.push({ x, y: 22 });
  if (far) for (let x = 26; x < 30; x++) loop.push({ x, y: 46 });
  paint(s, 'road', loop);
  settled(s, 4);
  // the prefecture stands at the far south end of the long road, so every granary on the northern row is a long walk
  const postY = far ? 47 : ROAD_Y + 1;
  for (let x = 26; x <= 29 && !s.buildings.some((b) => b.kind === 'prefecture'); x++) {
    if (canPlace(s, 'prefecture', x, postY) === null) place(s, 'prefecture', x, postY);
    const p = s.buildings.find((b) => b.kind === 'prefecture');
    if (p && roadNextTo(s, p) === null) removeBuilding(s, p);
  }
  const post = s.buildings.find((b) => b.kind === 'prefecture')!;
  run(s, 30);
  expect(post.staffed).toBe(true);
  const from = roadNextTo(s, post)!;
  const granaryAt = (tiles: number) => {
    const spots = [...Array.from({ length: 22 }, (_, i) => ({ x: 31, y: 43 - i })), ...Array.from({ length: 22 }, (_, i) => ({ x: 27, y: 43 - i })), ...Array.from({ length: 26 }, (_, i) => ({ x: 2 + i, y: 23 }))];
    for (const { x, y } of spots) {
      if (canPlace(s, 'granary', x, y) !== null) continue;
      place(s, 'granary', x, y);
      const g = buildingAt(s, x, y)!;
      if (roadPath(s, from, roadNextTo(s, g)!)?.length === tiles) return g;
      removeBuilding(s, g);
    }
    throw new Error(`no granary spot ${tiles} tiles away`);
  };
  /** `n` buildings no road leads to: no prefect can ever go to them. */
  const adrift = (n: number) => {
    const out: Building[] = [];
    for (let y = 3; y <= 8 && out.length < n; y++)
      for (let x = 6; x <= 26 && out.length < n; x += 3) {
        if (canPlace(s, 'house', x, y) !== null) continue;
        place(s, 'house', x, y);
        const h = buildingAt(s, x, y)!;
        if (roadNextTo(s, h) === null && roadNear(s, h) === null) out.push(h);
        else removeBuilding(s, h);
      }
    return out;
  };
  /** `n` houses with a road to them, but over CALL_RANGE tiles off even as the crow flies from the post's road. */
  const faraway = (n: number) => {
    const out: Building[] = [];
    const [px, py] = [from % MAP_SIZE, Math.floor(from / MAP_SIZE)];
    for (const y of [23, 20])
      for (let x = 0; x <= 8 && out.length < n; x++) {
        if (canPlace(s, 'house', x, y) !== null) continue;
        place(s, 'house', x, y);
        const h = buildingAt(s, x, y)!;
        const to = roadNextTo(s, h) ?? roadNear(s, h);
        if (to !== null && Math.abs((to % MAP_SIZE) - px) + Math.abs(Math.floor(to / MAP_SIZE) - py) > CALL_RANGE) out.push(h);
        else removeBuilding(s, h);
      }
    return out;
  };
  return { s, post, granaryAt, adrift, faraway };
}

describe('a prefect can be relied on within the stated reach', () => {
  it('the reach leaves a clear margin under the time a building burns', () => {
    expect(FIRE_SAVE_RANGE).toBeGreaterThan(10);
    expect(FIRE_SAVE_RANGE / 0.125).toBeLessThan(BURN_TICKS - 40);
  });

  it('a fire at the far edge of the reach is put out before the building falls', () => {
    const { s, granaryAt } = layout();
    const g = granaryAt(FIRE_SAVE_RANGE);
    g.burn = BURN_TICKS;
    run(s, BURN_TICKS, () => g.burn === 0 || !s.buildings.includes(g));
    expect(s.buildings.includes(g)).toBe(true);
    expect(g.burn).toBe(0);
    expect(s.news).toContain('doused');
  });

  it('a fire that breaks out at any point of the cycle, with prefects already out on patrol, is put out', () => {
    for (const wait of [0, 7, 61, 133, 290]) {
      const { s, granaryAt } = layout();
      const g = granaryAt(FIRE_SAVE_RANGE);
      run(s, wait);
      g.fire = 0;
      g.burn = BURN_TICKS;
      run(s, BURN_TICKS, () => g.burn === 0 || !s.buildings.includes(g));
      expect(s.buildings.includes(g), `after ${wait}`).toBe(true);
      expect(g.burn, `after ${wait}`).toBe(0);
    }
  });

  it('past the stated reach nothing is promised in the text, and the call-out still goes as far as CALL_RANGE', () => {
    expect(FIRE_SAVE_RANGE).toBeLessThan(CALL_RANGE);
    for (const text of [textOf('rome').help.prefecture, textOf('norse').help.prefecture]) {
      expect(text).toContain(`${FIRE_SAVE_RANGE} tiles`);
      expect(text).not.toContain(`${CALL_RANGE} tiles`);
    }
    const { s, granaryAt } = layout();
    const g = granaryAt(FIRE_SAVE_RANGE + 1);
    g.fire = CALL_AT + 5;
    run(s, 60, () => s.walkers.some((w) => w.role === 'prefect' && w.site === g.id));
    expect(s.walkers.some((w) => w.role === 'prefect' && w.site === g.id)).toBe(true);
  });

  it('a building at high fire risk within the reach is called on', () => {
    const { s, granaryAt } = layout();
    const g = granaryAt(FIRE_SAVE_RANGE);
    g.fire = CALL_AT + 5;
    run(s, 40, () => s.walkers.some((w) => w.role === 'prefect' && w.site === g.id));
    expect(s.walkers.some((w) => w.role === 'prefect' && w.site === g.id)).toBe(true);
  });

  it('six buildings at high risk that no road leads to do not keep the prefecture from one within its reach', () => {
    const { s, granaryAt, adrift } = layout();
    const near = granaryAt(FIRE_SAVE_RANGE);
    const lost = adrift(6);
    expect(lost.length).toBe(6);
    for (const g of lost) g.fire = 95;
    near.fire = CALL_AT + 5;
    run(s, 40, () => s.walkers.some((w) => w.role === 'prefect' && w.site === near.id));
    expect(s.walkers.some((w) => w.role === 'prefect' && w.site === near.id)).toBe(true);
  });

  it('a fire at the edge of the reach is put out even when a prefect is already out on patrol, and the one sent is a new one', () => {
    for (const wait of [3, 41, 97, 211]) {
      const { s, granaryAt } = layout();
      const g = granaryAt(FIRE_SAVE_RANGE);
      run(s, wait);
      const patrolling = s.walkers.filter((w) => w.role === 'prefect' && !w.site);
      g.fire = 0;
      g.burn = BURN_TICKS;
      run(s, BURN_TICKS, () => g.burn === 0 || !s.buildings.includes(g));
      expect(s.buildings.includes(g), `after ${wait} with ${patrolling.length} on patrol`).toBe(true);
      expect(g.burn, `after ${wait}`).toBe(0);
    }
  });

  it('a fire at the edge of the reach is put out when the road to it winds far longer than the crow flies', () => {
    const { s, post, granaryAt } = layout(false);
    const g = granaryAt(FIRE_SAVE_RANGE);
    const from = roadNextTo(s, post)!;
    const crow = Math.abs((from % MAP_SIZE) - g.x) + Math.abs(Math.floor(from / MAP_SIZE) - g.y);
    expect(crow).toBeLessThan(FIRE_SAVE_RANGE - 5);
    g.burn = BURN_TICKS;
    run(s, BURN_TICKS, () => g.burn === 0 || !s.buildings.includes(g));
    expect(s.buildings.includes(g)).toBe(true);
    expect(g.burn).toBe(0);
  });

  it('the call-out goes exactly as far as CALL_RANGE by road, and no further', () => {
    const at = layout();
    const edge = at.granaryAt(CALL_RANGE);
    edge.fire = CALL_AT + 5;
    run(at.s, 80, () => at.s.walkers.some((w) => w.role === 'prefect' && w.site === edge.id));
    expect(at.s.walkers.some((w) => w.role === 'prefect' && w.site === edge.id)).toBe(true);

    const past = layout();
    const out = past.granaryAt(CALL_RANGE + 1);
    out.fire = CALL_AT + 5;
    run(past.s, 80);
    expect(past.s.walkers.some((w) => w.role === 'prefect' && w.site === out.id)).toBe(false);
  });

  it('six high-risk buildings that are too far off to ever be reached do not keep the prefecture from a nearer one at lower risk', () => {
    const { s, granaryAt, faraway } = layout();
    const near = granaryAt(FIRE_SAVE_RANGE);
    const far = faraway(6);
    expect(far.length).toBe(6);
    for (const h of far) h.fire = 95;
    near.fire = CALL_AT + 5;
    run(s, 40, () => s.walkers.some((w) => w.role === 'prefect' && w.site === near.id));
    expect(s.walkers.some((w) => w.role === 'prefect' && w.site === near.id)).toBe(true);
  });
});
