import { describe, expect, it } from 'vitest';
import { KINDS } from '../src/sim/types';
import { CATEGORIES, categoryOf } from '../src/ui/categories';

describe('build menu categories', () => {
  it('lists every building and land tool exactly once', () => {
    const all = CATEGORIES.flatMap((c) => c.tools);
    expect([...all].sort()).toEqual([...Object.keys(KINDS), 'clear', 'demolish'].sort());
    expect(new Set(all).size).toBe(all.length);
  });
  it('finds the category a tool belongs to', () => {
    expect(categoryOf('granary')).toBe('food');
    expect(categoryOf('theatre')).toBe('culture');
    expect(categoryOf('demolish')).toBe('land');
  });
});
