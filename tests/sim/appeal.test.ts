import { describe, expect, it } from 'vitest';
import { loadGame } from '../../src/save/save';
import { demolish, place } from '../../src/sim/build';
import { ruin } from '../../src/sim/economy';
import { beside, settled, town } from './helpers';
import { appeal, appealScan } from '../../src/sim/houses';
import { createSandbox } from '../../src/sim/sandbox';
import { step } from '../../src/sim/step';
import { TICKS_PER_MONTH } from '../../src/sim/types';

describe('cached appeal', () => {
  it('gives what a full scan gives, for every house, through ten years of the sandbox town', () => {
    const s = createSandbox();
    let checked = 0;
    for (let t = 0; t < TICKS_PER_MONTH * 12 * 10; t++) {
      step(s);
      if (t % 61 !== 0) continue;
      for (const b of s.buildings) if (b.kind === 'house') {
        expect(appeal(s, b)).toBe(appealScan(s, b));
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(1000);
  }, 60_000);

  it('follows a statue put up and torn down beside a house, within the same tick', () => {
    const s = town();
    const [h] = settled(s, 1);
    const before = appeal(s, h);
    const statue = beside(s, 'statue', 7);
    expect(appeal(s, h)).toBe(appealScan(s, h));
    expect(appeal(s, h)).toBeGreaterThan(before);
    s.buildings.splice(s.buildings.indexOf(statue), 1);
    expect(appeal(s, h)).toBe(before);
  });

  it('follows a statue torn down and another put up in its place within the same tick', () => {
    const s = town();
    const [h] = settled(s, 1);
    const statue = beside(s, 'statue', 7);
    expect(appeal(s, h)).toBe(appealScan(s, h));
    const { x, y } = statue;
    s.buildings.splice(s.buildings.indexOf(statue), 1);
    // same count, same tick, same place, but a building that adds nothing now stands there
    const plain = { ...statue, kind: 'well' as const, x, y };
    s.buildings.push(plain);
    expect(appeal(s, h)).toBe(appealScan(s, h));
  });

  it('follows a demolition and a different build in the same tick', () => {
    const s = town();
    const [h] = settled(s, 1);
    const statue = beside(s, 'statue', 7);
    expect(appeal(s, h)).toBe(appealScan(s, h));
    s.buildings.splice(s.buildings.indexOf(statue), 1);
    const other = beside(s, 'statue', 12);
    expect(other).toBeTruthy();
    expect(appeal(s, h)).toBe(appealScan(s, h));
  });
});

describe('cached appeal when buildings that change it are lost', () => {
  const agree = (s: ReturnType<typeof town>, h: ReturnType<typeof beside>) => expect(appeal(s, h)).toBe(appealScan(s, h));

  it('follows a statue pulled down by the player', () => {
    const s = town();
    const [h] = settled(s, 1);
    const before = appeal(s, h);
    const statue = beside(s, 'statue', 7);
    expect(appeal(s, h)).toBeGreaterThan(before);
    expect(demolish(s, statue.x, statue.y)).toBe(true);
    expect(appeal(s, h)).toBe(before);
  });

  it('follows a statue that falls to ruin', () => {
    const s = town();
    const [h] = settled(s, 1);
    const before = appeal(s, h);
    const statue = beside(s, 'statue', 7);
    expect(appeal(s, h)).toBeGreaterThan(before);
    ruin(s, statue, 'collapse');
    expect(appeal(s, h)).toBe(before);
    agree(s, h);
  });

  it('follows a statue demolished and a fountain put on its tile in the same tick (same building count)', () => {
    const s = town();
    const [h] = settled(s, 1);
    const statue = beside(s, 'statue', 7);
    const { x, y } = statue;
    const withStatue = appeal(s, h); // prime the cache for this tick
    expect(demolish(s, x, y)).toBe(true);
    expect(place(s, 'fountain', x, y)).toBe(true);
    expect(s.buildings.length).toBe(2);
    agree(s, h);
    expect(appeal(s, h)).toBeLessThan(withStatue);
  });

  it('follows a statue that burns to ruin and a garden raised in its place in the same tick', () => {
    const s = town();
    const [h] = settled(s, 1);
    const statue = beside(s, 'statue', 7);
    const { x, y } = statue;
    appeal(s, h);
    ruin(s, statue, 'fire');
    s.rubble = []; // cleared, so the tile can be built on again
    expect(place(s, 'garden', x, y)).toBe(true);
    agree(s, h);
  });

  it('is not kept in a save and is right after loading', () => {
    const s = town();
    const [h] = settled(s, 1);
    beside(s, 'statue', 7);
    appeal(s, h);
    const json = JSON.stringify(s);
    expect(json).not.toContain('sig');
    const data = JSON.parse(json);
    const store = { getItem: () => json, setItem: () => {}, removeItem: () => {} };
    const r = loadGame('valley', store);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    for (const b of r.state.buildings) if (b.kind === 'house') agree(r.state, b);
    // a loaded town that then loses its statue is right too
    const statue = r.state.buildings.find((b) => b.kind === 'statue')!;
    const house = r.state.buildings.find((b) => b.kind === 'house')!;
    appeal(r.state, house);
    demolish(r.state, statue.x, statue.y);
    agree(r.state, house);
    expect(data.buildings.length).toBe(s.buildings.length);
  });
});
