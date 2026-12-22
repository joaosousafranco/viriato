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

  it('marks the gods, the sick and the army in its own art', () => {
    for (const n of ['banner', 'banner_cloth', 'garland', 'blight', 'curse', 'sickmark', 'standard']) expect(FILES.has(n), n).toBe(true);
  });

  it('has its ships: the longship the game sails, moored, hauled out, and the knarr', () => {
    for (const n of ['ship', 'ship_moored', 'ship_hauled', 'knarr']) expect(FILES.has(n), n).toBe(true);
  });

  it('has the boat shed in each state, the fish rack and the Jarl\'s Hall at every stage, for the kinds that will come', () => {
    for (const n of ['boatshed', 'boatshed_berth1', 'boatshed_berth2', 'boatshed_stocks', 'fishrack', 'fishrack_bare', 'jarlshall', ...[1, 2, 3, 4].map((k) => `jarlshall_stage${k}`)]) expect(FILES.has(n), n).toBe(true);
  });

  it('gives al-Andalus its caravan, raider and ship', () => {
    const andalus = new Set(Object.keys(import.meta.glob('../public/models/andalus/*.glb', { eager: false })).map((f) => f.replace('../public/models/andalus/', '').replace('.glb', '')));
    for (const n of ['walker_caravan', 'walker_raider', 'ship']) expect(andalus.has(n), n).toBe(true);
  });
});
