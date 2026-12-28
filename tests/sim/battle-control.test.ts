import { describe, expect, it } from 'vitest';
import { attackWith, canCommand, releaseMen, sendMen } from '../../src/sim/battle';
import { spawnRaid } from '../../src/sim/defence';
import { levelById } from '../../src/sim/levels';
import { MELEE_RANGE, SOLDIER_HP, muster, recall, setOrder, setStandard, stepTroops, troopOf } from '../../src/sim/troops';
import { growMap } from '../../src/save/grow';
import { Store, loadGame, saveGame } from '../../src/save/save';
import { GameState, MAP_SIZE, Raider, Soldier, T, idx } from '../../src/sim/types';
import { beside, settled, town } from './helpers';

/** A town with a manned fort, its cohort of twelve, and one raider who stands far off and does not move (only troops are stepped). */
function battle() {
  const s = town();
  settled(s, 8, 14);
  const fort = beside(s, 'fort', 8);
  fort.staffed = true;
  fort.workers = 10;
  fort.goods.arms = 8;
  muster(s);
  // clear land all round, so ways are plain
  for (let y = 0; y < MAP_SIZE; y++) for (let x = 0; x < MAP_SIZE; x++) if (s.tiles[idx(x, y)] !== T.grass) s.tiles[idx(x, y)] = T.grass;
  spawnRaid(s, 1);
  const raider = s.raiders[0];
  Object.assign(raider, { x: fort.x + 40, y: fort.y, path: [], arm: undefined });
  return { s, fort, raider, men: troopOf(s, fort.id)!.men };
}
const troops = (s: GameState, ticks: number) => {
  for (let i = 0; i < ticks; i++) {
    s.tick++;
    stepTroops(s);
  }
};
const at = (m: Soldier) => idx(Math.round(m.x), Math.round(m.y));
const reach = (m: Soldier, r: Raider) => Math.max(Math.abs(m.x - r.x), Math.abs(m.y - r.y));

