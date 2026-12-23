import { describe, expect, it } from 'vitest';
import { VOLLEY_TICKS, spawnRaid, stepDefence } from '../../src/sim/defence';
import { COHORT_MAX, STANDARD_RANGE, canSetStandard, cohortSize, muster, recall, setStandard, troopOf } from '../../src/sim/troops';
import { MAP_SIZE, T, idx } from '../../src/sim/types';
import { beside, run, settled, town } from './helpers';

function withFort() {
  const s = town();
  settled(s, 8, 14);
  const fort = beside(s, 'fort', 8);
  fort.staffed = true;
  fort.workers = 10;
  return { s, fort };
}

describe('a fort’s cohort', () => {
  it('numbers its crew plus one soldier for each four arms, up to twelve', () => {
    const { s, fort } = withFort();
    fort.goods.arms = 8;
    expect(cohortSize(fort)).toBe(COHORT_MAX);
    muster(s);
    expect(troopOf(s, fort.id)!.men).toHaveLength(12);
    fort.goods.arms = 0;
    expect(cohortSize(fort)).toBe(10);
  });

  it('is not raised by a fort with no crew', () => {
    const { s, fort } = withFort();
    fort.staffed = false;
    muster(s);
    expect(troopOf(s, fort.id)).toBeUndefined();
  });

  it('begins at home with no standard', () => {
    const { s, fort } = withFort();
    muster(s);
    const t = troopOf(s, fort.id)!;
    expect(t.standard).toBeNull();
    expect(t.men.every((m) => m.state === 'home')).toBe(true);
  });
});

describe('setting the standard', () => {
  it('refuses a tile too far, on water or on rock, with the reason', () => {
    const { s, fort } = withFort();
    muster(s);
    expect(canSetStandard(s, fort.id, idx(fort.x + STANDARD_RANGE + 5, fort.y))).toEqual({ ok: false, why: 'far' });
    const w = idx(fort.x, fort.y - 8);
    s.tiles[w] = T.water;
    expect(canSetStandard(s, fort.id, w)).toEqual({ ok: false, why: 'water' });
    const r = idx(fort.x + 2, fort.y - 8);
    s.tiles[r] = T.rock;
    expect(canSetStandard(s, fort.id, r)).toEqual({ ok: false, why: 'rock' });
    expect(setStandard(s, fort.id, w)).toEqual({ ok: false, why: 'water' });
    expect(troopOf(s, fort.id)!.standard).toBeNull();
  });

  it('accepts open ground in range', () => {
    const { s, fort } = withFort();
    muster(s);
    const ok = idx(fort.x + 3, fort.y - 8);
    s.tiles[ok] = T.grass;
    expect(setStandard(s, fort.id, ok)).toEqual({ ok: true });
    expect(troopOf(s, fort.id)!.standard).toBe(ok);
  });
});

describe('marching, camping and recall', () => {
  const near = (s: ReturnType<typeof town>, m: { x: number; y: number }, at: number) =>
    Math.max(Math.abs(m.x - (at % MAP_SIZE)), Math.abs(m.y - Math.floor(at / MAP_SIZE)));

  function camp() {
    const { s, fort } = withFort();
    run(s, 20);
    const at = idx(fort.x + 1, fort.y - 15);
    for (let dx = -2; dx <= 2; dx++) for (let dy = -2; dy <= 2; dy++) expect(s.tiles[at + dx + dy * MAP_SIZE]).not.toBe(T.water);
    expect(setStandard(s, fort.id, at).ok).toBe(true);
    return { s, fort, at };
  }

  it('brings every soldier within a tile of the standard 15 tiles away', () => {
    const { s, fort, at } = camp();
    run(s, 4000, () => troopOf(s, fort.id)!.men.every((m) => m.state === 'out' && !m.path.length && near(s, m, at) <= 1));
    const men = troopOf(s, fort.id)!.men;
    expect(men.length).toBeGreaterThanOrEqual(10);
    for (const m of men) {
      expect(m.state).toBe('out');
      expect(near(s, m, at)).toBeLessThanOrEqual(1);
    }
  });

  it('recall brings them all home', () => {
    const { s, fort } = camp();
    run(s, 4000, () => troopOf(s, fort.id)!.men.every((m) => m.state === 'out' && !m.path.length));
    recall(s, fort.id);
    expect(troopOf(s, fort.id)!.standard).toBeNull();
    run(s, 4000, () => troopOf(s, fort.id)!.men.every((m) => m.state === 'home'));
    expect(troopOf(s, fort.id)!.men.every((m) => m.state === 'home')).toBe(true);
  });

  it('slays a raider that meets the camp before it reaches a building', () => {
    const { s, fort, at } = camp();
    run(s, 4000, () => troopOf(s, fort.id)!.men.every((m) => m.state === 'out' && !m.path.length));
    spawnRaid(s, 1);
    const r = s.raiders[0];
    r.x = (at % MAP_SIZE) + 1;
    r.y = Math.floor(at / MAP_SIZE) - 1;
    r.work = 0;
    const hp = r.hp;
    run(s, 200, () => r.hp < hp);
    expect(r.hp).toBeLessThan(hp);
    expect(s.ruins.filter((u) => u.cause === 'raid')).toHaveLength(0);
  });

  it('wounded soldiers walk home and heal', () => {
    const { s, fort } = camp();
    run(s, 4000, () => troopOf(s, fort.id)!.men.every((m) => m.state === 'out' && !m.path.length));
    const m = troopOf(s, fort.id)!.men[0];
    m.hp = 3;
    run(s, 20);
    expect(m.state).toBe('wounded');
    run(s, 4000, () => m.state === 'home');
    expect(m.state).toBe('home');
    run(s, 2000);
    expect(m.hp).toBeGreaterThan(10);
  });

  it('are disbanded with the fort', () => {
    const { s, fort } = withFort();
    muster(s);
    s.buildings = s.buildings.filter((b) => b !== fort);
    run(s, 2);
    expect(troopOf(s, fort.id)).toBeUndefined();
  });
});

