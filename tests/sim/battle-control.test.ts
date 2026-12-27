import { describe, expect, it } from 'vitest';
import { attackWith, canCommand, releaseMen, sendMen } from '../../src/sim/battle';
import { spawnRaid } from '../../src/sim/defence';
import { levelById } from '../../src/sim/levels';
import { MELEE_RANGE, SOLDIER_HP, muster, recall, setStandard, stepTroops, troopOf } from '../../src/sim/troops';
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
