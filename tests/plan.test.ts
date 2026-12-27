import { describe, expect, it } from 'vitest';
import { createRig } from '../src/render/cameras';
import { place } from '../src/sim/build';
import { createLevel, createValley } from '../src/sim/levels';
import { T, TICKS_PER_MONTH, idx, MAP_SIZE } from '../src/sim/types';
import { PLAN, planColours, townLine } from '../src/ui/plan';

describe('the small plan of a town', () => {
  it('shows the lie of the land and what the player has built on it', () => {
    const s = createValley();
    place(s, 'house', 8, 29);
    place(s, 'granary', 10, 31);
    place(s, 'wall', 5, 34);
    place(s, 'aqueduct', 6, 34);
    const c = planColours(s);
    expect(c.length).toBe(MAP_SIZE * MAP_SIZE);
    expect(c[s.tiles.indexOf(T.water)]).toBe(PLAN.water);
    expect(c[s.tiles.indexOf(T.forest)]).toBe(PLAN.forest);
    expect(c[idx(20, 30)]).toBe(PLAN.grass);
    expect(c[idx(2, 30)]).toBe(PLAN.road);
    expect(c[idx(8, 29)]).toBe(PLAN.plot);
    expect(c[idx(11, 32)]).toBe(PLAN.works);
    expect(c[idx(5, 34)]).toBe(PLAN.wall);
    expect(c[idx(6, 34)]).toBe(PLAN.aqueduct);
    s.buildings.find((b) => b.kind === 'house')!.level = 3;
    expect(planColours(s)[idx(8, 29)]).toBe(PLAN.house);
  });

  it('browns the grass in dry country', () => {
    expect(planColours(createLevel('plain'))[idx(3, 28)]).toBe(PLAN.parched);
  });
});

describe('what the front page says about a saved town', () => {
  it('gives its people, money and date in a sentence', () => {
    const s = createValley();
    expect(townLine(s)).toBe('0 people and 3000 denarii in Jan, year 1.');
    s.tick = TICKS_PER_MONTH * 26;
    s.funds = 12.7;
    place(s, 'house', 8, 29);
    s.buildings[0].pop = 1;
    s.funds = 12.7;
    expect(townLine(s)).toBe('1 person and 12 denarii in Mar, year 3.');
  });

  it('says when the goal has been reached or the town has gone under', () => {
    const s = createValley();
    s.wonOnce = true;
    expect(townLine(s)).toContain('Goal reached.');
    s.status = 'lost';
    s.funds = -600;
    expect(townLine(s)).toContain('Gone bankrupt.');
    expect(townLine(s)).not.toContain('Goal reached.');
    // a town lost with money in hand was lost to the clock
    s.funds = 100;
    expect(townLine(s)).toContain('Ran out of time.');
  });
});

describe('opening a town', () => {
  it('puts the camera back over the road in, wherever it was left', () => {
    const rig = createRig();
    const start = { x: rig.target.x, z: rig.target.z, yaw: rig.yaw, distance: rig.distance };
    rig.pan(500, 300);
    rig.rotate(2);
    rig.zoom(3);
    rig.update(5);
    rig.reset();
    rig.update(5);
    expect(rig.target.x).toBeCloseTo(start.x, 5);
    expect(rig.target.z).toBeCloseTo(start.z, 5);
    expect(rig.yaw).toBeCloseTo(start.yaw, 5);
    expect(rig.distance).toBeCloseTo(start.distance, 3);
  });
});
