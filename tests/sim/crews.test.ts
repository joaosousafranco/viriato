import { describe, expect, it } from 'vitest';
import { crewAway } from '../../src/sim/fleet';
import { stepStaffing } from '../../src/sim/economy';
import { openRoute } from '../../src/sim/trade';
import { BOARD_TICKS, LAND_TICKS, sail } from '../../src/sim/voyages';
import { GameState } from '../../src/sim/types';
import { run } from './helpers';
import { harbour, stock } from './voyage-helpers';

function ready(): ReturnType<typeof harbour> {
  const h = harbour(12);
  stock(h.store, { timber: 200, ore: 60, cloth: 80, arms: 0 });
  h.shed.fleet = { ships: 1, got: {}, worked: 0 };
  stepStaffing(h.s);
  return h;
}
const phaseAfter = (s: GameState, ticks: number): string | undefined => {
  run(s, ticks);
  return s.voyages[0]?.phase;
};

describe('the crew go aboard before the ship sails and come ashore when she docks', () => {
  it('a ship lies at her quay while the crew walk to her, then puts out', () => {
    const { s, shed } = ready();
    openRoute(s, 'ribe_p');
    const v = sail(s, shed, 'trade', 'ribe_p')!;
    v.lost = false;
    expect(v.phase).toBe('boarding');
    const at = { x: v.x, y: v.y };
    expect(phaseAfter(s, BOARD_TICKS - 2)).toBe('boarding');
    expect({ x: v.x, y: v.y }).toEqual(at);
    expect(phaseAfter(s, 4)).toBe('out');
  });
  it('a ship home is in her berth the day she docks, while the crew still walk ashore, drawn for LAND_TICKS', () => {
    const { s, shed } = ready();
    openRoute(s, 'ribe_p');
    const v = sail(s, shed, 'trade', 'ribe_p')!;
    v.lost = false;
    run(s, 40 * 24 * 30, () => v.phase === 'landing');
    expect(v.phase).toBe('landing');
    const ships = shed.fleet!.ships;
    expect(s.voyages).toContain(v);
    expect(shed.fleet!.ships).toBe(1); // the berth has her at once, as on main
    expect(crewAway(s)).toBe(0); // and her crew are not counted away
    run(s, LAND_TICKS - 2);
    expect(s.voyages).toContain(v);
    expect(shed.fleet!.ships).toBe(1);
    run(s, 4);
    expect(s.voyages).not.toContain(v);
    expect(shed.fleet!.ships).toBe(1);
  });
});
