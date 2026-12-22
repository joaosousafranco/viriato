import { describe, expect, it } from 'vitest';
import { modelUrl } from '../src/render/modelUrl';

describe('where a model lives', () => {
  it('keeps Rome’s address as it always was', () => {
    expect(modelUrl('/', 'models', 'farm')).toBe('/models/farm.glb');
    expect(modelUrl('/viriato/', 'models', 'walker_priest')).toBe('/viriato/models/walker_priest.glb');
  });
  it('looks in another civilization’s folder when asked', () => {
    expect(modelUrl('/', 'models-other', 'farm')).toBe('/models-other/farm.glb');
  });
});