describe('orders for single soldiers', () => {
  it('sends one soldier to a tile and leaves the rest of the cohort where it was', () => {
    const { s, fort, men } = battle();
    const to = idx(fort.x + 6, fort.y - 6);
    expect(sendMen(s, [men[0]], to)).toEqual({ ok: true, sent: 1 });
    troops(s, 400);
    expect(at(men[0])).toBe(to);
    expect(men[0].state).toBe('out');
    expect(men.slice(1).every((m) => m.state === 'home')).toBe(true);
  });

  it('gives each of twelve men sent to one tile a tile of his own', () => {
    const { s, fort, men } = battle();
    const to = idx(fort.x + 6, fort.y - 6);
    expect(sendMen(s, men, to)).toEqual({ ok: true, sent: 12 });
    troops(s, 600);
    expect(new Set(men.map(at)).size).toBe(12);
    expect(men.every((m) => Math.max(Math.abs((at(m) % MAP_SIZE) - (to % MAP_SIZE)), Math.abs(Math.floor(at(m) / MAP_SIZE) - Math.floor(to / MAP_SIZE))) <= 2)).toBe(true);
  });

  it('sends a soldier against a raider, following him as he moves, and holding the ground once he is gone', () => {
    const { s, fort, raider, men } = battle();
    Object.assign(raider, { x: fort.x + 10, y: fort.y - 4, hp: 1000 });
    // the raider strikes back: a man hardy enough to stand it, or he would go home hurt
    men[0].hp = 10_000;
    expect(attackWith(s, [men[0]], raider)).toEqual({ ok: true, sent: 1 });
    troops(s, 300);
    expect(reach(men[0], raider)).toBeLessThanOrEqual(MELEE_RANGE);
    Object.assign(raider, { x: fort.x + 10, y: fort.y + 8 });
    troops(s, 300);
    expect(reach(men[0], raider)).toBeLessThanOrEqual(MELEE_RANGE);
    s.raiders.push({ ...raider, id: s.nextId++, x: fort.x + 40 });
    s.raiders = s.raiders.filter((r) => r.id !== raider.id);
    const held = at(men[0]);
    troops(s, 100);
    expect(men[0].foe).toBeUndefined();
    expect(men[0].post).toBe(held);
    expect(at(men[0])).toBe(held);
  });

  it('strikes the raider he was sent against rather than another as near', () => {
    const { s, raider, men } = battle();
    const other: Raider = { ...raider, id: s.nextId++, hp: 500 };
    Object.assign(raider, { hp: 500, x: 20, y: 20 });
    Object.assign(other, { x: 20, y: 21 });
    s.raiders.push(other);
    Object.assign(men[0], { state: 'out', x: 20, y: 22 });
    attackWith(s, [men[0]], raider);
    troops(s, 20);
    expect(raider.hp).toBeLessThan(500);
    expect(other.hp).toBe(500);
  });

  for (const standard of [false, true])
    it(`lets the men go back ${standard ? 'to the standard' : 'to the fort'} once the attack is over, walking round walls`, () => {
      const { s, fort, men } = battle();
      const flag = idx(fort.x + 4, fort.y - 4);
      if (standard) expect(setStandard(s, fort.id, flag).ok).toBe(true);
      troops(s, 300);
      const to = idx(fort.x + 12, fort.y - 4);
      sendMen(s, [men[0]], to);
      troops(s, 400);
      expect(at(men[0])).toBe(to);
      // a wall with a way round, raised between him and the way back
      const x = fort.x + 9;
      for (let y = fort.y - 9; y <= fort.y + 1; y++) s.occ[idx(x, y)] = -3;
      s.raiders = [];
      const trod: number[] = [];
      for (let i = 0; i < 800; i++) {
        troops(s, 1);
        trod.push(s.occ[at(men[0])]);
      }
      expect(men[0].post).toBeUndefined();
      expect(trod).not.toContain(-3);
      if (standard) expect(Math.max(Math.abs(men[0].x - (flag % MAP_SIZE)), Math.abs(men[0].y - Math.floor(flag / MAP_SIZE)))).toBeLessThanOrEqual(1);
      else expect(men[0].state).toBe('home');
    });

  it('drops the order of a man who is wounded, recalled, or whose cohort gets a new standard or loses its crew', () => {
    const cases: ((b: ReturnType<typeof battle>) => void)[] = [
      (b) => void (b.men[0].hp = 3),
      (b) => recall(b.s, b.fort.id),
      (b) => void setStandard(b.s, b.fort.id, idx(b.fort.x + 4, b.fort.y - 4)),
      (b) => void (b.fort.staffed = false),
    ];
    for (const change of cases) {
      const b = battle();
      sendMen(b.s, [b.men[0]], idx(b.fort.x + 8, b.fort.y - 8));
      troops(b.s, 40);
      change(b);
      troops(b.s, 2);
      expect(b.men[0].post).toBeUndefined();
    }
  });

  it('releases a man whose post is built over, and lets the player release one', () => {
    const { s, fort, men } = battle();
    const to = idx(fort.x + 8, fort.y - 8);
    sendMen(s, [men[0], men[1]], to);
    troops(s, 10);
    s.occ[men[0].post!] = -3;
    troops(s, 2);
    expect(men[0].post).toBeUndefined();
    releaseMen(s, [men[1]]);
    expect(men[1].post).toBeUndefined();
  });

  it('refuses water, rock, ground cut off, hurt men and a quiet town', () => {
    const { s, fort, raider, men } = battle();
    const t = idx(fort.x + 6, fort.y - 6);
    s.tiles[t] = T.water;
    expect(sendMen(s, [men[0]], t)).toEqual({ ok: false, why: 'water' });
    s.tiles[t] = T.rock;
    expect(sendMen(s, [men[0]], t)).toEqual({ ok: false, why: 'rock' });
    s.tiles[t] = T.grass;
    for (const d of [-1, 1, -MAP_SIZE, MAP_SIZE]) s.tiles[t + d] = T.water;
    expect(sendMen(s, [men[0]], t)).toEqual({ ok: false, why: 'cut off' });
    for (const d of [-1, 1, -MAP_SIZE, MAP_SIZE]) s.tiles[t + d] = T.grass;
    men[0].hp = SOLDIER_HP - 5;
    expect(canCommand(s, men[0])).toBe(false);
    expect(sendMen(s, [men[0]], t)).toEqual({ ok: false, why: 'hurt' });
    s.raiders = [];
    expect(sendMen(s, [men[1]], t)).toEqual({ ok: false, why: 'over' });
    expect(attackWith(s, [men[1]], raider)).toEqual({ ok: false, why: 'over' });
  });

  it('keeps an order through saving, drops a damaged one, and moves a post when an old map grows', () => {
    const { s, fort, raider, men } = battle();
    const to = idx(fort.x + 8, fort.y - 8);
    sendMen(s, [men[0]], to);
    attackWith(s, [men[1]], raider);
    const data: Record<string, string> = {};
    const store: Store = { getItem: (k) => data[k] ?? null, setItem: (k, v) => void (data[k] = v), removeItem: (k) => void delete data[k] };
    saveGame(s, store);
    const r = loadGame('valley', store);
    expect(r.ok && r.state.troops[0].men[0].post).toBe(to);
    expect(r.ok && r.state.troops[0].men[1].foe).toBe(raider.id);
    Object.assign(men[0], { post: MAP_SIZE * MAP_SIZE + 4 });
    Object.assign(men[1], { foe: 999999 });
    saveGame(s, store);
    const bad = loadGame('valley', store);
    expect(bad.ok && bad.state.troops[0].men[0].post).toBeUndefined();
    expect(bad.ok && bad.state.troops[0].men[1].foe).toBeUndefined();
    const old: Record<string, unknown> = { tiles: Array(3600).fill(0), occ: Array(3600).fill(0), troops: [{ fort: 1, standard: null, men: [{ x: 1, y: 1, path: [], post: 61 }] }] };
    growMap(old, levelById('valley'));
    expect((old.troops as { men: { post: number }[] }[])[0].men[0].post).toBe(MAP_SIZE + 1);
  });
});

