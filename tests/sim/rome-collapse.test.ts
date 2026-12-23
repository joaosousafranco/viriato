import { expect, it } from 'vitest';
import { governor } from './rome-governor';

// Twenty years of the honest governor with `fireWatch` on the two Rome war levels, counting every building that fell to rubble from
// wear. Without the watch Vipasca lost 3 to collapse (2 towers, 1 farm) and Bracara none: the watch sets an engineer's post beside every
// far-off tower and farm as well as a prefecture, so the same reach that stops the fires stops the collapses. Bracara's only losses
// (2 walls, 1 tower) are to raiders, and are not counted here.
const PLAYS = [
  { id: 'vipasca', opts: { maxHouses: 48, passes: true, keep: ['shrine'], perFarm: 55 } },
  { id: 'bracara', opts: { maxHouses: 48, passes: true, keep: ['shrine', 'school', 'theatre', 'library'], perFarm: 55 } },
] as const;

for (const play of PLAYS) {
  it(`${play.id}: with the fire watch on, twenty years lose no building to collapse`, () => {
    const g = governor(play.id, { ...play.opts, keep: [...play.opts.keep], fireWatch: true });
    const s = g.s;
    const seen = new Set<string>();
    const fell: string[] = [];
    const watch = (): boolean => {
      for (const r of s.ruins) {
        const key = `${r.kind}:${r.x}:${r.y}:${r.tick}:${r.cause}`;
        if (seen.has(key)) continue;
        seen.add(key);
        if (r.cause === 'collapse') fell.push(`${r.kind}@${r.x},${r.y}`);
      }
      return false;
    };
    // the town wins part-way and the clock stops: play on for the full twenty years
    g.run(20, watch);
    while (s.tick < 20 * 1920) {
      s.status = 'playing';
      s.wonOnce = true;
      g.run(20, watch);
    }
    expect(s.tick).toBeGreaterThanOrEqual(20 * 1920);
    expect(fell).toEqual([]);
  }, 300_000);
}
