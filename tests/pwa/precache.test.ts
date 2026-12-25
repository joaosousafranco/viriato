import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { listFiles, renderWorker } from '../../pwa/precache';

function site(files: Record<string, string>): string {
  const dir = mkdtempSync(join(tmpdir(), 'pwa-'));
  for (const [f, body] of Object.entries(files)) {
    mkdirSync(join(dir, f, '..'), { recursive: true });
    writeFileSync(join(dir, f), body);
  }
  return dir;
}

describe('offline worker', () => {
  it('lists nested files, skipping the worker itself', () => {
    const dir = site({ 'index.html': 'a', 'models/farm.glb': 'b', 'assets/x.js': 'c', 'sw.js': 'old' });
    expect(listFiles(dir)).toEqual(['assets/x.js', 'index.html', 'models/farm.glb']);
  });

  it('caches the start page and every file, and the version follows the content', () => {
    const a = site({ 'index.html': 'one', 'models/farm.glb': 'b' });
    const b = site({ 'index.html': 'two', 'models/farm.glb': 'b' });
    const tpl = "const VERSION = '__VERSION__'; const FILES = __FILES__;";
    const ra = renderWorker(tpl, a, listFiles(a));
    expect(ra).toContain('["./","./index.html","./models/farm.glb"]');
    expect(ra).toBe(renderWorker(tpl, a, listFiles(a)));
    expect(renderWorker(tpl, b, listFiles(b))).not.toBe(ra);
  });
});
