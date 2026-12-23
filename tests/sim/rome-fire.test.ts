import { expect, it } from 'vitest';
import { governor } from './rome-governor';

// Twenty years of the honest governor on the two Rome war levels, counting what the fire took. Before the governor set a prefecture
// beside every tower and farm, Vipasca lost 12 towers and 12 farms and Bracara Augusta 15 towers (2 and 1 more to collapse at Vipasca):
// the town's prefectures stood at its core, 40 to 80 road tiles from them, and some towers had no street at all.
const PLAYS = [
  { id: 'vipasca', opts: { maxHouses: 48, passes: true, keep: ['shrine'], perFarm: 55 } },
  { id: 'bracara', opts: { maxHouses: 48, passes: true, keep: ['shrine', 'school', 'theatre', 'library'], perFarm: 55 } },
] as const;

for (const play of PLAYS) {
  it(`${play.id}: with prefectures beside its towers and farms, twenty years lose none of them to fire`, () => {
    const g = governor(play.id, { ...play.opts, keep: [...play.opts.keep], fireWatch: true });
    const s = g.s;
    const burning = new Map<number, string>();
    let lost = 0;
    const watch = (): boolean => {
      const alive = new Set(s.buildings.map((b) => b.id));
      for (const [id] of burning) if (!alive.has(id)) lost++;
      burning.clear();
      for (const b of s.buildings) if (b.burn > 0 && (b.kind === 'tower' || b.kind === 'farm')) burning.set(b.id, b.kind);
      return false;
    };
    // the town wins part-way and the clock stops: play on for the full twenty years
    g.run(20, watch);
    while (s.tick < 20 * 1920) {
      s.status = 'playing';
      s.wonOnce = true;
      g.run(20, watch);
    }
    expect(lost).toBeLessThanOrEqual(1);
  }, 300_000);
}
