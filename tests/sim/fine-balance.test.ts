import { describe, expect, it } from 'vitest';
import { canSend, sendRequest } from '../../src/sim/favour';
import { FINE_GIFT, FINE_GOODS, canSendFine, sendFine } from '../../src/sim/fine';
import { levelById } from '../../src/sim/levels';
import { step } from '../../src/sim/step';
import { LevelId, TICKS_PER_MONTH } from '../../src/sim/types';
import { realTown, serve } from './dyflin-run';

const YEAR = TICKS_PER_MONTH * 12;
// Ribe, and the two Norse levels with the hardest favour goals (Dyflin 60; Birka 55, tied with Kaupang but with a gods goal too).
const LEVELS = ['ribe', 'birka', 'dyflin'] as LevelId[];

/**
 * Ten years of a town built from the level's own ground. The governor may answer the Jarl's requests, and may send one fine gift a year of
 * goods that came in free (raid spoils), so the gift itself is the only difference between a pair of runs.
 */
function decade(id: LevelId, o: { gifts: boolean; answers: boolean }) {
  const { s, homes } = realTown(id, { houses: 24, funds: 1e6, warehouses: 3, markets: 2, towers: 3 });
  const found = s.favour;
  let low = s.favour;
  let sent = 0;
  for (let i = 0; i < YEAR * 10 && s.status === 'playing'; i++) {
    if (i % TICKS_PER_MONTH === 0) {
      for (const h of homes) {
        const b = s.buildings.find((x) => x.id === h.id);
        if (b) {
          b.food = 1e5;
          serve(b, s.civ);
        }
      }
      if (o.answers && canSend(s)) sendRequest(s);
      if (o.gifts && !canSendFine(s) && s.tick - Math.max(0, s.lastFine) >= YEAR) {
        const w = s.buildings.find((b) => b.kind === 'warehouse');
        if (w) w.goods[FINE_GOODS[sent % 4]] = (w.goods[FINE_GOODS[sent % 4]] ?? 0) + FINE_GIFT;
      }
      if (o.gifts && canSendFine(s)) {
        const good = FINE_GOODS.find((g) => s.buildings.some((b) => (b.goods[g] ?? 0) > 0))!;
        if (sendFine(s, good)) sent++;
      }
    }
    step(s);
    low = Math.min(low, s.favour);
  }
  return { favour: Math.round(s.favour), low: Math.round(low), funds: Math.round(s.funds), sent, status: s.status, goal: levelById(id).goal.favour ?? 0, found };
}

describe('fine gifts over ten years on every Norse level', () => {
  for (const id of LEVELS) {
    it(`${id}: gifts only help favour, cost nothing, and alone do not pump favour`, () => {
      const without = decade(id, { gifts: false, answers: false });
      const gifts = decade(id, { gifts: true, answers: false });
      const care = decade(id, { gifts: false, answers: true });
      const both = decade(id, { gifts: true, answers: true });
      expect(gifts.sent).toBeGreaterThanOrEqual(8);
      expect(gifts.favour).toBeGreaterThanOrEqual(without.favour);
      expect(both.favour).toBeGreaterThanOrEqual(care.favour);
      expect(gifts.funds).toBeGreaterThanOrEqual(without.funds - 50); // goods leave the warehouse, silver does not
      // alone, a gift a year holds favour at about its start and no higher than the hardest Norse favour goal (60); answering him is worth more
      expect(gifts.favour).toBeLessThanOrEqual(60);
      expect(both.favour).toBeGreaterThan(gifts.favour);
    }, 240_000);
  }
});
