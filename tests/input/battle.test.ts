import { describe, expect, it } from 'vitest';
import { battleTap, createSelection, nearestFigure } from '../../src/input/battle';
import { spawnRaid } from '../../src/sim/defence';
import { SOLDIER_HP, muster, troopOf } from '../../src/sim/troops';
import { MAP_SIZE, T, idx } from '../../src/sim/types';
import { beside, settled, town } from '../sim/helpers';

function battle() {
  const s = town();
  settled(s, 8, 14);
  const fort = beside(s, 'fort', 8);
  fort.staffed = true;
  fort.workers = 10;
  muster(s);
  for (let y = 0; y < MAP_SIZE; y++) for (let x = 0; x < MAP_SIZE; x++) if (s.tiles[idx(x, y)] !== T.grass) s.tiles[idx(x, y)] = T.grass;
  spawnRaid(s, 1);
  const raider = s.raiders[0];
  Object.assign(raider, { x: fort.x + 12, y: fort.y, path: [] });
  const troop = troopOf(s, fort.id)!;
  return { s, fort, raider, troop, men: troop.men, open: idx(fort.x + 6, fort.y - 6) };
}

describe('picking soldiers', () => {
  it('takes a man in and lets him go again', () => {
    const { men } = battle();
    const sel = createSelection();
    sel.toggle(men[0]);
    sel.toggle(men[1]);
    expect(sel.men).toEqual([men[0], men[1]]);
    sel.toggle(men[0]);
    expect(sel.men).toEqual([men[1]]);
    sel.clear();
    expect(sel.men).toEqual([]);
  });

  it('takes a whole cohort at once, without the hurt, and without counting a man twice', () => {
    const { s, troop, men } = battle();
    men[2].state = 'wounded';
    const sel = createSelection();
    sel.toggle(men[0]);
    sel.pickCohort(s, troop);
    expect(sel.men).toHaveLength(men.length - 1);
    expect(sel.men).not.toContain(men[2]);
  });

  it('forgets a man who falls or is hurt, and everyone when the attack is over', () => {
    const { s, men } = battle();
    const sel = createSelection();
    sel.toggle(men[0]);
    sel.toggle(men[1]);
    sel.toggle(men[2]);
    const [first, second, third] = [men[0], men[1], men[2]];
    men.splice(0, 1);
    second.state = 'wounded';
    sel.prune(s);
    expect(sel.men).toEqual([third]);
    expect(sel.men).not.toContain(first);
    s.raiders = [];
    sel.prune(s);
    expect(sel.men).toEqual([]);
  });

  it('finds the figure nearest a tap, and none when the tap is too far from all', () => {
    const points = [{ x: 100, y: 100 }, { x: 130, y: 100 }];
    expect(nearestFigure(points, 118, 100, 24)).toBe(1);
    expect(nearestFigure(points, 104, 108, 14)).toBe(0);
    expect(nearestFigure(points, 100, 140, 24)).toBe(-1);
    expect(nearestFigure([], 0, 0, 24)).toBe(-1);
  });
});

describe('a tap on the map during an attack', () => {
  it('on a soldier picks him', () => {
    const { s, men } = battle();
    const sel = createSelection();
    expect(battleTap(s, sel, { man: men[0], tile: null })).toEqual({ type: 'picked' });
    expect(sel.men).toEqual([men[0]]);
  });

  it('on open ground sends the picked men there and lets go of them', () => {
    const { s, men, open } = battle();
    const sel = createSelection();
    sel.toggle(men[0]);
    expect(battleTap(s, sel, { tile: open })).toEqual({ type: 'sent' });
    expect(men[0].post).toBe(open);
    expect(sel.men).toEqual([]);
  });

  it('on a raider sends the picked men after them', () => {
    const { s, men, raider, open } = battle();
    const sel = createSelection();
    sel.toggle(men[0]);
    expect(battleTap(s, sel, { raider, tile: open })).toEqual({ type: 'sent' });
    expect(men[0].foe).toBe(raider.id);
  });

  it('keeps the men picked and says why when they cannot go', () => {
    const { s, men, open } = battle();
    s.tiles[open] = T.water;
    const sel = createSelection();
    sel.toggle(men[0]);
    expect(battleTap(s, sel, { tile: open })).toEqual({ type: 'refused', why: 'water' });
    expect(sel.men).toEqual([men[0]]);
  });

  it('says why a hurt man cannot be picked', () => {
    const { s, men } = battle();
    men[0].state = 'wounded';
    men[0].hp = SOLDIER_HP / 2;
    const sel = createSelection();
    expect(battleTap(s, sel, { man: men[0], tile: null })).toEqual({ type: 'refused', why: 'hurt' });
    expect(sel.men).toEqual([]);
  });

  it('is left to the cards when nothing is picked and no soldier was tapped, and when there is no attack', () => {
    const { s, men, raider, open } = battle();
    const sel = createSelection();
    expect(battleTap(s, sel, { tile: open })).toEqual({ type: 'pass' });
    expect(battleTap(s, sel, { raider, tile: open })).toEqual({ type: 'pass' });
    s.raiders = [];
    expect(battleTap(s, sel, { man: men[0], tile: open })).toEqual({ type: 'pass' });
  });
});