describe('how ordered men leave and march', () => {
  const outside = (men: Soldier[]) => men.filter((m) => m.state === 'out').length;

  it('lets them out of the fort one at a time, in file', () => {
    const { s, fort, men } = battle();
    sendMen(s, men, idx(fort.x + 10, fort.y - 10));
    let most = 0;
    let was = 0;
    for (let i = 0; i < 100; i++) {
      troops(s, 1);
      most = Math.max(most, outside(men) - was);
      was = outside(men);
    }
    expect(most).toBe(1);
    expect(was).toBe(12);
  });

  for (const [side, dy] of [['north', -12], ['south', 12]] as const)
    it(`brings a man out on the ${side} side of the fort when that is where he is going`, () => {
      const { s, fort, men } = battle();
      sendMen(s, [men[0]], idx(fort.x + 1, fort.y + dy));
      while (men[0].state === 'home') troops(s, 1);
      expect(Math.sign(men[0].y - (fort.y + 1))).toBe(Math.sign(dy));
    });

  it('keeps the battle order: men behind shields still march slower, and the standard stays where it is', () => {
    const gone = (shields: boolean) => {
      const { s, fort, men } = battle();
      if (shields) setOrder(s, fort.id, 'shields');
      Object.assign(men[0], { state: 'out', x: 10, y: 10 });
      sendMen(s, [men[0]], idx(30, 10));
      troops(s, 50);
      expect(troopOf(s, fort.id)!.order).toBe(shields ? 'shields' : undefined);
      expect(troopOf(s, fort.id)!.standard).toBeNull();
      return men[0].x - 10;
    };
    expect(gone(true)).toBeGreaterThan(0);
    expect(gone(true)).toBeLessThan(gone(false));
  });

  it('drops the order of a man whose fort is pulled down, as he goes over to another', () => {
    const { s, fort, men } = battle();
    const other = beside(s, 'fort', 14);
    other.staffed = true;
    other.workers = 10;
    const man = men[0];
    sendMen(s, [man], idx(fort.x + 8, fort.y - 8));
    troops(s, 40);
    s.buildings = s.buildings.filter((b) => b.id !== fort.id);
    troops(s, 2);
    expect(man.post).toBeUndefined();
    expect(troopOf(s, other.id)!.men).toContain(man);
  });

  it('leaves one cohort’s orders alone when another cohort gets a standard', () => {
    const { s, fort, men } = battle();
    const other = beside(s, 'fort', 14);
    other.staffed = true;
    other.workers = 10;
    muster(s);
    const to = idx(fort.x + 8, fort.y - 8);
    sendMen(s, [men[0]], to);
    expect(setStandard(s, other.id, idx(other.x + 4, other.y - 4)).ok).toBe(true);
    troops(s, 2);
    expect(men[0].post).toBe(to);
  });
});