describe('with no standard set', () => {
  it('soldiers never leave the fort', () => {
    const { s, fort } = withFort();
    run(s, 2000);
    spawnRaid(s, 2);
    run(s, 1500);
    expect(troopOf(s, fort.id)!.men.every((m) => m.state === 'home')).toBe(true);
  });
});

describe('a fort whose cohort is out in the field', () => {
  /** One volley beat with a raider at the fort's gate; the raider's hit points after. */
  function volleyAt(out: boolean, beat = 0): { hp: number; start: number } {
    const { s, fort } = withFort();
    run(s, 20);
    spawnRaid(s, 1);
    const r = s.raiders[0];
    r.x = fort.x + 2;
    r.y = fort.y + 2;
    r.work = 0;
    r.path = [];
    if (out) for (const m of troopOf(s, fort.id)!.men) m.state = 'out';
    s.tick = Math.ceil(s.tick / (2 * VOLLEY_TICKS)) * 2 * VOLLEY_TICKS + beat * VOLLEY_TICKS;
    const start = r.hp;
    stepDefence(s);
    return { hp: r.hp, start };
  }

  it('strikes with its men at home', () => {
    const v = volleyAt(false);
    expect(v.hp).toBeLessThan(v.start);
  });

  it('keeps a small watch: looses a volley on every second beat while no man of it is at home', () => {
    const on = volleyAt(true, 0);
    expect(on.hp).toBeLessThan(on.start);
    const off = volleyAt(true, 1);
    expect(off.hp).toBe(off.start);
  });

  it('the watch strikes at most as hard as the full fort, and the full fort strikes on both beats', () => {
    const watch = volleyAt(true, 0);
    const full0 = volleyAt(false, 0);
    const full1 = volleyAt(false, 1);
    expect(full1.hp).toBeLessThan(full1.start);
    expect(watch.start - watch.hp).toBeLessThanOrEqual(full0.start - full0.hp);
  });

  /** A volley beat with the fort's men put into the given states; the raider's hit points before and after. */
  function volleyWith(shape: (men: { state: 'home' | 'out' | 'wounded' }[], fortId: number, s: ReturnType<typeof town>) => void, staffed = true, beat = 1) {
    const { s, fort } = withFort();
    run(s, 20);
    spawnRaid(s, 1);
    const r = s.raiders[0];
    r.x = fort.x + 2;
    r.y = fort.y + 2;
    r.work = 0;
    r.path = [];
    shape(troopOf(s, fort.id)!.men, fort.id, s);
    fort.staffed = staffed;
    s.tick = Math.ceil(s.tick / (2 * VOLLEY_TICKS)) * 2 * VOLLEY_TICKS + beat * VOLLEY_TICKS;
    const start = r.hp;
    stepDefence(s);
    return { hp: r.hp, start };
  }

  it('still strikes while even one man of the cohort is at home', () => {
    const v = volleyWith((men) => {
      expect(men.length).toBeGreaterThan(1);
      men.forEach((m, i) => (m.state = i === 0 ? 'home' : 'out'));
    });
    expect(v.hp).toBeLessThan(v.start);
  });

  it('strikes while some are wounded, if others are at home', () => {
    const v = volleyWith((men) => men.forEach((m, i) => (m.state = i % 2 ? 'wounded' : 'home')));
    expect(v.hp).toBeLessThan(v.start);
  });

  it('does not strike when every man is either out or wounded', () => {
    const v = volleyWith((men) => men.forEach((m, i) => (m.state = i % 2 ? 'wounded' : 'out')));
    expect(v.hp).toBe(v.start); // an off beat of the watch
  });

  it('strikes when its cohort is empty (no men are mustered, so none can have marched out)', () => {
    const v = volleyWith((men, id, s) => {
      men.length = 0;
      expect(troopOf(s, id)!.men).toHaveLength(0);
    });
    expect(v.hp).toBeLessThan(v.start);
  });

  it('does not strike when the fort has no crew, whatever its men do', () => {
    const v = volleyWith(() => undefined, false, 0);
    expect(v.hp).toBe(v.start);
  });

  it('a fort with every man out strikes again once one comes home', () => {
    const out = volleyWith((men) => men.forEach((m) => (m.state = 'out'))); // off beat: silent
    expect(out.hp).toBe(out.start);
    const back = volleyWith((men) => men.forEach((m, i) => (m.state = i === 0 ? 'home' : 'out')));
    expect(back.hp).toBeLessThan(back.start);
  });
});
