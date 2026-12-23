import { describe, expect, it } from 'vitest';
import { buildingAt, canPlace, paint, place } from '../../src/sim/build';
import { BURN_TICKS } from '../../src/sim/economy';
import { roadNextTo, roadPath } from '../../src/sim/paths';
import { spawn } from '../../src/sim/walkers';
import { Building, Kind, KINDS } from '../../src/sim/types';
import { ROAD_Y, offerEverything, run, settled, town } from './helpers';

/**
 * A far prefecture A has sent a prefect to a building at high fire risk and he is still on the road when it
 * ignites. Near post B, well inside the reach every card promises, must not stand idle because the site is taken.
 */
/** A building touching the road, at the first spot from `from` that fits. */
function onRoad(s: ReturnType<typeof town>, kind: Kind, from: number, row = ROAD_Y): Building {
  const size = KINDS[kind].size;
  for (let x = from; x < 28; x++)
    for (const y of [row - size, row + 1])
      if (canPlace(s, kind, x, y) === null) {
        place(s, kind, x, y);
        return buildingAt(s, x, y)!;
      }
  throw new Error(`no room for ${kind}`);
}

function scene() {
  const s = town();
  offerEverything(s);
  s.funds = 1e6;
  // a loop: the main road, up the east end, and back west along y = 20, so a post on the loop's far arm is long by road and near as the crow flies
  const loop = [];
  for (let y = 20; y < ROAD_Y; y++) loop.push({ x: 30, y });
  for (let x = 6; x < 30; x++) loop.push({ x, y: 20 });
  paint(s, 'road', loop);
  settled(s, 6);
  const g = onRoad(s, 'granary', 7);
  const near = onRoad(s, 'prefecture', 14);
  const far = onRoad(s, 'prefecture', 8, 20);
  run(s, 40);
  expect(far.staffed && near.staffed).toBe(true);
  // no patrols: only a call-out in answer to the fire can bring a prefect
  s.walkers = s.walkers.filter((w) => w.role !== 'prefect');
  far.cooldown = near.cooldown = 1e9;
  const to = roadNextTo(s, g)!;
  const lenFar = roadPath(s, roadNextTo(s, far)!, to)!.length;
  const lenNear = roadPath(s, roadNextTo(s, near)!, to)!.length;
  return { s, far, near, g, to, lenFar, lenNear };
}

describe('a far prefect already on the way does not keep the near post from saving a burning building', () => {
  it('the scene is what the test says: far is beyond what can be walked in time, near is well inside', () => {
    const { lenFar, lenNear } = scene();
    expect(lenFar * 8).toBeGreaterThan(BURN_TICKS - 40);
    expect(lenNear).toBeLessThan(20);
  });

  it('the building is doused before it falls', () => {
    const { s, far, g, to } = scene();
    spawn(s, 'prefect', far, roadNextTo(s, far)!, { site: g.id, path: roadPath(s, roadNextTo(s, far)!, to)! });
    g.fire = 100;
    g.burn = BURN_TICKS;
    run(s, BURN_TICKS, () => g.burn === 0 || !s.buildings.includes(g));
    expect(s.buildings.includes(g)).toBe(true);
    expect(g.burn).toBe(0);
  });

  it('at most one extra prefect is sent, and only the near post sends him', () => {
    const { s, far, near, g, to } = scene();
    spawn(s, 'prefect', far, roadNextTo(s, far)!, { site: g.id, path: roadPath(s, roadNextTo(s, far)!, to)! });
    g.fire = 100;
    g.burn = BURN_TICKS;
    let most = 0;
    run(s, 120, () => {
      most = Math.max(most, s.walkers.filter((w) => w.role === 'prefect' && w.site === g.id).length);
      return false;
    });
    expect(most).toBe(2);
    expect(s.walkers.filter((w) => w.role === 'prefect' && w.site === g.id).every((w) => w.home === far.id || w.home === near.id)).toBe(true);
  });

  it('no second prefect when the one on the way is already the nearest', () => {
    const { s, near, g, to } = scene();
    spawn(s, 'prefect', near, roadNextTo(s, near)!, { site: g.id, path: roadPath(s, roadNextTo(s, near)!, to)! });
    g.fire = 100;
    g.burn = BURN_TICKS;
    let most = 0;
    run(s, 60, () => {
      most = Math.max(most, s.walkers.filter((w) => w.role === 'prefect' && w.site === g.id).length);
      return false;
    });
    expect(most).toBe(1);
  });
});