describe('orders that must be refused', () => {
  const none = (men: Soldier[]) => expect(men.every((m) => m.post === undefined && m.foe === undefined)).toBe(true);

  it('gives nothing to a man away on a march, or to men of a fort without its crew', () => {
    const { s, fort, raider, men } = battle();
    const to = idx(fort.x + 6, fort.y - 6);
    // on open ground, so that only his being away stands in the way
    Object.assign(men[0], { state: 'away', x: fort.x + 5, y: fort.y - 5 });
    expect(canCommand(s, men[0])).toBe(false);
    expect(sendMen(s, [men[0]], to).ok).toBe(false);
    expect(attackWith(s, [men[0]], raider).ok).toBe(false);
    fort.staffed = false;
    expect(sendMen(s, [men[1]], to)).toEqual({ ok: false, why: 'unmanned' });
    expect(attackWith(s, [men[1]], raider)).toEqual({ ok: false, why: 'unmanned' });
    none(men);
  });

  it('gives nothing to a soldier who is in no cohort of this town', () => {
    const { s, fort, men } = battle();
    const stranger: Soldier = { x: fort.x, y: fort.y, hp: SOLDIER_HP, path: [], state: 'home' };
    expect(canCommand(s, stranger)).toBe(false);
    expect(sendMen(s, [stranger], idx(fort.x + 6, fort.y - 6)).ok).toBe(false);
    none([stranger, ...men]);
  });

  it('will not post a man on a wall', () => {
    const { s, fort, men } = battle();
    const t = idx(fort.x + 6, fort.y - 6);
    s.occ[t] = -3;
    expect(sendMen(s, [men[0]], t)).toEqual({ ok: false, why: 'blocked' });
    none(men);
  });

  it('will not hunt a raider who has fallen or left, or one with no way to him', () => {
    const { s, raider, men } = battle();
    expect(attackWith(s, [men[0]], { ...raider })).toEqual({ ok: false, why: 'over' });
    raider.hp = 0;
    expect(attackWith(s, [men[0]], raider)).toEqual({ ok: false, why: 'over' });
    raider.hp = 10;
    for (let dy = -4; dy <= 4; dy++)
      for (let dx = -4; dx <= 4; dx++) if (Math.max(Math.abs(dx), Math.abs(dy)) >= 3) s.tiles[idx(Math.round(raider.x) + dx, Math.round(raider.y) + dy)] = T.water;
    expect(attackWith(s, [men[0]], raider)).toEqual({ ok: false, why: 'cut off' });
    none(men);
  });

  it('reads hostile values in a save without keeping them or failing', () => {
    const { s, men } = battle();
    for (const post of [-1, 1.5, '12', null, {}, 1e99]) {
      for (const foe of ['1', -1, null, {}]) {
        Object.assign(men[0], { post, foe });
        const data: Record<string, string> = {};
        const store: Store = { getItem: (k) => data[k] ?? null, setItem: (k, v) => void (data[k] = v), removeItem: (k) => void delete data[k] };
        saveGame(s, store);
        const r = loadGame('valley', store);
        if (!r.ok) throw new Error(r.reason);
        const m = r.state.troops[0].men[0];
        expect([m.post, m.foe], JSON.stringify({ post, foe })).toEqual([undefined, undefined]);
      }
    }
  });
});

describe('a place with no way to it', () => {
  /** Water all round a tile, leaving the tile itself open. */
  const moat = (s: GameState, x: number, y: number, r: number) => {
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (Math.max(Math.abs(dx), Math.abs(dy)) === r) s.tiles[idx(x + dx, y + dy)] = T.water;
  };

  it('a post cut off after the order is given up, not searched for every tick', () => {
    const { s, fort, men } = battle();
    const x = fort.x + 8;
    const y = fort.y - 8;
    expect(sendMen(s, [men[0]], idx(x, y)).ok).toBe(true);
    troops(s, 8);
    expect(men[0].state).toBe('out');
    moat(s, x, y, 2);
    men[0].path = [];
    troops(s, 1);
    expect(men[0].post).toBeUndefined();
  });

  it('a raider out of reach is looked for again only after a wait, and reached once there is a way', () => {
    const { s, fort, raider, men } = battle();
    Object.assign(raider, { x: fort.x + 10, y: fort.y - 8, hp: 1000 });
    men[0].hp = 10_000;
    expect(attackWith(s, [men[0]], raider).ok).toBe(true);
    troops(s, 8);
    const before = s.tiles.slice();
    moat(s, raider.x, raider.y, 4);
    men[0].path = [];
    troops(s, 1);
    expect(men[0].foe).toBe(raider.id);
    const retry = men[0].retry!;
    expect(retry).toBeGreaterThan(s.tick);
    troops(s, retry - s.tick - 1);
    expect(men[0].retry).toBe(retry);
    expect(men[0].path).toEqual([]);
    s.tiles = before;
    troops(s, 400);
    expect(reach(men[0], raider)).toBeLessThanOrEqual(MELEE_RANGE);
  });
});
