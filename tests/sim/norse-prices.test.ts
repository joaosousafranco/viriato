import { describe, expect, it } from 'vitest';
import { CIVS } from '../../src/sim/civs';
import { IMPORT_MARKUP } from '../../src/sim/trade';
import { PRICES } from '../../src/sim/types';

// Measured in a ten-year run of every Norse level: a town that buys silver to make brooches for Hedeby and Dyflin lost
// money on each (silver cost 12 to bring in, a brooch sold for 9), the only workshop in either civilization that did.
describe('a workshop whose material is bought in still pays', () => {
  for (const civ of CIVS.filter((c) => c.playable)) {
    for (const [kind, material] of Object.entries(civ.uses)) {
      const product = civ.makes[kind as keyof typeof civ.makes];
      if (!product || product === 'food') continue;
      it(`${civ.id}: ${product} sells for more than ${material} costs to import`, () => {
        expect(PRICES[product]).toBeGreaterThan(Math.ceil(PRICES[material!] * IMPORT_MARKUP));
      });
    }
  }
});
