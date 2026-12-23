import { describe, expect, it } from 'vitest';
import { toastQueue } from '../src/ui/toasts';

describe('the toast queue', () => {
  it('shows the first line at once and the rest one after another, none lost', () => {
    const q = toastQueue();
    expect(q.push('a')).toBe('a');
    for (const m of ['b', 'c', 'd', 'e', 'f']) expect(q.push(m)).toBeNull();
    const shown = ['a'];
    for (let m = q.next(); m; m = q.next()) shown.push(m);
    expect(shown).toEqual(['a', 'b', 'c', 'd', 'e', 'f']);
  });
  it('shows a new line at once when the queue has run dry', () => {
    const q = toastQueue();
    q.push('a');
    expect(q.next()).toBeNull();
    expect(q.push('b')).toBe('b');
  });
  it('does not repeat the same line twice in a row', () => {
    const q = toastQueue();
    q.push('a');
    q.push('a');
    expect(q.next()).toBeNull();
  });
  it('holds long lines longer, and each line shorter when others wait', () => {
    const q = toastQueue();
    q.push('a');
    const alone = q.hold('x'.repeat(60));
    q.push('b');
    expect(q.hold('x'.repeat(60))).toBeLessThan(alone);
    expect(q.hold('x'.repeat(60))).toBeGreaterThanOrEqual(1800);
  });
  it('forgets everything when cleared', () => {
    const q = toastQueue();
    q.push('a');
    q.push('b');
    q.clear();
    expect(q.next()).toBeNull();
    expect(q.push('c')).toBe('c');
  });
});
