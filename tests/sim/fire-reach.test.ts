import { describe, expect, it } from 'vitest';
import { canPlace, place } from '../../src/sim/build';
import { CALL_AT, CALL_RANGE } from '../../src/sim/economy';
import { roadNear, roadNextTo } from '../../src/sim/paths';
import { idx } from '../../src/sim/types';
import { ROAD_Y, beside, offerEverything, run, settled, town } from './helpers';

// The cards promise: a prefecture within about CALL_RANGE tiles by road sends a prefect straight to a building at high fire risk.
// At Vipasca and Bracara Augusta towers and farms burned 40 to 80 road tiles from the town's prefectures, and some towers stood on
// no street at all. The governor now sets a post beside each (rome-governor.ts, fireWatch); these tests pin the rule it relies on.
describe('a prefecture looks after what stands within its reach, walls and gates included', () => {
  /** A wall across the whole map at x = 20, with a gate where the main road crosses it. */
  function wallWithGate(s: ReturnType<typeof town>): void {
    offerEverything(s);
    for (let y = 0; y < 60; y++) {
      if (y === ROAD_Y) continue;
      if (canPlace(s, 'wall', 20, y) === null) place(s, 'wall', 20, y);
    }
    s.funds = 1e6;
    expect(place(s, 'gate', 20, ROAD_Y)).toBe(true);
  }

  it('a tower beyond a gate, within the call range by road, is run to and its fire risk falls', () => {
    const s = town();
    offerEverything(s);
    settled(s, 4);
    const post = beside(s, 'prefecture', 7);
    post.staffed = true;
    wallWithGate(s);
    const tower = beside(s, 'tower', 23);
    expect(tower.x).toBeGreaterThan(20);
    expect(tower.x - post.x).toBeLessThanOrEqual(CALL_RANGE);
    tower.fire = CALL_AT + 10;
    // a call-out goes straight there (157 ticks); a prefect only wandering past would take 400 or more
    const took = run(s, 1500, () => tower.fire < CALL_AT - 20);
    expect(tower.fire).toBeLessThan(CALL_AT - 20);
    expect(took).toBeLessThan(300);
  });

  it('the same tower with the street cut at the wall is out of reach: its risk stays high', () => {
    const s = town();
    offerEverything(s);
    settled(s, 4);
    beside(s, 'prefecture', 7).staffed = true;
    wallWithGate(s);
    const tower = beside(s, 'tower', 23);
    s.occ[idx(20, ROAD_Y)] = 0;
    tower.fire = CALL_AT + 10;
    run(s, 1500);
    expect(tower.fire).toBeGreaterThanOrEqual(CALL_AT + 10);
  });

  it('a tower with no street to it is nobody\'s call: its risk climbs to the top', () => {
    const s = town();
    offerEverything(s);
    settled(s, 4);
    beside(s, 'prefecture', 7).staffed = true;
    // far off the road, no street reaching it
    let at: { x: number; y: number } | null = null;
    for (let y = 45; y < 58 && !at; y++) for (let x = 35; x < 58 && !at; x++) if (canPlace(s, 'tower', x, y) === null) at = { x, y };
    expect(at).not.toBeNull();
    place(s, 'tower', at!.x, at!.y);
    const tower = s.buildings.find((b) => b.kind === 'tower')!;
    // the premise: no street touches or comes near it
    expect(roadNextTo(s, tower)).toBeNull();
    expect(roadNear(s, tower)).toBeNull();
    tower.fire = CALL_AT + 10;
    run(s, 800);
    expect(tower.fire).toBeGreaterThanOrEqual(CALL_AT + 10);
  });
});
