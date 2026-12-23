import { describe, expect, it } from 'vitest';
import { crewShow, SHOWN } from '../../src/render/crewshow';
import { spawnRaid } from '../../src/sim/defence';
import { buildingAt, canPlace, demolish, place } from '../../src/sim/build';
import { ruin, stepStaffing } from '../../src/sim/economy';
import { berthOf } from '../../src/sim/sea';
import { crewAway } from '../../src/sim/fleet';
import { openRoute } from '../../src/sim/trade';
import { Building, MAP_SIZE, TICKS_PER_MONTH, idx } from '../../src/sim/types';
import { BOARD_TICKS, CREW, LAND_TICKS, canSail, sail } from '../../src/sim/voyages';
import { run } from './helpers';
import { Harbour, harbour, roadTo, stock } from './voyage-helpers';

const MONTHS3 = 3 * 12 * TICKS_PER_MONTH;

function ready(n = 12): Harbour {
  const h = harbour(n);
  stock(h.store, { timber: 200, ore: 60, cloth: 80, arms: 0, wool: 120 });
  h.s.trade.wool = 'export';
  h.shed.fleet = { ships: 1, got: {}, worked: 0 };
  stepStaffing(h.s);
  openRoute(h.s, 'ribe_p');
  return h;
}

/** Sail a trade ship that the sea will not take, and play on until the voyage is in this phase. */
function voyageTo(h: Harbour, phase: 'boarding' | 'landing') {
  const v = sail(h.s, h.shed, 'trade', 'ribe_p')!;
  v.lost = false;
  if (phase === 'landing') run(h.s, MONTHS3, () => v.phase === 'landing');
  expect(v.phase).toBe(phase);
  return v;
}

describe('the shed is lost while the crew board or land', () => {
  it('pulled down while they board: the ship still goes, trades and docks, and nobody is left away or drawn', () => {
    const h = ready();
    const v = voyageTo(h, 'boarding');
    const cargo = v.cargo.wool!;
    const before = h.store.goods.wool!;
    run(h.s, 5);
    demolish(h.s, h.shed.x, h.shed.y);
    expect(buildingAt(h.s, h.shed.x, h.shed.y)).toBeFalsy();
    expect(() => crewShow(h.s, 0)).not.toThrow();
    expect(crewShow(h.s, 0)).toEqual([]); // no door to walk out of
    const funds = h.s.funds;
    run(h.s, MONTHS3, () => h.s.voyages.length === 0);
    expect(h.s.voyages).toHaveLength(0);
    expect(crewAway(h.s)).toBe(0);
    expect(h.s.funds).toBeGreaterThan(funds); // the cargo was sold, once
    expect(h.store.goods.wool).toBe(before); // and the goods she carried are not put back as well
    expect(cargo).toBeGreaterThan(0);
    expect(h.s.news).toContain('shipLostAtHome');
    expect(h.s.buildings.some((b) => b.kind === 'boatshed')).toBe(false);
  });

  it('ruined by fire or raiders while they land: the ship was in and sold already, and nobody is drawn', () => {
    const h = ready();
    const income = h.s.tradeIncome;
    const v = voyageTo(h, 'landing');
    expect(h.s.tradeIncome).toBeGreaterThan(income); // she docked, and sold, the day she came in
    expect(h.s.news).toContain('voyageHome');
    run(h.s, 3);
    ruin(h.s, h.shed, 'raid');
    expect(() => crewShow(h.s, 0)).not.toThrow();
    expect(crewShow(h.s, 0)).toEqual([]);
    const booked = h.s.tradeIncome;
    run(h.s, LAND_TICKS + 2);
    expect(h.s.voyages).not.toContain(v);
    expect(h.s.tradeIncome).toBe(booked); // nothing is sold twice
    expect(crewAway(h.s)).toBe(0);
  });

  it('a raid ruining the shed at the very first tick of boarding, and at the very last, ends the same way', () => {
    for (const at of [0, BOARD_TICKS - 1]) {
      const h = ready();
      const v = voyageTo(h, 'boarding');
      run(h.s, at);
      ruin(h.s, h.shed, 'raid');
      run(h.s, MONTHS3, () => h.s.voyages.length === 0);
      expect(h.s.voyages, `at ${at}`).toHaveLength(0);
      expect(v.phase).not.toBe('boarding');
    }
  });
});

describe('a raid on the town while the crew are boarding', () => {
  it('raiders landing and fighting at the quay do not stop the boarding, and the ship comes home with her goods', () => {
    const h = ready();
    const v = voyageTo(h, 'boarding');
    // a band lands as the crew start to walk: the town has no defence, so the raid does its worst
    expect(spawnRaid(h.s, 6)).toBeGreaterThan(0);
    expect(h.s.raiders.length).toBeGreaterThan(0);
    run(h.s, BOARD_TICKS + 2);
    expect(v.phase).not.toBe('boarding');
    expect(h.s.voyages).toContain(v);
    run(h.s, MONTHS3, () => h.s.voyages.length === 0);
    expect(h.s.voyages).toHaveLength(0);
    expect(h.s.news).toContain('voyageHome');
    expect(h.shed.fleet!.ships).toBeGreaterThanOrEqual(1);
  });

  it('houses ruined by a raid mid-boarding leave the crew away until she is home, and then they are counted back', () => {
    const h = ready(14);
    voyageTo(h, 'boarding');
    expect(crewAway(h.s)).toBe(CREW.trade);
    for (const b of h.houses.slice(0, 8)) ruin(h.s, b, 'raid');
    run(h.s, MONTHS3, () => h.s.voyages.length === 0);
    expect(crewAway(h.s)).toBe(0);
    expect(h.s.voyages).toHaveLength(0);
  });
});

