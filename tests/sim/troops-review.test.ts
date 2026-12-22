import { describe, expect, it } from 'vitest';
import { canPlace, place } from '../../src/sim/build';
import { passableToFriends } from '../../src/sim/ground';
import { canSetStandard, muster, recall, setStandard, troopOf } from '../../src/sim/troops';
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

describe('a fort lost while its cohort is out', () => {
  it('sends the men to the nearest other fort, which they join', () => {
    const { s, fort } = camped();
    const other = beside(s, 'fort', 20);
    other.staffed = true;
    other.workers = 10;
    const men = troopOf(s, fort.id)!.men.length;
    s.buildings = s.buildings.filter((b) => b !== fort);
    for (let dy = 0; dy < 3; dy++) for (let dx = 0; dx < 3; dx++) s.occ[idx(fort.x + dx, fort.y + dy)] = 0;
    run(s, 2);
    expect(troopOf(s, fort.id)).toBeUndefined();
    const t = troopOf(s, other.id)!;
    expect(t.men.length).toBeGreaterThanOrEqual(men);
    run(s, 6000, () => t.men.every((m) => m.state === 'home'));
    expect(t.men.every((m) => m.state === 'home')).toBe(true);
    expect(s.news).not.toContain('cohortScattered');
  });

  it('is disbanded with a line in the news when no other fort stands', () => {
    const { s, fort } = camped();
    s.buildings = s.buildings.filter((b) => b !== fort);
    run(s, 2);
    expect(troopOf(s, fort.id)).toBeUndefined();
    expect(s.troops).toHaveLength(0);
    expect(s.news).toContain('cohortScattered');
  });

  it('says nothing when a fort with no men is lost', () => {
    const { s, fort } = withFort();
    s.troops = []; // never raised
    s.buildings = s.buildings.filter((b) => b !== fort);
    run(s, 3);
    expect(s.news).not.toContain('cohortScattered');
  });
});

describe('the camp round a standard', () => {
  const settle = (s: ReturnType<typeof town>, fort: { id: number }) =>
    run(s, 6000, () => troopOf(s, fort.id)!.men.every((m) => m.state === 'out' && !m.path.length));

  it('never puts a man off the edge of the map', () => {
    const { s, fort } = withFort();
    const at = idx(0, 20);
    s.tiles[at] = 1;
    muster(s);
    troopOf(s, fort.id)!.standard = at;
    settle(s, fort);
    for (const m of troopOf(s, fort.id)!.men) {
      expect(m.x).toBeGreaterThanOrEqual(0);
      expect(m.x).toBeLessThanOrEqual(1);
    }
  });

  it('never puts a man in a wall', () => {
    const { s, fort } = withFort();
    const cx = fort.x + 1;
    const cy = fort.y - 15;
    const at = idx(cx, cy);
    for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [1, -1], [-1, 1]]) s.occ[idx(cx + dx, cy + dy)] = WALL;
    muster(s);
    troopOf(s, fort.id)!.standard = at;
    settle(s, fort);
    for (const m of troopOf(s, fort.id)!.men) {
      expect(m.state).toBe('out');
      expect(passableToFriends(s, idx(Math.round(m.x), Math.round(m.y)))).toBe(true);
    }
  });
});

describe('a man’s place in the camp', () => {
  it('stays his own when another man dies', () => {
    const { s, fort } = camped();
    const t = troopOf(s, fort.id)!;
    const stay = t.men.slice(1).map((m) => [m, m.x, m.y] as const);
    const dead = t.men[0];
    dead.hp = 0;
    run(s, 300);
    expect(t.men).not.toContain(dead);
    for (const [m, x, y] of stay) expect([m.x, m.y]).toEqual([x, y]);
  });
});

describe('an unmanned fort', () => {
  it('refuses a standard, saying it has no crew', () => {
    const { s, fort } = withFort();
    fort.staffed = false;
    const at = idx(fort.x + 1, fort.y - 8);
    expect(canSetStandard(s, fort.id, at)).toEqual({ ok: false, why: 'unmanned' });
    expect(setStandard(s, fort.id, at)).toEqual({ ok: false, why: 'unmanned' });
  });
});
