import { describe, expect, it } from 'vitest';
import { canPlace, place } from '../../src/sim/build';
import { createLevel, levelById } from '../../src/sim/levels';
import { step } from '../../src/sim/step';
import { openRoute, setTrade } from '../../src/sim/trade';
import { canStartStage, stageNeeds, startStage } from '../../src/sim/works';
import { GameState, KINDS, Kind, MAP_SIZE, TICKS_PER_MONTH, WORKS, WorkKind, idx } from '../../src/sim/types';
import { meetAllNeeds } from './helpers';

/**
 * A balance run: a modest, well-run town on the level's own land, with a player who starts each stage the moment
 * it can be paid for. How long does the work take, and what holds it up?
 */
function town(id: 'aeminium' | 'emerita', work: WorkKind, kinds: [Kind, number][], routes: Parameters<typeof openRoute>[1][] = []): GameState {
  const s = createLevel(id);
  const start = s.funds;
  s.funds = 1e6;
  const ey = s.entry.y;
  let run = s.entry.x;
  for (let x = s.entry.x; x < MAP_SIZE - 3; x++) {
    if (s.occ[idx(x, ey)] !== -1 && canPlace(s, 'road', x, ey) !== null) break;
    if (s.occ[idx(x, ey)] !== -1) place(s, 'road', x, ey);
    run = x;
  }
  const beside = (kind: Kind): boolean => {
    const size = KINDS[kind].size;
    for (let x = s.entry.x + 1; x <= run - size; x++)
      for (const y of [ey - size, ey + 1]) if (canPlace(s, kind, x, y) === null) return place(s, kind, x, y);
    return false;
  };
  expect(beside(work), 'room for the work beside the entry road').toBe(true);
  for (const [k, n] of kinds) for (let i = 0; i < n; i++) beside(k);
  for (let i = 0; i < 30; i++) beside('house');
  for (const b of s.buildings)
    if (b.kind === 'house') {
      [b.level, b.pop, b.food] = [3, 15, 1e4];
      meetAllNeeds(b);
    }
  for (const r of routes) openRoute(s, r);
  if (routes.length) setTrade(s, 'ore', 'import');
  s.wonOnce = true;
  // what the town cost to set up comes out of the level's funds
  s.funds = start - (1e6 - s.funds);
  return s;
}

/** Months until the work stands finished, or Infinity if it is not within the cap. */
function monthsToFinish(s: GameState, work: WorkKind, cap = 60): number {
  const w = s.buildings.find((b) => b.kind === work)!;
  for (let t = 0; t < TICKS_PER_MONTH * cap && w.build; t++) {
    if (!w.build.started && canStartStage(s, w) === null) startStage(s, w);
    step(s);
  }
  return w.build ? Infinity : s.tick / TICKS_PER_MONTH;
}

const floor = (k: WorkKind): number => WORKS[k].reduce((n, st) => n + st.months, 0);

describe('a work can be finished in a reasonable time (balance)', () => {
  it('Aeminium: the Cryptoporticus from its own claypits, lumberyard and mine, in about as long as the crew needs', () => {
    const s = town('aeminium', 'cryptoporticus', [['mine', 1], ['lumberyard', 1], ['claypit', 2], ['forum', 2], ['engineer', 1], ['prefecture', 1], ['warehouse', 2]]);
    const months = monthsToFinish(s, 'cryptoporticus');
    expect(months).toBeGreaterThanOrEqual(floor('cryptoporticus'));
    expect(months).toBeLessThanOrEqual(floor('cryptoporticus') * 1.3);
    expect(s.funds).toBeGreaterThan(0);
  });

  it('Emerita: the Great Theatre with timber and clay from its own land and ore bought from Myrtilis', () => {
    const s = town('emerita', 'greattheatre', [['tradepost', 1], ['lumberyard', 2], ['claypit', 2], ['forum', 2], ['engineer', 1], ['prefecture', 1], ['warehouse', 2]], ['myrtilis']);
    const months = monthsToFinish(s, 'greattheatre');
    expect(months).toBeGreaterThanOrEqual(floor('greattheatre'));
    expect(months).toBeLessThanOrEqual(floor('greattheatre') * 1.3);
    // far inside the level's twenty-five years
    expect(levelById('emerita').limit! * 12).toBeGreaterThan(months * 3);
  });

  it('Aeminium with no ore anywhere stays at the vaults, and the card data says it is iron ore it waits for', () => {
    const s = town('aeminium', 'cryptoporticus', [['lumberyard', 1], ['claypit', 2], ['forum', 2], ['engineer', 1], ['prefecture', 1], ['warehouse', 2]]);
    expect(monthsToFinish(s, 'cryptoporticus', 40)).toBe(Infinity);
    const w = s.buildings.find((b) => b.kind === 'cryptoporticus')!;
    expect(w.build!.stage).toBe(2);
    expect(stageNeeds(w).filter((n) => n.have < n.need).map((n) => n.good)).toEqual(['ore']);
  });
});
