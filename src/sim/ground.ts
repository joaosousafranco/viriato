import { neighbours } from './paths';
import { GameState, MAP_SIZE, PIPE, ROAD, T } from './types';

const N = MAP_SIZE * MAP_SIZE;
const prev = new Int32Array(N);
const queue = new Int32Array(N);

/** Can a raider walk here? Open ground and roads, not water, rock, walls, gates or buildings. */
export function passable(s: GameState, i: number): boolean {
  const o = s.occ[i];
  if (o === ROAD) return !s.gates.includes(i);
  if (o !== 0 && o !== PIPE) return false;
  return s.tiles[i] !== T.water && s.tiles[i] !== T.rock;
}

/** The town's own people may pass its gates. */
export function passableToFriends(s: GameState, i: number): boolean {
  return passable(s, i) || (s.occ[i] === ROAD && s.gates.includes(i));
}

/** Breadth-first over open ground from `from` until `found` accepts a tile; the way there, without `from`. */
export function seek(s: GameState, from: number, found: (i: number) => boolean, pass: (s: GameState, i: number) => boolean = passable): number[] | null {
  prev.fill(-1);
  let head = 0;
  let tail = 0;
  queue[tail++] = from;
  prev[from] = from;
  while (head < tail) {
    const cur = queue[head++];
    if (found(cur)) {
      const path: number[] = [];
      for (let c = cur; c !== from; c = prev[c]) path.push(c);
      return path.reverse();
    }
    for (const n of neighbours(cur)) {
      if (prev[n] !== -1 || !pass(s, n)) continue;
      prev[n] = cur;
      queue[tail++] = n;
    }
  }
  return null;
}
