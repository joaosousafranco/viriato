import { describe, expect, it } from 'vitest';
import { loadGame, saveGame, Store } from '../../src/save/save';
import { demolish, place } from '../../src/sim/build';
import { createLevel } from '../../src/sim/levels';
import { ASSAULT_PER_TILE, GATE_HP, WALL_HP, damageOf, forget, hpOf, isBarrier, pickBreach, strengthOf, underAttack, wallStage } from '../../src/sim/walls';
import { stepDefence, breachHit, spawnRaid } from '../../src/sim/defence';
import { passable, passableToFriends } from '../../src/sim/ground';
import { roadPath } from '../../src/sim/paths';
import { step } from '../../src/sim/step';
import { exposure, outside } from '../../src/sim/exposure';
import { GATE_CURSE_SPEED } from '../../src/sim/gods';
import { GameState, MAP_SIZE, ROAD, TICKS_PER_MONTH, WALL, idx } from '../../src/sim/types';
import { beside, run, settled, town } from './helpers';
import { Ring, ringTown } from './ring';

function memory(): Store {
  const data: Record<string, string> = {};
  return { getItem: (k) => data[k] ?? null, setItem: (k, v) => void (data[k] = v), removeItem: (k) => void delete data[k] } as Store;
}

const loaded = (store: Store): GameState => {
  const r = loadGame('valley', store);
  if (!r.ok) throw new Error('did not load');
  return r.state;
};

/** A wall tile at (20, 20) and a gate on the road at (20, 30). */
function withWallAndGate(s: GameState = town()): { s: GameState; wall: number; gate: number } {
  s.funds = 1e6;
  place(s, 'wall', 20, 20);
  place(s, 'road', 20, 30);
  place(s, 'gate', 20, 30);
  return { s, wall: idx(20, 20), gate: idx(20, 30) };
}

describe('wall damage is state (task 2)', () => {
  it('a new level has none, and a fresh wall is at full strength', () => {
    const { s, wall, gate } = withWallAndGate(createLevel('valley'));
    expect(s.wallDamage).toEqual({});
    expect(strengthOf(s, wall)).toBe(1);
    expect(strengthOf(s, gate)).toBe(1);
    expect(isBarrier(s, wall)).toBe(true);
    expect(isBarrier(s, gate)).toBe(true);
    expect(isBarrier(s, idx(21, 20))).toBe(false);
  });

  it('a gate is weaker than a wall', () => {
    const { s, wall, gate } = withWallAndGate();
    expect(hpOf(s, wall)).toBe(WALL_HP);
    expect(hpOf(s, gate)).toBe(GATE_HP);
    expect(GATE_HP).toBeLessThan(WALL_HP);
  });

  it('stage 0 above two thirds strength, 1 above a third, 2 below, for a wall and for a gate', () => {
    const { s, wall, gate } = withWallAndGate();
    for (const [i, hp] of [[wall, WALL_HP], [gate, GATE_HP]] as const) {
      s.wallDamage[i] = hp * 0.1;
      expect(wallStage(s, i)).toBe(0);
      s.wallDamage[i] = hp * 0.5;
      expect(wallStage(s, i)).toBe(1);
      s.wallDamage[i] = hp * 0.8;
      expect(wallStage(s, i)).toBe(2);
      expect(strengthOf(s, i)).toBeCloseTo(0.2);
    }
  });

  it('demolishing a damaged wall or gate, or setting a wall down again, forgets the damage', () => {
    const { s, wall, gate } = withWallAndGate();
    s.wallDamage[wall] = 100;
    s.wallDamage[gate] = 100;
    demolish(s, 20, 20);
    expect(damageOf(s, wall)).toBe(0);
    demolish(s, 20, 30); // the gate comes off the road
    expect(damageOf(s, gate)).toBe(0);
    s.wallDamage[wall] = 50;
    place(s, 'wall', 20, 20);
    expect(damageOf(s, wall)).toBe(0);
    expect(s.occ[wall]).toBe(WALL);
  });

  it('forget removes the entry', () => {
    const { s, wall } = withWallAndGate();
    s.wallDamage[wall] = 5;
    forget(s, wall);
    expect(s.wallDamage).toEqual({});
  });

  it('a save from before the field loads with none, its walls whole', () => {
    const { s, wall } = withWallAndGate(createLevel('valley'));
    const old = JSON.parse(JSON.stringify(s));
    delete old.wallDamage;
    const store2 = memory();
    saveGame(old, store2);
    const back = loaded(store2);
    expect(back.wallDamage).toEqual({});
    expect(strengthOf(back, wall)).toBe(1);
  });

  it('a save keeps good damage and drops entries that are not finite numbers of at least zero', () => {
    const { s, wall } = withWallAndGate(createLevel('valley'));
    const bad = JSON.parse(JSON.stringify(s));
    bad.wallDamage = { [wall]: 120, 5: -3, 6: 'lots', 7: null };
    const store = memory();
    saveGame(bad, store);
    const back = loaded(store);
    expect(back.wallDamage).toEqual({ [wall]: 120 });
    const notAMap = JSON.parse(JSON.stringify(s));
    notAMap.wallDamage = [1, 2];
    saveGame(notAMap, store);
    expect(loaded(store).wallDamage).toEqual({});
  });
});

