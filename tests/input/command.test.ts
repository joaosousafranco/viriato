import { describe, expect, it } from 'vitest';
import { createCommand } from '../../src/input/command';
import { troopOf } from '../../src/sim/troops';
import { MAP_SIZE, T, idx } from '../../src/sim/types';
import { beside, settled, town } from '../sim/helpers';

function setup() {
  const s = town();
  settled(s, 8, 14);
  const fort = beside(s, 'fort', 8);
  fort.staffed = true;
  fort.workers = 10;
  return { s, fort, cmd: createCommand() };
}

describe('the set-standard mode', () => {
  it('is idle until a fort is chosen, and a tap then does nothing', () => {
    const { s, cmd } = setup();
    expect(cmd.fort).toBeNull();
    expect(cmd.tap(s, 5)).toEqual({ type: 'idle' });
  });

  it('takes the next tap as the standard and then ends', () => {
    const { s, fort, cmd } = setup();
    cmd.begin(fort.id);
    expect(cmd.fort).toBe(fort.id);
    const tile = idx(fort.x + 2, fort.y - 8);
    s.tiles[tile] = T.grass;
    expect(cmd.tap(s, tile)).toEqual({ type: 'set', fort: fort.id, tile });
    expect(cmd.fort).toBeNull();
    expect(troopOf(s, fort.id)!.standard).toBe(tile);
  });

  it('refuses a bad tile with the reason and stays waiting for another', () => {
    const { s, fort, cmd } = setup();
    cmd.begin(fort.id);
    const w = idx(fort.x, fort.y - 8);
    s.tiles[w] = T.water;
    expect(cmd.tap(s, w)).toEqual({ type: 'refused', why: 'water' });
    expect(cmd.fort).toBe(fort.id);
    expect(cmd.tap(s, idx(fort.x + 30, fort.y)).type).toBe('refused');
    expect(MAP_SIZE).toBeGreaterThan(0);
  });

  it('is cancelled, as by Esc or the cancel chip', () => {
    const { s, fort, cmd } = setup();
    cmd.begin(fort.id);
    expect(cmd.cancel()).toBe(true);
    expect(cmd.fort).toBeNull();
    expect(cmd.cancel()).toBe(false);
    expect(cmd.tap(s, idx(fort.x, fort.y - 5))).toEqual({ type: 'idle' });
  });
});

describe('every refusal is worded', () => {
  it('has a sentence for each reason a standard can be refused, so the toast is never blank', async () => {
    const { S } = await import('../../src/ui/strings');
    for (const why of ['far', 'water', 'rock', 'blocked', 'cut off', 'unmanned'] as const) expect(S.troops.why[why].length).toBeGreaterThan(10);
  });
});
