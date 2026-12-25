import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

/** Every file under `dir` as a '/'-separated path relative to it, sorted, leaving out the service worker itself. */
export function listFiles(dir: string): string[] {
  const out: string[] = [];
  const walk = (d: string): void => {
    for (const name of readdirSync(d)) {
      const p = join(d, name);
      if (statSync(p).isDirectory()) walk(p);
      else out.push(relative(dir, p).split(sep).join('/'));
    }
  };
  walk(dir);
  return out.filter((f) => f !== 'sw.js' && !f.endsWith('.map')).sort();
}

/** The service worker source with this build's file list and a version that changes whenever any file does. */
export function renderWorker(template: string, dir: string, files: string[]): string {
  const hash = createHash('sha256').update(template);
  for (const f of files) hash.update(f).update(readFileSync(join(dir, f)));
  // './' is the page itself (the start URL), cached as the same bytes as index.html
  const list = ['./', ...files.map((f) => `./${f}`)];
  return template.replace('__VERSION__', hash.digest('hex').slice(0, 12)).replace('__FILES__', JSON.stringify(list));
}
