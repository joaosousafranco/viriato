import { describe, expect, it } from 'vitest';
import { passable } from '../../src/sim/defence';
import { LEVELS, createLevel, levelById } from '../../src/sim/levels';
import { partnerById } from '../../src/sim/partners';
import { berthOf } from '../../src/sim/sea';
import { canPlace } from '../../src/sim/build';
import { GameState, MAP_SIZE, T } from '../../src/sim/types';
import { player } from './player';

const ITALIA = LEVELS.filter((l) => l.civ === 'italia');

const berths = (s: GameState): number => {
  let n = 0;
  const town: GameState = { ...s, level: 'valley', funds: 1e6, opened: levelById('valley').steps!.flatMap((x) => x.kinds), archesEarned: 9 };
  for (let y = 0; y < MAP_SIZE; y++) for (let x = 0; x < MAP_SIZE; x++) if (canPlace(town, 'dock', x, y) === null && berthOf(s, { x, y })) n++;
  return n;
};

describe.each(ITALIA.map((l) => l.id))('the Italia level %s', (id) => {
  const level = levelById(id);
  const s = createLevel(id);
  it('belongs to Italia, with partners of Italia only, and keeps its own id', () => {
    expect(s.civ).toBe('italia');
    for (const p of level.partners) expect(partnerById(p).civ, p).toBe('italia');
    expect(level.partners.length).toBeGreaterThanOrEqual(2);
    expect(level.partners.length).toBeLessThanOrEqual(7);
  });
  it('has a harbour a ship can reach for each town it trades with by sea', () => {
    if (level.partners.some((p) => partnerById(p).sea)) expect(berths(s)).toBeGreaterThan(0);
  });
  it('is farmable and lets raiders in from the edges it names', () => {
    expect(s.tiles.filter((t) => t === T.fertile).length).toBeGreaterThan(60);
    for (const side of level.raidFrom ?? ['north', 'south']) {
      const edge = Array.from({ length: MAP_SIZE }, (_, c) => (side === 'north' ? c : side === 'south' ? MAP_SIZE * (MAP_SIZE - 1) + c : side === 'west' ? c * MAP_SIZE : c * MAP_SIZE + MAP_SIZE - 1));
      expect(edge.filter((i) => passable(s, i)).length, side).toBeGreaterThan(8);
    }
  });
});

describe('the Italia ladder asks more at each rung', () => {
  it('never asks fewer people on a higher rung, and pays the rank of the rung', () => {
    for (const l of ITALIA) for (const o of ITALIA) if (o.step > l.step) expect(o.goal.people, `${o.id} after ${l.id}`).toBeGreaterThanOrEqual(l.goal.people);
    for (const l of ITALIA) expect(createLevel(l.id).salary).toBe(l.step);
  });
  it('asks the Great Theatre of Rome alone, and a gods goal from Tarentum and Rome', () => {
    expect(ITALIA.filter((l) => l.goal.work).map((l) => l.id)).toEqual(['roma']);
    expect(levelById('roma').goal.work).toBe('greattheatre');
    expect(ITALIA.filter((l) => l.goal.gods).map((l) => l.id)).toEqual(['tarentum', 'roma']);
  });
  it('sends no raiders from Rome: the Roman kin are never its enemy', () => {
    for (const l of ITALIA) expect(l.raiders ?? []).not.toContain('rome');
  });
});

describe('the Palatine can be won', { timeout: 30_000 }, () => {
  it('feeds a village from its fields and reaches the people asked', () => {
    const p = player('palatium');
    const { s, line, put } = p;
    p.village();
    for (const [x, y] of [[9, 28], [15, 28], [9, 32], [15, 32]]) put('well', x, y);
    put('prefecture', 11, 29);
    put('prefecture', 11, 31);
    put('engineer', 13, 29);
    put('engineer', 13, 31);
    put('forum', 14, 29);
    put('shrine', 8, 29);
    put('shrine', 15, 31);
    put('market', 9, 31);
    put('market', 16, 29);
    p.plots(24, [29, 31, 27, 33, 25, 35], 7, 17);
    put('granary', 21, 27);
    line('road', [12, 26], [12, 22], [26, 22]);
    for (const [x, y] of [[16, 19], [19, 19], [22, 19]]) put('farm', x, y);
    for (const [x, y] of [[19, 24], [22, 24], [17, 38]]) put('tower', x, y);
    const run = p.play(150);
    expect(s.status, p.progress()).toBe('won');
    expect(run.lowest).toBeGreaterThan(-500);
  });
});