/** A band of `n` raiders standing at `at`, each set on breaking `prey`, as if they had walked up to it. */
function bandAt(s: GameState, n: number, at: number, prey: number): void {
  for (let k = 0; k < n; k++)
    s.raiders.push({ id: s.nextId++, x: at % MAP_SIZE, y: Math.floor(at / MAP_SIZE), path: [], hp: 12, prey, work: 0, fleeing: false });
}
/** Steps of defence until the tile is gone (or `limit`). */
function until(s: GameState, i: number, limit = 2000): number {
  let n = 0;
  while (isBarrier(s, i) && n < limit) {
    stepDefence(s);
    n++;
  }
  return n;
}

describe('damage belongs to the wall, and a bigger band breaks it sooner (task 3)', () => {
  it('A-5: six raiders on one wall tile break it in about half the time three need', () => {
    const three = withWallAndGate();
    bandAt(three.s, 3, idx(20, 19), three.wall);
    const six = withWallAndGate();
    bandAt(six.s, 6, idx(20, 19), six.wall);
    const t3 = until(three.s, three.wall);
    const t6 = until(six.s, six.wall);
    expect(t3).toBeGreaterThan(WALL_HP / 3 - WALL_HP / 30);
    expect(t3).toBeLessThanOrEqual(WALL_HP / 3 + WALL_HP / 30);
    expect(Math.abs(t6 - t3 / 2)).toBeLessThanOrEqual(t3 / 20 + 1);
    expect(six.s.occ[six.wall]).toBe(0);
    expect(six.s.ruins.some((r) => r.kind === 'wall' && r.cause === 'raid')).toBe(true);
  });

  it('A-6: the same band of three brings down a gate sooner than a wall', () => {
    const w = withWallAndGate();
    bandAt(w.s, 3, idx(20, 19), w.wall);
    const tWall = until(w.s, w.wall);
    const { s, gate } = withWallAndGate();
    bandAt(s, 3, idx(21, 30), gate);
    const tGate = until(s, gate);
    expect(tGate).toBeLessThan(tWall);
    expect(tGate).toBeGreaterThan(GATE_HP / 3 - GATE_HP / 30);
    expect(tGate).toBeLessThanOrEqual(GATE_HP / 3 + GATE_HP / 30 + 1);
    expect(s.gates.includes(gate)).toBe(false);
    expect(s.occ[gate]).toBe(ROAD); // the road stays
  });

  it('a fallen tile is told of, costs peace, and its raiders look again', () => {
    const { s, wall } = withWallAndGate();
    bandAt(s, 3, idx(20, 19), wall);
    s.ratings.peace = 60;
    const peace = s.ratings.peace;
    until(s, wall);
    expect(s.news).toContain('breach');
    expect(s.ratings.peace).toBeLessThan(peace);
    expect(s.raiders.every((r) => r.prey === -1)).toBe(true);
    expect(damageOf(s, wall)).toBe(0);
  });

  it('A-7: the damage stays when the band is beaten, and the next band starts from there', () => {
    const { s, wall } = withWallAndGate();
    bandAt(s, 3, idx(20, 19), wall);
    for (let i = 0; i < WALL_HP / 3 / 2; i++) stepDefence(s);
    const hurt = damageOf(s, wall);
    expect(hurt).toBeGreaterThan(WALL_HP / 2 - 5);
    expect(hurt).toBeLessThan(WALL_HP / 2 + 5);
    for (const r of s.raiders) r.hp = 0;
    stepDefence(s);
    expect(s.raiders).toHaveLength(0);
    expect(damageOf(s, wall)).toBe(hurt);
    bandAt(s, 3, idx(20, 19), wall);
    const rest = until(s, wall);
    expect(rest).toBeLessThanOrEqual(Math.ceil((WALL_HP - hurt) / 3) + 1);
  });

  it("Bandua's wrath makes every blow count double, as it did the time", () => {
    const { s } = withWallAndGate();
    expect(breachHit(s)).toBe(1);
    s.gods.bandua.until = s.tick + 100;
    expect(breachHit(s)).toBe(GATE_CURSE_SPEED);
  });

  it('a lone raider needs the whole of the wall\'s strength: his friends are what make it quick', () => {
    const { s, wall } = withWallAndGate();
    bandAt(s, 1, idx(20, 19), wall);
    expect(until(s, wall)).toBeGreaterThan(WALL_HP - 5);
  });
});

