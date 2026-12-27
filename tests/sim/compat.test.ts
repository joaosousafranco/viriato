import { describe, expect, it } from 'vitest';
import { loadGame, Store } from '../../src/save/save';
import { paint, place } from '../../src/sim/build';
import { offerEverything } from './helpers';
import { spawnRaid } from '../../src/sim/defence';
import { createLevel, nextLevels } from '../../src/sim/levels';
import { step } from '../../src/sim/step';
import { LevelId } from '../../src/sim/types';
import oldSave from '../fixtures/save-before-groundwork.json';

/** Fields of the town itself added since the goldens were taken: a setting at its default, or a record of what happened. They do not change play. */
const BOOKKEEPING = ['tax', 'wages', 'grace', 'ledger', 'gods', 'lastGod', 'sickFrom', 'troops', 'voyages', 'closed', 'feud', 'raidedAt', 'enslaved', 'opened', 'archesEarned', 'wallDamage', 'lastFine', 'found', 'hillforts', 'campaigns', 'raceDays'];

/** FNV-1a (32 bit) over the JSON text, as 8 hex digits: pure TypeScript, so no Node typings are needed. */
const digest = (s: unknown): string => {
  const text = JSON.stringify(s, function (this: unknown, k: string, v: unknown) {
    return this === s && BOOKKEEPING.includes(k) ? undefined : v;
  });
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193) >>> 0;
  return h.toString(16).padStart(8, '0');
};

/** A fixed town on a level, run for 3000 ticks. */
function played(id: LevelId): string {
  const s = createLevel(id);
  offerEverything(s);
  s.funds = 1e6;
  paint(s, 'road', Array.from({ length: 25 }, (_, i) => ({ x: 6 + i, y: 30 })));
  for (let i = 0; i < 8; i++) place(s, 'house', 7 + i * 2, 28);
  for (let i = 0; i < 6; i++) place(s, 'house', 7 + i * 2, 31);
  place(s, 'statue', 20, 28);
  place(s, 'well', 22, 28);
  place(s, 'garden', 24, 28);
  place(s, 'granary', 26, 28);
  place(s, 'prefecture', 28, 28);
  place(s, 'market', 14, 26);
  for (let t = 0; t < 3000; t++) step(s);
  return digest(s);
}

describe('play is unchanged by the groundwork commits', () => {
  // Golden values captured by running this same script at dedad16, before the groundwork.
  const golden: Partial<Record<LevelId, string>> = {
    valley: 'f4a57451',
    estuary: 'b2deac2e',
    plain: 'b8cf1712',
    mountain: 'a0d49bb1',
  };
  for (const id of Object.keys(golden) as LevelId[])
    it(`${id}: the same town after 3000 ticks`, () => expect(played(id)).toBe(golden[id]));

  it('a save written before the groundwork loads and plays on to the same state', () => {
    const store: Store = { getItem: () => JSON.stringify(oldSave), setItem: () => {}, removeItem: () => {} };
    const r = loadGame('estuary', store);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    for (let t = 0; t < 1500; t++) step(r.state);
    // captured at dedad16: the state after the same 1500 further ticks
    expect(digest(r.state)).toBe('2d2c89e7');
  });
});

describe('raids and the ladder are unchanged for the real levels', () => {
  it('every raid of the old levels lands on the tile it did before', () => {
    // Captured at dedad16: where the first raider stands, for raids 0 to 39 on each level. On the 90 by 90 maps the south edge is row 89, not 59;
    // the place along the edge is the same.
    const before = '15,89 24,0 22,0 13,0 22,0 22,0 19,89 4,89 5,0 21,89 9,89 22,89 22,89 9,89 20,89 14,89 20,0 25,89 5,0 23,0 10,89 6,0 10,89 23,0 13,0 9,89 9,0 15,89 4,89 24,89 9,89 12,89 20,89 15,89 20,0 19,89 19,0 12,0 24,89 9,89 15,89 24,0 22,0 13,0 22,0 22,0 19,89 4,89 9,0 21,89 5,89 22,89 22,89 8,89 20,89 14,89 20,0 51,89 9,0 23,0 10,89 9,0 10,89 23,0 13,0 7,89 9,0 15,89 4,89 51,89 9,89 12,89 20,89 15,89 20,0 19,89 18,0 12,0 51,89 6,89 15,89 24,0 22,0 13,0 22,0 22,0 19,89 4,89 5,0 21,89 5,89 22,89 22,89 8,89 20,89 14,89 20,0 25,89 5,0 23,0 10,89 13,0 10,89 23,0 13,0 7,89 13,0 15,89 4,89 24,89 9,89 12,89 20,89 15,89 20,0 19,89 18,0 13,0 24,89 6,89 15,89 24,0 22,0 16,0 22,0 22,0 19,89 7,89 6,0 21,89 7,89 22,89 22,89 8,89 20,89 14,89 20,0 25,89 6,0 23,0 10,89 6,0 10,89 23,0 16,0 7,89 9,0 15,89 7,89 24,89 9,89 12,89 20,89 15,89 20,0 19,89 18,0 16,0 24,89 7,89';
    const now: string[] = [];
    for (const id of ['valley', 'estuary', 'plain', 'mountain'] as LevelId[])
      for (let r = 0; r < 40; r++) {
        const s = createLevel(id);
        s.raids = r;
        spawnRaid(s, 1);
        now.push(`${s.raiders[0].x},${s.raiders[0].y}`);
      }
    expect(now.join(' ')).toBe(before);
  });

  it('the Roman ladder is valley, then estuary, then plain or mountain, then the rungs added since', () => {
    const next = (id: LevelId) => nextLevels(id).map((l) => l.id);
    expect(next('valley')).toEqual(['estuary']);
    expect(next('estuary')).toEqual(['plain', 'mountain']);
    // the rungs added after the groundwork: both of rung 3 lead on to Mirobriga
    expect(next('plain')).toEqual(['mirobriga']);
    expect(next('mountain')).toEqual(['mirobriga']);
    expect(next('mirobriga')).toEqual(['balsa', 'vipasca']);
  });
});