describe('a town with few crew', () => {
  it('too few hands for the crew: she is refused, nobody is drawn, nothing is taken from the store', () => {
    const h = ready(12);
    for (const b of h.houses) b.pop = 1; // 12 people, but only a share of them can be spared
    const wool = h.store.goods.wool;
    expect(canSail(h.s, h.shed, 'trade', 'ribe_p')).toBe('hands');
    expect(sail(h.s, h.shed, 'trade', 'ribe_p')).toBeNull();
    expect(crewShow(h.s, 0)).toEqual([]);
    expect(h.store.goods.wool).toBe(wool);
  });

  it('a crew of fewer than six is all drawn, and a crew of none is drawn as nobody', () => {
    for (const crew of [0, 1, 3, 5, 6, 7, 12, 24]) {
      const h = ready();
      const v = voyageTo(h, 'boarding');
      v.crew = crew;
      const figures = crewShow(h.s, 0);
      expect(figures, `crew ${crew}`).toHaveLength(Math.min(crew, SHOWN));
      expect(new Set(figures.map((f) => f.id)).size).toBe(figures.length);
      expect(figures.every((f) => Number.isFinite(f.x) && Number.isFinite(f.y) && Number.isFinite(f.heading))).toBe(true);
    }
  });

  it('the people leave the houses while the ship is away: the voyage still finishes, with a thin town', () => {
    const h = ready(12);
    const v = voyageTo(h, 'boarding');
    for (const b of h.houses) b.pop = 1;
    run(h.s, MONTHS3, () => h.s.voyages.length === 0);
    expect(h.s.voyages).toHaveLength(0);
    expect(v.phase).not.toBe('boarding');
    expect(crewAway(h.s)).toBe(0);
  });
});

describe('two sheds sail on the same tick', () => {
  function twoSheds(): { h: Harbour; second: Building } {
    const h = ready(30);
    let at: { x: number; y: number } | null = null;
    for (let x = MAP_SIZE - 1; x >= 0 && !at; x--) for (let y = 0; y < MAP_SIZE && !at; y++) if (canPlace(h.s, 'boatshed', x, y) === null && Math.hypot(x - h.shed.x, y - h.shed.y) > 4) at = { x, y };
    if (!at) throw new Error('no room for a second shed');
    place(h.s, 'boatshed', at.x, at.y);
    const second = buildingAt(h.s, at.x, at.y)!;
    roadTo(h.s, idx(30, 30), second);
    second.fleet = { ships: 1, got: {}, worked: 0 };
    stepStaffing(h.s);
    return { h, second };
  }

  it('each has her own berth, her own crew figures, and both come home with the right goods', () => {
    const { h, second } = twoSheds();
    expect(second.staffed).toBe(true);
    expect(berthOf(h.s, second)!.way[0]).not.toBe(berthOf(h.s, h.shed)!.way[0]);
    const funds = h.s.funds;
    const a = sail(h.s, h.shed, 'trade', 'ribe_p')!;
    const b = sail(h.s, second, 'trade', 'ribe_p')!;
    expect(a).not.toBeNull();
    expect(b).not.toBeNull();
    a.lost = false;
    b.lost = false;
    expect(a.id).not.toBe(b.id);
    expect(a.sailed).toBe(b.sailed);
    expect(crewAway(h.s)).toBe(CREW.trade * 2);
    const figures = crewShow(h.s, 0);
    expect(figures).toHaveLength(SHOWN * 2);
    expect(new Set(figures.map((f) => f.id)).size).toBe(figures.length);
    // each lot walks from its own shed: its first figure is nearer its own door than the other's
    const door = (s: Building) => ({ x: s.x + 1, y: s.y + 1 });
    const near = (f: { x: number; y: number }, s: Building) => Math.hypot(f.x - door(s).x, f.y - door(s).y);
    expect(near(figures[0], h.shed)).toBeLessThan(near(figures[0], second));
    expect(near(figures[SHOWN], second)).toBeLessThan(near(figures[SHOWN], h.shed));
    run(h.s, MONTHS3, () => h.s.voyages.length === 0);
    expect(h.s.voyages).toHaveLength(0);
    expect(crewAway(h.s)).toBe(0);
    expect(h.shed.fleet!.ships).toBeGreaterThanOrEqual(1);
    expect(second.fleet!.ships).toBeGreaterThanOrEqual(1);
    // wool goes out once and is paid for once: whichever ship takes it first takes the allowance, the other the rest or nothing
    expect(h.s.funds - funds).toBeGreaterThan(-20000);
    const sold = (a.cargo.wool ?? 0) + (b.cargo.wool ?? 0);
    expect(h.s.traded['ribe_p:wool']).toBe(sold);
    expect(sold).toBeLessThanOrEqual(48 * 2);
    expect(h.store.goods.wool).toBe(120 - sold);
  });

  it('their landings are separate: one in her berth does not hold the other back', () => {
    const { h, second } = twoSheds();
    const a = sail(h.s, h.shed, 'trade', 'ribe_p')!;
    a.lost = false;
    run(h.s, 7);
    const b = sail(h.s, second, 'trade', 'ribe_p')!;
    b.lost = false;
    run(h.s, MONTHS3, () => h.s.voyages.length === 0);
    expect(h.s.voyages).toHaveLength(0);
    expect(b.landed! - a.landed!).toBe(b.sailed - a.sailed);
  });
});
