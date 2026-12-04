import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  server: { port: 5183, host: true },
  test: { environment: 'node', include: ['tests/**/*.test.ts'] },
} as never);
