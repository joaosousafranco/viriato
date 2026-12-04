import { Building, GameState, KINDS, MAP_SIZE, ROAD, idx, inMap } from './types';

const N = MAP_SIZE * MAP_SIZE;
const prevBuf = new Int32Array(N);
const queue = new Int32Array(N);

export function neighbours(i: number): number[] {
  const x = i % MAP_SIZE;
  const y = (i - x) / MAP_SIZE;
  const out: number[] = [];
  if (x > 0) out.push(i - 1);
  if (x < MAP_SIZE - 1) out.push(i + 1);
  if (y > 0) out.push(i - MAP_SIZE);
  if (y < MAP_SIZE - 1) out.push(i + MAP_SIZE);
  return out;
}

/** Shortest path over road tiles. Excludes `from`, includes `to`. */
export function roadPath(s: GameState, from: number, to: number): number[] | null {
  if (s.occ[from] !== ROAD || s.occ[to] !== ROAD) return null;
  if (from === to) return [];
  prevBuf.fill(-1);
  let head = 0;
  let tail = 0;
  queue[tail++] = from;
  prevBuf[from] = from;
  while (head < tail) {
    const cur = queue[head++];
    if (cur === to) break;
    for (const n of neighbours(cur)) {
      if (prevBuf[n] !== -1 || s.occ[n] !== ROAD) continue;
      prevBuf[n] = cur;
      queue[tail++] = n;
    }
  }
  if (prevBuf[to] === -1) return null;
  const path: number[] = [];
  for (let c = to; c !== from; c = prevBuf[c]) path.push(c);
  return path.reverse();
}

/** A road tile touching the building's footprint edge, or null. */
export function roadNextTo(s: GameState, b: Building): number | null {
  const size = KINDS[b.kind].size;
  for (let k = 0; k < size; k++) {
    const spots = [
      [b.x + k, b.y - 1],
      [b.x + k, b.y + size],
      [b.x - 1, b.y + k],
      [b.x + size, b.y + k],
    ];
    for (const [x, y] of spots) if (inMap(x, y) && s.occ[idx(x, y)] === ROAD) return idx(x, y);
  }
  return null;
}

/** Nearest road tile within `r` tiles (Chebyshev) of a 1x1 building, or null. */
export function roadNear(s: GameState, b: Building, r = 2): number | null {
  let best: number | null = null;
  let bestD = Infinity;
  for (let dy = -r; dy <= r; dy++)
    for (let dx = -r; dx <= r; dx++) {
      const x = b.x + dx;
      const y = b.y + dy;
      if (!inMap(x, y) || s.occ[idx(x, y)] !== ROAD) continue;
      const d = Math.abs(dx) + Math.abs(dy);
      if (d < bestD) {
        bestD = d;
        best = idx(x, y);
      }
    }
  return best;
}

/** Chebyshev distance from a tile to a building's footprint. */
export function distanceTo(b: Building, x: number, y: number): number {
  const size = KINDS[b.kind].size;
  const dx = x < b.x ? b.x - x : x > b.x + size - 1 ? x - (b.x + size - 1) : 0;
  const dy = y < b.y ? b.y - y : y > b.y + size - 1 ? y - (b.y + size - 1) : 0;
  return Math.max(dx, dy);
}
