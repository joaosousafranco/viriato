import { describe, expect, it } from 'vitest';
import { civById } from '../src/sim/civs';
import { CROP_KINDS } from '../src/sim/crops';
import { TILE_KINDS } from '../src/sim/types';

/** The Norse models exported so far: a kind the Fjord offers must not fall back to Rome's tinted art. */
const FILES = new Set(Object.keys(import.meta.glob('../public/models/norse/*.glb', { eager: false })).map((f) => f.replace('../public/models/norse/', '').replace('.glb', '')));

describe('Norse building models', () => {
  const kinds = civById('norse').kinds.filter((k) => !TILE_KINDS.includes(k));

  for (const kind of kinds) {
    it(`${kind} has its own model`, () => {
      const names = kind === 'house' ? [0, 1, 2, 3, 4, 5, 6, 7, 8].map((n) => `house${n}`) : [kind];
      for (const n of names) expect(FILES.has(n), `public/models/norse/${n}.glb`).toBe(true);
    });
  }

  for (const kind of CROP_KINDS.filter((k) => civById('norse').kinds.includes(k))) {
    it(`${kind} has all four crop stages`, () => {
      for (let n = 0; n < 4; n++) expect(FILES.has(`${kind}_crop${n}`), `${kind}_crop${n}`).toBe(true);
    });
  }

  it('has rubble for what falls', () => expect(FILES.has('rubble')).toBe(true));

  it('has a walking figure for every role the town draws', () => {
    const roles = ['peasant', 'raider', 'charioteer', 'engineer', 'soldier', 'porter', 'caravan', 'settler', 'homeless', 'leaver', 'cart', 'buyer', 'seller', 'prefect', 'priest', 'taxman', 'attendant', 'doctor', 'teacher', 'actor', 'gladiator', 'librarian', 'barber'];
    for (const r of roles) expect(FILES.has(`walker_${r}`), `walker_${r}`).toBe(true);
  });
});
