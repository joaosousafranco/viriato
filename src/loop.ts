export const MS_PER_TICK = 100;
export const MAX_FRAME_MS = 1000;

/** How many simulation ticks to run for a frame, given elapsed real time and game speed. */
export function ticksFor(elapsedMs: number, speed: 0 | 1 | 2 | 3, carryMs: number): { ticks: number; carryMs: number } {
  if (speed === 0) return { ticks: 0, carryMs: 0 };
  const total = Math.min(Math.max(elapsedMs, 0), MAX_FRAME_MS) * speed + carryMs;
  const ticks = Math.min(Math.floor(total / MS_PER_TICK), 30);
  return { ticks, carryMs: Math.min(total - ticks * MS_PER_TICK, MS_PER_TICK - 1) };
}
