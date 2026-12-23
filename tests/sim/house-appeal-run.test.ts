import { expect, it } from 'vitest';
import { levelNeeds, needs } from '../../src/sim/houses';
import { GameState } from '../../src/sim/types';
import { governor } from './rome-governor';

/** Houses that fell a level this tick although every service their old level asks for was still met: only their surroundings can have failed them. */
function appealFalls(levels: Map<number, number>, s: GameState): number {
  let falls = 0;
  for (const h of s.buildings) {
    if (h.kind !== 'house') continue;
    const was = levels.get(h.id);
    levels.set(h.id, h.level);
    if (was === undefined || h.level >= was || was < 5) continue;
    const n = needs(s, h);
    let served = true;
    for (let l = 1; l <= was; l++) if (!levelNeeds(s.civ, l).every((k) => n[k])) served = false;
    if (served) falls++;
  }
  return falls;
}

// The honest governor plays Emerita for 12 years (or until it wins), with no help from the test. A house that rises to 5 into surroundings it cannot keep, and falls
// back with every service still met, is the flicker this guards against (Emerita once lost 45 houses that way in ten years; with the check moved down a level the old rule gives 5 here, the new 0).
it('no house falls from level 5 for its surroundings alone over twelve years of emerita', () => {
  const g = governor('emerita');
  const levels = new Map<number, number>();
  let falls = 0;
  let top = 0;
  g.run(12, () => {
    falls += appealFalls(levels, g.s);
    for (const h of g.s.buildings) if (h.kind === 'house') top = Math.max(top, h.level);
    return false;
  });
  expect(top).toBeGreaterThanOrEqual(5); // the run does reach the levels that ask for surroundings
  expect(falls, `top ${top}`).toBe(0);
}, 180_000);
