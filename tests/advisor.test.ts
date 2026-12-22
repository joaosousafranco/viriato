import { describe, expect, it } from 'vitest';
import { addAdvisorTab, advisorTabs } from '../src/ui/advisor';

describe('the advisor tabs', () => {
  it('start as Town and Viriato, and new tabs can join, before another or at the end', () => {
    expect(advisorTabs().map((t) => t.id).slice(0, 2)).toEqual(['town', 'viriato']);
    addAdvisorTab({ id: 'gods', label: 'Gods', render: () => {} }, 'viriato');
    addAdvisorTab({ id: 'taxes', label: 'Taxes', render: () => {} });
    const ids = advisorTabs().map((t) => t.id);
    expect(ids.indexOf('gods')).toBe(ids.indexOf('viriato') - 1);
    expect(ids[ids.length - 1]).toBe('taxes');
  });
  it('refuses the same id twice', () => {
    expect(() => addAdvisorTab({ id: 'town', label: 'Again', render: () => {} })).toThrow();
  });
});
