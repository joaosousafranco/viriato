import { describe, expect, it } from 'vitest';
import { loadGame, saveGame, Store } from '../../src/save/save';
import { place } from '../../src/sim/build';
import { spawnRaid, stepDefence } from '../../src/sim/defence';
import { passable } from '../../src/sim/ground';
import { roadNextTo, roadPath } from '../../src/sim/paths';
import { step } from '../../src/sim/step';
import { setStandard, troopOf } from '../../src/sim/troops';
import { spawn } from '../../src/sim/walkers';
import { GATE_HP, WALL_HP, damageOf, isBarrier, underAttack as underAttackNow } from '../../src/sim/walls';
import { GameState, MAP_SIZE, TICKS_PER_MONTH, WALL, idx } from '../../src/sim/types';
import { beside, run, settled, town } from './helpers';
import { ringTown } from './ring';

const memory = (): Store => {
  const data: Record<string, string> = {};
  return { getItem: (k) => data[k] ?? null, setItem: (k, v) => void (data[k] = v), removeItem: (k) => void delete data[k] } as Store;
};
const sacked = (s: GameState): number => s.ruins.filter((r) => r.cause === 'raid' && r.kind !== 'wall').length;
const wallTiles = (s: GameState): number => s.occ.reduce((n, o) => n + (o === WALL ? 1 : 0), 0);

/** Two houses and four watchtowers on the long road, walled in. Raids on the level's own timetable are kept off. */
function towered(): { s: GameState; gates: number[]; walls: number[] } {
  const s = town();
  s.funds = 1e7;
  settled(s, 6, 14);
  for (const x of [8, 11, 20, 23]) beside(s, 'tower', x);
  const ring = ringTown(s);
  s.nextRaid = 1e9;
  run(s, 30); // the towers are manned
  return { s, ...ring };
}
function untowered(): { s: GameState; gates: number[]; walls: number[] } {
  const s = town();
  s.funds = 1e7;
  settled(s, 2, 14);
  const ring = ringTown(s);
  s.nextRaid = 1e9;
  return { s, ...ring };
}

describe('A-1/A-13: a ring holds with towers and falls without them', () => {
  it('a closed ring with manned towers sacks no building: the band dies at the wall', () => {
    const { s } = towered();
    expect(s.buildings.filter((b) => b.kind === 'tower' && b.staffed).length).toBeGreaterThan(0);
    spawnRaid(s, 6);
    run(s, 4000, () => s.raiders.length === 0);
    expect(s.raiders.length).toBe(0);
    expect(s.raidersSlain).toBe(6);
    expect(sacked(s)).toBe(0);
  });

  it('the same ring with no towers loses a building to the same band', () => {
    const { s } = untowered();
    spawnRaid(s, 6);
    run(s, 6000, () => sacked(s) > 0);
    expect(sacked(s)).toBeGreaterThan(0);
  });
});

describe('damage persists, saves round-trip it, walls never wear', () => {
  it('damage a band did stays on the tile after the band is beaten and through a save and load', () => {
    const { s } = untowered();
    spawnRaid(s, 6);
    run(s, 3000, () => Object.keys(s.wallDamage).length > 0);
    run(s, 40);
    const hurt = Object.entries(s.wallDamage).filter(([i]) => isBarrier(s, Number(i)));
    expect(hurt.length).toBeGreaterThan(0);
    for (const r of s.raiders) r.hp = 0;
    run(s, 50, () => s.raiders.length === 0);
    expect(s.raiders.length).toBe(0);
    for (const [i, d] of hurt) expect(damageOf(s, Number(i))).toBe(d); // nobody has mended them
    const store = memory();
    saveGame(s, store);
    const r = loadGame('valley', store);
    expect(r.ok && r.state.wallDamage).toEqual(s.wallDamage);
  });

  it("a second band meets the first band's damage: from the first blow, a hurt ring breaks sooner than a whole one", () => {
    const strikeTime = (hurt: boolean): number => {
      const { s } = untowered();
      if (hurt) for (let i = 0; i < s.occ.length; i++) if (isBarrier(s, i)) s.wallDamage[i] = (s.gates.includes(i) ? GATE_HP : WALL_HP) * 0.8;
      spawnRaid(s, 6);
      run(s, 6000, () => Object.keys(s.wallDamage).length > 0 && s.raiders.some((r) => r.prey >= 0 && underAttackNow(s, r.prey)));
      const t0 = s.tick;
      run(s, 6000, () => s.news.includes('breach'));
      return s.tick - t0;
    };
    const whole = strikeTime(false);
    const hurt = strikeTime(true);
    expect(hurt).toBeGreaterThan(0);
    expect(hurt).toBeLessThan(whole / 2);
  });

  it('walls never wear: years pass in a quiet walled town and no tile is hurt or lost', () => {
    const { s } = untowered();
    const walls = wallTiles(s);
    const gates = s.gates.length;
    run(s, 4 * 12 * TICKS_PER_MONTH);
    expect(s.raids).toBe(0);
    expect(wallTiles(s)).toBe(walls);
    expect(s.gates.length).toBe(gates);
    expect(s.wallDamage).toEqual({});
  });
});

