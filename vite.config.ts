import { readFileSync, writeFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import { listFiles, renderWorker } from './pwa/precache.ts';

/** After a production build, write dist/sw.js: it precaches every built file and every public/ asset (models, audio, icons). */
const offlineWorker = {
  name: 'viriato-offline-worker',
  apply: 'build',
  closeBundle() {
    const dir = 'dist';
    writeFileSync(`${dir}/sw.js`, renderWorker(readFileSync('pwa/sw.js', 'utf8'), dir, listFiles(dir)));
  },
};

export default defineConfig({
  base: './',
  plugins: [offlineWorker],
  server: { port: 5183, host: true },
  test: { environment: 'node', include: ['tests/**/*.test.ts'] },
} as never);
