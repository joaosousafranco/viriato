import { describe, expect, it } from 'vitest';
import { MAX_DISTANCE, clampTarget, createRig, leaveStreet, nextCamera, openingView, streetCanStand } from '../src/render/cameras';
import { place } from '../src/sim/build';
import { coreOf, createLevel, createValley, levelById, LEVELS } from '../src/sim/levels';
import { T, idx, MAP_SIZE } from '../src/sim/types';

const DEG = Math.PI / 180;

describe('camera rig', () => {
  it('keeps the look-at target inside the map', () => {
    expect(clampTarget(-5, MAP_SIZE + 10)).toEqual({ x: 0, z: MAP_SIZE });
    expect(clampTarget(12.5, 30)).toEqual({ x: 12.5, z: 30 });
  });
  it('lets street view stand on roads and open land but not water or buildings', () => {
    const s = createValley();
    place(s, 'granary', 10, 25);
    place(s, 'house', 8, 29);
    expect(streetCanStand(s, 2.5, 30.5)).toBe(true);
    expect(streetCanStand(s, 8.5, 29.5)).toBe(true); // vacant plot
    expect(streetCanStand(s, 11.5, 26.5)).toBe(false);
    const w = s.tiles.indexOf(T.water);
    expect(streetCanStand(s, (w % MAP_SIZE) + 0.5, Math.floor(w / MAP_SIZE) + 0.5)).toBe(false);
    expect(streetCanStand(s, -1, 5)).toBe(false);
    expect(s.tiles[idx(2, 30)]).toBe(T.grass);
  });
  it('snaps classic rotation to quarter turns offset by 45 degrees', () => {
    const rig = createRig();
    rig.setMode('classic', createValley());
    rig.rotate(0.6);
    rig.snap();
    rig.update(5);
    expect(rig.yaw).toBeCloseTo(45 * DEG, 5);
    rig.rotate(1.0);
    rig.snap();
    rig.update(5);
    expect(rig.yaw).toBeCloseTo(135 * DEG, 5);
    rig.tilt(0.5);
    expect(rig.pitch).toBeCloseTo(35 * DEG, 5);
  });
  it('clamps free camera tilt and zoom', () => {
    const rig = createRig();
    expect(rig.mode).toBe('free');
    rig.tilt(5);
    expect(rig.pitch).toBeCloseTo(86 * DEG, 5);
    rig.tilt(-5);
    expect(rig.pitch).toBeCloseTo(6 * DEG, 5);
    rig.zoom(1000);
    rig.update(5);
    expect(rig.distance).toBeCloseTo(MAX_DISTANCE, 3);
    expect(MAX_DISTANCE).toBeGreaterThanOrEqual(MAP_SIZE * 1.5);
    rig.zoom(0.00001);
    rig.update(5);
    expect(rig.distance).toBeCloseTo(2.2, 3);
  });
  it('opens over the level own land, a little way in from where the road reaches it', () => {
    expect(openingView(createValley())).toEqual({ x: 14, z: 30 });
    for (const level of LEVELS) {
      const core = coreOf(level);
      const at = openingView(createLevel(level.id));
      expect(at.x - core.x, level.id).toBeGreaterThanOrEqual(14);
      expect(at.x - core.x, level.id).toBeLessThanOrEqual(46);
      expect(at.z - core.y, level.id).toBeGreaterThanOrEqual(14);
      expect(at.z - core.y, level.id).toBeLessThanOrEqual(46);
    }
    const rig = createRig();
    rig.reset(openingView(createLevel('balsa')));
    const core = coreOf(levelById('balsa'));
    expect(rig.target.z).toBe(core.y + 14);
  });
  it('walks in street view without entering buildings', () => {
    const s = createValley();
    place(s, 'granary', 6, 28);
    const rig = createRig();
    rig.setMode('street', s);
    expect(rig.mode).toBe('street');
    expect(streetCanStand(s, rig.target.x, rig.target.z)).toBe(true);
    for (let i = 0; i < 400; i++) {
      rig.move(1, 0.3, 0.05, s);
      expect(streetCanStand(s, rig.target.x, rig.target.z)).toBe(true);
    }
    rig.setMode('classic', s);
    expect(rig.mode).toBe('classic');
  });
});

describe('camera cycle', () => {
  it('reaches every view again from any view, leaving street the way the exit button does', () => {
    for (const start of ['free', 'classic', 'street'] as const) {
      const seen = new Set<string>();
      let m: 'free' | 'classic' | 'street' = start;
      for (let i = 0; i < 6; i++) {
        // the camera button is hidden in street view: only the exit button works there
        m = m === 'street' ? leaveStreet() : nextCamera(m);
        seen.add(m);
      }
      expect([...seen].sort()).toEqual(['classic', 'free', 'street']);
    }
  });
});