describe("Bandua's wrath", () => {
  it('doubles the blows: the same lone raider breaks the same tile in about half the ticks', () => {
    const time = (wrath: boolean): number => {
      const s = town();
      s.funds = 1e6;
      place(s, 'wall', 20, 20);
      const wall = idx(20, 20);
      spawnRaid(s, 1);
      s.raiders[0].x = 20;
      s.raiders[0].y = 21;
      s.raiders[0].prey = wall;
      s.raiders[0].path = [];
      if (wrath) s.gods.bandua.until = s.tick + 1e6;
      let t = 0;
      while (isBarrier(s, wall) && t < 2000) {
        stepDefence(s);
        t++;
      }
      return t;
    };
    const plain = time(false);
    const cursed = time(true);
    expect(plain).toBeGreaterThan(WALL_HP - 10);
    expect(Math.abs(cursed - plain / 2)).toBeLessThan(10);
  });
});

describe("A-7/A-9: the town's own people cross a gate, raiders never stand on one", () => {
  it('a caravan from outside the ring walks in through the gate to the trading post', () => {
    const { s } = untowered();
    const post = beside(s, 'house', 14); // any building inside will do for a goal
    const entry = idx(s.entry.x, s.entry.y);
    const road = roadNextTo(s, post)!;
    const way = roadPath(s, entry, road);
    expect(way).not.toBeNull();
    expect(way!.some((i) => s.gates.includes(i))).toBe(true);
    const w = spawn(s, 'caravan', post, entry, { target: post.id, path: way! });
    let crossed = false;
    for (let t = 0; t < 2000 && !crossed; t++) {
      step(s);
      crossed = s.gates.includes(idx(Math.round(w.x), Math.round(w.y)));
    }
    expect(crossed).toBe(true);
  });

  it('an envoy inside the ring walks out through the gate to the edge of the map', () => {
    const { s } = untowered();
    const home = s.buildings.find((b) => b.kind === 'house')!;
    const path = roadPath(s, roadNextTo(s, home)!, idx(s.entry.x, s.entry.y));
    expect(path?.some((i) => s.gates.includes(i))).toBe(true);
    const w = spawn(s, 'envoy', home, roadNextTo(s, home)!, { path: path!, returning: true });
    let crossed = false;
    for (let t = 0; t < 2000 && !crossed; t++) {
      step(s);
      crossed = s.gates.includes(idx(Math.round(w.x), Math.round(w.y)));
    }
    expect(crossed).toBe(true);
  });

  it('troops march out of a walled fort through the gate to a standard outside the ring', () => {
    const s = town();
    s.funds = 1e7;
    settled(s, 4, 14);
    const fort = beside(s, 'fort', 12);
    s.nextRaid = 1e9;
    const ring = ringTown(s);
    run(s, 60);
    expect(fort.staffed).toBe(true);
    const gate = ring.gates[ring.gates.length - 1];
    const standard = gate + 2; // two tiles beyond the east gate, on the road
    place(s, 'road', standard % MAP_SIZE, Math.floor(standard / MAP_SIZE));
    expect(passable(s, gate)).toBe(false);
    expect(setStandard(s, fort.id, standard)).toEqual({ ok: true });
    let out = 0;
    for (let t = 0; t < 3000 && !out; t++) {
      step(s);
      out = troopOf(s, fort.id)!.men.filter((m) => m.x > (gate % MAP_SIZE)).length;
    }
    expect(out).toBeGreaterThan(0);
  });

  it('a sent warband is kept off the gates just as a raid is', () => {
    const { s } = untowered();
    spawnRaid(s, 6, true);
    for (let t = 0; t < 3000 && s.gates.length === 2; t++) {
      stepDefence(s);
      for (const r of s.raiders) expect(s.gates).not.toContain(idx(Math.round(r.x), Math.round(r.y)));
    }
    expect(s.gates.length).toBeLessThan(2);
  });
});

describe('A-14: the same run twice is the same', () => {
  const fingerprint = (s: GameState): string => JSON.stringify({ t: s.tick, d: s.wallDamage, g: s.gates, r: s.ruins, a: s.raiders.map((r) => [r.x, r.y, r.hp, r.prey]), p: s.ratings.peace, k: s.raidersSlain });
  const once = (): string => {
    const { s } = towered();
    spawnRaid(s, 9);
    run(s, 1500);
    return fingerprint(s);
  };
  it('a towered ring under a band of nine ends the same, tile for tile', () => {
    expect(once()).toBe(once());
  });
});
