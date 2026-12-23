import { describe, expect, it } from 'vitest';
import { levelById } from '../../src/sim/levels';
import { runDyflin } from './dyflin-run';

const ROUTES = ['kaupang_p', 'ribe_p', 'hedeby_p', 'birka_p'] as const;
const TOWN = { markets: 3, warehouses: 3, funds: 1e7, routes: [...ROUTES], imports: ['silver' as const] };

// The balance test next to this one (jarlshall-balance) feeds the warehouses by hand. This one builds Dyflin from its own
// ground: a road, a dock and a trading post, three of every workshop of the Norse chain, three markets and three stores,
// silver bought from the sea towns, and nothing put in anyone's hands. Measured over ten years, calm and under raids.
describe("Dyflin's Jarl's Hall from the town's own chains, ten years", () => {
  it('goes up in the 22 months its stages need, with no goods handed over', () => {
    const r = runDyflin(10, { ...TOWN, hall: true, raids: false });
    expect(r.failed).toEqual([]);
    expect(r.started).toHaveLength(4);
    // 5 + 6 + 7 + 4 months of work; the goods and silver arrive in time for every stage
    expect(r.finished).toBeLessThanOrEqual(26);
    expect(r.s.buildings.some((b) => b.kind === 'jarlshall' && !b.build)).toBe(true);
  }, 120_000);

  it('costs the houses nothing: the ring is as well off with the hall going up as without it', () => {
    const without = runDyflin(10, { ...TOWN, hall: false, raids: false });
    const withHall = runDyflin(10, { ...TOWN, hall: true, raids: false });
    const mean = (r: typeof without): number => r.months.reduce((n, m) => n + m.level, 0) / r.months.length;
    expect(mean(withHall)).toBeGreaterThanOrEqual(mean(without) - 0.1);
    expect(withHall.lostHouses).toBe(without.lostHouses);
  }, 240_000);

  it('gets soapstone ware to the houses: no warehouse jammed with raw materials, so the stores never hold all of one good while the houses go without', () => {
    const r = runDyflin(6, { ...TOWN, hall: false, raids: false });
    const late = r.months.slice(24);
    // before the room kept for house goods the carvers' ware had nowhere to go: 18 of 24 houses were out of it, on average
    const out = late.reduce((n, m) => n + m.empty.ware, 0) / late.length;
    expect(out).toBeLessThanOrEqual(14);
    for (const m of late) expect(m.store.ware ?? 0).toBeLessThan(250);
  }, 120_000);

  it('has no deadline of its own: the level sets no limit, so the only clock on the hall is its stages', () => {
    expect(levelById('dyflin').limit).toBeUndefined();
  });
});
