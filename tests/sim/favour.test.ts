import { describe, expect, it } from 'vitest';
import {
  DISPLEASED_AT, FAVOUR_DEBT, FAVOUR_YEARLY, GRACE_MONTHS, REQUEST_IGNORED, REQUEST_LATE_REWARD, REQUEST_MISSED, REQUEST_MONTHS, REQUEST_REWARD,
  WARBAND_BEATEN, WRATH_AT, WRATH_MONTHS, canSend, sendRequest, shiftFavour,
} from '../../src/sim/favour';
import { createLevel, goalLines, levelById, createValley } from '../../src/sim/levels';
import { FAVOUR_START, GameState, TICKS_PER_MONTH } from '../../src/sim/types';
import { beside, run, settled, town } from './helpers';
import { buildingAt, canPlace, place } from '../../src/sim/build';
import { roadNextTo } from '../../src/sim/paths';
import { noRoad } from '../../src/sim/favour';
import { Building } from '../../src/sim/types';

const months = (n: number): number => TICKS_PER_MONTH * n;

/** Sixty people, a warehouse holding pots and a granary, with the next request due now. */
function asked(): GameState {
  const s = town();
  settled(s, 4);
  s.nextRequest = s.tick + 1;
  run(s, 1);
  return s;
}

/** Make the standing request something we can set up exactly. */
function wants(s: GameState, want: 'pots' | 'food' | 'money', amount: number): void {
  s.request = { want, amount, due: s.tick + months(REQUEST_MONTHS), late: false };
}

describe('requests', () => {
  it('Viriato asks a town with people for something, with a year to send it', () => {
    const s = createValley();
    expect(s.favour).toBe(FAVOUR_START);
    expect(s.request).toBeNull();
    expect(s.nextRequest).toBe(months(levelById('valley').requests.first));

    const t = asked();
    expect(t.request).not.toBeNull();
    expect(t.request!.amount).toBeGreaterThan(0);
    expect(t.request!.due - t.tick).toBe(months(REQUEST_MONTHS));
    expect(t.news).toContain('request');
  });

  it('waits while the town is too small to be asked', () => {
    const s = town();
    s.nextRequest = s.tick + 1;
    run(s, 5);
    expect(s.request).toBeNull();
    expect(s.nextRequest).toBeGreaterThan(s.tick);
  });

  it('asks only for what the town makes or holds, or for money', () => {
    for (let n = 0; n < 20; n++) {
      const s = town();
      settled(s, 4);
      s.requests = n;
      s.nextRequest = s.tick + 1;
      run(s, 1);
      expect(s.request!.want).toBe('money');
    }
  });

  it('sent from the warehouses, it is seen to leave and wins favour', () => {
    const s = asked();
    const w = beside(s, 'warehouse', 14);
    w.goods.pots = 40;
    wants(s, 'pots', 24);
    expect(canSend(s)).toBe(true);
    expect(sendRequest(s)).toBe(true);
    expect(w.goods.pots).toBe(16);
    expect(s.favour).toBe(FAVOUR_START + REQUEST_REWARD);
    expect(s.request).toBeNull();
    expect(s.nextRequest).toBe(s.tick + months(levelById('valley').requests.every));
    const convoy = s.walkers.filter((v) => v.role === 'envoy');
    expect(convoy.length).toBeGreaterThan(0);
    run(s, 600, () => !s.walkers.some((v) => v.role === 'envoy'));
    expect(s.walkers.some((v) => v.role === 'envoy')).toBe(false);
  });

  it('cannot be sent without enough in store', () => {
    const s = asked();
    beside(s, 'warehouse', 14).goods.pots = 8;
    wants(s, 'pots', 24);
    expect(canSend(s)).toBe(false);
    expect(sendRequest(s)).toBe(false);
    expect(s.favour).toBe(FAVOUR_START);
    expect(s.request).not.toBeNull();
  });

  it('takes food from the granaries and money from the treasury', () => {
    const s = asked();
    const g = beside(s, 'granary', 14);
    g.food = 900;
    wants(s, 'food', 600);
    expect(sendRequest(s)).toBe(true);
    expect(g.food).toBe(300);

    wants(s, 'money', 250);
    const funds = s.funds;
    expect(sendRequest(s)).toBe(true);
    expect(s.funds).toBe(funds - 250);
  });

  it('warns with four months left', () => {
    const s = asked();
    s.news = [];
    s.request!.due = s.tick + months(4) + 3;
    run(s, 3);
    expect(s.news).toContain('requestSoon');
  });

  it('missed, it costs favour and may still be sent late for less', () => {
    const s = asked();
    wants(s, 'money', 100);
    s.request!.due = s.tick + 1;
    run(s, 1);
    expect(s.favour).toBe(FAVOUR_START - REQUEST_MISSED);
    expect(s.request!.late).toBe(true);
    expect(s.request!.due - s.tick).toBe(months(GRACE_MONTHS));
    expect(s.news).toContain('requestLate');
    sendRequest(s);
    expect(s.favour).toBe(FAVOUR_START - REQUEST_MISSED + REQUEST_LATE_REWARD);
  });

  it('ignored, it is dropped and costs more', () => {
    const s = asked();
    s.request!.late = true;
    s.request!.due = s.tick + 1;
    run(s, 1);
    expect(s.favour).toBe(FAVOUR_START - REQUEST_IGNORED);
    expect(s.request).toBeNull();
    expect(s.news).toContain('requestLost');
  });
});