/** A valley town with a house or two, ringed in tight: walls all round, a gate at each end of the road. */
function ringed(houses = 2): { s: GameState; ring: Ring } {
  const s = town();
  s.funds = 1e7;
  for (let i = 0; i < houses; i++) beside(s, 'house');
  return { s, ring: ringTown(s) };
}
const sacked = (s: GameState): number => s.ruins.filter((r) => r.cause === 'raid' && r.kind !== 'wall').length;
const attackers = (s: GameState, i: number): number => s.raiders.filter((r) => r.hp > 0 && r.prey === i).length;

describe('the whole band attacks one point (task 4)', () => {
  it('the ring the tests use really does close the town in', () => {
    const { s } = ringed();
    expect(exposure(s).exposed).toBe(0);
  });

  it('A-1: a band at a closed ring stays on the outside until the first breach', () => {
    const { s } = ringed();
    spawnRaid(s, 6);
    let breached = false;
    for (let t = 0; t < 3000 && !breached; t++) {
      const flood = outside(s);
      for (const r of s.raiders) expect(flood[idx(Math.round(r.x), Math.round(r.y))], `raider at ${r.x},${r.y} on tick ${t}`).toBe(1);
      stepDefence(s);
      breached = s.news.includes('breach');
    }
    expect(breached).toBe(true);
  });

  it('A-2: with one wall tile left out the raiders go through the gap and break no wall', () => {
    const s = town();
    s.funds = 1e7;
    beside(s, 'house');
    beside(s, 'house');
    ringTown(s, 2);
    expect(exposure(s).exposed).toBeGreaterThan(0);
    spawnRaid(s, 6);
    for (let t = 0; t < 3000 && !sacked(s); t++) stepDefence(s);
    expect(sacked(s)).toBeGreaterThan(0);
    expect(s.ruins.some((r) => r.kind === 'wall')).toBe(false);
    expect(Object.keys(s.wallDamage)).toEqual([]);
  });

  it('A-4: all six go for the same tile or one beside it, the same tile in two runs', () => {
    const prey: number[][] = [];
    for (let run = 0; run < 2; run++) {
      const { s } = ringed();
      spawnRaid(s, 6);
      const seen: number[] = [];
      for (let t = 0; t < 1500 && seen.length < 6; t++) {
        stepDefence(s);
        const set = s.raiders.filter((r) => r.prey >= 0).map((r) => r.prey);
        if (set.length === 6) seen.push(...set);
      }
      expect(seen).toHaveLength(6);
      const first = seen[0];
      for (const p of seen) expect(Math.max(Math.abs((p % MAP_SIZE) - (first % MAP_SIZE)), Math.abs(Math.floor(p / MAP_SIZE) - Math.floor(first / MAP_SIZE)))).toBeLessThanOrEqual(1);
      prey.push(seen);
    }
    expect(prey[1]).toEqual(prey[0]);
  });

  it('a tile holds at most ASSAULT_PER_TILE attackers, however big the band', () => {
    const { s } = ringed();
    spawnRaid(s, 9);
    let most = 0;
    for (let t = 0; t < 400; t++) {
      stepDefence(s);
      for (const r of s.raiders) if (r.prey >= 0) most = Math.max(most, attackers(s, r.prey));
    }
    expect(most).toBeGreaterThan(0);
    expect(most).toBeLessThanOrEqual(ASSAULT_PER_TILE);
  });

  it('a band bigger than a tile holds, at a lone gate with nothing else to break, waits: six at the gate and the rest standing off', () => {
    const s = town();
    s.funds = 1e6;
    place(s, 'gate', 20, 30);
    const gate = idx(20, 30);
    spawnRaid(s, 13);
    expect(s.raiders.length).toBe(13);
    let most = 0;
    for (let t = 0; t < 300 && isBarrier(s, gate); t++) {
      stepDefence(s);
      most = Math.max(most, attackers(s, gate));
      expect(attackers(s, gate), `tick ${t}`).toBeLessThanOrEqual(ASSAULT_PER_TILE);
    }
    expect(most).toBe(ASSAULT_PER_TILE);
    // the ones left over are still there, not run off
    expect(s.raiders.filter((r) => r.hp > 0).length).toBe(13);
  }, 60_000); // about 2 s on an idle machine, so the 5 s default fails whenever the long balance runs share the cores

  it('raiders go for a gate they can reach before a wall, and for the wall when no gate faces them', () => {
    const { s, ring } = ringed();
    const from = idx(2, 2);
    expect(ring.gates.length).toBeGreaterThan(0);
    expect(s.gates).toContain(pickBreach(s, from)!.tile);
    for (const g of ring.gates) s.gates.splice(s.gates.indexOf(g), 1);
    const wall = pickBreach(s, from)!.tile;
    expect(s.occ[wall]).toBe(WALL);
  });

  it('pickBreach follows the band: a tile some raider is already at is chosen, and a full one gives way to a neighbour', () => {
    const { s, ring } = ringed();
    const target = ring.walls[Math.floor(ring.walls.length / 2)];
    bandAt(s, 1, idx(2, 2), target);
    expect(pickBreach(s, idx(2, 2))!.tile).toBe(target);
    bandAt(s, ASSAULT_PER_TILE - 1, idx(2, 2), target);
    expect(pickBreach(s, idx(2, 2))!.tile).not.toBe(target);
  });

  it('pickBreach finds nothing when nothing is walled', () => {
    const s = town();
    expect(pickBreach(s, idx(2, 2))).toBeNull();
  });

  it('A-13: a closed ring and no towers: the first building falls before the next raid is due', () => {
    const { s } = ringed();
    spawnRaid(s, 6);
    const due = s.nextRaid; // the next band is not due until the level's own timetable says
    for (let t = 0; t < 4000 && !sacked(s); t++) {
      s.tick++;
      stepDefence(s);
    }
    expect(sacked(s)).toBeGreaterThan(0);
    expect(s.tick).toBeLessThan(due);
  });

  it('underAttack is true while a raider stands at the tile with it as his prey', () => {
    const { s, ring } = ringed();
    const w = ring.walls[3];
    expect(underAttack(s, w)).toBe(false);
    bandAt(s, 1, idx(2, 2), w);
    expect(underAttack(s, w)).toBe(false); // still walking up
    [s.raiders[0].x, s.raiders[0].y] = [(w % MAP_SIZE) + 1, Math.floor(w / MAP_SIZE)];
    expect(underAttack(s, w)).toBe(true);
  });
});

