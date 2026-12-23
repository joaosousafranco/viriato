import { describe, expect, it } from 'vitest';
import { berthModel } from '../src/render/berths';
import { kindOfModel } from '../src/render/models';

describe('the boat shed with ships in its berths', () => {
  it('is the plain shed while the ships are out on the water, or none are home', () => {
    expect(berthModel(true, 0)).toBe('boatshed');
    expect(berthModel(true, 2)).toBe('boatshed');
    expect(berthModel(false, 0)).toBe('boatshed');
  });
  it('shows the hulls drawn up in their berths in the winter, one or two', () => {
    expect(berthModel(false, 1)).toBe('boatshed_berth1');
    expect(berthModel(false, 2)).toBe('boatshed_berth2');
    expect(berthModel(false, 5)).toBe('boatshed_berth2');
  });
  it('belongs to the boat shed, so Rome never asks for it', () => {
    expect(kindOfModel('boatshed_berth1')).toBe('boatshed');
  });
});
