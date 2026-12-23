import { describe, expect, it } from 'vitest';
import { crewShow, SHOWN } from '../src/render/crewshow';
import { BOARD_TICKS, LAND_TICKS, sail } from '../src/sim/voyages';
import { stepStaffing } from '../src/sim/economy';
import { openRoute } from '../src/sim/trade';
import { KINDS } from '../src/sim/types';
import { run } from './sim/helpers';
import { harbour, stock } from './sim/voyage-helpers';

function ready() {
  const h = harbour(12);
  stock(h.store, { timber: 200, ore: 60, cloth: 80, arms: 0 });
  h.shed.fleet = { ships: 1, got: {}, worked: 0 };
  stepStaffing(h.s);
  openRoute(h.s, 'ribe_p');
  return h;
}

describe('the crew seen walking between the shed and the ship', () => {
  it('shows nobody while no ship is boarding or landing', () => {
    const { s } = ready();
    expect(crewShow(s, 0)).toEqual([]);
  });
  it('walks them out of the shed to the ship in the boarding time, a few for a big crew', () => {
    const { s, shed } = ready();
    const v = sail(s, shed, 'trade', 'ribe_p')!;
    const c = KINDS.boatshed.size / 2 - 0.5;
    const start = crewShow(s, 0);
    expect(start.length).toBe(Math.min(v.crew, SHOWN));
    const near = (a: { x: number; y: number }, b: { x: number; y: number }): number => Math.hypot(a.x - b.x, a.y - b.y);
    const door = { x: shed.x + c, y: shed.y + c };
    const quay = { x: v.x, y: v.y };
    const first = start[0];
    expect(near(first, door)).toBeLessThan(near(first, quay));
    run(s, BOARD_TICKS - 1);
    const end = crewShow(s, 0);
    expect(near(end[0], quay)).toBeLessThan(near(end[0], door));
    // the last of them is nearly aboard when the ship puts out
    expect(end.every((p) => p.walking)).toBe(true);
  });
  it('walks them back from the ship to the shed when she has docked', () => {
    const { s, shed } = ready();
    const v = sail(s, shed, 'trade', 'ribe_p')!;
    v.lost = false;
    run(s, 40 * 24 * 30, () => v.phase === 'landing');
    const quay = { x: v.x, y: v.y };
    const [a] = crewShow(s, 0);
    expect(Math.hypot(a.x - quay.x, a.y - quay.y)).toBeLessThan(0.7);
    run(s, LAND_TICKS - 1);
    const [b] = crewShow(s, 0);
    expect(Math.hypot(b.x - quay.x, b.y - quay.y)).toBeGreaterThan(1);
  });
});
