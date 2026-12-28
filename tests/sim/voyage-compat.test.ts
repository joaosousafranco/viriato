import { describe, expect, it } from 'vitest';
import { crewShow } from '../../src/render/crewshow';
import { Store, loadGame, saveGame } from '../../src/save/save';
import { routeClosed } from '../../src/sim/fleet';
import { TICKS_PER_MONTH } from '../../src/sim/types';
import { LAND_TICKS, RAID_CLOSE_MONTHS, sail } from '../../src/sim/voyages';
import golden from '../fixtures/main-a88bb64-golden.json';
import { run } from './helpers';
import { Aim, GOODS_IN_STORES, Outcome, PLACE, loadFrom, mainSave, oneVoyage, outcome, ready, romeYears, tenYears } from './qa-scenarios';

/**
 * What a ship does now that the crew board and land, against what it did on main a88bb64. The goldens were taken by
 * running the same scenarios (qa-scenarios.ts) in a clean `git archive` of that commit: tests/fixtures/main-a88bb64-golden.json
 * and the six main-voyage-*.json saves. The ten-year records (tenTick, tenMonth, rome) were written again on 2026-12-28 for the 90 by 90 maps,
 * where tile numbers and the walk in from the edge differ; they no longer come from a88bb64. A town's headcount is left out: it drifts with the extra ticks and is not what a voyage changes.
 */
const strip = (o: Outcome): Omit<Outcome, 'pop'> => {
  const { pop: _pop, ...rest } = o;
  return rest;
};
const MONTHS3 = 3 * 12 * TICKS_PER_MONTH;

describe('a voyage still brings home what it did before the crew boarded and landed', () => {
  const cases: [keyof typeof golden.oneVoyage, Aim, boolean][] = [
    ['trade-home', 'trade', false],
    ['raid-home', 'raid', false],
    ['trade-lost', 'trade', true],
    ['raid-lost', 'raid', true],
  ];
  for (const [name, aim, lost] of cases) {
    it(`${name}: the same silver, goods, captives, feud, shut route and news as on main`, () => {
      expect(strip(oneVoyage(aim, lost).out)).toEqual(golden.oneVoyage[name].out);
    });
    it(`${name}: takes ${lost ? 'exactly as long' : `exactly ${LAND_TICKS} ticks longer`} than on main`, () => {
      // a ship the sea has taken never comes ashore, so there is no landing to wait for
      expect(oneVoyage(aim, lost).ticks).toBe(golden.oneVoyage[name].ticks + (lost ? 0 : LAND_TICKS));
    });
  }

  it('a trade ship sells her cargo once: the stores lose it and the sale is booked once', () => {
    const h = ready();
    const before = GOODS_IN_STORES(h.s).wool;
    const v = sail(h.s, h.shed, 'trade', PLACE.trade)!;
    v.lost = false;
    const booked = h.s.tradeIncome;
    run(h.s, MONTHS3, () => h.s.voyages.length === 0);
    expect(GOODS_IN_STORES(h.s).wool).toBe(before - v.cargo.wool!);
    expect(h.s.tradeIncome - booked).toBe(golden.oneVoyage['trade-home'].out.income);
    expect(h.shed.fleet!.ships).toBe(1);
  });

  it('a raid shuts the route and raises the feud on the day she is in, as on main, for 24 months from that day', () => {
    const h = ready();
    const v = sail(h.s, h.shed, 'raid', PLACE.raid)!;
    v.lost = false;
    run(h.s, MONTHS3, () => v.phase === 'landing');
    expect(v.phase).toBe('landing');
    // the crew still walk ashore, but the silver, the feud and the captives land with the ship
    expect(h.s.feud).toBe(1);
    expect(routeClosed(h.s, PLACE.raid)).toBe(true);
    run(h.s, LAND_TICKS);
    expect(h.s.voyages).toHaveLength(0);
    expect(h.s.feud).toBe(1);
    expect(routeClosed(h.s, PLACE.raid)).toBe(true);
    expect(h.s.closed[PLACE.raid]! - h.s.raidedAt).toBe(RAID_CLOSE_MONTHS * TICKS_PER_MONTH);
  });
});

