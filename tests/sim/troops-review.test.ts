import { describe, expect, it } from 'vitest';
import { canPlace, place } from '../../src/sim/build';
import { recall, setStandard, troopOf } from '../../src/sim/troops';
import { MAP_SIZE, WALL, idx } from '../../src/sim/types';
import { beside, run, settled, town } from './helpers';

function withFort() {
  const s = town();
  settled(s, 8, 14);
  const fort = beside(s, 'fort', 8);
  fort.staffed = true;
  fort.workers = 10;
  run(s, 20);
  return { s, fort };
}

function camped() {
  const { s, fort } = withFort();
  const at = idx(fort.x + 1, fort.y - 15);
  expect(setStandard(s, fort.id, at).ok).toBe(true);
  run(s, 4000, () => troopOf(s, fort.id)!.men.every((m) => m.state === 'out' && !m.path.length));
  return { s, fort, at };
}

describe('a standard whose tile is taken', () => {
  it('is refused as a site for a building or a wall, with a reason', () => {
    const { s, at } = camped();
    const x = at % MAP_SIZE;
    expect(canPlace(s, 'house', x, Math.floor(at / MAP_SIZE))).toBe('standard');
    expect(canPlace(s, 'wall', x, Math.floor(at / MAP_SIZE))).toBe('standard');
    expect(place(s, 'wall', x, Math.floor(at / MAP_SIZE))).toBe(false);
  });

  it('is cleared when the tile stops being open: the cohort is recalled and the town told', () => {
    const { s, fort, at } = camped();
    s.occ[at] = WALL;
    run(s, 2);
    const t = troopOf(s, fort.id)!;
    expect(t.standard).toBeNull();
    expect(s.news).toContain('standardLost');
    run(s, 4000, () => t.men.every((m) => m.state === 'home'));
    expect(t.men.every((m) => m.state === 'home')).toBe(true);
  });

  it('stays while the tile is open', () => {
    const { s, fort, at } = camped();
    run(s, 50);
    expect(troopOf(s, fort.id)!.standard).toBe(at);
    expect(s.news).not.toContain('standardLost');
    recall(s, fort.id);
  });
});
