import { describe, expect, it } from 'vitest';
import { WORKS } from '../src/sim/types';

/** The works that have their art exported so far: each commit that adds a monument's models adds it here. */
const FILES = Object.keys(import.meta.glob('../public/models/*.glb', { eager: false }));
const DRAWN = ['cryptoporticus', 'greattheatre'];

describe('great-work models', () => {
  for (const kind of DRAWN) {
    it(`${kind} has a model for each stage and one for the finished work`, () => {
      expect(Object.keys(WORKS)).toContain(kind);
      for (const name of [kind, ...[1, 2, 3, 4].map((n) => `${kind}_stage${n}`)]) expect(FILES, name).toContain(`../public/models/${name}.glb`);
    });
  }
});