describe('ten Fjord years under one policy, against main', () => {
  it('sending a ship the tick she is in: the same raids, the same cargo, trade voyages within two', () => {
    const r = tenYears('tick');
    const m = golden.tenTick;
    expect(r.sailed.raid).toBe(m.sailed.raid);
    expect(Math.abs(r.sailed.trade - m.sailed.trade)).toBeLessThanOrEqual(2);
    expect(r.carriedOut).toBe(m.carriedOut); // the yearly allowance, not the ship, limits the cargo
    expect(Math.abs(r.income - m.income) / m.income).toBeLessThan(0.1);
    expect(r.status).toBe('playing');
    expect(r).toMatchObject({ sailed: { trade: 45, raid: 6 }, lost: 7, income: 1439, carriedOut: 480, raids: 6 }); // pinned: this branch
  }, 120000);
  it('sending a ship only on the first tick of a month: the ship is in on the same day as on main, so no month is missed', () => {
    const r = tenYears('month');
    const m = golden.tenMonth;
    // main a88bb64 gave 47 trade voyages and 5 raids; on the 90 by 90 maps the same ten years give 43 and 5. Walking ashore is only drawn, so she is ready on the same tick.
    expect(m.sailed).toEqual({ trade: 43, raid: 5 });
    expect(r.sailed).toEqual({ trade: 43, raid: 5 });
    expect(r.carriedOut).toBe(m.carriedOut);
  }, 120000);
});

describe('a save from main with a ship at sea', () => {
  for (const aim of ['trade', 'raid'] as const)
    for (const phase of ['out', 'away', 'home'] as const) {
      it(`${aim}, ${phase}: loads, the ship finishes her voyage, and nothing is lost or counted twice`, () => {
        const s = loadFrom(mainSave(aim, phase));
        expect(s.voyages).toHaveLength(1);
        expect(s.voyages[0].phase).toBe(phase);
        expect(s.voyages[0].aim).toBe(aim);
        const shed = s.buildings.find((b) => b.kind === 'boatshed')!;
        expect(shed.fleet!.ships).toBe(0); // the one ship is away
        run(s, 4 * 12 * TICKS_PER_MONTH, () => s.voyages.length === 0);
        expect(s.voyages).toHaveLength(0);
        expect(strip(outcome({ s, shed } as never))).toEqual((golden.finished as Record<string, unknown>)[`${aim}-${phase}`]);
        // run on: nothing docks a second time
        const [funds, income, thralls, feud] = [s.funds, s.tradeIncome, s.enslaved.people, s.feud];
        run(s, 2 * TICKS_PER_MONTH);
        // (the shed may lay down a second hull from the stock meanwhile, so her berths are not counted)
        expect(s.voyages).toHaveLength(0);
        expect([s.tradeIncome, s.enslaved.people, s.feud]).toEqual([income, thralls, feud]);
        expect(s.funds).toBeGreaterThanOrEqual(funds - 5000); // taxes and wages move it, a second sale would not be a loss
      });
    }

  it('a ship home from main lands her crew before she is in her berth, and the crew are drawn walking', () => {
    const s = loadFrom(mainSave('trade', 'home'));
    const v = s.voyages[0];
    run(s, MONTHS3, () => v.phase === 'landing');
    expect(v.phase).toBe('landing');
    expect(crewShow(s, 0).length).toBeGreaterThan(0);
    run(s, LAND_TICKS);
    expect(s.voyages).toHaveLength(0);
    expect(crewShow(s, 0)).toEqual([]);
  });

  for (const phase of ['boarding', 'landing'] as const)
    it(`a save made on this branch while the crew are ${phase === 'boarding' ? 'boarding' : 'landing'} loads and goes on exactly as the live game does`, () => {
      const h = ready();
      const v = sail(h.s, h.shed, 'trade', PLACE.trade)!;
      v.lost = false;
      if (phase === 'boarding') run(h.s, 10);
      else run(h.s, MONTHS3, () => v.phase === 'landing');
      run(h.s, 3);
      const data: Record<string, string> = {};
      const store: Store = { getItem: (k) => data[k] ?? null, setItem: (k, x) => void (data[k] = x), removeItem: (k) => void delete data[k] };
      expect(saveGame(h.s, store)).toBe(true);
      const r = loadGame('fjord', store);
      expect(r.ok).toBe(true);
      if (!r.ok) return;
      expect(r.state.voyages[0].phase).toBe(phase);
      expect(r.state.voyages[0].landed).toBe(v.landed);
      run(h.s, MONTHS3, () => h.s.voyages.length === 0);
      run(r.state, MONTHS3, () => r.state.voyages.length === 0);
      expect(JSON.stringify(r.state)).toBe(JSON.stringify(h.s));
    });
});

describe('Rome is as it was', () => {
  it('ships and caravans give the same yearly digest, for ten years, as on main', () => {
    const r = romeYears(10);
    expect(r.digests).toEqual(golden.rome.digests);
    expect([r.ships, r.caravans]).toEqual([golden.rome.ships, golden.rome.caravans]);
    expect(r.ships).toBeGreaterThan(20);
    expect(r.caravans).toBeGreaterThan(20);
  }, 120000);
  it('no longship sails and no crew figure is drawn, in any month of the ten years', () => {
    let months = 0;
    romeYears(10, (s) => {
      months++;
      expect(s.voyages).toEqual([]);
      expect(crewShow(s, 0)).toEqual([]);
    });
    expect(months).toBe(120);
  }, 120000);
});
