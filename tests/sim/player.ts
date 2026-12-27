import { expect } from 'vitest';
import { buildingAt, canPlace, place } from '../../src/sim/build';
import { sendRequest } from '../../src/sim/favour';
import { coreOf, createLevel, goalLines, levelById } from '../../src/sim/levels';
import { step } from '../../src/sim/step';
import { Building, GODS, KINDS, Kind, LevelId, ROAD, T, TICKS_PER_MONTH, idx, inMap } from '../../src/sim/types';

export type At = [number, number];

/** A scripted player: lays streets point to point and sets buildings down beside them. */
export function player(level: LevelId) {
  const s = createLevel(level);
  /** The script speaks in the level's own land, wherever that lies in the map. */
  const core = coreOf(levelById(level));
  const onMap = ([x, y]: At): At => [x + core.x, y + core.y];

  /** Straight stretches from each point to the next, crossing water on bridges. */
  const line = (kind: 'road' | 'aqueduct', ...points: At[]): void => {
    for (let k = 1; k < points.length; k++) {
      let [x, y] = onMap(points[k - 1]);
      const [tx, ty] = onMap(points[k]);
      for (;;) {
        const i = idx(x, y);
        if (kind === 'road' && s.occ[i] !== ROAD) expect(place(s, s.tiles[i] === T.water ? 'bridge' : 'road', x, y), `road at ${x},${y}`).toBe(true);
        if (kind === 'aqueduct' && !s.pipes.includes(i)) expect(place(s, 'aqueduct', x, y), `aqueduct at ${x},${y}`).toBe(true);
        if (x === tx && y === ty) break;
        if (x !== tx) x += Math.sign(tx - x);
        else y += Math.sign(ty - y);
      }
    }
  };

  const onRoad = (x: number, y: number, size: number): boolean => {
    for (let k = 0; k < size; k++)
      for (const [rx, ry] of [[x + k, y - 1], [x + k, y + size], [x - 1, y + k], [x + size, y + k]]) if (inMap(rx, ry) && s.occ[idx(rx, ry)] === ROAD) return true;
    return false;
  };

  /** Set a building down as near to (x, y) as the ground allows, against a street. */
  const put = (kind: Kind, ax: number, ay: number): Building => {
    const [x, y] = onMap([ax, ay]);
    for (let r = 0; r < 14; r++)
      for (let dy = -r; dy <= r; dy++)
        for (let dx = -r; dx <= r; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
          if (canPlace(s, kind, x + dx, y + dy) !== null || !onRoad(x + dx, y + dy, KINDS[kind].size)) continue;
          // a careful governor spreads the shrines over the four gods, so none is left to sulk
          place(s, kind, x + dx, y + dy, { god: GODS[s.buildings.filter((b) => b.kind === 'shrine' || b.kind === 'temple').length % GODS.length] });
          return buildingAt(s, x + dx, y + dy)!;
        }
    throw new Error(`no room for a ${kind} near ${x},${y} (funds ${s.funds})`);
  };

  /** Plots in a row wherever the ground is free. */
  const plots = (n: number, rows: number[], from: number, to: number): void => {
    let done = 0;
    for (const y of rows.map((row) => row + core.y))
      for (let x = from + core.x; x <= to + core.x && done < n; x++)
        if (canPlace(s, 'house', x, y) === null) {
          place(s, 'house', x, y);
          done++;
        }
    expect(done, 'house plots').toBe(n);
  };

  /** Three streets across the meadow, joined at both ends and in the middle. */
  const village = (): void => {
    line('road', [5, 30], [18, 30]);
    line('road', [6, 30], [6, 26], [18, 26], [18, 30], [18, 34], [6, 34], [6, 30]);
    line('road', [12, 26], [12, 34]);
  };

  /** Play on until the level is won, lost, or the time is up. */
  const play = (months: number): { months: number; lowest: number } => {
    let lowest = s.funds;
    while (s.status === 'playing' && s.tick < months * TICKS_PER_MONTH) {
      step(s);
      // send what Viriato asks as soon as there is enough of it
      if (s.tick % TICKS_PER_MONTH === 0) sendRequest(s);
      lowest = Math.min(lowest, s.funds);
    }
    return { months: Math.ceil(s.tick / TICKS_PER_MONTH), lowest };
  };

  const progress = (): string => `${goalLines(s).map((g) => `${g.id} ${g.have}/${g.need}`).join(', ')}, funds ${Math.round(s.funds)}`;

  return { s, line, put, plots, village, play, progress };
}
