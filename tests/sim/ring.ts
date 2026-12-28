import { coreOf, levelById } from '../../src/sim/levels';
import { canPlace, place } from '../../src/sim/build';
import { GameState, KINDS, MAP_SIZE, T, WALL, idx } from '../../src/sim/types';

export interface Ring {
  /** The wall tiles that stand, in the order they were laid (north side, then east, south, west). */
  walls: number[];
  gates: number[];
}

/**
 * Ring a town in: a wall one margin outside the box round every building, forest on the line turned to grass, the long road
 * (y = 30) carried out through it with a gate in each side's crossing. Water and rock close what they close. `leave` names
 * the index of one wall tile to leave out, to make a gap.
 */
export function ringTown(s: GameState, leave = -1, margin = 2): Ring {
  let [x0, y0, x1, y1] = [MAP_SIZE, MAP_SIZE, 0, 0];
  for (const b of s.buildings) {
    const size = KINDS[b.kind].size;
    x0 = Math.min(x0, b.x);
    y0 = Math.min(y0, b.y);
    x1 = Math.max(x1, b.x + size - 1);
    y1 = Math.max(y1, b.y + size - 1);
  }
  [x0, y0, x1, y1] = [Math.max(1, x0 - margin), Math.max(1, y0 - margin), Math.min(MAP_SIZE - 2, x1 + margin), Math.min(MAP_SIZE - 2, y1 + margin)];
  const line: number[][] = [];
  for (let x = x0; x <= x1; x++) line.push([x, y0]);
  for (let y = y0 + 1; y <= y1; y++) line.push([x1, y]);
  for (let x = x1 - 1; x >= x0; x--) line.push([x, y1]);
  for (let y = y1 - 1; y > y0; y--) line.push([x0, y]);
  for (const [x, y] of line) if (s.tiles[idx(x, y)] === T.forest) s.tiles[idx(x, y)] = T.grass;
  // the road runs out through the ring on both sides, and a gate stands in each crossing
  const road = coreOf(levelById(s.level)).y + 30;
  const out = [];
  for (let x = x0; x <= x1; x++) if (s.occ[idx(x, road)] === 0) out.push({ x, y: road });
  for (const t of out) if (canPlace(s, 'road', t.x, t.y) === null) place(s, 'road', t.x, t.y);
  const gates: number[] = [];
  for (const x of [x0, x1]) if (s.tiles[idx(x, road)] !== T.water && place(s, 'gate', x, road)) gates.push(idx(x, road));
  const walls: number[] = [];
  line.forEach(([x, y], k) => {
    if (k === leave) return;
    if (canPlace(s, 'wall', x, y) === null && place(s, 'wall', x, y)) walls.push(idx(x, y));
  });
  return { walls, gates };
}

export const wallTiles = (s: GameState): number => s.occ.reduce((n, o) => n + (o === WALL ? 1 : 0), 0);
