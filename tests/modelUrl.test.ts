import { describe, expect, it } from 'vitest';
import { fallbackChain, modelUrl } from '../src/render/modelUrl';

describe('where a model lives', () => {
  it('keeps Rome’s address as it always was', () => {
    expect(modelUrl('/', 'models', 'farm')).toBe('/models/farm.glb');
    expect(modelUrl('/viriato/', 'models', 'walker_priest')).toBe('/viriato/models/walker_priest.glb');
  });
  it('looks in another civilization’s folder when asked', () => {
    expect(modelUrl('/', 'models-other', 'farm')).toBe('/models-other/farm.glb');
  });
});

describe('the model a civilization falls back to', () => {
  it('tries its own folder first, then Rome’s, so a Norse town shows tinted Roman art until its own is made', () => {
    expect(modelUrl('/', 'models/norse', 'farm')).toBe('/models/norse/farm.glb');
    expect(fallbackChain('models/norse', 'farm')).toEqual(['models/norse/farm', 'models/farm']);
  });
  it('has nothing further to try for Rome', () => {
    expect(fallbackChain('models', 'farm')).toEqual(['models/farm']);
  });
});
