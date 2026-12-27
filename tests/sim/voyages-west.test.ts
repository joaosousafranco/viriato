import { describe, expect, it } from 'vitest';
import { Store, loadGame, saveGame } from '../../src/save/save';
import { LEVELS, createLevel, goalLines, goalsMet, levelById, topRank, unlocked } from '../../src/sim/levels';
import { PARTNERS } from '../../src/sim/partners';
import { stepStaffing } from '../../src/sim/economy';
import { harbour, stock } from './voyage-helpers';
import { partnersOf } from '../../src/sim/trade';
import { GameState, LevelId, T } from '../../src/sim/types';
import { CREW, MONTHS_AWAY, canSail, destinationsOf, nextLand, sail, stepVoyages, voyageMonths } from '../../src/sim/voyages';

const reload = (s: GameState): GameState => {
  const box = new Map<string, string>();
  const store = { getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => void box.set(k, v), removeItem: (k: string) => void box.delete(k) } as Store;
  saveGame(s, store);
  const r = loadGame(s.level, store);
  if (!r.ok) throw new Error(r.reason);
  return r.state;
};

/** A harbour of the given level with one ship built and a town full of hands. */
function sandboxFor(level: LevelId) {
  const h = harbour();
  h.s.level = level;
  stock(h.store, { arms: 0 });
  h.shed.fleet = { ships: 1, got: {}, worked: 0 };
  stepStaffing(h.s);
  return h;
}

const ids = (s: GameState) => partnersOf(s).map((p) => p.id);

/** Sail an explorer and run time on until she is home or lost, choosing the sea's answer. */
function explore(level: LevelId = 'brattahlid', lost = false) {
  const { s, shed } = sandboxFor(level);
  const to = nextLand(s)!;
  const v = sail(s, shed, 'explore', to)!;
  expect(v).not.toBeNull();
  v.lost = lost;
  while (s.voyages.includes(v)) {
    s.tick++;
    stepVoyages(s);
  }
  return { s, shed, to };
}

describe('voyages of discovery', () => {
  it('keeps every old town’s place in the table that decides which voyages are lost, new lands last', () => {
    expect(Object.keys(MONTHS_AWAY)).toEqual(['ribe_p', 'hedeby_p', 'birka_p', 'dyflin_p', 'aldeigja_p', 'ushbuna', 'ishbiliya', 'qadis', 'foroyar', 'island', 'graenland', 'helluland', 'markland', 'vinland']);
    expect(voyageMonths('vinland')).toBe(6);
  });

  it('finds the lands in the order the level lists them, and none where it lists none', () => {
    expect(levelById('kaupang').west).toEqual(['foroyar', 'island']);
    expect(levelById('dyflin').west).toEqual(['foroyar', 'island', 'graenland']);
    expect(levelById('brattahlid').west).toEqual(['helluland', 'markland', 'vinland']);
    expect(nextLand(sandboxFor('brattahlid').s)).toBe('helluland');
    expect(nextLand(createLevel('birka'))).toBeNull();
  });

  it('trades with a land only once it is found', () => {
    const { s } = sandboxFor('brattahlid');
    expect(ids(s)).not.toContain('helluland');
    expect(destinationsOf(s)).not.toContain('helluland');
    const found = explore().s;
    expect(found.found).toEqual(['helluland']);
    expect(ids(found)).toContain('helluland');
    expect(destinationsOf(found)).toContain('helluland');
    expect(nextLand(found)).toBe('markland');
  });

  it('brings favour and news home with a land, and takes a crew of eighteen', () => {
    expect(CREW.explore).toBe(18);
    const { s } = sandboxFor('brattahlid');
    const before = s.favour;
    const done = explore().s;
    expect(done.favour).toBe(before + 6);
    expect(done.news).toContain('found:helluland');
  });

  it('finds nothing when the ship is lost, and may try the same land again', () => {
    const { s } = explore('brattahlid', true);
    expect(s.found).toEqual([]);
    expect(nextLand(s)).toBe('helluland');
  });

  it('refuses a second ship after the same land, a land out of turn, and a raid on a found one', () => {
    const { s, shed } = sandboxFor('brattahlid');
    shed.fleet!.ships = 2;
    expect(canSail(s, shed, 'explore', 'markland')).toBe('nosea');
    expect(canSail(s, shed, 'explore', 'helluland')).toBeNull();
    sail(s, shed, 'explore', 'helluland');
    expect(canSail(s, shed, 'explore', 'helluland')).toBe('sought');
    const done = explore();
    done.shed.fleet!.ships = 1;
    expect(canSail(done.s, done.shed, 'raid', 'helluland')).toBe('peaceful');
  });

  it('loads a save from before there were voyages west, and drops a land it does not know', () => {
    const { s } = sandboxFor('brattahlid');
    delete (s as { found?: unknown }).found;
    expect(reload(s).found).toEqual([]);
    s.found = ['helluland', 'atlantis' as 'vinland'];
    expect(reload(s).found).toEqual(['helluland']);
  });

  it('keeps the western lands behind every earlier partner', () => {
    expect(PARTNERS.slice(-6).map((p) => p.id)).toEqual(['foroyar', 'island', 'graenland', 'helluland', 'markland', 'vinland']);
    expect(PARTNERS.slice(-6).every((p) => p.unfound && p.sea && p.civ === 'norse')).toBe(true);
  });
});

describe('Brattahlíð', () => {
  const level = () => levelById('brattahlid');
  it('is the seventh Norse rung, opened by either sixth', () => {
    expect(level()).toMatchObject({ civ: 'norse', step: 7 });
    expect(topRank('norse')).toBe(7);
    for (const six of ['tagus', 'qabtil'] as const) expect(unlocked(level(), [six])).toBe(true);
    expect(unlocked(level(), ['jorvik'])).toBe(false);
    expect(LEVELS.filter((l) => l.step === 7 && l.civ === 'norse')).toHaveLength(1);
  });
  it('has a little timber on its shore and no town that sells it', () => {
    const s = createLevel('brattahlid');
    const forest = s.tiles.filter((t) => t === T.forest).length;
    expect(forest).toBeGreaterThanOrEqual(8);
    expect(forest).toBeLessThanOrEqual(24);
    for (const p of partnersOf(s)) expect(p.sells.timber).toBeUndefined();
  });
  it('is not won until Vinland is found', () => {
    const s = createLevel('brattahlid');
    const line = () => goalLines(s).find((g) => g.id === 'found')!;
    expect(line()).toMatchObject({ have: 0, need: 1 });
    expect(goalsMet(s)).toBe(false);
    s.found = ['helluland', 'markland', 'vinland'];
    expect(line()).toMatchObject({ have: 1, need: 1 });
  });
});
