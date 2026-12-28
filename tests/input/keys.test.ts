import { afterEach, describe, expect, it, vi } from 'vitest';
import { createKeys } from '../../src/input/keys';

describe('keys', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('knows whether the player is at the keyboard or the pointer', () => {
    const on: Record<string, (e: unknown) => void> = {};
    vi.stubGlobal('window', { addEventListener: (t: string, f: (e: unknown) => void) => void (on[t] = f) });
    vi.stubGlobal('HTMLInputElement', class {});
    const pressed: string[] = [];
    const keys = createKeys((k) => void pressed.push(k));
    expect(keys.inUse()).toBe(false);
    on.keydown({ key: 'G', preventDefault() {} });
    expect(pressed).toEqual(['g']);
    expect(keys.inUse()).toBe(true);
    on.pointerdown({});
    expect(keys.inUse()).toBe(false);
  });
});