describe('gates stay one-way (task 5)', () => {
  it('the town\'s own people walk the road through a gate, both ways, and raiders cannot stand on it', () => {
    const { s, ring } = ringed();
    const [west, east] = ring.gates;
    expect(roadPath(s, west - 1, east + 1)).not.toBeNull();
    expect(roadPath(s, east + 1, west - 1)).not.toBeNull();
    for (const g of ring.gates) {
      expect(passable(s, g)).toBe(false);
      expect(passableToFriends(s, g)).toBe(true);
    }
  });

  it('settlers who arrive outside the ring find their way in through its gate', () => {
    const { s, ring } = ringed(4);
    s.entry = { x: (ring.gates[0] % MAP_SIZE) - 3, y: Math.floor(ring.gates[0] / MAP_SIZE) };
    s.tiles[idx(s.entry.x, s.entry.y)] = s.tiles[ring.gates[0]];
    for (let i = 0; i < 3000; i++) step(s);
    expect(s.buildings.filter((b) => b.kind === 'house').some((h) => h.pop > 0)).toBe(true);
  });

  it('a band never stands on a gate while it holds, not even to break it', () => {
    const { s, ring } = ringed();
    spawnRaid(s, 6);
    for (let t = 0; t < 3000 && s.gates.length === ring.gates.length; t++) {
      stepDefence(s);
      for (const r of s.raiders) expect(ring.gates).not.toContain(idx(Math.round(r.x), Math.round(r.y)));
    }
    expect(s.gates.length).toBeLessThan(ring.gates.length); // and one gave way in the end
  });
});

