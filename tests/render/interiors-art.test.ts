import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { figureUrls } from '../../src/render/interiors';

const PUBLIC = join(__dirname, '../../public/');

describe('the people indoors wear the town’s own dress', () => {
  for (const art of ['models', 'models/norse']) {
    it(`come from ${art}, and every one is there`, () => {
      const urls = figureUrls(art);
      expect(urls.length).toBeGreaterThan(10);
      for (const url of urls) {
        expect(url.startsWith(`${art}/walker_`)).toBe(true);
        expect(existsSync(join(PUBLIC, url))).toBe(true);
      }
    });
  }
});