describe('favour', () => {
  const year = months(12);

  it('slips a little each year until the town has won, and more if it ends the year in debt', () => {
    const s = town();
    settled(s, 2);
    s.wonOnce = false;
    s.tick = year - 1;
    run(s, 1);
    expect(s.favour).toBe(FAVOUR_START - FAVOUR_YEARLY);

    s.tick = year * 2 - 1;
    s.funds = -50;
    run(s, 1);
    expect(s.favour).toBe(FAVOUR_START - FAVOUR_YEARLY * 2 - FAVOUR_DEBT);

    s.wonOnce = true;
    s.funds = 500;
    const held = s.favour;
    s.tick = year * 3 - 1;
    run(s, 1);
    expect(s.favour).toBe(held);
  });

  it('stays between nothing and a hundred, and warns when it first runs low', () => {
    const s = town();
    shiftFavour(s, 500);
    expect(s.favour).toBe(100);
    shiftFavour(s, -(100 - DISPLEASED_AT));
    expect(s.news).toEqual(['displeased']);
    shiftFavour(s, -1);
    expect(s.news).toEqual(['displeased']);
    shiftFavour(s, -500);
    expect(s.favour).toBe(0);
  });

  it('very low, it brings his warriors a year later unless it is mended', () => {
    const s = town();
    settled(s, 4);
    s.favour = WRATH_AT;
    run(s, 1);
    expect(s.news).toContain('wrath');
    expect(s.anger).toBe(s.tick + months(WRATH_MONTHS));
    shiftFavour(s, 15);
    run(s, 1);
    expect(s.anger).toBe(0);
    expect(s.news).toContain('calmed');

    s.favour = WRATH_AT;
    run(s, 1);
    s.anger = s.tick + 1;
    run(s, 1);
    expect(s.raiders.length).toBeGreaterThan(0);
    expect(s.news).toContain('warband');
  });

  it('is partly won back by beating the warriors he sends', () => {
    const s = town();
    settled(s, 4);
    s.favour = WRATH_AT;
    s.anger = s.tick + 1;
    run(s, 1);
    expect(s.warband).toBe(s.raiders.length);
    for (const r of s.raiders) r.hp = 0;
    const before = s.favour;
    run(s, 1);
    expect(s.favour).toBe(before + WARBAND_BEATEN);
  });

  it('is a goal from the second level on', () => {
    expect(goalLines(createValley()).map((g) => g.id)).not.toContain('favour');
    const s = createLevel('estuary');
    expect(goalLines(s).find((g) => g.id === 'favour')).toEqual({ id: 'favour', have: FAVOUR_START, need: levelById('estuary').goal.favour });
  });
});

/** A warehouse with no road touching it, so nothing can be carried out of it. */
function cutOff(s: GameState): Building {
  for (let y = 4; y < 12; y++)
    for (let x = 7; x < 30; x++)
      if (canPlace(s, 'warehouse', x, y) === null) {
        place(s, 'warehouse', x, y);
        const b = buildingAt(s, x, y)!;
        if (roadNextTo(s, b) === null) return b;
      }
  throw new Error('no cut-off spot');
}

describe('a request while no road leads out', () => {
  it('cannot be answered from a store the cart cannot leave: goods and favour stay, and the card says why', () => {
    const s = asked();
    for (const b of s.buildings) if (b.kind === 'warehouse') b.goods.pots = 0;
    const w = cutOff(s);
    w.goods.pots = 40;
    wants(s, 'pots', 24);
    expect(canSend(s)).toBe(false);
    expect(noRoad(s)).toBe(true);
    expect(sendRequest(s)).toBe(false);
    expect(w.goods.pots).toBe(40);
    expect(s.favour).toBe(FAVOUR_START);
    expect(s.request).not.toBeNull();
  });

  it('takes the goods only from stores a cart can leave, and refuses if they hold too little', () => {
    const s = asked();
    for (const b of s.buildings) if (b.kind === 'warehouse') b.goods.pots = 0;
    const open = beside(s, 'warehouse', 14);
    const shut = cutOff(s);
    open.goods.pots = 30;
    shut.goods.pots = 30;
    wants(s, 'pots', 40);
    expect(canSend(s)).toBe(false);
    wants(s, 'pots', 24);
    expect(canSend(s)).toBe(true);
    expect(noRoad(s)).toBe(false);
    expect(sendRequest(s)).toBe(true);
    expect([open.goods.pots, shut.goods.pots]).toEqual([6, 30]);
    expect(s.walkers.some((v) => v.role === 'envoy')).toBe(true);
  });
});