describe('engineers mend walls, but not under attack (task 6)', () => {
  /** A staffed engineer post on the long road, four houses, and a wall tile `off` tiles from the road. */
  function mending(off: number): { s: GameState; wall: number } {
    const s = town();
    s.funds = 1e7;
    settled(s, 4);
    beside(s, 'engineer', 16);
    place(s, 'wall', 20, 30 - off);
    return { s, wall: idx(20, 30 - off) };
  }

  it('A-8: a wall tile beside a road the engineer walks, at 60% strength, is whole within three months', () => {
    const { s, wall } = mending(2);
    s.wallDamage[wall] = WALL_HP * 0.4;
    expect(wallStage(s, wall)).toBe(1);
    run(s, 3 * TICKS_PER_MONTH, () => damageOf(s, wall) === 0);
    expect(damageOf(s, wall)).toBe(0);
    expect(wallStage(s, wall)).toBe(0);
    expect(s.wallDamage).toEqual({});
  });

  it('a gate is mended the same way, since it stands on the road', () => {
    const { s } = mending(2);
    const g = idx(22, 30);
    place(s, 'gate', 22, 30);
    s.wallDamage[g] = GATE_HP * 0.5;
    run(s, 3 * TICKS_PER_MONTH, () => damageOf(s, g) === 0);
    expect(damageOf(s, g)).toBe(0);
  });

  it('a tile with a raider at it keeps its damage while the engineer passes', () => {
    const { s, wall } = mending(2);
    s.wallDamage[wall] = WALL_HP * 0.4;
    bandAt(s, 1, idx(20, 27), wall);
    let last = damageOf(s, wall);
    let ticks = 0;
    for (; isBarrier(s, wall) && ticks < 3 * TICKS_PER_MONTH; ticks++) {
      step(s);
      if (!isBarrier(s, wall)) break;
      expect(damageOf(s, wall), `tick ${ticks}`).toBeGreaterThanOrEqual(last);
      last = damageOf(s, wall);
    }
    // nobody mended it: the lone raider took the whole of what was left, and the wall fell
    expect(isBarrier(s, wall)).toBe(false);
    expect(Math.abs(ticks - WALL_HP * 0.6)).toBeLessThan(20);
  });

  it('a tile more than the engineer\'s reach from every road he walks is not mended', () => {
    const { s, wall } = mending(4);
    s.wallDamage[wall] = WALL_HP * 0.4;
    run(s, 3 * TICKS_PER_MONTH);
    expect(damageOf(s, wall)).toBe(WALL_HP * 0.4);
  });

  /** The first engineer to leave the post. */
  function firstEngineer(s: GameState): GameState['walkers'][number] | undefined {
    let w: GameState['walkers'][number] | undefined;
    run(s, 4 * TICKS_PER_MONTH, () => !!(w = s.walkers.find((x) => x.role === 'engineer')));
    return w;
  }

  it('an engineer with no building to see to is sent to a hurt wall within reach of a road, and mends it', () => {
    const { s, wall } = mending(2);
    s.wallDamage[wall] = WALL_HP * 0.4;
    const w = firstEngineer(s);
    expect(w?.mend).toBe(wall);
    run(s, TICKS_PER_MONTH, () => damageOf(s, wall) === 0);
    expect(damageOf(s, wall)).toBe(0);
  });

  it('buildings at risk come first: with a worn house and a hurt wall, the engineer goes to the house', () => {
    const { s, wall } = mending(2);
    s.wallDamage[wall] = WALL_HP * 0.4;
    const house = s.buildings.find((b) => b.kind === 'house')!;
    house.wear = 90;
    const w = firstEngineer(s);
    expect(w?.site).toBe(house.id);
    expect(w?.mend).toBeUndefined();
  });

  it('a hurt wall with a raider at it is not gone to', () => {
    const { s, wall } = mending(2);
    s.wallDamage[wall] = WALL_HP * 0.4;
    bandAt(s, 1, idx(20, 27), wall);
    const w = firstEngineer(s);
    expect(w?.mend).toBeUndefined();
  });

  it('a save from before engineers mended walls (a walker with no mend) loads', () => {
    const { s } = mending(2);
    run(s, 60);
    expect(s.walkers.length).toBeGreaterThan(0);
    for (const w of s.walkers) delete w.mend;
    const store = memory();
    saveGame(s, store);
    expect(loadGame('valley', store).ok).toBe(true);
    const odd = JSON.parse(JSON.stringify(s));
    odd.walkers[0].mend = 'x';
    saveGame(odd, store);
    const r = loadGame('valley', store);
    expect(r.ok && r.state.walkers[0].mend).toBeUndefined();
  });
});
