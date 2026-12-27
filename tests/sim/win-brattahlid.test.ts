import { describe, expect, it } from 'vitest';
import { buildingAt, canPlace, paint, place } from '../../src/sim/build';
import { sendRequest } from '../../src/sim/favour';
import { createLevel, goalLines, levelById, coreOf } from '../../src/sim/levels';
import { step } from '../../src/sim/step';
import { Building, GameState, KINDS, Kind, MAP_SIZE, ROAD, TICKS_PER_MONTH, idx } from '../../src/sim/types';
import { canSail, nextLand, sail } from '../../src/sim/voyages';
import { governed } from './governor';
import { ROAD_Y, meetAllNeeds, settled } from './helpers';

/** Lay road from the nearest road tile to a side of the building, over open ground. */
function connect(s: GameState, b: Building): boolean {
  const size = KINDS[b.kind].size;
  const goal = new Set<number>();
  for (let k = 0; k < size; k++) for (const [x, y] of [[b.x + k, b.y - 1], [b.x + k, b.y + size], [b.x - 1, b.y + k], [b.x + size, b.y + k]]) if (x >= 0 && y >= 0 && x < MAP_SIZE && y < MAP_SIZE) goal.add(idx(x, y));
  const back = new Map<number, number>();
  const queue: number[] = [];
  for (let i = 0; i < s.occ.length; i++) if (s.occ[i] === ROAD) (back.set(i, -1), queue.push(i));
  for (let c = 0; c < queue.length; c++) {
    const i = queue[c];
    if (goal.has(i) && (s.occ[i] === 0 || s.occ[i] === ROAD)) {
      const way: number[] = [];
      for (let j = i; j >= 0 && s.occ[j] !== ROAD; j = back.get(j)!) way.push(j);
      paint(s, 'road', way.reverse().map((t) => ({ x: t % MAP_SIZE, y: Math.floor(t / MAP_SIZE) })));
      return true;
    }
    const x = i % MAP_SIZE;
    const y = Math.floor(i / MAP_SIZE);
    for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
      const n = idx(nx, ny);
      if (nx < 0 || ny < 0 || nx >= MAP_SIZE || ny >= MAP_SIZE || back.has(n) || s.occ[n] !== 0 || s.tiles[n] > 1) continue;
      back.set(n, i);
      queue.push(n);
    }
  }
  return false;
}

/** Set a building at the first spot near the road's middle that fits and can be joined to it. */
function build(s: GameState, kind: Kind): Building {
  const spots: [number, number][] = [];
  for (let y = 0; y < MAP_SIZE; y++) for (let x = 0; x < MAP_SIZE; x++) if (canPlace(s, kind, x, y) === null) spots.push([x, y]);
  const c = coreOf(levelById(s.level));
  const [mx, my] = [c.x + 18, c.y + ROAD_Y];
  spots.sort((a, b) => Math.abs(a[0] - mx) + Math.abs(a[1] - my) - (Math.abs(b[0] - mx) + Math.abs(b[1] - my)));
  for (const [x, y] of spots) {
    if (canPlace(s, kind, x, y) !== null) continue;
    place(s, kind, x, y);
    const b = buildingAt(s, x, y)!;
    if (connect(s, b)) return b;
    s.buildings.splice(s.buildings.indexOf(b), 1);
    for (let i = 0; i < s.occ.length; i++) if (s.occ[i] === b.id) s.occ[i] = 0;
  }
  throw new Error(`no room for ${kind}`);
}

/** A first settlement on its starting funds: one lumberyard by the shore stand, iron, wool, a loom and a boat shed. */
function settlement() {
  const s = createLevel('brattahlid');
  s.wonOnce = true; // the clock does not stop for this look at the shipyard
  const c = coreOf(levelById('brattahlid'));
  paint(s, 'road', Array.from({ length: 25 }, (_, i) => ({ x: c.x + 6 + i, y: c.y + ROAD_Y })));
  const homes = settled(s, 16);
  for (const k of ['warehouse', 'lumberyard', 'mine', 'olivegrove', 'oilpress', 'engineer', 'prefecture'] as Kind[]) build(s, k);
  const shed = build(s, 'boatshed');
  const keep = (): void => homes.forEach((h) => meetAllNeeds(h, s.civ));
  /** Run until `done`, at most `months` long. */
  const until = (done: () => boolean, months: number): boolean => {
    for (let i = 0; i < months * TICKS_PER_MONTH && !done(); i++) {
      if (i % TICKS_PER_MONTH === 0) keep();
      step(s);
    }
    return done();
  };
  return { s, shed, until };
}

describe('Brattahlíð', () => {
  it('can build its first ship from the shore timber and the starting funds', () => {
    const { s, shed, until } = settlement();
    expect(s.funds).toBeGreaterThan(0);
    expect(until(() => (shed.fleet?.ships ?? 0) >= 1, 36)).toBe(true);
  }, 120_000);

  it('can still reach Vínland after losing its first two ships', () => {
    const { s, shed, until } = settlement();
    let sent = 0;
    while (!s.found.includes('vinland') && sent < 5) {
      expect(until(() => canSail(s, shed, 'explore', nextLand(s)!) === null, 60), `voyage ${sent + 1}`).toBe(true);
      const v = sail(s, shed, 'explore', nextLand(s)!)!;
      v.lost = sent < 2;
      sent++;
      expect(until(() => !s.voyages.includes(v), 24)).toBe(true);
    }
    expect(s.found).toEqual(['helluland', 'markland', 'vinland']);
  }, 180_000);

  it('is won by a steady town that has found Vínland, and not before', () => {
    const { s } = governed('brattahlid', 36);
    const play = (): void => {
      while (s.status === 'playing' && s.tick % (TICKS_PER_MONTH * 120) !== TICKS_PER_MONTH * 120 - 1) {
        step(s);
        if (s.tick % TICKS_PER_MONTH === 0) {
          for (const b of s.buildings) if (b.kind === 'house') meetAllNeeds(b, s.civ);
          sendRequest(s);
        }
      }
    };
    play();
    const lines = goalLines(s);
    expect(s.status).toBe('playing');
    expect(lines.filter((g) => g.have < g.need).map((g) => g.id), lines.map((g) => `${g.id} ${g.have}/${g.need}`).join(', ')).toEqual(['found']);
    s.found = ['helluland', 'markland', 'vinland'];
    for (let i = 0; i < TICKS_PER_MONTH * 2 && s.status === 'playing'; i++) step(s);
    expect(s.status).toBe('won');
    expect(levelById('brattahlid').limit).toBeUndefined();
  }, 120_000);
});
