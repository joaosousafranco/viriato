import { describe, expect, it } from 'vitest';
import { place } from '../src/sim/build';
import { createLevel } from '../src/sim/levels';
import { WALL_HP, GATE_HP } from '../src/sim/walls';
import { GameState, MAP_SIZE, idx } from '../src/sim/types';
import { wallCard } from '../src/ui/wallcard';

function walled(id: 'valley' | 'fjord'): { s: GameState; wall: number; gate: number } {
  const s = createLevel(id);
  s.funds = 1e6;
  place(s, 'wall', 20, 20);
  place(s, 'road', 20, 30);
  place(s, 'gate', 20, 30);
  return { s, wall: idx(20, 20), gate: idx(20, 30) };
}

describe('the card of a wall or gate tile', () => {
  it('a whole wall: full strength, whole, the engineer named as the remedy, not red, not under attack', () => {
    const { s, wall } = walled('valley');
    const c = wallCard(s, wall);
    expect(c.title).toBe('Wall');
    expect(c.strength).toBe('100%');
    expect(c.stage).toBe('Whole');
    expect(c.remedy).toMatch(/engineer/i);
    expect(c.remedy).toMatch(/two tiles/);
    expect(c.red).toBe(false);
    expect(c.attack).toBeNull();
  });

  it('half strength: cracked; a fifth: broken and red', () => {
    const { s, wall, gate } = walled('valley');
    s.wallDamage[wall] = WALL_HP * 0.5;
    expect(wallCard(s, wall)).toMatchObject({ strength: '50%', stage: 'Cracked', red: false });
    s.wallDamage[wall] = WALL_HP * 0.8;
    expect(wallCard(s, wall)).toMatchObject({ strength: '20%', stage: 'Broken', red: true });
    s.wallDamage[gate] = GATE_HP * 0.5;
    expect(wallCard(s, gate)).toMatchObject({ title: 'Gate', strength: '50%', stage: 'Cracked' });
  });

  it('a Norse town says palisade, gatehouse, splintered and wright', () => {
    const { s, wall, gate } = walled('fjord');
    s.wallDamage[wall] = WALL_HP * 0.5;
    const c = wallCard(s, wall);
    expect(c.title).toBe('Palisade');
    expect(c.stage).toBe('Splintered');
    expect(c.remedy).toMatch(/wright/i);
    expect(wallCard(s, gate).title).toBe('Gatehouse');
  });

  it('says so while raiders are at it', () => {
    const { s, wall } = walled('valley');
    s.raiders.push({ id: 1, x: 21 + 0 * MAP_SIZE, y: 20, path: [], hp: 12, prey: wall, work: 0, fleeing: false });
    expect(wallCard(s, wall).attack).toBe('Under attack');
  });
});

describe('the raid warning once the ring is closed and hurt', () => {
  it('names who mends it, and goes when the damage is mended', async () => {
    const { raidWarning } = await import('../src/ui/raidwarn');
    const { town, beside } = await import('./sim/helpers');
    const { ringTown } = await import('./sim/ring');
    const s = town();
    s.funds = 1e7;
    beside(s, 'house');
    const ring = ringTown(s);
    expect(raidWarning(s)).not.toMatch(/damaged|cracked/i);
    s.wallDamage[ring.walls[3]] = WALL_HP * 0.5;
    expect(raidWarning(s)).toMatch(/engineer/i);
    expect(raidWarning(s)).toMatch(/cracked|damaged/i);
    delete s.wallDamage[ring.walls[3]];
    expect(raidWarning(s)).not.toMatch(/damaged/i);
  });
});
